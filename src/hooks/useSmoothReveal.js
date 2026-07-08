import { useEffect, useMemo, useRef, useState } from 'react';

const getRevealSpeed = (remainingChars) => {
  if (remainingChars > 1600) return 128;
  if (remainingChars > 800) return 104;
  if (remainingChars > 300) return 76;
  if (remainingChars > 120) return 56;
  return 36;
};

/**
 * A custom hook that creates a smooth typing effect from a streaming text source.
 * It decouples bursty incoming text chunks from the rendered text using a time-based cadence.
 *
 * @param {string} text - The raw, potentially bursty text stream.
 * @param {boolean} isStreaming - Whether the stream is currently active.
 * @param {object} options - Reveal behavior controls.
 * @param {number} options.initialDelayMs - Small pause before revealing a new streaming chunk.
 * @returns {string} The smoothly interpolated text to display.
 */
export function useSmoothReveal(text, isStreaming = false, options = {}) {
  const initialDelayMs = Math.max(Number(options?.initialDelayMs) || 0, 0);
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
  const revealStartedAtRef = useRef(0);

  useEffect(() => {
    const cancelFrame = () => {
      if (frameRef.current && typeof globalThis.window !== 'undefined') {
        globalThis.window.cancelAnimationFrame(frameRef.current);
      }
      frameRef.current = null;
    };

    if (!isStreaming) {
      cancelFrame();
      displayedRef.current = normalizedText;
      lastFrameAtRef.current = 0;
      charBudgetRef.current = 0;
      revealStartedAtRef.current = 0;
      return;
    }

    if (displayedRef.current === normalizedText) {
      lastFrameAtRef.current = 0;
      charBudgetRef.current = 0;
      revealStartedAtRef.current = 0;
      return;
    }

    const updateText = (timestamp = 0) => {
      const current = displayedRef.current;

      if (current === normalizedText) {
        frameRef.current = null;
        lastFrameAtRef.current = 0;
        charBudgetRef.current = 0;
        revealStartedAtRef.current = 0;
        return;
      }

      if (!normalizedText.startsWith(current)) {
        displayedRef.current = normalizedText;
        setDisplayedText(normalizedText);
        frameRef.current = null;
        lastFrameAtRef.current = 0;
        charBudgetRef.current = 0;
        revealStartedAtRef.current = 0;
        return;
      }

      if (!revealStartedAtRef.current) {
        revealStartedAtRef.current = timestamp || 1;
      }

      if (
        initialDelayMs > 0 &&
        timestamp - revealStartedAtRef.current < initialDelayMs &&
        typeof globalThis.window !== 'undefined' &&
        typeof globalThis.window.requestAnimationFrame === 'function'
      ) {
        frameRef.current = globalThis.window.requestAnimationFrame(updateText);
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
        if (
          typeof globalThis.window === 'undefined' ||
          typeof globalThis.window.requestAnimationFrame !== 'function'
        ) {
          displayedRef.current = normalizedText;
          setDisplayedText(normalizedText);
          frameRef.current = null;
          return;
        }

        frameRef.current = globalThis.window.requestAnimationFrame(updateText);
        return;
      }

      const charsToAdd = Math.min(diffLength, Math.floor(charBudgetRef.current));
      charBudgetRef.current = Math.max(charBudgetRef.current - charsToAdd, 0);

      displayedRef.current = normalizedText.slice(0, current.length + charsToAdd);
      setDisplayedText(displayedRef.current);

      if (
        typeof globalThis.window === 'undefined' ||
        typeof globalThis.window.requestAnimationFrame !== 'function'
      ) {
        displayedRef.current = normalizedText;
        setDisplayedText(normalizedText);
        frameRef.current = null;
        return;
      }

      frameRef.current = globalThis.window.requestAnimationFrame(updateText);
    };

    if (
      typeof globalThis.window === 'undefined' ||
      typeof globalThis.window.requestAnimationFrame !== 'function'
    ) {
      displayedRef.current = normalizedText;
      return;
    }

    frameRef.current = globalThis.window.requestAnimationFrame(updateText);
    return cancelFrame;
  }, [initialDelayMs, isStreaming, normalizedText]);

  return isStreaming ? displayedText : normalizedText;
}
