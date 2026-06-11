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
});
