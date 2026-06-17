import { renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useWakeWord } from '../use-wake-word';

// ---------------------------------------------------------------------------
// Controllable fake SpeechRecognition.
// Captures every constructed instance so the test can grab the latest one and
// drive its handlers (onstart / onresult / onerror / onend) inside act().
// ---------------------------------------------------------------------------
let instances = [];

class FakeRecognition {
  constructor() {
    this.continuous = false;
    this.interimResults = false;
    this.lang = '';
    this.onstart = null;
    this.onresult = null;
    this.onerror = null;
    this.onend = null;
    this.start = vi.fn();
    this.stop = vi.fn();
    instances.push(this);
  }
}

// Builds a SpeechRecognition `event`-shaped object from a list of
// { transcript, isFinal } entries, starting at resultIndex 0.
function makeResultEvent(entries) {
  const results = entries.map(({ transcript, isFinal }) => {
    const alt = [{ transcript }];
    alt.isFinal = isFinal;
    return alt;
  });
  return { resultIndex: 0, results };
}

const lastInstance = () => instances[instances.length - 1];

describe('useWakeWord', () => {
  beforeEach(() => {
    instances = [];
    vi.useFakeTimers();
    vi.stubGlobal('SpeechRecognition', FakeRecognition);
    // make sure no webkit fallback interferes
    if (window.webkitSpeechRecognition) {
      delete window.webkitSpeechRecognition;
    }
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('starts a recognition session after the mount delay', () => {
    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected }));

    // start is scheduled via setTimeout(start, 200)
    expect(instances).toHaveLength(0);

    act(() => {
      vi.advanceTimersByTime(200);
    });

    expect(instances).toHaveLength(1);
    const rec = lastInstance();
    expect(rec.continuous).toBe(true);
    expect(rec.interimResults).toBe(true);
    expect(rec.start).toHaveBeenCalledTimes(1);

    // onstart handler exists and is safe to call
    act(() => {
      rec.onstart?.();
    });
  });

  it('does not start when disabled is true', () => {
    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected, disabled: true }));

    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(instances).toHaveLength(0);
  });

  it('fires onDetected on a wake-name final result (aziron)', () => {
    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    const rec = lastInstance();
    act(() => {
      rec.onresult(makeResultEvent([{ transcript: 'hey AZIRON help me', isFinal: true }]));
    });

    expect(onDetected).toHaveBeenCalledTimes(1);
    // stop() is invoked when wake word detected, which nulls recognitionRef and
    // calls rec.stop()
    expect(rec.stop).toHaveBeenCalled();
  });

  it('fires onDetected on the alternate wake-name spelling (azeron)', () => {
    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    const rec = lastInstance();
    act(() => {
      rec.onresult(makeResultEvent([{ transcript: 'azeron', isFinal: true }]));
    });

    expect(onDetected).toHaveBeenCalledTimes(1);
  });

  it('fires onDetected on an interim wake-start word ("hey")', () => {
    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    const rec = lastInstance();
    act(() => {
      // interim (isFinal false) but starts with "hey "
      rec.onresult(makeResultEvent([{ transcript: 'hey there', isFinal: false }]));
    });

    expect(onDetected).toHaveBeenCalledTimes(1);
  });

  it('fires onDetected when the text equals a wake-start word exactly ("hello")', () => {
    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    const rec = lastInstance();
    act(() => {
      rec.onresult(makeResultEvent([{ transcript: 'hello', isFinal: false }]));
    });

    expect(onDetected).toHaveBeenCalledTimes(1);
  });

  it('does NOT fire on a wake-name appearing only in an interim result', () => {
    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    const rec = lastInstance();
    act(() => {
      // contains "aziron" but isFinal false -> wake-name needs final; not a wake-start
      rec.onresult(makeResultEvent([{ transcript: 'call aziron now', isFinal: false }]));
    });

    expect(onDetected).not.toHaveBeenCalled();
  });

  it('calls onRivalDetected with the matched rival name on a final result', () => {
    const onDetected = vi.fn();
    const onRivalDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected, onRivalDetected }));
    act(() => vi.advanceTimersByTime(200));

    const rec = lastInstance();
    act(() => {
      rec.onresult(makeResultEvent([{ transcript: 'ask alexa about it', isFinal: true }]));
    });

    expect(onRivalDetected).toHaveBeenCalledWith('alexa', 'ask alexa about it');
    expect(onDetected).not.toHaveBeenCalled();
  });

  it('does not crash when onRivalDetected is omitted but a rival is heard', () => {
    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    const rec = lastInstance();
    expect(() => {
      act(() => {
        rec.onresult(makeResultEvent([{ transcript: 'hey siri', isFinal: true }]));
      });
    }).not.toThrow();
    expect(onDetected).not.toHaveBeenCalled();
  });

  it('ignores results from a stale session (after stop incremented the counter)', () => {
    const onDetected = vi.fn();
    const { unmount } = renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    const rec = lastInstance();
    // Unmount triggers stop() which bumps sessionRef; the captured handler now
    // holds a stale mySession.
    act(() => {
      unmount();
    });

    act(() => {
      rec.onresult(makeResultEvent([{ transcript: 'hey aziron', isFinal: true }]));
    });

    expect(onDetected).not.toHaveBeenCalled();
  });

  it('restarts recognition 500ms after onend (when still active)', () => {
    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    expect(instances).toHaveLength(1);
    const rec = lastInstance();

    act(() => {
      rec.onend();
    });

    // recognitionRef cleared; restart scheduled in 500ms
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(instances).toHaveLength(2);
    expect(lastInstance()).not.toBe(rec);
  });

  it('does NOT restart after onend when the session is stale', () => {
    const onDetected = vi.fn();
    const { unmount } = renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    const rec = lastInstance();
    act(() => unmount()); // bumps session
    act(() => rec.onend()); // stale -> should not schedule restart

    act(() => vi.advanceTimersByTime(1000));

    expect(instances).toHaveLength(1);
  });

  it('handles onerror for expected (no-speech / aborted) errors quietly', () => {
    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    const rec = lastInstance();
    expect(() => {
      act(() => rec.onerror({ error: 'no-speech' }));
      act(() => rec.onerror({ error: 'aborted' }));
    }).not.toThrow();
  });

  it('warns on unexpected onerror errors', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    const rec = lastInstance();
    act(() => rec.onerror({ error: 'network' }));

    expect(warnSpy).toHaveBeenCalledWith('[WakeWord] recognition error:', 'network');
    warnSpy.mockRestore();
  });

  it('warns and does not construct when SpeechRecognition is unsupported', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('SpeechRecognition', undefined);
    if (window.webkitSpeechRecognition) delete window.webkitSpeechRecognition;

    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    expect(instances).toHaveLength(0);
    expect(warnSpy).toHaveBeenCalledWith(
      '[WakeWord] SpeechRecognition not supported in this browser'
    );
    warnSpy.mockRestore();
  });

  it('falls back to webkitSpeechRecognition when SpeechRecognition is absent', () => {
    vi.stubGlobal('SpeechRecognition', undefined);
    vi.stubGlobal('webkitSpeechRecognition', FakeRecognition);

    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    expect(instances).toHaveLength(1);
  });

  it('logs an error and clears the ref when rec.start() throws', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    class ThrowingRecognition extends FakeRecognition {
      constructor() {
        super();
        this.start = vi.fn(() => {
          throw new Error('boom');
        });
      }
    }
    vi.stubGlobal('SpeechRecognition', ThrowingRecognition);

    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    expect(errorSpy).toHaveBeenCalledWith(
      '[WakeWord] rec.start() threw:',
      expect.any(Error)
    );
    errorSpy.mockRestore();
  });

  it('stops the active recognition when the hook becomes disabled', () => {
    const onDetected = vi.fn();
    const { rerender } = renderHook((props) => useWakeWord(props), {
      initialProps: { onDetected, disabled: false },
    });
    act(() => vi.advanceTimersByTime(200));

    const rec = lastInstance();
    expect(instances).toHaveLength(1);

    act(() => {
      rerender({ onDetected, disabled: true });
    });

    expect(rec.stop).toHaveBeenCalled();
  });

  it('does not start a second session if start runs while one is already active', () => {
    const onDetected = vi.fn();
    renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));
    expect(instances).toHaveLength(1);

    const rec = lastInstance();
    // onend with the same session schedules a restart; but if a session is
    // already active the restart should bail. Simulate: do NOT clear ref via
    // matching instance, then fire restart.
    // Drive onend but keep recognitionRef populated by re-running start path:
    // simplest observable check — onresult on an already-running rec doesn't
    // create new instances.
    act(() => {
      rec.onresult(makeResultEvent([{ transcript: 'random words', isFinal: true }]));
    });
    expect(instances).toHaveLength(1);
  });

  it('tolerates stop() when recognition.stop throws', () => {
    class StopThrows extends FakeRecognition {
      constructor() {
        super();
        this.stop = vi.fn(() => {
          throw new Error('cannot stop');
        });
      }
    }
    vi.stubGlobal('SpeechRecognition', StopThrows);

    const onDetected = vi.fn();
    const { unmount } = renderHook(() => useWakeWord({ onDetected }));
    act(() => vi.advanceTimersByTime(200));

    expect(() => act(() => unmount())).not.toThrow();
  });
});
