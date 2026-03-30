import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { sendAgentMessage, setVoiceSummary, stopMessage } from '@/redux/slices/chatSlice';
import { API_ENDPOINTS } from '@/constants';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import store from '@/redux/store';

const REALTIME_MODEL = 'gpt-4o-realtime-preview-2024-12-17';
// Voice used for speaking agent responses via Realtime API
const REALTIME_VOICE = 'coral';
// Instructions used when waiting (not speaking) — keep minimal to save tokens
const IDLE_INSTRUCTIONS = 'You are Aziron, a warm and professional voice assistant. Speak in a soft, friendly, and calm tone. Wait for instructions. Always respond in the same language the user is speaking.';

const getAuthHeaders = () => {
  const token = store?.getState()?.auth?.token;
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/**
 * useVoiceRealtime — voice input + output via OpenAI Realtime API over WebRTC.
 *
 * Architecture:
 *   Browser mic ──WebRTC──▶ OpenAI Realtime (VAD + transcription)
 *                                   │ transcript
 *                                   ▼
 *                           dispatch(sendAgentMessage) ──▶ existing agent
 *                                                                │ voice_summary
 *                                                                ▼
 *                               session.update { instructions: summary }
 *                               response.create { modalities: ['audio','text'] }
 *                                                                │ WebRTC audio
 *                                                                ▼
 *                                                       Realtime voice plays back
 *
 * One voice, one session. No separate TTS pipeline.
 * Wake word "hey aziron" is handled by the parent via useWakeWord + activate().
 */
export function useVoiceRealtime(agentId, agent) {
  const dispatch = useDispatch();

  const [isActive, setIsActive] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [currentSentence, setCurrentSentence] = useState('');
  const [error, setError] = useState(null);

  const agentRef = useRef(agent);
  agentRef.current = agent;
  const activeThunkRef = useRef(null);
  const statusRef = useRef('idle');
  const lastSpokenSummaryRef = useRef(null);
  const isActiveRef = useRef(false);

  // WebRTC refs
  const pcRef = useRef(null);
  const dcRef = useRef(null);
  const micStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);

  const status = useSelector((state) => state.chat?.agentChats?.[agentId]?.status ?? 'idle');
  const voiceSummary = useSelector(
    (state) => state.chat?.agentChats?.[agentId]?.voiceSummary ?? null
  );

  useEffect(() => {
    statusRef.current = status;
  }, [status]);
  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  // When the agent emits a voice_summary, inject it into the Realtime session
  // and trigger audio generation — Realtime's own voice speaks the response.
  useEffect(() => {
    if (!isActive || !voiceSummary) return;
    if (lastSpokenSummaryRef.current === voiceSummary) return;
    const dc = dcRef.current;
    if (!dc || dc.readyState !== 'open') return;
    lastSpokenSummaryRef.current = voiceSummary;

    // Update session instructions to the agent's response text so the model
    // reads it verbatim when response.create is called.
<<<<<<< HEAD
    dc.send(JSON.stringify({
      type: 'session.update',
      session: {
        instructions: `You are Aziron. Speak in a soft, warm, and professional tone. Read the following response aloud, word for word, in the language it is written in, with no additions or changes:\n\n${voiceSummary}`,
        voice: REALTIME_VOICE,
        modalities: ['audio', 'text'],
      },
    }));
=======
    dc.send(
      JSON.stringify({
        type: 'session.update',
        session: {
          instructions: `Read the following response aloud, word for word, with no additions or changes:\n\n${voiceSummary}`,
          voice: REALTIME_VOICE,
          modalities: ['audio', 'text'],
        },
      })
    );
>>>>>>> origin/feat/create-flow
    // Trigger audio generation
    dc.send(
      JSON.stringify({
        type: 'response.create',
        response: { modalities: ['audio', 'text'] },
      })
    );
  }, [voiceSummary, isActive]);

  const teardown = useCallback(() => {
    try {
      if (dcRef.current) {
        try {
          dcRef.current.close();
        } catch (e) {
          /* ignore */
        }
        dcRef.current = null;
      }

      const pc = pcRef.current;
      if (pc) {
        try {
          const senders = pc.getSenders?.() || [];
          senders.forEach((s) => {
            try {
              if (s.track) {
                try {
                  s.track.stop();
                } catch (e) {
                  /* ignore */
                }
              }
              if (typeof pc.removeTrack === 'function') {
                try {
                  pc.removeTrack(s);
                } catch (e) {
                  /* ignore */
                }
              }
            } catch (e) {
              /* ignore */
            }
          });
        } catch (e) {
          /* ignore */
        }

        try {
          pc.close();
        } catch (e) {
          /* ignore */
        }
        pcRef.current = null;
      }

      if (micStreamRef.current) {
        try {
          micStreamRef.current.getTracks().forEach((t) => {
            try {
              t.stop();
            } catch (e) {
              /* ignore */
            }
          });
        } catch (e) {
          /* ignore */
        }
        micStreamRef.current = null;
      }

      if (remoteAudioRef.current) {
        try {
          remoteAudioRef.current.srcObject = null;
        } catch (e) {
          /* ignore */
        }
        remoteAudioRef.current = null;
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn('[Realtime] teardown error', err);
    }
  }, []);

  const handleDataChannelMessage = useCallback(
    (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.type === 'input_audio_buffer.speech_started') {
        setInterimTranscript('●●●');
        // Barge-in: cancel any in-progress Realtime audio response
        const dc = dcRef.current;
        if (dc?.readyState === 'open') {
          dc.send(JSON.stringify({ type: 'response.cancel' }));
        }
        // Cancel in-flight agent stream
        if (statusRef.current === 'loading') {
          activeThunkRef.current?.abort();
          dispatch(stopMessage({ agentId }));
        }
        // Allow the new response to be spoken after this turn
        lastSpokenSummaryRef.current = null;
        setIsSpeaking(false);
        setCurrentSentence('');
      }

      // Realtime started generating our response — audio will play shortly
      if (msg.type === 'response.created') {
        setIsSpeaking(true);
      }

      // Accumulate spoken text for the overlay display
      if (msg.type === 'response.text.delta' && msg.delta) {
        setCurrentSentence((prev) => prev + msg.delta);
      }

      // Response finished — reset speaking state and restore idle instructions
      if (msg.type === 'response.done' || msg.type === 'response.cancelled') {
        setIsSpeaking(false);
        setCurrentSentence('');
        // Reset instructions so the model doesn't keep re-reading the summary
        const dc = dcRef.current;
        if (dc?.readyState === 'open' && msg.type === 'response.done') {
          dc.send(
            JSON.stringify({
              type: 'session.update',
              session: { instructions: IDLE_INSTRUCTIONS },
            })
          );
        }
      }

      if (msg.type === 'conversation.item.input_audio_transcription.completed') {
        const text = msg.transcript?.trim();
        if (!text) return;
        console.log('[Realtime] transcript:', text);
        setTranscript(text);
        setInterimTranscript('');
        // sendAgentMessage already adds the user message in its pending handler
        activeThunkRef.current = dispatch(
          sendAgentMessage({
            agentId,
            message: text,
            agent: agentRef.current,
            voiceMode: true,
          })
        );
      }

      if (msg.type === 'error') {
        console.warn('[Realtime] error event:', msg.error);
      }
    },
    [dispatch, agentId]
  );

  const activate = useCallback(async () => {
    setError(null);
    try {
<<<<<<< HEAD
      // 1. Ephemeral session token from backend
      const lang = navigator.language || 'en';
      const sessionResp = await fetch(
        `${getBackendBaseUrl()}${API_ENDPOINTS.VOICE.SESSION}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-User-Language': lang,
            ...getAuthHeaders(),
          },
=======
      // Check Permissions API to avoid prompting when microphone is blocked
      try {
        if (navigator.permissions && typeof navigator.permissions.query === 'function') {
          const perm = await navigator.permissions.query({ name: 'microphone' });
          if (perm.state === 'denied') {
            throw new Error('Microphone access is denied in browser settings');
          }
>>>>>>> origin/feat/create-flow
        }
      } catch (permErr) {
        // ignore — continue to getUserMedia and let it surface errors
      }
      // 1. Ephemeral session token from backend
      const sessionResp = await fetch(`${getBackendBaseUrl()}${API_ENDPOINTS.VOICE.SESSION}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      });
      if (!sessionResp.ok) throw new Error(`Session endpoint returned ${sessionResp.status}`);
      const sessionData = await sessionResp.json();
      const ephemeralToken = sessionData?.client_secret?.value;
      if (!ephemeralToken) throw new Error('No client_secret in session response');

      // 2. WebRTC peer connection
      const pc = new window.RTCPeerConnection();
      pcRef.current = pc;

      // 3. Mic — OS-level AEC cancels speaker echo
      let micStream;
      try {
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            sampleRate: 24000,
          },
        });
      } catch (err) {
        if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) {
          setError(
            'Microphone permission denied. Please allow microphone access in your browser settings.'
          );
        } else {
          setError(err?.message ?? 'Failed to access microphone');
        }
        teardown();
        throw err;
      }
      micStreamRef.current = micStream;
      micStream.getTracks().forEach((track) => pc.addTrack(track, micStream));

      // 4. Remote audio — Realtime's voice output plays here (NOT muted)
      const audioEl = new window.Audio();
      audioEl.autoplay = true;
      remoteAudioRef.current = audioEl;
      pc.ontrack = (e) => {
        audioEl.srcObject = e.streams[0];
      };

      // 5. Data channel for Realtime API events
      const dc = pc.createDataChannel('oai-events');
      dcRef.current = dc;
      dc.onmessage = handleDataChannelMessage;
      dc.onopen = () => {
        console.log('[Realtime] data channel open');
        // Set initial session config: idle instructions, coral voice
        dc.send(
          JSON.stringify({
            type: 'session.update',
            session: {
              instructions: IDLE_INSTRUCTIONS,
              voice: REALTIME_VOICE,
              modalities: ['audio', 'text'],
            },
          })
        );
        setIsListening(true);
      };
      dc.onclose = () => {
        console.log('[Realtime] data channel closed');
        setIsListening(false);
      };

      // 6–8. SDP offer/answer
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const sdpResp = await fetch(`https://api.openai.com/v1/realtime?model=${REALTIME_MODEL}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${ephemeralToken}`, 'Content-Type': 'application/sdp' },
        body: offer.sdp,
      });
      if (!sdpResp.ok) throw new Error(`SDP exchange returned ${sdpResp.status}`);
      const answerSdp = await sdpResp.text();
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });

      setIsActive(true);
      console.log('[Realtime] WebRTC connected');
    } catch (err) {
      console.error('[Realtime] activate failed:', err);
      setError(err.message || 'Failed to start voice session');
      teardown();
    }
  }, [handleDataChannelMessage, teardown]);

  const deactivate = useCallback(() => {
    teardown();
    activeThunkRef.current?.abort();
    activeThunkRef.current = null;
    lastSpokenSummaryRef.current = null;
    setIsActive(false);
    setIsListening(false);
    setIsSpeaking(false);
    setTranscript('');
    setInterimTranscript('');
    setCurrentSentence('');
    dispatch(setVoiceSummary({ agentId, summary: null }));
  }, [teardown, dispatch, agentId]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      teardown();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    isActive,
    activate,
    deactivate,
    isListening,
    isSpeaking,
    transcript,
    interimTranscript,
    currentSentence,
    error,
  };
}
