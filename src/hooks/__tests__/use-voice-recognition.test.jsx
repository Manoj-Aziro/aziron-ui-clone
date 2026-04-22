import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useVoiceRecognition } from '../use-voice-recognition';

const recognitionInstances = [];

class MockSpeechRecognition {
  constructor() {
    this.continuous = false;
    this.interimResults = false;
    this.lang = 'en-US';
    this.onresult = null;
    this.onerror = null;
    this.onend = null;
    this.start = vi.fn();
    this.stop = vi.fn();
    recognitionInstances.push(this);
  }
}

describe('useVoiceRecognition', () => {
  it('supports Web Speech API mode and handles interim/final callbacks', async () => {
    recognitionInstances.length = 0;
    Object.defineProperty(window, 'SpeechRecognition', {
      configurable: true,
      value: MockSpeechRecognition,
    });

    const onFinal = vi.fn();
    const { result } = renderHook(() => useVoiceRecognition());

    await act(async () => {
      await result.current.start(onFinal);
    });

    expect(result.current.mode).toBe('webspeech');
    expect(result.current.isListening).toBe(true);

    const recognition = recognitionInstances[0];

    act(() => {
      recognition.onresult?.({
        resultIndex: 0,
        results: [
          { isFinal: false, 0: { transcript: 'interim ' } },
          { isFinal: true, 0: { transcript: 'final text' } },
        ],
      });
    });

    await waitFor(() => {
      expect(result.current.transcript).toContain('final text');
    });
    expect(onFinal).toHaveBeenCalledWith('final text');

    act(() => {
      recognition.onerror?.({ error: 'network' });
    });
    expect(result.current.error).toBe('network');

    act(() => {
      result.current.stop();
    });
    expect(result.current.isListening).toBe(false);
    expect(result.current.interimTranscript).toBe('');
  });

  it('reports unsupported browser when no speech API and no mediaDevices', async () => {
    Object.defineProperty(window, 'SpeechRecognition', {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(window, 'webkitSpeechRecognition', {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: undefined,
    });

    const { result } = renderHook(() => useVoiceRecognition());

    await act(async () => {
      await result.current.start(vi.fn());
    });

    expect(result.current.error).toBe('Voice recognition is not supported in this browser');
    expect(result.current.mode).toBeNull();
  });
});
