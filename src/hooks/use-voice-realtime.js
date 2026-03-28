import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import {
  sendAgentMessage,
  setVoiceSummary,
  stopMessage,
} from '@/redux/slices/chatSlice';
import { API_ENDPOINTS } from '@/constants';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import store from '@/redux/store';
import { useVoiceSynthesis } from './use-voice-synthesis';

const REALTIME_MODEL = 'gpt-4o-realtime-preview-2024-12-17';

const getAuthHeaders = () => {
  const token = store?.getState()?.auth?.token;
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/**
 * useVoiceRealtime — voice input via OpenAI Realtime API over WebRTC.
 *
 * Replaces the custom RMS VAD + Whisper pipeline. WebRTC provides OS-level
 * acoustic echo cancellation (AEC), eliminating TTS echo from mic input.
 * OpenAI's server-side VAD handles turn detection without any threshold tuning.
 *
 * Architecture (transcription-only mode):
 *   Browser mic ──WebRTC──▶ OpenAI Realtime (VAD + transcription)
 *                                   │ transcript
 *                                   ▼
 *                           dispatch(sendAgentMessage) ──▶ existing agent
 *                                                                │ voice_summary
 *                                                                ▼
 *                                                       use-voice-synthesis (TTS)
 *
 * Returns the same public API as useVoiceConversation so AgentChatSidebar
 * needs only a single import line change.
 *
 *  { isActive, activate, deactivate, isListening, isSpeaking,
 *    transcript, interimTranscript, currentSentence, error }
 */
export function useVoiceRealtime(agentId, agent) {
  const dispatch = useDispatch();
  const synthesis = useVoiceSynthesis();

  const [isActive, setIsActive] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState(null);

  // Stable refs
  const synthesisRef = useRef(synthesis);
  synthesisRef.current = synthesis;
  const agentRef = useRef(agent);
  agentRef.current = agent;
  const activeThunkRef = useRef(null);
  const statusRef = useRef('idle');
  const lastSpokenSummaryRef = useRef(null);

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

  // Speak voice summary when backend emits voice_summary event
  useEffect(() => {
    if (!isActive || !voiceSummary) return;
    if (lastSpokenSummaryRef.current === voiceSummary) return;
    lastSpokenSummaryRef.current = voiceSummary;
    synthesisRef.current.speak(voiceSummary);
    synthesisRef.current.flushPending();
  }, [voiceSummary, isActive]);

  const teardown = useCallback(() => {
    dcRef.current?.close();
    dcRef.current = null;

    pcRef.current?.close();
    pcRef.current = null;

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }

    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
      remoteAudioRef.current = null;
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
        // Barge-in: stop TTS and cancel any in-flight agent stream
        synthesisRef.current.stop();
        if (statusRef.current === 'loading') {
          activeThunkRef.current?.abort();
          dispatch(stopMessage({ agentId }));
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
      // 1. Get ephemeral session token from backend
      const sessionResp = await fetch(
        `${getBackendBaseUrl()}${API_ENDPOINTS.VOICE.SESSION}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeaders(),
          },
        }
      );
      if (!sessionResp.ok) {
        throw new Error(`Session endpoint returned ${sessionResp.status}`);
      }
      const sessionData = await sessionResp.json();
      const ephemeralToken = sessionData?.client_secret?.value;
      if (!ephemeralToken) {
        throw new Error('No client_secret in session response');
      }

      // 2. Create WebRTC peer connection
      const pc = new RTCPeerConnection();
      pcRef.current = pc;

      // 3. Capture mic — WebRTC uses OS-level AEC to cancel TTS speaker output
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 24000,
        },
      });
      micStreamRef.current = micStream;
      micStream.getTracks().forEach((track) => pc.addTrack(track, micStream));

      // 4. Remote audio element — receives OpenAI's audio track (needed for
      //    WebRTC negotiation even though we use our own TTS pipeline)
      const audioEl = new Audio();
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
        setIsListening(true);
      };
      dc.onclose = () => {
        console.log('[Realtime] data channel closed');
        setIsListening(false);
      };

      // 6. SDP offer
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      // 7. Send offer SDP to OpenAI Realtime API
      const sdpResp = await fetch(
        `https://api.openai.com/v1/realtime?model=${REALTIME_MODEL}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${ephemeralToken}`,
            'Content-Type': 'application/sdp',
          },
          body: offer.sdp,
        }
      );
      if (!sdpResp.ok) {
        throw new Error(`Realtime SDP exchange returned ${sdpResp.status}`);
      }
      const answerSdp = await sdpResp.text();

      // 8. Complete WebRTC negotiation
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });

      setIsActive(true);
      console.log('[Realtime] WebRTC peer connection established');
    } catch (err) {
      console.error('[Realtime] activate failed:', err);
      setError(err.message || 'Failed to start voice session');
      teardown();
    }
  }, [handleDataChannelMessage, teardown]);

  const deactivate = useCallback(() => {
    teardown();
    synthesisRef.current.stop();
    activeThunkRef.current?.abort();
    activeThunkRef.current = null;
    lastSpokenSummaryRef.current = null;
    setIsActive(false);
    setIsListening(false);
    setTranscript('');
    setInterimTranscript('');
    dispatch(setVoiceSummary({ agentId, summary: null }));
  }, [teardown, dispatch, agentId]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      teardown();
      synthesisRef.current.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    isActive,
    activate,
    deactivate,
    isListening,
    isSpeaking: synthesis.isSpeaking,
    transcript,
    interimTranscript,
    currentSentence: synthesis.currentSentence,
    error,
  };
}
