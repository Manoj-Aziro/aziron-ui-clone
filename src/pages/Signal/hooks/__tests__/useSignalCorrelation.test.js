import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  topology: vi.fn(),
  config: vi.fn(),
  chains: vi.fn(),
  incidents: vi.fn(),
  putConfig: vi.fn(),
  upsertChain: vi.fn(),
  updateChain: vi.fn(),
  deleteChain: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    config: (...a) => mocks.config(...a),
    chains: (...a) => mocks.chains(...a),
    incidents: (...a) => mocks.incidents(...a),
    topology: (...a) => mocks.topology(...a),
    putConfig: (...a) => mocks.putConfig(...a),
    upsertChain: (...a) => mocks.upsertChain(...a),
    updateChain: (...a) => mocks.updateChain(...a),
    deleteChain: (...a) => mocks.deleteChain(...a),
  },
}));

vi.mock('sonner', () => ({
  toast: { error: (...a) => mocks.toastError(...a), success: (...a) => mocks.toastSuccess(...a) },
}));

import { useSignalCorrelation } from '../useSignalCorrelation';

const INC = (id, state) => ({ id, state });

describe('useSignalCorrelation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.config.mockResolvedValue({ weights: { identity: 0.5 }, attach_window_s: 60 });
    mocks.chains.mockResolvedValue({ chains: [{ name: 'db-cascade' }], classes: ['timeout'] });
    mocks.incidents.mockResolvedValue([INC('INC-1', 'OPEN')]);
    mocks.topology.mockResolvedValue({ edges: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function ready() {
    const view = renderHook(() => useSignalCorrelation());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    return view;
  }

  it('starts in a loading state and loads config + chains + incidents together', async () => {
    const { result } = renderHook(() => useSignalCorrelation());
    expect(result.current.loading).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.config).toEqual({ weights: { identity: 0.5 }, attach_window_s: 60 });
    expect(result.current.chains).toEqual({
      chains: [{ name: 'db-cascade' }],
      classes: ['timeout'],
    });
    expect(result.current.incidents).toEqual([INC('INC-1', 'OPEN')]);
    expect(result.current.lastUpdated).toBeInstanceOf(Date);
  });

  it('exposes topology for the Atlas-knowledge strip and tolerates its failure', async () => {
    mocks.topology.mockResolvedValue({
      edges: [{ service: 'a', depends_on: 'b', source: 'atlas' }],
    });
    const { result, unmount } = await ready();
    expect(result.current.topology).toEqual({
      edges: [{ service: 'a', depends_on: 'b', source: 'atlas' }],
    });
    expect(result.current.error).toBeNull();
    unmount();

    // Topology is advisory: its failure must not fail the page load.
    mocks.topology.mockRejectedValue(new Error('no topology surface'));
    const second = await ready();
    expect(second.result.current.topology).toBeNull();
    expect(second.result.current.error).toBeNull();
    expect(second.result.current.config).toEqual({
      weights: { identity: 0.5 },
      attach_window_s: 60,
    });
  });

  it('unwraps a {incidents: [...]} envelope as well as a bare array', async () => {
    mocks.incidents.mockResolvedValue({ incidents: [INC('INC-9', 'FORMING')] });
    const { result } = await ready();
    expect(result.current.incidents).toEqual([INC('INC-9', 'FORMING')]);
  });

  it('defaults config to an empty object when the response is empty', async () => {
    mocks.config.mockResolvedValue(null);
    const { result } = await ready();
    expect(result.current.config).toEqual({});
  });

  it('defaults chains to an empty chains/classes shape when the response is empty', async () => {
    mocks.chains.mockResolvedValue(null);
    const { result } = await ready();
    expect(result.current.chains).toEqual({ chains: [], classes: [] });
  });

  it('sets error and toasts on a failed load', async () => {
    mocks.config.mockRejectedValue(new Error('engine offline'));
    const { result } = await ready();
    expect(result.current.error).toBeInstanceOf(Error);
    expect(mocks.toastError).toHaveBeenCalledWith('engine offline');
  });

  it('falls back to a default toast message when the error has none', async () => {
    mocks.config.mockRejectedValue(new Error());
    await ready();
    expect(mocks.toastError).toHaveBeenCalledWith('Failed to load correlation engine');
  });

  it('polls every 2500ms while the tab is visible', async () => {
    const { result } = await ready();
    mocks.incidents.mockResolvedValue([INC('INC-2', 'OPEN')]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.config).toHaveBeenCalledTimes(2);
    expect(result.current.incidents).toEqual([INC('INC-2', 'OPEN')]);
  });

  it('skips the poll tick while document.hidden is true', async () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    const { result } = await ready();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.config).toHaveBeenCalledTimes(1);
    expect(result.current.incidents).toEqual([INC('INC-1', 'OPEN')]);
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

    mocks.config.mockResolvedValueOnce({ weights: { identity: 0.9 }, attach_window_s: 90 });
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.config).toEqual({ weights: { identity: 0.9 }, attach_window_s: 90 });

    await act(async () => {
      resolveStale({ weights: { identity: 0.1 }, attach_window_s: 10 });
      await stalePromise;
    });
    expect(result.current.config).toEqual({ weights: { identity: 0.9 }, attach_window_s: 90 });
  });

  describe('putConfig', () => {
    it('applies the new thresholds, toasts success, reloads, and returns true', async () => {
      mocks.putConfig.mockResolvedValue({});
      const { result } = await ready();
      mocks.config.mockClear();

      let ok;
      await act(async () => {
        ok = await result.current.putConfig({ attach_window_s: 120 });
      });

      expect(mocks.putConfig).toHaveBeenCalledWith({ attach_window_s: 120 });
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        'Thresholds applied — live for the next event'
      );
      expect(mocks.config).toHaveBeenCalledTimes(1); // quiet reload
      expect(ok).toBe(true);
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
        p = result.current.putConfig({ attach_window_s: 120 });
      });
      expect(result.current.saving).toBe(true);

      await act(async () => {
        resolvePut({});
        await p;
      });
      expect(result.current.saving).toBe(false);
    });

    it('toasts an error and returns false on failure', async () => {
      mocks.putConfig.mockRejectedValue(new Error('rejected weights'));
      const { result } = await ready();

      let ok;
      await act(async () => {
        ok = await result.current.putConfig({ attach_window_s: 120 });
      });

      expect(mocks.toastError).toHaveBeenCalledWith('rejected weights');
      expect(ok).toBe(false);
      expect(result.current.saving).toBe(false);
    });

    it('falls back to a default toast message when the error has none', async () => {
      mocks.putConfig.mockRejectedValue(new Error());
      const { result } = await ready();
      await act(async () => {
        await result.current.putConfig({});
      });
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to apply thresholds');
    });
  });

  describe('upsertChain', () => {
    it('saves the chain, toasts success with its name, reloads, and returns true', async () => {
      mocks.upsertChain.mockResolvedValue({});
      const { result } = await ready();
      mocks.config.mockClear();

      let ok;
      await act(async () => {
        ok = await result.current.upsertChain({ name: 'db-cascade', steps: [] });
      });

      expect(mocks.upsertChain).toHaveBeenCalledWith({ name: 'db-cascade', steps: [] });
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Chain saved — db-cascade');
      expect(mocks.config).toHaveBeenCalledTimes(1); // quiet reload
      expect(ok).toBe(true);
    });

    it('sets saving while the call is in flight', async () => {
      let resolveUpsert;
      mocks.upsertChain.mockReturnValue(
        new Promise((res) => {
          resolveUpsert = res;
        })
      );
      const { result } = await ready();

      let p;
      act(() => {
        p = result.current.upsertChain({ name: 'db-cascade' });
      });
      expect(result.current.saving).toBe(true);

      await act(async () => {
        resolveUpsert({});
        await p;
      });
      expect(result.current.saving).toBe(false);
    });

    it('toasts an error and returns false on failure', async () => {
      mocks.upsertChain.mockRejectedValue(new Error('bad chain'));
      const { result } = await ready();

      let ok;
      await act(async () => {
        ok = await result.current.upsertChain({ name: 'db-cascade' });
      });

      expect(mocks.toastError).toHaveBeenCalledWith('bad chain');
      expect(ok).toBe(false);
      expect(result.current.saving).toBe(false);
    });

    it('falls back to a default toast message when the error has none', async () => {
      mocks.upsertChain.mockRejectedValue(new Error());
      const { result } = await ready();
      await act(async () => {
        await result.current.upsertChain({ name: 'x' });
      });
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to save chain');
    });
  });

  describe('toggleChain', () => {
    it('enables/disables the chain via updateChain, reloads, and returns true without a success toast', async () => {
      mocks.updateChain.mockResolvedValue({});
      const { result } = await ready();
      mocks.config.mockClear();

      let ok;
      await act(async () => {
        ok = await result.current.toggleChain('db-cascade', false);
      });

      expect(mocks.updateChain).toHaveBeenCalledWith('db-cascade', { enabled: false });
      expect(mocks.toastSuccess).not.toHaveBeenCalled();
      expect(mocks.config).toHaveBeenCalledTimes(1); // quiet reload
      expect(ok).toBe(true);
    });

    it('does not toggle the saving flag while in flight', async () => {
      let resolveToggle;
      mocks.updateChain.mockReturnValue(
        new Promise((res) => {
          resolveToggle = res;
        })
      );
      const { result } = await ready();

      let p;
      act(() => {
        p = result.current.toggleChain('db-cascade', true);
      });
      expect(result.current.saving).toBe(false);

      await act(async () => {
        resolveToggle({});
        await p;
      });
      expect(result.current.saving).toBe(false);
    });

    it('toasts an error and returns false on failure', async () => {
      mocks.updateChain.mockRejectedValue(new Error('chain locked'));
      const { result } = await ready();

      let ok;
      await act(async () => {
        ok = await result.current.toggleChain('db-cascade', true);
      });

      expect(mocks.toastError).toHaveBeenCalledWith('chain locked');
      expect(ok).toBe(false);
    });

    it('falls back to a default toast message when the error has none', async () => {
      mocks.updateChain.mockRejectedValue(new Error());
      const { result } = await ready();
      await act(async () => {
        await result.current.toggleChain('db-cascade', true);
      });
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to update chain');
    });
  });

  describe('deleteChain', () => {
    it('deletes the chain, toasts success with its name, reloads, and returns true', async () => {
      mocks.deleteChain.mockResolvedValue({});
      const { result } = await ready();
      mocks.config.mockClear();

      let ok;
      await act(async () => {
        ok = await result.current.deleteChain('db-cascade');
      });

      expect(mocks.deleteChain).toHaveBeenCalledWith('db-cascade');
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Chain deleted — db-cascade');
      expect(mocks.config).toHaveBeenCalledTimes(1); // quiet reload
      expect(ok).toBe(true);
    });

    it('does not toggle the saving flag while in flight', async () => {
      let resolveDelete;
      mocks.deleteChain.mockReturnValue(
        new Promise((res) => {
          resolveDelete = res;
        })
      );
      const { result } = await ready();

      let p;
      act(() => {
        p = result.current.deleteChain('db-cascade');
      });
      expect(result.current.saving).toBe(false);

      await act(async () => {
        resolveDelete({});
        await p;
      });
      expect(result.current.saving).toBe(false);
    });

    it('toasts an error and returns false on failure', async () => {
      mocks.deleteChain.mockRejectedValue(new Error('cannot delete builtin'));
      const { result } = await ready();

      let ok;
      await act(async () => {
        ok = await result.current.deleteChain('builtin-chain');
      });

      expect(mocks.toastError).toHaveBeenCalledWith('cannot delete builtin');
      expect(ok).toBe(false);
    });

    it('falls back to a default toast message when the error has none', async () => {
      mocks.deleteChain.mockRejectedValue(new Error());
      const { result } = await ready();
      await act(async () => {
        await result.current.deleteChain('db-cascade');
      });
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to delete chain');
    });
  });
});
