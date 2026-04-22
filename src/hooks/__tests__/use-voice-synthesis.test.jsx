import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { authFetch } from '@/lib/apiClient';

import { useVoiceSynthesis } from '../use-voice-synthesis';

vi.mock('@/constants', () => ({
  API_ENDPOINTS: {
    VOICE: {
      SYNTHESIZE: '/api/v1/voice/synthesize',
    },
  },
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: vi.fn(() => 'http://localhost:8080'),
}));

vi.mock('@/lib/apiClient', () => ({
  authFetch: vi.fn(),
}));

describe('useVoiceSynthesis', () => {
  it('queues complete sentences and calls synth endpoint per sentence', async () => {
    vi.mocked(authFetch).mockResolvedValue({ ok: false });

    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => {
      result.current.speak('First sentence. Second sentence!');
    });

    await waitFor(() => {
      expect(authFetch).toHaveBeenCalledTimes(1);
    });

    act(() => {
      result.current.flushPending();
    });

    await waitFor(() => {
      expect(authFetch).toHaveBeenCalledTimes(2);
    });

    await waitFor(() => {
      expect(result.current.isSpeaking).toBe(false);
    });
    expect(result.current.currentSentence).toBe('');
  });

  it('flushes trailing buffer and stop clears state', async () => {
    vi.mocked(authFetch).mockResolvedValue({ ok: false });

    const { result } = renderHook(() => useVoiceSynthesis());

    act(() => {
      result.current.speak('unfinished chunk');
      result.current.flushPending();
    });

    await waitFor(() => {
      expect(authFetch).toHaveBeenCalledTimes(1);
    });

    act(() => {
      result.current.stop();
    });

    expect(result.current.isSpeaking).toBe(false);
    expect(result.current.currentSentence).toBe('');
  });
});
