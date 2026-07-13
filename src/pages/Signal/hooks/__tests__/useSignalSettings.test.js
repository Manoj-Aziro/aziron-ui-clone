import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  config: vi.fn(),
  maintenance: vi.fn(),
  putConfig: vi.fn(),
  addMaintenance: vi.fn(),
  endMaintenance: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    config: (...a) => mocks.config(...a),
    maintenance: (...a) => mocks.maintenance(...a),
    putConfig: (...a) => mocks.putConfig(...a),
    addMaintenance: (...a) => mocks.addMaintenance(...a),
    endMaintenance: (...a) => mocks.endMaintenance(...a),
  },
}));

vi.mock('sonner', () => ({
  toast: { error: (...a) => mocks.toastError(...a), success: (...a) => mocks.toastSuccess(...a) },
}));

import { useSignalSettings } from '../useSignalSettings';

describe('useSignalSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.config.mockResolvedValue({ active_profile: 'demo', weights: {} });
    mocks.maintenance.mockResolvedValue([{ id: 'mw-1' }]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function ready() {
    const view = renderHook(() => useSignalSettings());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    return view;
  }

  it('starts in a loading state and loads config + maintenance together', async () => {
    const { result } = renderHook(() => useSignalSettings());
    expect(result.current.loading).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.config).toEqual({ active_profile: 'demo', weights: {} });
    expect(result.current.maintenance).toEqual([{ id: 'mw-1' }]);
    expect(result.current.lastUpdated).toBeInstanceOf(Date);
  });

  it('unwraps a {windows: [...]} envelope as well as a bare array', async () => {
    mocks.maintenance.mockResolvedValue({ windows: [{ id: 'mw-9' }] });
    const { result } = await ready();
    expect(result.current.maintenance).toEqual([{ id: 'mw-9' }]);
  });

  it('defaults config to an empty object when the response is empty', async () => {
    mocks.config.mockResolvedValue(null);
    const { result } = await ready();
    expect(result.current.config).toEqual({});
  });

  it('sets error and toasts on a failed load', async () => {
    mocks.config.mockRejectedValue(new Error('settings unavailable'));
    const { result } = await ready();
    expect(result.current.error).toBeInstanceOf(Error);
    expect(mocks.toastError).toHaveBeenCalledWith('settings unavailable');
  });

  it('falls back to a default toast message when the error has none', async () => {
    mocks.config.mockRejectedValue(new Error());
    await ready();
    expect(mocks.toastError).toHaveBeenCalledWith('Failed to load Signal settings');
  });

  it('polls every 2500ms while the tab is visible', async () => {
    const { result } = await ready();
    mocks.maintenance.mockResolvedValue([{ id: 'mw-2' }]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.config).toHaveBeenCalledTimes(2);
    expect(result.current.maintenance).toEqual([{ id: 'mw-2' }]);
  });

  it('skips the poll tick while document.hidden is true', async () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    const { result } = await ready();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.config).toHaveBeenCalledTimes(1);
    expect(result.current.maintenance).toEqual([{ id: 'mw-1' }]);
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  it('stops polling after unmount', async () => {
    const { unmount } = await ready();
    unmount();
    mocks.config.mockClear();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(mocks.config).not.toHaveBeenCalled();
  });

  it('reload() re-fetches without flipping loading back to true', async () => {
    const { result } = await ready();
    mocks.config.mockClear();
    let p;
    act(() => {
      p = result.current.reload();
    });
    expect(result.current.loading).toBe(false);
    await act(async () => {
      await p;
    });
    expect(mocks.config).toHaveBeenCalledTimes(1);
  });

  it('discards a stale in-flight response when a newer load resolves first', async () => {
    const { result } = await ready();

    let resolveStale;
    mocks.config.mockReturnValueOnce(
      new Promise((res) => {
        resolveStale = res;
      })
    );
    let stalePromise;
    act(() => {
      stalePromise = result.current.reload();
    });

    mocks.config.mockResolvedValueOnce({ active_profile: 'production', weights: { v: 1 } });
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.config).toEqual({ active_profile: 'production', weights: { v: 1 } });

    await act(async () => {
      resolveStale({ active_profile: 'demo', weights: { v: 0 } });
      await stalePromise;
    });
    expect(result.current.config).toEqual({ active_profile: 'production', weights: { v: 1 } });
  });

  describe('saveWindows', () => {
    it('saves the windows, toasts success, and reloads', async () => {
      mocks.putConfig.mockResolvedValue({});
      const { result } = await ready();
      mocks.config.mockClear();

      await act(async () => {
        await result.current.saveWindows([{ from: 1, to: 2 }]);
      });

      expect(mocks.putConfig).toHaveBeenCalledWith({ windows: [{ from: 1, to: 2 }] });
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Lifecycle windows applied');
      expect(mocks.config).toHaveBeenCalledTimes(1); // quiet reload
      expect(result.current.saving).toBe(false);
    });

    it('sets saving while the call is in flight', async () => {
      let resolvePut;
      mocks.putConfig.mockReturnValue(
        new Promise((res) => {
          resolvePut = res;
        })
      );
      const { result } = await ready();

      let p;
      act(() => {
        p = result.current.saveWindows([]);
      });
      expect(result.current.saving).toBe(true);

      await act(async () => {
        resolvePut({});
        await p;
      });
      expect(result.current.saving).toBe(false);
    });

    it('toasts an error on failure and clears saving', async () => {
      mocks.putConfig.mockRejectedValue(new Error('windows rejected'));
      const { result } = await ready();

      await act(async () => {
        await result.current.saveWindows([]);
      });

      expect(mocks.toastError).toHaveBeenCalledWith('windows rejected');
      expect(result.current.saving).toBe(false);
    });

    it('falls back to a default toast message when the error has none', async () => {
      mocks.putConfig.mockRejectedValue(new Error());
      const { result } = await ready();
      await act(async () => {
        await result.current.saveWindows([]);
      });
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to save windows');
    });
  });

  describe('switchProfile', () => {
    it('switches from demo to production, toasts success, and reloads', async () => {
      mocks.putConfig.mockResolvedValue({});
      const { result } = await ready(); // config.active_profile === 'demo'
      mocks.config.mockClear();

      await act(async () => {
        await result.current.switchProfile();
      });

      expect(mocks.putConfig).toHaveBeenCalledWith({ active_profile: 'production' });
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Switched to production profile');
      expect(mocks.config).toHaveBeenCalledTimes(1); // quiet reload
      expect(result.current.saving).toBe(false);
    });

    it('switches to demo when the active profile is anything other than demo', async () => {
      mocks.config.mockResolvedValue({ active_profile: 'production' });
      mocks.putConfig.mockResolvedValue({});
      const { result } = await ready();

      await act(async () => {
        await result.current.switchProfile();
      });

      expect(mocks.putConfig).toHaveBeenCalledWith({ active_profile: 'demo' });
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Switched to demo profile');
    });

    it('sets saving while the call is in flight', async () => {
      let resolvePut;
      mocks.putConfig.mockReturnValue(
        new Promise((res) => {
          resolvePut = res;
        })
      );
      const { result } = await ready();

      let p;
      act(() => {
        p = result.current.switchProfile();
      });
      expect(result.current.saving).toBe(true);

      await act(async () => {
        resolvePut({});
        await p;
      });
      expect(result.current.saving).toBe(false);
    });

    it('toasts an error on failure and clears saving', async () => {
      mocks.putConfig.mockRejectedValue(new Error('profile switch rejected'));
      const { result } = await ready();

      await act(async () => {
        await result.current.switchProfile();
      });

      expect(mocks.toastError).toHaveBeenCalledWith('profile switch rejected');
      expect(result.current.saving).toBe(false);
    });

    it('falls back to a default toast message when the error has none', async () => {
      mocks.putConfig.mockRejectedValue(new Error());
      const { result } = await ready();
      await act(async () => {
        await result.current.switchProfile();
      });
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to switch profile');
    });
  });

  describe('addMaintenance', () => {
    it('starts the maintenance window, toasts success, and reloads', async () => {
      mocks.addMaintenance.mockResolvedValue({});
      const { result } = await ready();
      mocks.config.mockClear();

      await act(async () => {
        await result.current.addMaintenance({ service: 'orders-api', minutes: 30 });
      });

      expect(mocks.addMaintenance).toHaveBeenCalledWith({ service: 'orders-api', minutes: 30 });
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Maintenance window started');
      expect(mocks.config).toHaveBeenCalledTimes(1); // quiet reload
    });

    it('does not toggle the saving flag while in flight', async () => {
      let resolveAdd;
      mocks.addMaintenance.mockReturnValue(
        new Promise((res) => {
          resolveAdd = res;
        })
      );
      const { result } = await ready();

      let p;
      act(() => {
        p = result.current.addMaintenance({ service: 'orders-api' });
      });
      expect(result.current.saving).toBe(false);

      await act(async () => {
        resolveAdd({});
        await p;
      });
      expect(result.current.saving).toBe(false);
    });

    it('toasts an error on failure', async () => {
      mocks.addMaintenance.mockRejectedValue(new Error('window rejected'));
      const { result } = await ready();

      await act(async () => {
        await result.current.addMaintenance({ service: 'orders-api' });
      });

      expect(mocks.toastError).toHaveBeenCalledWith('window rejected');
    });

    it('falls back to a default toast message when the error has none', async () => {
      mocks.addMaintenance.mockRejectedValue(new Error());
      const { result } = await ready();
      await act(async () => {
        await result.current.addMaintenance({});
      });
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to start maintenance window');
    });
  });

  describe('endMaintenance', () => {
    it('ends the maintenance window, toasts success, and reloads', async () => {
      mocks.endMaintenance.mockResolvedValue({});
      const { result } = await ready();
      mocks.config.mockClear();

      await act(async () => {
        await result.current.endMaintenance('mw-1');
      });

      expect(mocks.endMaintenance).toHaveBeenCalledWith('mw-1');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Maintenance window ended');
      expect(mocks.config).toHaveBeenCalledTimes(1); // quiet reload
    });

    it('does not toggle the saving flag while in flight', async () => {
      let resolveEnd;
      mocks.endMaintenance.mockReturnValue(
        new Promise((res) => {
          resolveEnd = res;
        })
      );
      const { result } = await ready();

      let p;
      act(() => {
        p = result.current.endMaintenance('mw-1');
      });
      expect(result.current.saving).toBe(false);

      await act(async () => {
        resolveEnd({});
        await p;
      });
      expect(result.current.saving).toBe(false);
    });

    it('toasts an error on failure', async () => {
      mocks.endMaintenance.mockRejectedValue(new Error('cannot end'));
      const { result } = await ready();

      await act(async () => {
        await result.current.endMaintenance('mw-1');
      });

      expect(mocks.toastError).toHaveBeenCalledWith('cannot end');
    });

    it('falls back to a default toast message when the error has none', async () => {
      mocks.endMaintenance.mockRejectedValue(new Error());
      const { result } = await ready();
      await act(async () => {
        await result.current.endMaintenance('mw-1');
      });
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to end maintenance window');
    });
  });
});
