import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  hygiene: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    hygiene: (...a) => mocks.hygiene(...a),
  },
}));

vi.mock('sonner', () => ({
  toast: { error: (...a) => mocks.toastError(...a) },
}));

import { useSignalHygiene } from '../useSignalHygiene';

describe('useSignalHygiene', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.hygiene.mockResolvedValue({
      recommendations: [{ id: 'rec-1' }],
      noisiest: [],
      flapping: [],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function ready() {
    const view = renderHook(() => useSignalHygiene());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    return view;
  }

  it('starts in a loading state and loads the hygiene report', async () => {
    const { result } = renderHook(() => useSignalHygiene());
    expect(result.current.loading).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.hygiene).toEqual({
      recommendations: [{ id: 'rec-1' }],
      noisiest: [],
      flapping: [],
    });
    expect(result.current.lastUpdated).toBeInstanceOf(Date);
  });

  it('defaults hygiene to an empty object when the response is empty', async () => {
    mocks.hygiene.mockResolvedValue(null);
    const { result } = await ready();
    expect(result.current.hygiene).toEqual({});
  });

  it('sets error and toasts on a failed load, leaving hygiene null', async () => {
    mocks.hygiene.mockRejectedValue(new Error('report unavailable'));
    const { result } = await ready();
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.hygiene).toBeNull();
    expect(mocks.toastError).toHaveBeenCalledWith('report unavailable');
  });

  it('falls back to a default toast message when the error has none', async () => {
    mocks.hygiene.mockRejectedValue(new Error());
    await ready();
    expect(mocks.toastError).toHaveBeenCalledWith('Failed to load alert hygiene');
  });

  it('polls every 2500ms while the tab is visible', async () => {
    const { result } = await ready();
    mocks.hygiene.mockResolvedValue({
      recommendations: [],
      noisiest: [{ id: 'n-1' }],
      flapping: [],
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.hygiene).toHaveBeenCalledTimes(2);
    expect(result.current.hygiene.noisiest).toEqual([{ id: 'n-1' }]);
  });

  it('skips the poll tick while document.hidden is true', async () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    const { result } = await ready();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.hygiene).toHaveBeenCalledTimes(1);
    expect(result.current.hygiene.recommendations).toEqual([{ id: 'rec-1' }]);
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  it('stops polling after unmount', async () => {
    const { unmount } = await ready();
    unmount();
    mocks.hygiene.mockClear();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(mocks.hygiene).not.toHaveBeenCalled();
  });

  it('reload() re-fetches without flipping loading back to true', async () => {
    const { result } = await ready();
    mocks.hygiene.mockClear();
    let p;
    act(() => {
      p = result.current.reload();
    });
    expect(result.current.loading).toBe(false);
    await act(async () => {
      await p;
    });
    expect(mocks.hygiene).toHaveBeenCalledTimes(1);
  });

  it('discards a stale in-flight response when a newer load resolves first', async () => {
    const { result } = await ready();

    let resolveStale;
    mocks.hygiene.mockReturnValueOnce(
      new Promise((res) => {
        resolveStale = res;
      })
    );
    let stalePromise;
    act(() => {
      stalePromise = result.current.reload();
    });

    mocks.hygiene.mockResolvedValueOnce({ recommendations: [{ id: 'current' }] });
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.hygiene).toEqual({ recommendations: [{ id: 'current' }] });

    await act(async () => {
      resolveStale({ recommendations: [{ id: 'stale' }] });
      await stalePromise;
    });
    expect(result.current.hygiene).toEqual({ recommendations: [{ id: 'current' }] });
  });
});
