import { useCallback, useEffect, useRef, useState } from 'react';

import { API_ENDPOINTS } from '@/constants';
import { authFetch } from '@/lib/apiClient';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import {
  buildLiveVoiceRealtimeSession,
  LIVE_VOICE_REALTIME_MODEL,
  LIVE_VOICE_TTS_VOICE,
  LIVE_VOICE_UI_LOCALE,
} from '@/lib/live-voice-config';

const TTS_ECHO_COOLDOWN_MS = 1500;
const BARGE_IN_COOLDOWN_MS = 220;
const INITIAL_SPEECH_STARTED_GRACE_MS = 900;
const POST_TRANSCRIPT_SPEECH_STARTED_GRACE_MS = 1200;
const SILENT_AUDIO_DATA_URI =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';

const isLikelyIosDevice = () => {
  if (typeof navigator === 'undefined') {
    return false;
  }

  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  return /iPad|iPhone|iPod/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);
};

const canUseStreamingTtsPlayback = (response) => {
  if (typeof window === 'undefined' || isLikelyIosDevice()) {
    return false;
  }

  return Boolean(
    typeof window.MediaSource !== 'undefined' &&
      typeof window.MediaSource.isTypeSupported === 'function' &&
      window.MediaSource.isTypeSupported('audio/mpeg') &&
      response?.body &&
      typeof response.body.getReader === 'function'
  );
};

export const shouldIgnoreLiveVoiceSpeechStarted = ({
  now,
  ignoreSpeechStartedUntil = 0,
  suppressUntil = 0,
  isSpeaking = false,
}) => {
  if (!isSpeaking && now < suppressUntil) {
    return true;
  }

  if (!isSpeaking && now < ignoreSpeechStartedUntil) {
    return true;
  }

  return false;
};

