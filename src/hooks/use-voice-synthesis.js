import { useState, useCallback, useRef } from 'react';
import { API_ENDPOINTS } from '@/constants';
import { authFetch } from '@/lib/apiClient';
import { getBackendBaseUrl } from '@/lib/backendUrl';

// Minimum characters to bother speaking as a sentence chunk
const MIN_SENTENCE_LENGTH = 8;
// Split on sentence-ending punctuation followed by whitespace (capturing group keeps delimiter)
const SENTENCE_END_RE = /([.!?。！？])\s+/;

/**
 * useVoiceSynthesis — text-to-speech hook using OpenAI gpt-4o-mini-tts via the
 * backend /api/v1/voice/synthesize endpoint.
 *
 * Audio streams via MediaSource Extensions (MSE) so playback starts within ~1s
 * of the first response bytes arriving, instead of waiting for the full MP3.
 *
 * Returns:
 *  { speak, flushPending, stop, isSpeaking, currentSentence }
 *
 *  - speak(text)       : buffer text and speak complete sentences as they arrive
 *  - flushPending()    : force-speak any remaining buffered text (call on stream end)
 *  - stop()            : cancel speech and clear queue immediately
 *  - isSpeaking        : true while audio is playing
 *  - currentSentence   : the sentence currently being spoken (for UI display)
 */
export function useVoiceSynthesis() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [currentSentence, setCurrentSentence] = useState('');

  const pendingBufferRef = useRef('');
  const queueRef = useRef([]);
  const isPlayingRef = useRef(false);
  const stopRequestedRef = useRef(false);
  const activeFetchAbortRef = useRef(null);
  const activeAudioRef = useRef(null);

  // Fetch MP3 from backend and play via MediaSource streaming.
  // Audio starts playing as soon as the first chunks arrive (~1s TTFB)
  // instead of waiting for the full file to download (~30s).
  const playSentence = useCallback(async (sentence) => {
    const abortCtrl = new window.AbortController();
    activeFetchAbortRef.current = abortCtrl;

    try {
      const resp = await authFetch(`${getBackendBaseUrl()}${API_ENDPOINTS.VOICE.SYNTHESIZE}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: sentence, voice: 'alloy' }),
        signal: abortCtrl.signal,
      });

      if (!resp.ok || stopRequestedRef.current) return;

      const ms = new window.MediaSource();
      const audio = new window.Audio();
      activeAudioRef.current = audio;
      audio.src = URL.createObjectURL(ms);

      await new Promise((resolve, reject) => {
        ms.addEventListener(
          'sourceopen',
          () => {
            let sb;
            try {
              sb = ms.addSourceBuffer('audio/mpeg');
            } catch {
              reject(new Error('MSE: cannot add audio/mpeg source buffer'));
              return;
            }

            const reader = resp.body.getReader();
            let playbackStarted = false;

            const pump = async () => {
              if (stopRequestedRef.current) {
                reader.cancel();
                try {
                  ms.endOfStream();
                } catch {
                  /* already ended */
                }
                resolve();
                return;
              }

              let done, value;
              try {
                ({ done, value } = await reader.read());
              } catch {
                resolve();
                return;
              }

              if (done) {
                if (sb.updating) {
                  sb.addEventListener(
                    'updateend',
                    () => {
                      try {
                        ms.endOfStream();
                      } catch {
                        /* ignore */
                      }
                    },
                    { once: true }
                  );
                } else {
                  try {
                    ms.endOfStream();
                  } catch {
                    /* ignore */
                  }
                }
                return;
              }

              const doAppend = () => {
                try {
                  sb.appendBuffer(value);
                } catch {
                  resolve();
                  return;
                }
                sb.addEventListener(
                  'updateend',
                  () => {
                    if (!playbackStarted) {
                      playbackStarted = true;
                      audio.play().catch(() => {});
                    }
                    pump();
                  },
                  { once: true }
                );
              };

              if (sb.updating) {
                sb.addEventListener('updateend', doAppend, { once: true });
              } else {
                doAppend();
              }
            };

            pump();
          },
          { once: true }
        );

        audio.onended = () => {
          URL.revokeObjectURL(audio.src);
          resolve();
        };
        audio.onerror = () => {
          URL.revokeObjectURL(audio.src);
          reject(new Error('Audio playback error'));
        };
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        console.warn('[useVoiceSynthesis] playSentence failed:', err);
      }
    } finally {
      activeFetchAbortRef.current = null;
      activeAudioRef.current = null;
    }
  }, []);

  // Drain the sentence queue sequentially
  const drainQueue = useCallback(async () => {
    if (isPlayingRef.current) return;
    isPlayingRef.current = true;

    while (queueRef.current.length > 0 && !stopRequestedRef.current) {
      const sentence = queueRef.current.shift();
      setCurrentSentence(sentence);
      setIsSpeaking(true);
      await playSentence(sentence);
    }

    isPlayingRef.current = false;
    if (!stopRequestedRef.current) {
      setIsSpeaking(false);
      setCurrentSentence('');
    }
  }, [playSentence]);

  const enqueue = useCallback(
    (sentence) => {
      if (!sentence.trim()) return;
      queueRef.current.push(sentence.trim());
      drainQueue();
    },
    [drainQueue]
  );

  const speak = useCallback(
    (text) => {
      if (!text) return;
      stopRequestedRef.current = false;
      pendingBufferRef.current += text;

      // Split on sentence boundaries; capturing group keeps delimiter in array
      // e.g. "Hello world. How are you?" → ["Hello world", ".", " How are you?"]
      const parts = pendingBufferRef.current.split(SENTENCE_END_RE);

      // Each pair [text, delimiter] is a complete sentence
      let i = 0;
      while (i < parts.length - 1) {
        const sentence = (parts[i] + (parts[i + 1] ?? '')).trim();
        i += 2;
        if (sentence.length >= MIN_SENTENCE_LENGTH) {
          enqueue(sentence);
        }
      }
      // Keep the last incomplete tail in the buffer
      pendingBufferRef.current = parts[parts.length - 1] ?? '';
    },
    [enqueue]
  );

  const flushPending = useCallback(() => {
    const remaining = pendingBufferRef.current.trim();
    pendingBufferRef.current = '';
    if (remaining.length > 0) {
      enqueue(remaining);
    }
  }, [enqueue]);

  const stop = useCallback(() => {
    stopRequestedRef.current = true;
    queueRef.current = [];
    pendingBufferRef.current = '';
    isPlayingRef.current = false;

    // Abort any in-flight fetch
    activeFetchAbortRef.current?.abort();
    activeFetchAbortRef.current = null;

    // Stop and release the active audio element
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      URL.revokeObjectURL(activeAudioRef.current.src);
      activeAudioRef.current = null;
    }

    setIsSpeaking(false);
    setCurrentSentence('');
  }, []);

  return { speak, flushPending, stop, isSpeaking, currentSentence };
}
