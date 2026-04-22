import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useWakeWord } from '../use-wake-word';

const recognitionInstances = [];

class MockSpeechRecognition {
  constructor() {
    this.start = vi.fn();
    this.stop = vi.fn();
    this.onstart = null;
    this.onresult = null;
    this.onerror = null;
    this.onend = null;
    recognitionInstances.push(this);
  }
}

describe('useWakeWord', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    recognitionInstances.length = 0;
    Object.defineProperty(window, 'SpeechRecognition', {
      configurable: true,
      value: MockSpeechRecognition,
    });
  });

  it('starts recognition and triggers onDetected for wake phrases', () => {
    const onDetected = vi.fn();
    const onRivalDetected = vi.fn();

    renderHook(() => useWakeWord({ onDetected, onRivalDetected, disabled: false }));

    act(() => {
      vi.advanceTimersByTime(200);
    });

    const rec = recognitionInstances[0];
    expect(rec.start).toHaveBeenCalled();

    act(() => {
      rec.onresult?.({
        resultIndex: 0,
        results: [{ 0: { transcript: 'hey aziron' }, isFinal: false }],
      });
    });

    expect(onDetected).toHaveBeenCalled();
    expect(rec.stop).toHaveBeenCalled();
    expect(onRivalDetected).not.toHaveBeenCalled();
  });

  it('calls rival callback for final rival-name transcript and restarts on end', () => {
    const onDetected = vi.fn();
    const onRivalDetected = vi.fn();

    renderHook(() => useWakeWord({ onDetected, onRivalDetected, disabled: false }));

    act(() => {
      vi.advanceTimersByTime(200);
    });

    const rec = recognitionInstances[0];
    act(() => {
      rec.onresult?.({
        resultIndex: 0,
        results: [{ 0: { transcript: 'alexa play music' }, isFinal: true }],
      });
    });

    expect(onRivalDetected).toHaveBeenCalledWith('alexa', 'alexa play music');
    expect(onDetected).not.toHaveBeenCalled();

    act(() => {
      rec.onend?.();
      vi.advanceTimersByTime(500);
    });

    expect(recognitionInstances.length).toBeGreaterThanOrEqual(2);
  });
});
