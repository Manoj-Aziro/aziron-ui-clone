import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { sendAgentMessage, setVoiceSummary, stopMessage } from '@/redux/slices/chatSlice';
import { API_ENDPOINTS } from '@/constants';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import store from '@/redux/store';

const REALTIME_MODEL = 'gpt-4o-realtime-preview-2024-12-17';
// Voice used for TTS-1-HD playback of agent responses
const TTS_VOICE = 'nova';

const getAuthHeaders = () => {
  const token = store?.getState()?.auth?.token;
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/**
 * useVoiceRealtime — voice input via OpenAI Realtime WebRTC + TTS-1-HD output.
 *
 * Architecture:
 *   Browser mic ──WebRTC──▶ OpenAI Realtime (VAD + Whisper transcription only)
 *                                   │ transcript (no auto-response)
 *                                   ▼
 *                           dispatch(sendAgentMessage) ──▶ Aziron agent (SSE)
 *                                                                │ voice_summary
 *                                                                ▼
 *                               POST /api/v1/voice/synthesize (tts-1-hd)
 *                                                                │ audio/mpeg
 *                                                                ▼
 *                                                       Audio element plays back
 *
 * Realtime API is ONLY used for low-latency mic → transcript.
 * It never generates its own response (create_response: false).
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
  // TTS-1-HD playback — the active Audio element for the agent's spoken response
  const ttsAudioRef = useRef(null);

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

  // When the agent emits a voice_summary via SSE, synthesize it with TTS-1-HD
  // and play it back. Realtime API is NOT involved in the response at all.
  useEffect(() => {
    if (!isActive || !voiceSummary) return;
    if (lastSpokenSummaryRef.current === voiceSummary) return;
    lastSpokenSummaryRef.current = voiceSummary;

    const controller = new AbortController();

    (async () => {
      try {
        setIsSpeaking(true);
        setCurrentSentence(voiceSummary);
        const resp = await fetch(`${getBackendBaseUrl()}${API_ENDPOINTS.VOICE.SYNTHESIZE}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
          body: JSON.stringify({ text: voiceSummary, voice: TTS_VOICE }),
          signal: controller.signal,
        });
        if (!resp.ok) throw new Error(`TTS returned ${resp.status}`);
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        ttsAudioRef.current = audio;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          ttsAudioRef.current = null;
          setIsSpeaking(false);
          setCurrentSentence('');
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          ttsAudioRef.current = null;
          setIsSpeaking(false);
          setCurrentSentence('');
        };
        audio.play().catch((e) => console.warn('[Realtime] TTS play failed:', e));
      } catch (e) {
        if (e.name !== 'AbortError') console.warn('[Realtime] TTS fetch failed:', e);
        setIsSpeaking(false);
        setCurrentSentence('');
      }
    })();

    return () => controller.abort();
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

      // Stop any in-progress TTS playback
      if (ttsAudioRef.current) {
        try {
          ttsAudioRef.current.pause();
        } catch (e) {
          /* ignore */
        }
        ttsAudioRef.current = null;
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
        // Barge-in: stop TTS-1-HD playback immediately
        if (ttsAudioRef.current) {
          ttsAudioRef.current.pause();
          ttsAudioRef.current = null;
        }
        // Cancel in-flight agent SSE stream
        if (statusRef.current === 'loading') {
          activeThunkRef.current?.abort();
          dispatch(stopMessage({ agentId }));
        }
        // Allow the new response to be spoken after this turn
        lastSpokenSummaryRef.current = null;
        setIsSpeaking(false);
        setCurrentSentence('');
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
      const lang = navigator.language || 'en';
      // Check Permissions API to avoid prompting when microphone is blocked
      try {
        if (navigator.permissions && typeof navigator.permissions.query === 'function') {
          const perm = await navigator.permissions.query({ name: 'microphone' });
          if (perm.state === 'denied') {
            throw new Error('Microphone access is denied in browser settings');
          }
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

      // 4. Data channel for Realtime API events
      const dc = pc.createDataChannel('oai-events');
      dcRef.current = dc;
      dc.onmessage = handleDataChannelMessage;
      dc.onopen = () => {
        console.log('[Realtime] data channel open');
        // Transcription-only session:
        //   - modalities: ['text'] — Realtime outputs nothing (no audio)
        //   - create_response: false — VAD never auto-triggers a response
        //   - input_audio_transcription — Whisper fires
        //     conversation.item.input_audio_transcription.completed events
        dc.send(
          JSON.stringify({
            type: 'session.update',
            session: {
              modalities: ['text'],
              turn_detection: {
                type: 'server_vad',
                threshold: 0.5,
                prefix_padding_ms: 300,
                silence_duration_ms: 500,
                create_response: false,
              },
              input_audio_transcription: {
                model: 'whisper-1',
                language: (navigator.language || 'en').split('-')[0],
              },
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
    // Stop any in-progress TTS
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current = null;
    }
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
