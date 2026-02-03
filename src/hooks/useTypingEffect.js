import { useState, useEffect, useRef } from 'react';

/**
 * Custom hook to create a typing animation effect
 * Simulates character-by-character typing like ChatGPT
 *
 * @param {string} fullText - The complete text to display
 * @param {number} speed - Characters per second (default: 50)
 * @param {boolean} isStreaming - Whether the message is still streaming
 * @param {string|number|null} resetKey - Stable key to reset typing state on message change
 * @returns {string} The progressively revealed text
 */
export function useTypingEffect(fullText, speed = 50, isStreaming = false, resetKey = null) {
  const [displayedText, setDisplayedText] = useState('');
  const indexRef = useRef(0);
  const lastFullTextRef = useRef('');
  const lastResetKeyRef = useRef(resetKey);
  const timerRef = useRef(null);

  useEffect(() => {
    if (resetKey !== lastResetKeyRef.current) {
      lastResetKeyRef.current = resetKey;
      indexRef.current = 0;
      lastFullTextRef.current = '';
      setDisplayedText('');
    }
  }, [resetKey]);

  useEffect(() => {
    const text = typeof fullText === 'string' ? fullText : '';

    // If streaming is finished, show full content immediately.
    if (!isStreaming) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      indexRef.current = text.length;
      lastFullTextRef.current = text;
      setDisplayedText(text);
      return;
    }

    // If this is a completely new message or the stream restarted, reset.
    if (text.length < lastFullTextRef.current.length) {
      indexRef.current = 0;
      setDisplayedText('');
      lastFullTextRef.current = text;
    }

    // Update last full text
    lastFullTextRef.current = text;

    // If we've already typed everything, just update immediately
    if (indexRef.current >= text.length) {
      setDisplayedText(text);
      return;
    }

    // Calculate delay between characters (in milliseconds)
    const delay = Math.max(10, 1000 / speed);

    if (timerRef.current) {
      clearInterval(timerRef.current);
    }

    timerRef.current = setInterval(() => {
      setDisplayedText((prev) => {
        const nextIndex = indexRef.current;

        if (nextIndex >= text.length) {
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          return text;
        }

        indexRef.current = nextIndex + 1;
        return text.slice(0, nextIndex + 1);
      });
    }, delay);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [fullText, speed, isStreaming]);

  // If streaming is complete and we're done typing, return full text
  return displayedText;
}
