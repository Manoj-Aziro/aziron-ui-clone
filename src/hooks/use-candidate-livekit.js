import { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';

// Candidate-room voice over LiveKit. In the LiveKit model the AI interview agent
// worker owns the conductor: this hook only joins the room, publishes the
// candidate's (noise-suppressed) mic, plays the agent's audio, and renders state
// + captions + transcript from data messages the agent publishes. The browser no
// longer runs the turn loop.
//
// Agent → browser data protocol (JSON, topic "interview"):
//   { type: "state", state: "speaking"|"listening"|"thinking" }
//   { type: "transcript", role: "interviewer"|"candidate", text, final }
//   { type: "progress", question_index, question_count }
//   { type: "done" }

const MIC_CONSTRAINTS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

function applyTranscriptMessage(state, msg) {
  const text = (msg.text || '').trim();
  if (!text) return state;

  const role = msg.role === 'candidate' ? 'candidate' : 'interviewer';
  const item = { role, text, final: msg.final !== false, at: Date.now() };
  const last = state.transcript[state.transcript.length - 1];
  const transcript =
    last && !last.final && last.role === role
      ? state.transcript.slice(0, -1).concat(item)
      : state.transcript.concat(item);

  return {
    ...state,
    transcript,
    caption: role === 'interviewer' ? text : state.caption,
  };
}

// applyAgentMessage is a pure reducer over the hook's render state — exported for
// unit testing without a live room.
export function applyAgentMessage(state, msg) {
  if (!msg || typeof msg !== 'object') return state;
  switch (msg.type) {
    case 'state':
      return { ...state, agentState: msg.state || state.agentState };
    case 'progress':
      return {
        ...state,
        questionIndex:
          typeof msg.question_index === 'number' ? msg.question_index : state.questionIndex,
        questionCount:
          typeof msg.question_count === 'number' ? msg.question_count : state.questionCount,
      };
    case 'transcript':
      return applyTranscriptMessage(state, msg);
    case 'done':
      return { ...state, done: true, agentState: 'listening' };
    default:
      return state;
  }
}

const INITIAL = {
  agentState: 'connecting', // connecting | listening | thinking | speaking
  transcript: [],
  caption: '',
  questionIndex: 0,
  questionCount: 0,
  done: false,
};

// Tests inject a fake Room factory via window.__candidateLiveKitFactory__ so the
// connection logic can run headlessly without a real SFU.
function makeRoom() {
  const candidateLiveKitFactory = globalThis.window?.__candidateLiveKitFactory__;

  if (typeof candidateLiveKitFactory === 'function') {
    return candidateLiveKitFactory();
  }

  return new Room({ adaptiveStream: true, dynacast: true });
}

// Map a TA transcript segment ({speaker_role, text, created_at}) to a hook item.
function segmentToItem(seg) {
  return {
    role: seg.speaker_role === 'candidate' ? 'candidate' : 'interviewer',
    text: seg.text || '',
    final: true,
    at: seg.created_at ? Date.parse(seg.created_at) || Date.now() : Date.now(),
  };
}

const isAgentSpeaker = (speaker) => String(speaker?.identity || '').startsWith('agent-');

const hasAgentSpeaker = (speakers) => (speakers || []).some(isAgentSpeaker);

const markAgentSpeaking = (setState) => {
  setState((prev) => ({ ...prev, agentState: 'speaking' }));
};

const handleTrackSubscribed = (track) => {
  if (track.kind === Track.Kind.Audio) {
    const el = track.attach();
    el.autoplay = true;
    el.style.display = 'none';
    document.body.appendChild(el);
  }
};

function registerRoomHandlers({ room, handleData, setConnected, setState, cancellation }) {
  room.on(RoomEvent.DataReceived, handleData);
  room.on(RoomEvent.Disconnected, () => {
    if (!cancellation.cancelled) setConnected(false);
  });
  room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
    // The agent speaking is reflected via data 'state' messages, but use
    // active-speaker as a fallback when no data is sent.
    if (hasAgentSpeaker(speakers)) markAgentSpeaking(setState);
  });
  room.on(RoomEvent.TrackSubscribed, handleTrackSubscribed);
}