export function useLiveVoice({
  conversationKind = 'agent',
  voiceSummarySource = null,
  responseAcknowledgementKey = null,
  maxPendingUserTurnsBeforeCutoff = 3,
  onUserTranscript,
  onAbortCurrentTurn,
  // Optional overrides for the candidate interview room (no-login flow): a
  // tokenized session/synthesize path and a bare-fetch implementation. Defaults
  // preserve the authenticated operator behaviour exactly.
  sessionEndpointOverride = null,
  synthesizeEndpointOverride = null,
  fetchImpl = null,
}) {
  const sessionEndpoint = sessionEndpointOverride || API_ENDPOINTS.VOICE.SESSION;
  const synthesizeEndpoint = synthesizeEndpointOverride || API_ENDPOINTS.VOICE.SYNTHESIZE;
  const doFetch = fetchImpl || authFetch;
  const [isActive, setIsActive] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [currentSentence, setCurrentSentence] = useState('');
  const [error, setError] = useState(null);
  const [summaryRetryToken, setSummaryRetryToken] = useState(0);

  const onUserTranscriptRef = useRef(onUserTranscript);
  const onAbortCurrentTurnRef = useRef(onAbortCurrentTurn);
  useEffect(() => {
    onUserTranscriptRef.current = onUserTranscript;
  }, [onUserTranscript]);
  useEffect(() => {
    onAbortCurrentTurnRef.current = onAbortCurrentTurn;
  }, [onAbortCurrentTurn]);

  const pcRef = useRef(null);
  const dcRef = useRef(null);
  const micStreamRef = useRef(null);
  const activeTtsAbortRef = useRef(null);
  const activeAudioRef = useRef(null);
  const activeAudioUrlRef = useRef(null);
  const playbackAudioRef = useRef(null);
  const lastPlayedSummaryRef = useRef(null);
  const summaryRetryStateRef = useRef({ summary: null, attempts: 0 });
  const isSpeakingRef = useRef(false);
  const suppressUntilRef = useRef(0);
  const ignoreSpeechStartedUntilRef = useRef(0);
  const pendingUserTurnsRef = useRef(0);
  const deactivateRef = useRef(null);

  const setMicInputEnabled = useCallback((enabled) => {
    const stream = micStreamRef.current;
    if (!stream) {
      return;
    }

    try {
      stream.getAudioTracks().forEach((track) => {
        track.enabled = enabled;
      });
    } catch {
      /* ignore */
    }
  }, []);

  const ensurePlaybackAudio = useCallback(() => {
    if (typeof window === 'undefined' || typeof window.Audio === 'undefined') {
      return null;
    }

    let audio = playbackAudioRef.current;
    if (!audio) {
      audio = new window.Audio();
      audio.preload = 'auto';
      audio.playsInline = true;
      audio.setAttribute('playsinline', '');
      audio.setAttribute('webkit-playsinline', '');
      playbackAudioRef.current = audio;
    }

    return audio;
  }, []);

  const unlockPlaybackAudio = useCallback(async () => {
    const audio = ensurePlaybackAudio();
    if (!audio) {
      return;
    }

    try {
      audio.muted = true;
      audio.src = SILENT_AUDIO_DATA_URI;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        await playPromise;
      }
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // Best effort only. Playback may still work on browsers that don't need unlocking.
    } finally {
      audio.muted = false;
      audio.onended = null;
      audio.onerror = null;
      if (audio.src === SILENT_AUDIO_DATA_URI) {
        audio.removeAttribute('src');
        try {
          audio.load();
        } catch {
          /* ignore */
        }
      }
    }
  }, [ensurePlaybackAudio]);

  useEffect(() => {
    pendingUserTurnsRef.current = 0;
  }, [responseAcknowledgementKey]);

  const setSpeakingState = useCallback((speaking, { cooldownMs = 0 } = {}) => {
    isSpeakingRef.current = speaking;

    if (speaking) {
      suppressUntilRef.current = 0;
    } else if (cooldownMs > 0) {
      suppressUntilRef.current = Date.now() + cooldownMs;
    }

    setIsSpeaking(speaking);
  }, []);

  const stopPlayback = useCallback(
    (options = {}) => {
      const { cooldownMs = TTS_ECHO_COOLDOWN_MS } = options;

      activeTtsAbortRef.current?.abort();
      activeTtsAbortRef.current = null;

      if (activeAudioRef.current) {
        try {
          activeAudioRef.current.onended = null;
          activeAudioRef.current.onerror = null;
          activeAudioRef.current.pause();
        } catch {
          /* ignore */
        }
        activeAudioRef.current = null;
      }

      if (activeAudioUrlRef.current) {
        URL.revokeObjectURL(activeAudioUrlRef.current);
        activeAudioUrlRef.current = null;
      }

      setSpeakingState(false, { cooldownMs });
      setCurrentSentence('');
    },
    [setSpeakingState]
  );

  const teardown = useCallback(() => {
    stopPlayback();

    // Stop mic tracks first — severs hardware capture before closing the PC.
    // The WebRTC sender holds its own reference to the hardware; stopping the
    // MediaStreamTrack on micStreamRef alone is not enough once the track has
    // been handed to the RTCPeerConnection via addTrack(). We must stop it here
    // AND close the PC to fully release the OS mic indicator.
    if (micStreamRef.current) {
      try {
        micStreamRef.current.getTracks().forEach((track) => track.stop());
      } catch {
        /* ignore */
      }
      micStreamRef.current = null;
    }

    if (dcRef.current) {
      try {
        dcRef.current.close();
      } catch {
        /* ignore */
      }
      dcRef.current = null;
    }

    const pc = pcRef.current;
    pcRef.current = null;
    if (pc) {
      try {
        const senders = pc.getSenders?.() || [];
        senders.forEach((sender) => {
          try {
            pc.removeTrack(sender);
          } catch {
            /* ignore */
          }
        });
      } catch {
        /* ignore */
      }

      try {
        pc.close();
      } catch {
        /* ignore */
      }
    }
  }, [stopPlayback]);

  useEffect(() => {
    if (!isActive || !voiceSummarySource) {
      return undefined;
    }

    if (lastPlayedSummaryRef.current === voiceSummarySource) {
      return undefined;
    }

    let cancelled = false;
    const controller = new window.AbortController();

    const playVoiceSummary = async () => {
      stopPlayback();
      // Mute the outgoing mic while assistant audio plays so the realtime
      // session does not hear its own TTS and immediately cut itself off.
      setMicInputEnabled(false);
      activeTtsAbortRef.current = controller;
      setSpeakingState(true);
      setCurrentSentence(voiceSummarySource);

      try {
        const response = await doFetch(`${getBackendBaseUrl()}${synthesizeEndpoint}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            text: voiceSummarySource,
            voice: LIVE_VOICE_TTS_VOICE,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`TTS returned ${response.status}`);
        }

        const playBufferedAudio = async (blob) => {
          if (cancelled || controller.signal.aborted) {
            return;
          }

          const url = URL.createObjectURL(blob);
          const audio = ensurePlaybackAudio();
          if (!audio) {
            URL.revokeObjectURL(url);
            throw new Error('Audio playback is not supported in this browser');
          }

          activeAudioRef.current = audio;
          activeAudioUrlRef.current = url;
          audio.src = url;

          await new Promise((resolve, reject) => {
            audio.onended = resolve;
            audio.onerror = () => reject(new Error('Audio playback error'));
            const playPromise = audio.play();
            if (playPromise && typeof playPromise.then === 'function') {
              playPromise.catch(reject);
            }
          });
        };

        let didStartStreamingPlayback = false;
        const canStreamMse = canUseStreamingTtsPlayback(response);
        const streamingResponse = canStreamMse ? response.clone() : null;

        if (streamingResponse) {
          // Stream MP3 chunks into MediaSource so playback can start as soon as
          // the first bytes arrive, instead of waiting for full-file download.
          try {
            await new Promise((resolve, reject) => {
              const audio = ensurePlaybackAudio();
              if (!audio) {
                reject(new Error('Audio playback is not supported in this browser'));
                return;
              }

              const mediaSource = new window.MediaSource();
              const audioUrl = URL.createObjectURL(mediaSource);
              let reader = null;
              let settled = false;
              let sourceBuffer = null;
              let playbackStarted = false;

              activeAudioRef.current = audio;
              activeAudioUrlRef.current = audioUrl;
              audio.src = audioUrl;

              const cleanup = () => {
                audio.onended = null;
                audio.onerror = null;
              };

              const finish = () => {
                if (settled) return;
                settled = true;
                cleanup();
                resolve();
              };

              const fail = (err) => {
                if (settled) return;
                settled = true;
                cleanup();
                reject(err);
              };

              const endStream = () => {
                try {
                  if (mediaSource.readyState === 'open') {
                    mediaSource.endOfStream();
                  }
                } catch {
                  /* ignore */
                }
              };

              const pump = async () => {
                if (!reader || settled) return;

                if (cancelled || controller.signal.aborted) {
                  try {
                    await reader.cancel();
                  } catch {
                    /* ignore */
                  }
                  endStream();
                  finish();
                  return;
                }

                let packet;
                try {
                  packet = await reader.read();
                } catch (err) {
                  fail(err);
                  return;
                }

                const { done, value } = packet;
                if (done) {
                  if (sourceBuffer?.updating) {
                    sourceBuffer.addEventListener(
                      'updateend',
                      () => {
                        endStream();
                      },
                      { once: true }
                    );
                  } else {
                    endStream();
                  }
                  return;
                }

                const appendChunk = () => {
                  if (settled || !sourceBuffer) return;
                  try {
                    sourceBuffer.appendBuffer(value);
                  } catch (err) {
                    fail(err);
                    return;
                  }

                  sourceBuffer.addEventListener(
                    'updateend',
                    () => {
                      if (!playbackStarted) {
                        playbackStarted = true;
                        const playPromise = audio.play();
                        if (playPromise && typeof playPromise.then === 'function') {
                          playPromise.catch((err) => fail(err));
                        }
                      }
                      pump();
                    },
                    { once: true }
                  );
                };

                if (sourceBuffer?.updating) {
                  sourceBuffer.addEventListener('updateend', appendChunk, { once: true });
                } else {
                  appendChunk();
                }
              };

              mediaSource.addEventListener(
                'sourceopen',
                () => {
                  try {
                    sourceBuffer = mediaSource.addSourceBuffer('audio/mpeg');
                  } catch {
                    fail(new Error('MSE: cannot add audio/mpeg source buffer'));
                    return;
                  }

                  reader = streamingResponse.body.getReader();
                  pump();
                },
                { once: true }
              );

              controller.signal.addEventListener(
                'abort',
                () => {
                  if (settled) return;
                  try {
                    reader?.cancel();
                  } catch {
                    /* ignore */
                  }
                  endStream();
                  finish();
                },
                { once: true }
              );

              audio.onended = () => {
                finish();
              };
              audio.onerror = () => {
                fail(new Error('Audio playback error'));
              };
            });
            didStartStreamingPlayback = true;
          } catch (streamErr) {
            console.warn(
              '[LiveVoice] Streaming TTS playback failed, falling back to buffered audio:',
              streamErr
            );
          }
        }

        if (!didStartStreamingPlayback) {
          const blob = await response.blob();
          await playBufferedAudio(blob);
        }

        if (cancelled || controller.signal.aborted) {
          return;
        }

        lastPlayedSummaryRef.current = voiceSummarySource;
        summaryRetryStateRef.current = { summary: null, attempts: 0 };
      } catch (err) {
        if (err?.name !== 'AbortError') {
          console.warn('[LiveVoice] TTS playback failed:', err);
          const previous = summaryRetryStateRef.current;
          const attempts = previous.summary === voiceSummarySource ? previous.attempts + 1 : 1;
          summaryRetryStateRef.current = { summary: voiceSummarySource, attempts };
          if (attempts < 2) {
            setSummaryRetryToken((value) => value + 1);
          }
        }
      } finally {
        if (activeTtsAbortRef.current === controller) {
          activeTtsAbortRef.current = null;
        }
        setMicInputEnabled(true);
        if (!cancelled && !controller.signal.aborted) {
          setSpeakingState(false, { cooldownMs: TTS_ECHO_COOLDOWN_MS });
          setCurrentSentence('');
        }
      }
    };

    playVoiceSummary();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    conversationKind,
    doFetch,
    ensurePlaybackAudio,
    isActive,
    setMicInputEnabled,
    setSpeakingState,
    stopPlayback,
    summaryRetryToken,
    synthesizeEndpoint,
    voiceSummarySource,
  ]);

  const handleDataChannelMessage = useCallback(
    (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }

      if (message.type === 'input_audio_buffer.speech_started') {
        const now = Date.now();
        if (
          shouldIgnoreLiveVoiceSpeechStarted({
            now,
            ignoreSpeechStartedUntil: ignoreSpeechStartedUntilRef.current,
            suppressUntil: suppressUntilRef.current,
            isSpeaking: isSpeakingRef.current,
          })
        ) {
          return;
        }

        // Pre-warm the TTS connection so the TCP+TLS handshake is already done
        // by the time voice_summary arrives. Fire-and-forget: abort immediately
        // after the connection is established — we only want the socket warm.
        const warmController = new window.AbortController();
        void doFetch(`${getBackendBaseUrl()}${synthesizeEndpoint}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: ' ', voice: LIVE_VOICE_TTS_VOICE }),
          signal: warmController.signal,
        }).catch(() => {});
        warmController.abort();

        // Real barge-in support: allow user speech to interrupt active playback immediately.
        // Use a short cooldown so the very next user transcript is accepted quickly.
        stopPlayback({ cooldownMs: BARGE_IN_COOLDOWN_MS });
        setInterimTranscript('●●●');
        onAbortCurrentTurnRef.current?.();
        return;
      }

      if (message.type === 'conversation.item.input_audio_transcription.completed') {
        const text = message.transcript?.trim();
        if (!text) {
          return;
        }

        if (isSpeakingRef.current || Date.now() < suppressUntilRef.current) {
          return;
        }

        setTranscript(text);
        setInterimTranscript('');
        ignoreSpeechStartedUntilRef.current = Date.now() + POST_TRANSCRIPT_SPEECH_STARTED_GRACE_MS;
        onUserTranscriptRef.current?.(text);

        pendingUserTurnsRef.current += 1;
        if (pendingUserTurnsRef.current >= maxPendingUserTurnsBeforeCutoff) {
          pendingUserTurnsRef.current = 0;
          deactivateRef.current?.();
          setError(
            `Voice input stopped after ${maxPendingUserTurnsBeforeCutoff} messages while waiting for the assistant response.`
          );
        }
        return;
      }

      if (message.type === 'error') {
        console.warn('[LiveVoice] Realtime error event:', message.error);
      }
    },
    [doFetch, maxPendingUserTurnsBeforeCutoff, stopPlayback, synthesizeEndpoint]
  );

  const activate = useCallback(async () => {
    setError(null);

    try {
      await unlockPlaybackAudio();

      if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        try {
          const permission = await navigator.permissions.query({ name: 'microphone' });
          if (permission.state === 'denied') {
            throw new Error('Microphone access is denied in browser settings');
          }
        } catch (permissionError) {
          if (permissionError?.message === 'Microphone access is denied in browser settings') {
            throw permissionError;
          }
        }
      }

      const sessionResponse = await doFetch(`${getBackendBaseUrl()}${sessionEndpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-User-Language': LIVE_VOICE_UI_LOCALE,
        },
      });
      if (!sessionResponse.ok) {
        throw new Error(`Session endpoint returned ${sessionResponse.status}`);
      }

      const sessionData = await sessionResponse.json();
      const ephemeralToken = sessionData?.client_secret?.value;
      if (!ephemeralToken) {
        throw new Error('No client_secret in session response');
      }

      const pc = new window.RTCPeerConnection();
      pcRef.current = pc;

      let micStream;
      try {
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: false,
            sampleRate: 24000,
            channelCount: 1,
            latency: 0,
          },
        });
      } catch (err) {
        if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) {
          throw new Error(
            'Microphone permission denied. Please allow microphone access in your browser settings.'
          );
        }
        throw err;
      }

      micStreamRef.current = micStream;
      micStream.getTracks().forEach((track) => pc.addTrack(track, micStream));

      const dc = pc.createDataChannel('oai-events');
      dcRef.current = dc;
      dc.onmessage = handleDataChannelMessage;
      dc.onopen = () => {
        ignoreSpeechStartedUntilRef.current = Date.now() + INITIAL_SPEECH_STARTED_GRACE_MS;
        dc.send(
          JSON.stringify({
            type: 'session.update',
            session: buildLiveVoiceRealtimeSession({ conversationKind }),
          })
        );
        setIsListening(true);
      };
      dc.onclose = () => {
        setIsListening(false);
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const sdpResponse = await fetch(
        `https://api.openai.com/v1/realtime?model=${LIVE_VOICE_REALTIME_MODEL}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${ephemeralToken}`,
            'Content-Type': 'application/sdp',
          },
          body: offer.sdp,
        }
      );

      if (!sdpResponse.ok) {
        throw new Error(`SDP exchange returned ${sdpResponse.status}`);
      }

      const answerSdp = await sdpResponse.text();
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });

      setIsActive(true);
    } catch (err) {
      console.error('[LiveVoice] activate failed:', err);
      setError(err?.message || 'Failed to start voice session');
      teardown();
      setIsActive(false);
      setIsListening(false);
    }
  }, [
    conversationKind,
    doFetch,
    handleDataChannelMessage,
    sessionEndpoint,
    teardown,
    unlockPlaybackAudio,
  ]);

  const deactivate = useCallback(() => {
    teardown();
    setIsActive(false);
    setIsListening(false);
    setIsSpeaking(false);
    setTranscript('');
    setInterimTranscript('');
    setCurrentSentence('');
    lastPlayedSummaryRef.current = null;
    summaryRetryStateRef.current = { summary: null, attempts: 0 };
    ignoreSpeechStartedUntilRef.current = 0;
    pendingUserTurnsRef.current = 0;
  }, [teardown]);

  useEffect(() => {
    deactivateRef.current = deactivate;
  }, [deactivate]);

  useEffect(() => {
    return () => {
      teardown();
      if (playbackAudioRef.current) {
        try {
          playbackAudioRef.current.pause();
          playbackAudioRef.current.removeAttribute('src');
          playbackAudioRef.current.load();
        } catch {
          /* ignore */
        }
        playbackAudioRef.current = null;
      }
    };
  }, [teardown]);

  return {
    isActive,
    activate,
    deactivate,
    isListening: isListening && !isSpeaking,
    isSpeaking,
    transcript,
    interimTranscript,
    currentSentence,
    error,
  };
}
