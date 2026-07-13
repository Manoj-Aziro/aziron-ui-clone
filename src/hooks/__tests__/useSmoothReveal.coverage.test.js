import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useSmoothReveal } from '../useSmoothReveal';

/**
 * Complementary coverage cases for useSmoothReveal.
 * The sibling useSmoothReveal.test.jsx already covers the happy-path gradual
 * reveal, immediate completion when streaming stops, the initial-delay branch,
 * and the non-continuation replacement branch. These cases target the
 * remaining branches: input normalization, the various reveal-speed buckets,
 * the charBudget < 1 re-schedule branch, and the no-requestAnimationFrame
 * fallback branches.
 */
describe('useSmoothReveal (complementary coverage)', () => {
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
    return callback;
  };

  describe('text normalization', () => {
    it('returns empty string when text is null and not streaming', () => {
      const { result } = renderHook(() => useSmoothReveal(null, false));
      expect(result.current).toBe('');
    });

    it('returns empty string when text is undefined', () => {
      const { result } = renderHook(() => useSmoothReveal(undefined, false));
      expect(result.current).toBe('');
    });

    it('coerces a non-string, non-null value to a string', () => {
      const { result } = renderHook(() => useSmoothReveal(12345, false));
      expect(result.current).toBe('12345');
    });

    it('coerces a number while streaming with no diff yet', () => {
      const { result } = renderHook(() => useSmoothReveal(42, true));
      // displayedText is initialized to the normalized text; no diff so the
      // streaming branch returns the already-complete displayed value.
      expect(result.current).toBe('42');
    });
  });

  describe('streaming no-op branches', () => {
    it('does not schedule a frame when streaming starts with text equal to displayed', () => {
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
        { initialProps: { text: 'Same text', isStreaming: false } }
      );

      expect(result.current).toBe('Same text');

      // Flip to streaming but keep identical text: displayedRef === normalizedText
      // so the effect early-returns and never queues a frame.
      rerender({ text: 'Same text', isStreaming: true });

      expect(rafCallbacks).toHaveLength(0);
      expect(result.current).toBe('Same text');
    });

    it('resets internal counters and yields full text when streaming stops', () => {
      const full = `Prefix ${'word '.repeat(30)}`;
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
        { initialProps: { text: 'Prefix', isStreaming: true } }
      );

      rerender({ text: full, isStreaming: true });
      // Advance a few frames with generous wall-clock gaps so the char budget
      // accrues past 1 and characters are actually committed.
      runNextFrame(16);
      runNextFrame(516);
      expect(result.current.length).toBeGreaterThan('Prefix'.length);

      // Stopping streaming hits the !isStreaming branch which cancels the frame.
      rerender({ text: full, isStreaming: false });
      expect(result.current).toBe(full);
      expect(window.cancelAnimationFrame).toHaveBeenCalled();
    });
  });

  describe('reveal speed buckets', () => {
    const drainToCompletion = (rerenderText, isStreaming) => {
      let ts = 16;
      let guard = 0;
      // Each frame advances ~32ms of wall clock to accrue budget.
      while (rafCallbacks.length > 0 && guard < 5000) {
        runNextFrame(ts);
        ts += 32;
        guard += 1;
      }
      return guard;
    };

    it('reveals a very large diff (>1600 chars => fastest speed) progressively', () => {
      const full = 'x'.repeat(2000);
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
        { initialProps: { text: '', isStreaming: false } }
      );

      rerender({ text: full, isStreaming: true });
      // First frame should add multiple characters at the fastest cadence.
      runNextFrame(16);
      expect(result.current.length).toBeGreaterThan(1);
      expect(result.current.length).toBeLessThan(full.length);

      drainToCompletion();
      expect(result.current).toBe(full);
    });

    it('reveals a mid-large diff (>800 chars) progressively', () => {
      const full = 'y'.repeat(1000);
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
        { initialProps: { text: '', isStreaming: false } }
      );

      rerender({ text: full, isStreaming: true });
      runNextFrame(16);
      expect(result.current.length).toBeGreaterThan(0);
      drainToCompletion();
      expect(result.current).toBe(full);
    });

    it('reveals a medium diff (>300 chars) progressively', () => {
      const full = 'z'.repeat(400);
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
        { initialProps: { text: '', isStreaming: false } }
      );

      rerender({ text: full, isStreaming: true });
      runNextFrame(16);
      drainToCompletion();
      expect(result.current).toBe(full);
    });

    it('reveals a small-medium diff (>120 chars) progressively', () => {
      const full = 'a'.repeat(150);
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
        { initialProps: { text: '', isStreaming: false } }
      );

      rerender({ text: full, isStreaming: true });
      runNextFrame(16);
      drainToCompletion();
      expect(result.current).toBe(full);
    });

    it('reveals a tiny diff (slowest speed) and re-schedules when budget < 1', () => {
      const full = 'abcd';
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
        { initialProps: { text: '', isStreaming: false } }
      );

      rerender({ text: full, isStreaming: true });
      // First frame: budget = 16/1000 * 36 = 0.576 < 1 => no chars added,
      // a new frame is scheduled (covers the charBudget < 1 re-schedule path).
      runNextFrame(16);
      expect(result.current).toBe('');
      expect(rafCallbacks.length).toBeGreaterThan(0);

      // Advance enough wall-clock time across frames to eventually finish.
      let ts = 1016;
      let guard = 0;
      while (rafCallbacks.length > 0 && guard < 5000) {
        runNextFrame(ts);
        ts += 200;
        guard += 1;
      }
      expect(result.current).toBe(full);
    });
  });

  describe('initialDelayMs option handling', () => {
    it('treats a negative initialDelayMs as no delay', () => {
      const full = `Hi ${'go '.repeat(30)}`;
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming, { initialDelayMs: -50 }),
        { initialProps: { text: 'Hi', isStreaming: false } }
      );

      rerender({ text: full, isStreaming: true });
      // No delay should apply: with no initial-delay gate, revealing begins
      // right away (budget accrues across frames rather than being held back).
      runNextFrame(16);
      runNextFrame(516);
      expect(result.current.length).toBeGreaterThan('Hi'.length);
    });

    it('treats a NaN initialDelayMs as no delay', () => {
      const full = `Hi ${'go '.repeat(30)}`;
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) =>
          useSmoothReveal(text, isStreaming, { initialDelayMs: 'not-a-number' }),
        { initialProps: { text: 'Hi', isStreaming: false } }
      );

      rerender({ text: full, isStreaming: true });
      runNextFrame(16);
      runNextFrame(516);
      expect(result.current.length).toBeGreaterThan('Hi'.length);
    });

    it('handles a missing options object without throwing', () => {
      const { result } = renderHook(() => useSmoothReveal('Plain', false, undefined));
      expect(result.current).toBe('Plain');
    });

    it('re-schedules without revealing while inside the initial delay window', () => {
      const full = `Hold ${'on '.repeat(30)}`;
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming, { initialDelayMs: 200 }),
        { initialProps: { text: 'Hold', isStreaming: false } }
      );

      rerender({ text: full, isStreaming: true });

      // Frames inside the delay window must not reveal anything yet and must
      // keep queueing further frames (covers the initial-delay re-schedule).
      runNextFrame(16);
      expect(result.current).toBe('Hold');
      expect(rafCallbacks.length).toBeGreaterThan(0);
      runNextFrame(100);
      expect(result.current).toBe('Hold');

      // After the delay elapses, characters begin to appear.
      runNextFrame(400);
      runNextFrame(700);
      expect(result.current.length).toBeGreaterThan('Hold'.length);
    });
  });

  describe('non-continuation replacement mid-stream', () => {
    it('jumps to the full new text when the stream stops being a prefix', () => {
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
        { initialProps: { text: 'Alpha', isStreaming: false } }
      );

      // Begin a continuation reveal so a frame is scheduled and partial text
      // is committed.
      const continuation = `Alpha ${'beta '.repeat(40)}`;
      rerender({ text: continuation, isStreaming: true });
      runNextFrame(16);
      runNextFrame(516);
      const partial = result.current;
      expect(partial.startsWith('Alpha')).toBe(true);

      // Now swap to text that is NOT a continuation of the committed prefix.
      // A frame should detect this and snap to the new full text (covers the
      // !startsWith branch inside updateText). The effect schedules a fresh
      // frame; with a no-op cancelAnimationFrame mock a stale frame may also
      // remain queued, so drain frames until the snap occurs.
      const replacement = 'Completely different content';
      rerender({ text: replacement, isStreaming: true });

      let ts = 1016;
      let guard = 0;
      while (rafCallbacks.length > 0 && result.current !== replacement && guard < 50) {
        runNextFrame(ts);
        ts += 200;
        guard += 1;
      }
      expect(result.current).toBe(replacement);
    });
  });

  describe('no requestAnimationFrame available (fallback branches)', () => {
    it('immediately keeps full text when rAF is unavailable on first scheduling', () => {
      // window exists (jsdom) but rAF is not a function -> lines 131-134.
      window.requestAnimationFrame = undefined;

      const full = `Start ${'tail '.repeat(20)}`;
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
        { initialProps: { text: 'Start', isStreaming: false } }
      );

      rerender({ text: full, isStreaming: true });

      // displayedRef is forced to the full text; displayedText state was not
      // re-rendered so the streaming output stays at the last committed value.
      expect(result.current).toBe('Start');
    });

    it('dumps full text inside updateText when rAF disappears after first frame (budget < 1)', () => {
      // Tiny diff so budget < 1 on the first frame -> hits the charBudget < 1
      // branch; with rAF gone it dumps the full text (lines 104-108).
      const full = 'abcd';
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
        { initialProps: { text: '', isStreaming: false } }
      );

      rerender({ text: full, isStreaming: true });
      const callback = rafCallbacks.shift();
      expect(typeof callback).toBe('function');

      // Remove rAF so the in-flight callback takes the no-rAF fallback.
      window.requestAnimationFrame = undefined;
      act(() => {
        callback(16);
      });

      expect(result.current).toBe(full);
    });

    it('dumps full text after slicing when rAF disappears (budget >= 1)', () => {
      // Large diff so budget >= 1 and characters are sliced; with rAF gone the
      // post-slice fallback dumps the full text (lines 122-125).
      const full = 'q'.repeat(2000);
      const { result, rerender } = renderHook(
        ({ text, isStreaming }) => useSmoothReveal(text, isStreaming),
        { initialProps: { text: '', isStreaming: false } }
      );

      rerender({ text: full, isStreaming: true });
      const callback = rafCallbacks.shift();
      expect(typeof callback).toBe('function');

      window.requestAnimationFrame = undefined;
      act(() => {
        callback(16);
      });

      expect(result.current).toBe(full);
    });
  });
});
