import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useSmoothReveal } from '../useSmoothReveal';

describe('useSmoothReveal', () => {
  let rafCallbacks;
  let originalRequestAnimationFrame;
  let originalCancelAnimationFrame;

  beforeEach(() => {
    rafCallbacks = [];
    originalRequestAnimationFrame = window.requestAnimationFrame;
    originalCancelAnimationFrame = window.cancelAnimationFrame;
    window.requestAnimationFrame = vi.fn((callback) => {
      rafCallbacks.push(callback);
      return rafCallbacks.length;
    });
    window.cancelAnimationFrame = vi.fn();
  });

  afterEach(() => {
    window.requestAnimationFrame = originalRequestAnimationFrame;
    window.cancelAnimationFrame = originalCancelAnimationFrame;
  });

  const runNextFrame = (timestamp) => {
    const callback = rafCallbacks.shift();
    if (callback) {
      act(() => {
        callback(timestamp);
      });
    }
  };

  it('reveals streaming text gradually instead of dumping the full chunk', () => {
    const { result, rerender } = renderHook(
      ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
      {
        initialProps: { text: 'Hello', isStreaming: false },
      }
    );

    expect(result.current).toBe('Hello');

    rerender({
      text: `Hello ${'streaming '.repeat(40)}`,
      isStreaming: true,
    });

    runNextFrame(16);

    expect(result.current.length).toBeGreaterThan('Hello'.length);
    expect(result.current.length).toBeLessThan(`Hello ${'streaming '.repeat(40)}`.length);
  });

  it('renders completed text immediately when streaming stops', () => {
    const fullText = `Hello ${'streaming '.repeat(20)}`;
    const { result, rerender } = renderHook(
      ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
      {
        initialProps: { text: 'Hello', isStreaming: true },
      }
    );

    rerender({ text: fullText, isStreaming: false });

    expect(result.current).toBe(fullText);
  });

  it('honors an initial delay before revealing streaming text', () => {
    const { result, rerender } = renderHook(
      ({ text, isStreaming }) => useSmoothReveal(text, isStreaming, { initialDelayMs: 100 }),
      {
        initialProps: { text: 'Hello', isStreaming: false },
      }
    );

    rerender({
      text: `Hello ${'delayed '.repeat(20)}`,
      isStreaming: true,
    });

    runNextFrame(16);
    runNextFrame(80);

    expect(result.current).toBe('Hello');

    runNextFrame(132);
    runNextFrame(164);

    expect(result.current.length).toBeGreaterThan('Hello'.length);
  });

  it('renders replaced text immediately when the new text is not a continuation', () => {
    const { result, rerender } = renderHook(
      ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
      {
        initialProps: { text: 'Original response', isStreaming: false },
      }
    );

    rerender({ text: 'Different response', isStreaming: true });
    runNextFrame(16);

    expect(result.current).toBe('Different response');
  });

  it('coerces non-string text to a string', () => {
    const { result, rerender } = renderHook(
      ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
      { initialProps: { text: 12345, isStreaming: false } }
    );
    expect(result.current).toBe('12345');

    rerender({ text: null, isStreaming: false });
    expect(result.current).toBe('');
  });

  it('no-ops when streaming but text already matches displayed', () => {
    const { result } = renderHook(
      ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
      { initialProps: { text: 'Same', isStreaming: true } }
    );
    expect(result.current).toBe('Same');
  });

  describe('without requestAnimationFrame (SSR / unsupported env)', () => {
    let savedRaf;
    let savedCancel;
    beforeEach(() => {
      savedRaf = window.requestAnimationFrame;
      savedCancel = window.cancelAnimationFrame;
      // Remove RAF entirely to exercise the synchronous fallback paths.
      window.requestAnimationFrame = undefined;
    });
    afterEach(() => {
      window.requestAnimationFrame = savedRaf;
      window.cancelAnimationFrame = savedCancel;
    });

    it('does not throw and keeps prior displayed text when RAF is unavailable mid-stream', () => {
      const fullText = `Hello ${'streaming '.repeat(40)}`;
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
        { initialProps: { text: 'Hello', isStreaming: false } }
      );

      expect(() => {
        act(() => {
          rerender({ text: fullText, isStreaming: true });
        });
      }).not.toThrow();

      // Without requestAnimationFrame the reveal cannot advance the rendered state,
      // so it stays at the last committed value rather than jumping to the full text.
      expect(result.current).toBe('Hello');
    });

    it('returns the full text immediately once streaming stops even without RAF', () => {
      const fullText = `Done ${'x'.repeat(50)}`;
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
        { initialProps: { text: 'Done', isStreaming: true } }
      );

      act(() => {
        rerender({ text: fullText, isStreaming: false });
      });

      // isStreaming is false -> hook returns normalizedText directly.
      expect(result.current).toBe(fullText);
    });
  });
});
