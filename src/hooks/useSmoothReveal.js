import { useEffect, useMemo, useRef, useState } from 'react';

const getRevealSpeed = (remainingChars) => {
  if (remainingChars > 1600) return 180;
  if (remainingChars > 800) return 140;
  if (remainingChars > 300) return 100;
  if (remainingChars > 120) return 72;
  return 44;
};

/**
 * A custom hook that creates a smooth typing effect from a streaming text source.
 * It decouples bursty incoming text chunks from the rendered text using a time-based cadence.
 *
 * @param {string} text - The raw, potentially bursty text stream.
 * @param {boolean} isStreaming - Whether the stream is currently active.
 * @returns {string} The smoothly interpolated text to display.
 */
export function useSmoothReveal(text, isStreaming = false) {
  const normalizedText = useMemo(() => {
    if (typeof text === 'string') return text;
    if (text == null) return '';
    return String(text);
  }, [text]);

  const [displayedText, setDisplayedText] = useState(normalizedText);
  const displayedRef = useRef(normalizedText);
  const frameRef = useRef(null);
  const lastFrameAtRef = useRef(0);
  const charBudgetRef = useRef(0);

  useEffect(() => {
    const cancelFrame = () => {
      if (frameRef.current && typeof window !== 'undefined') {
        window.cancelAnimationFrame(frameRef.current);
      }
      frameRef.current = null;
    };

    if (!isStreaming) {
      cancelFrame();
      displayedRef.current = normalizedText;
      lastFrameAtRef.current = 0;
      charBudgetRef.current = 0;
      return;
    }

    if (displayedRef.current === normalizedText) {
      lastFrameAtRef.current = 0;
      charBudgetRef.current = 0;
      return;
    }

    const updateText = (timestamp = 0) => {
      const current = displayedRef.current;

      if (current === normalizedText) {
        frameRef.current = null;
        lastFrameAtRef.current = 0;
        charBudgetRef.current = 0;
        return;
      }

      if (!normalizedText.startsWith(current)) {
        displayedRef.current = normalizedText;
        setDisplayedText(normalizedText);
        frameRef.current = null;
        lastFrameAtRef.current = 0;
        charBudgetRef.current = 0;
        return;
      }

      const diffLength = normalizedText.length - current.length;
      const elapsedMs = lastFrameAtRef.current
        ? Math.max(timestamp - lastFrameAtRef.current, 0)
        : 16;
      const charsPerSecond = getRevealSpeed(diffLength);
      charBudgetRef.current += (elapsedMs / 1000) * charsPerSecond;
      lastFrameAtRef.current = timestamp;

      if (charBudgetRef.current < 1) {
        if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
          displayedRef.current = normalizedText;
          setDisplayedText(normalizedText);
          frameRef.current = null;
          return;
        }

        frameRef.current = window.requestAnimationFrame(updateText);
        return;
      }

      const charsToAdd = Math.min(diffLength, Math.floor(charBudgetRef.current));
      charBudgetRef.current = Math.max(charBudgetRef.current - charsToAdd, 0);

      displayedRef.current = normalizedText.slice(0, current.length + charsToAdd);
      setDisplayedText(displayedRef.current);

      if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
        displayedRef.current = normalizedText;
        setDisplayedText(normalizedText);
        frameRef.current = null;
        return;
      }

      frameRef.current = window.requestAnimationFrame(updateText);
    };

    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      displayedRef.current = normalizedText;
      return;
    }

    frameRef.current = window.requestAnimationFrame(updateText);
    return cancelFrame;
  }, [isStreaming, normalizedText]);

  return isStreaming ? displayedText : normalizedText;
}