export function useCandidateLiveKit({ client, active, getMicTrack, initialTranscript }) {
  const [state, setState] = useState(INITIAL);
  const seededRef = useRef(false);
  const getMicTrackRef = useRef(getMicTrack);
  getMicTrackRef.current = getMicTrack;
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const roomRef = useRef(null);
  const micRef = useRef(null);
  const decoderRef = useRef(new TextDecoder());

  const handleData = useCallback((payload) => {
    let msg = null;
    try {
      msg = JSON.parse(decoderRef.current.decode(payload));
    } catch {
      return;
    }
    setState((prev) => applyAgentMessage(prev, msg));
  }, []);

  const teardown = useCallback(() => {
    try {
      micRef.current?.getTracks?.().forEach((t) => t.stop());
    } catch {
      /* ignore */
    }
    micRef.current = null;
    try {
      roomRef.current?.disconnect?.();
    } catch {
      /* ignore */
    }
    roomRef.current = null;
    setConnected(false);
  }, []);

  // Seed prior conversation (from bootstrap) once, so a refreshed candidate sees
  // the exchange so far before live data resumes.
  useEffect(() => {
    if (
      active &&
      !seededRef.current &&
      Array.isArray(initialTranscript) &&
      initialTranscript.length
    ) {
      seededRef.current = true;
      const seeded = initialTranscript.map(segmentToItem).filter((i) => i.text.trim());
      if (seeded.length) {
        setState((prev) => ({
          ...prev,
          transcript: seeded,
          caption:
            [...seeded].reverse().find((i) => i.role === 'interviewer')?.text || prev.caption,
        }));
      }
    }
  }, [active, initialTranscript]);

  useEffect(() => {
    if (!active || !client) return undefined;
    const cancellation = { cancelled: false };

    (async () => {
      try {
        const session = await client.livekitSession();
        if (cancellation.cancelled) return;
        if (!session?.enabled || !session.url || !session.token) {
          setError(
            session?.error || 'Voice is not available for this interview (LiveKit not configured).'
          );
          setState((p) => ({ ...p, agentState: 'listening' }));
          return;
        }
        const room = makeRoom();
        roomRef.current = room;

        registerRoomHandlers({
          room,
          handleData,
          setConnected,
          setState,
          cancellation,
        });

        await room.connect(session.url, session.token);
        if (cancellation.cancelled) {
          room.disconnect();
          return;
        }
        setConnected(true);
        setState((p) => ({ ...p, agentState: 'listening' }));

        // Publish the candidate's mic. Prefer the track already granted in the
        // lobby (one permission prompt, no mid-interview re-request); fall back
        // to getUserMedia only if it isn't available.
        try {
          let audioTrack = getMicTrackRef.current?.();
          if (audioTrack?.readyState !== 'live') {
            const mic = await navigator.mediaDevices.getUserMedia({ audio: MIC_CONSTRAINTS });
            micRef.current = mic;
            audioTrack = mic.getAudioTracks()[0];
          }
          if (audioTrack && room.localParticipant?.publishTrack) {
            // Tag the source as Microphone. The agent worker's RoomInputOptions
            // only accepts SOURCE_MICROPHONE audio; a raw published track defaults
            // to SOURCE_UNKNOWN and the agent silently ignores it (it never hears
            // the candidate), so this source tag is what makes STT receive speech.
            await room.localParticipant.publishTrack(audioTrack, {
              source: Track.Source.Microphone,
              name: 'candidate-mic',
            });
          } else {
            setError('No microphone was found. Please check your mic and rejoin.');
          }
        } catch (micErr) {
          setError(
            micErr?.name === 'NotAllowedError' || /denied/i.test(micErr?.message || '')
              ? 'Microphone access was blocked. Allow the mic for this site (and in your system settings), then rejoin.'
              : micErr?.message || 'Microphone access is required for the interview.'
          );
        }
      } catch (err) {
        if (!cancellation.cancelled) {
          setError(err?.message || 'Could not connect to the interview voice service.');
          setState((p) => ({ ...p, agentState: 'listening' }));
        }
      }
    })();

    return () => {
      cancellation.cancelled = true;
      teardown();
    };
  }, [active, client, handleData, teardown]);

  return {
    connected,
    error,
    deactivate: teardown,
    agentState: state.agentState,
    isSpeaking: state.agentState === 'speaking',
    isThinking: state.agentState === 'thinking',
    isListening: state.agentState === 'listening',
    transcript: state.transcript,
    caption: state.caption,
    questionIndex: state.questionIndex,
    questionCount: state.questionCount,
    done: state.done,
  };
}
