import { useState, useCallback, useRef } from 'react';
import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

// Minimum characters to bother speaking as a sentence chunk
const MIN_SENTENCE_LENGTH = 8;
// Split on sentence-ending punctuation followed by whitespace (capturing group keeps delimiter)
const SENTENCE_END_RE = /([.!?。！？])\s+/;

/**
 * useVoiceSynthesis — text-to-speech hook using OpenAI gpt-4o-mini-tts via the
 * backend /api/v1/voice/synthesize endpoint, decoded and played through Web AudioContext.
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
  const audioCtxRef = useRef(null);

  const getAudioContext = useCallback(() => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
    }
    return audioCtxRef.current;
  }, []);

  // Fetch MP3 from backend and play via AudioContext
  const playSentence = useCallback(
    async (sentence) => {
      try {
        const response = await apiClient.post(
          API_ENDPOINTS.VOICE.SYNTHESIZE,
          { text: sentence, voice: 'alloy' },
          { responseType: 'arraybuffer' }
        );

        if (stopRequestedRef.current) return;

        const audioCtx = getAudioContext();
        // Resume AudioContext — required to bypass browser autoplay suspension
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }

        // Slice to ensure we own the buffer before decode transfers it
        const audioBuffer = await audioCtx.decodeAudioData(response.data.slice(0));

        if (stopRequestedRef.current) return;

        await new Promise((resolve) => {
          const source = audioCtx.createBufferSource();
          source.buffer = audioBuffer;
          source.connect(audioCtx.destination);
          source.onended = resolve;
          source.start(0);
        });
      } catch (err) {
        // Log but don't crash — queue continues to next sentence
        console.warn('[useVoiceSynthesis] playSentence failed:', err);
      }
    },
    [getAudioContext]
  );

  // Drain the sentence queue sequentially via backend TTS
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
    // Close AudioContext to immediately silence any playing audio
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setIsSpeaking(false);
    setCurrentSentence('');
  }, []);

  return { speak, flushPending, stop, isSpeaking, currentSentence };
}
