import { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';

import { API_ENDPOINTS } from '@/constants';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import store from '@/redux/store';

const REALTIME_MODEL = 'gpt-4o-realtime-preview-2024-12-17';
const REALTIME_VOICE = 'coral';
const IDLE_INSTRUCTIONS = 'You are a voice interface. Wait for instructions.';

const getAuthHeaders = () => {
  const token = store?.getState()?.auth?.token;
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/**
 * useVoiceDashboard — live voice conversation for the dashboard personal assistant.
 *
 * Uses OpenAI Realtime API over WebRTC for both input (VAD + transcription) and
 * output (Realtime's own coral voice speaks the assistant's response text).
 * OS-level WebRTC AEC eliminates TTS echo. One voice, one session.
 *
 * Flow:
 *   User speaks ──WebRTC──▶ OpenAI Realtime (VAD + transcription)
 *                                   │ transcript
 *                                   ▼
 *                           onSend(text) ──▶ sendDashboardMessage
 *                                                   │ streaming response
 *                                                   ▼
 *                               session.update { instructions: finalResponse }
 *                               response.create { modalities: ['audio','text'] }
 *                                                   │ WebRTC audio
 *                                                   ▼
 *                                       Realtime voice plays back
 *
 * @param {object} params
 * @param {string|null} params.conversationId - current conversation ID from URL
 * @param {function} params.onSend - handleSend from Dashboard.jsx
 */
export function useVoiceDashboard({ conversationId, onSend }) {
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [currentSentence, setCurrentSentence] = useState('');
  const [error, setError] = useState(null);

  const onSendRef = useRef(onSend);
  onSendRef.current = onSend;

  // TTS injection tracking — only speak each final response once
  const lastSpokenContentRef = useRef('');
  const spokenForConvRef = useRef(null);

  // WebRTC refs
  const pcRef = useRef(null);
  const dcRef = useRef(null);
  const micStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);

  // Watch the latest assistant message content for the active conversation
  const lastAssistantContent = useSelector((state) => {
    if (!conversationId) return '';
    const msgs = state.dashboardChat?.conversations?.[conversationId]?.messages;
    if (!msgs) return '';
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === 'assistant') return msgs[i].content ?? '';
    }
    return '';
  });

  const conversationStatus = useSelector(
    (state) => state.dashboardChat?.conversations?.[conversationId]?.status ?? 'idle'
  );

  // When the personal assistant finishes its full response, inject the text into
  // the Realtime session so Realtime's own voice speaks it back.
  useEffect(() => {
    if (!isVoiceActive || !conversationId) return;
    if (conversationStatus !== 'succeeded') return;
    if (!lastAssistantContent || !lastAssistantContent.trim()) return;

    // New conversation — reset spoken tracker
    if (spokenForConvRef.current !== conversationId) {
      spokenForConvRef.current = conversationId;
      lastSpokenContentRef.current = '';
    }

    // Only inject if this is new content
    if (lastSpokenContentRef.current === lastAssistantContent) return;
    lastSpokenContentRef.current = lastAssistantContent;

    const dc = dcRef.current;
    if (!dc || dc.readyState !== 'open') return;

    dc.send(
      JSON.stringify({
        type: 'session.update',
        session: {
          instructions: `Read the following response aloud, word for word, with no additions or changes:\n\n${lastAssistantContent}`,
          voice: REALTIME_VOICE,
          modalities: ['audio', 'text'],
        },
      })
    );
    dc.send(
      JSON.stringify({
        type: 'response.create',
        response: { modalities: ['audio', 'text'] },
      })
    );
  }, [conversationStatus, lastAssistantContent, isVoiceActive, conversationId]);

  const teardown = useCallback(() => {
    try {
      // Close data channel first
      if (dcRef.current) {
        try {
          dcRef.current.close();
        } catch (e) {
          /* ignore */
        }
        dcRef.current = null;
      }

      // If we have a peer connection, remove senders and close it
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

      // Stop any MediaStream tracks we created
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

      // Release remote audio element
      if (remoteAudioRef.current) {
        try {
          remoteAudioRef.current.srcObject = null;
        } catch (e) {
          /* ignore */
        }
        remoteAudioRef.current = null;
      }
    } catch (err) {
      // Defensive logging — don't throw from teardown
      // eslint-disable-next-line no-console
      console.warn('[VoiceDashboard] teardown error', err);
    }
  }, []);

  const handleDataChannelMessage = useCallback((event) => {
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
      // Reset so the new response can be spoken
      lastSpokenContentRef.current = '';
      spokenForConvRef.current = null;
      setIsSpeaking(false);
      setCurrentSentence('');
    }

    if (msg.type === 'response.created') {
      setIsSpeaking(true);
    }

    if (msg.type === 'response.text.delta' && msg.delta) {
      setCurrentSentence((prev) => prev + msg.delta);
    }

    if (msg.type === 'response.done' || msg.type === 'response.cancelled') {
      setIsSpeaking(false);
      setCurrentSentence('');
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
      console.log('[VoiceDashboard] transcript:', text);
      setTranscript(text);
      setInterimTranscript('');
      // Reset trackers — new response incoming for this new question
      lastSpokenContentRef.current = '';
      spokenForConvRef.current = null;
      onSendRef.current(text);
    }

    if (msg.type === 'error') {
      console.warn('[VoiceDashboard] error:', msg.error);
    }
  }, []);

  const activate = useCallback(async () => {
    setError(null);
    try {
      // Check Permissions API first to avoid triggering a denied prompt
      try {
        if (navigator.permissions && typeof navigator.permissions.query === 'function') {
          // Some browsers use 'microphone' but older ones may not support it.
          const perm = await navigator.permissions.query({ name: 'microphone' });
          if (perm.state === 'denied') {
            throw new Error('Microphone access is denied in browser settings');
          }
        }
      } catch (permErr) {
        // If Permissions API not supported or query failed, continue to getUserMedia
        // but still allow getUserMedia to raise a proper NotAllowedError.
      }
      const sessionResp = await fetch(`${getBackendBaseUrl()}${API_ENDPOINTS.VOICE.SESSION}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      });
      if (!sessionResp.ok) throw new Error(`Session endpoint returned ${sessionResp.status}`);
      const sessionData = await sessionResp.json();
      const ephemeralToken = sessionData?.client_secret?.value;
      if (!ephemeralToken) throw new Error('No client_secret in session response');

      const pc = new window.RTCPeerConnection();
      pcRef.current = pc;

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
        // Surfacing a clearer error message for permission-denied cases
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

      // Remote audio — Realtime's voice output plays here (NOT muted)
      const audioEl = new window.Audio();
      audioEl.autoplay = true;
      remoteAudioRef.current = audioEl;
      pc.ontrack = (e) => {
        audioEl.srcObject = e.streams[0];
      };

      const dc = pc.createDataChannel('oai-events');
      dcRef.current = dc;
      dc.onmessage = handleDataChannelMessage;
      dc.onopen = () => {
        console.log('[VoiceDashboard] channel open');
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
      dc.onclose = () => setIsListening(false);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const sdpResp = await fetch(`https://api.openai.com/v1/realtime?model=${REALTIME_MODEL}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ephemeralToken}`,
          'Content-Type': 'application/sdp',
        },
        body: offer.sdp,
      });
      if (!sdpResp.ok) throw new Error(`SDP exchange returned ${sdpResp.status}`);
      const answerSdp = await sdpResp.text();
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });

      setIsVoiceActive(true);
      console.log('[VoiceDashboard] WebRTC connected');
    } catch (err) {
      console.error('[VoiceDashboard] activate failed:', err);
      setError(err.message || 'Failed to start voice session');
      teardown();
    }
  }, [handleDataChannelMessage, teardown]);

  const deactivate = useCallback(() => {
    teardown();
    lastSpokenContentRef.current = '';
    spokenForConvRef.current = null;
    setIsVoiceActive(false);
    setIsListening(false);
    setIsSpeaking(false);
    setTranscript('');
    setInterimTranscript('');
    setCurrentSentence('');
  }, [teardown]);

  useEffect(() => {
    return () => {
      teardown();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    isVoiceActive,
    activateVoice: activate,
    deactivateVoice: deactivate,
    isListening,
    isSpeaking,
    transcript,
    interimTranscript,
    currentSentence,
    error,
  };
}
