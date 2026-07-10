import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  overview: vi.fn(),
  scenarios: vi.fn(),
  runScenario: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    overview: (...a) => mocks.overview(...a),
    scenarios: (...a) => mocks.scenarios(...a),
    runScenario: (...a) => mocks.runScenario(...a),
  },
}));

vi.mock('sonner', () => ({
  toast: { error: (...a) => mocks.toastError(...a), success: (...a) => mocks.toastSuccess(...a) },
}));

import { useSignalOverview } from '../useSignalOverview';

describe('useSignalOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.overview.mockResolvedValue({ incidents: 1, ingested: 10 });
    mocks.scenarios.mockResolvedValue([{ name: 'db-saturation' }]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts in a loading state and loads overview + scenarios together', async () => {
    const { result } = renderHook(() => useSignalOverview());
    expect(result.current.loading).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.overview).toEqual({ incidents: 1, ingested: 10 });
    expect(result.current.scenarios).toEqual([{ name: 'db-saturation' }]);
    expect(result.current.lastUpdated).toBeInstanceOf(Date);
  });

  it('unwraps a {scenarios: [...]} envelope as well as a bare array', async () => {
    mocks.scenarios.mockResolvedValue({ scenarios: [{ name: 'memory-leak' }] });
    const { result } = renderHook(() => useSignalOverview());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.scenarios).toEqual([{ name: 'memory-leak' }]);
  });

  it('sets error and toasts on a failed load, leaving overview null', async () => {
    mocks.overview.mockRejectedValue(new Error('unreachable'));
    const { result } = renderHook(() => useSignalOverview());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.overview).toBeNull();
    expect(mocks.toastError).toHaveBeenCalledWith('unreachable');
  });

  it('polls every 2500ms while the tab is visible', async () => {
    const { result } = renderHook(() => useSignalOverview());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(mocks.overview).toHaveBeenCalledTimes(1);

    mocks.overview.mockResolvedValue({ incidents: 2, ingested: 20 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.overview).toHaveBeenCalledTimes(2);
    expect(result.current.overview.incidents).toBe(2);
  });

  it('skips the poll tick while document.hidden is true', async () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    const { result } = renderHook(() => useSignalOverview());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(mocks.overview).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.overview).toHaveBeenCalledTimes(1); // no additional poll while hidden
    expect(result.current.overview.incidents).toBe(1); // unchanged

    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  it('stops polling after unmount', async () => {
    const { unmount } = renderHook(() => useSignalOverview());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    unmount();
    mocks.overview.mockClear();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(mocks.overview).not.toHaveBeenCalled();
  });

  describe('runScenario', () => {
    it('runs the named scenario, toasts success, and re-polls immediately', async () => {
      mocks.runScenario.mockResolvedValue({});
      const { result } = renderHook(() => useSignalOverview());
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      mocks.overview.mockClear();

      await act(async () => {
        await result.current.runScenario('db-saturation', 2);
      });

      expect(mocks.runScenario).toHaveBeenCalledWith('db-saturation', 2);
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Running scenario db-saturation at 2×');
      expect(mocks.overview).toHaveBeenCalledTimes(1); // the post-run quiet reload
      expect(result.current.busyName).toBeNull(); // cleared in finally
    });

    it('sets busyName while the run is in flight', async () => {
      let resolveRun;
      mocks.runScenario.mockReturnValue(
        new Promise((res) => {
          resolveRun = res;
        })
      );
      const { result } = renderHook(() => useSignalOverview());
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      let runPromise;
      act(() => {
        runPromise = result.current.runScenario('db-saturation', 2);
      });
      expect(result.current.busyName).toBe('db-saturation');

      await act(async () => {
        resolveRun({});
        await runPromise;
      });
      expect(result.current.busyName).toBeNull();
    });

    it('toasts an error and clears busyName when the run fails', async () => {
      mocks.runScenario.mockRejectedValue(new Error('scenario rejected'));
      const { result } = renderHook(() => useSignalOverview());
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });

      await act(async () => {
        await result.current.runScenario('db-saturation', 2);
      });

      expect(mocks.toastError).toHaveBeenCalledWith('scenario rejected');
      expect(result.current.busyName).toBeNull();
    });
  });

  it('reload() re-fetches quietly without flipping loading back to true', async () => {
    const { result } = renderHook(() => useSignalOverview());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    mocks.overview.mockClear();

    let reloadPromise;
    act(() => {
      reloadPromise = result.current.reload();
    });
    expect(result.current.loading).toBe(false); // quiet reload never sets loading

    await act(async () => {
      await reloadPromise;
    });
    expect(mocks.overview).toHaveBeenCalledTimes(1);
  });

  it('discards a stale in-flight response when a newer load resolves first', async () => {
    const { result } = renderHook(() => useSignalOverview());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0); // let the initial mount load settle
    });

    let resolveStale;
    mocks.overview.mockReturnValueOnce(
      new Promise((res) => {
        resolveStale = res;
      })
    );
    let stalePromise;
    act(() => {
      stalePromise = result.current.reload(); // in flight, will resolve last
    });

    mocks.overview.mockResolvedValueOnce({ incidents: 99, ingested: 99 });
    await act(async () => {
      await result.current.reload(); // resolves immediately, becomes "current"
    });
    expect(result.current.overview).toEqual({ incidents: 99, ingested: 99 });

    // The earlier, now-stale response arrives after — it must be discarded, not
    // overwrite the newer state that already landed.
    await act(async () => {
      resolveStale({ incidents: 1, ingested: 1 });
      await stalePromise;
    });
    expect(result.current.overview).toEqual({ incidents: 99, ingested: 99 });
  });
});
