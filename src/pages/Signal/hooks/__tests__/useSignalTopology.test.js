import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  topology: vi.fn(),
  addEdge: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('@/services/signalApiService', () => ({
  signalApi: {
    topology: (...a) => mocks.topology(...a),
    addEdge: (...a) => mocks.addEdge(...a),
  },
}));

vi.mock('sonner', () => ({
  toast: { error: (...a) => mocks.toastError(...a), success: (...a) => mocks.toastSuccess(...a) },
}));

import { useSignalTopology } from '../useSignalTopology';

describe('useSignalTopology', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.topology.mockResolvedValue({
      nodes: [{ name: 'orders-api', x: 0, y: 0 }],
      edges: [],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function ready() {
    const view = renderHook(() => useSignalTopology());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    return view;
  }

  it('starts in a loading state and loads the topology graph', async () => {
    const { result } = renderHook(() => useSignalTopology());
    expect(result.current.loading).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.topology).toEqual({
      nodes: [{ name: 'orders-api', x: 0, y: 0 }],
      edges: [],
    });
    expect(result.current.lastUpdated).toBeInstanceOf(Date);
  });

  it('defaults topology to an empty object when the response is empty', async () => {
    mocks.topology.mockResolvedValue(null);
    const { result } = await ready();
    expect(result.current.topology).toEqual({});
  });

  it('sets error and toasts on a failed load, leaving topology null', async () => {
    mocks.topology.mockRejectedValue(new Error('graph unavailable'));
    const { result } = await ready();
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.topology).toBeNull();
    expect(mocks.toastError).toHaveBeenCalledWith('graph unavailable');
  });

  it('falls back to a default toast message when the error has none', async () => {
    mocks.topology.mockRejectedValue(new Error());
    await ready();
    expect(mocks.toastError).toHaveBeenCalledWith('Failed to load Signal topology');
  });

  it('polls every 2500ms while the tab is visible', async () => {
    const { result } = await ready();
    mocks.topology.mockResolvedValue({ nodes: [{ name: 'orders-db' }], edges: [] });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.topology).toHaveBeenCalledTimes(2);
    expect(result.current.topology.nodes).toEqual([{ name: 'orders-db' }]);
  });

  it('skips the poll tick while document.hidden is true', async () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    const { result } = await ready();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(mocks.topology).toHaveBeenCalledTimes(1);
    expect(result.current.topology.nodes).toEqual([{ name: 'orders-api', x: 0, y: 0 }]);
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  it('stops polling after unmount', async () => {
    const { unmount } = await ready();
    unmount();
    mocks.topology.mockClear();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(mocks.topology).not.toHaveBeenCalled();
  });

  it('reload() re-fetches without flipping loading back to true', async () => {
    const { result } = await ready();
    mocks.topology.mockClear();
    let p;
    act(() => {
      p = result.current.reload();
    });
    expect(result.current.loading).toBe(false);
    await act(async () => {
      await p;
    });
    expect(mocks.topology).toHaveBeenCalledTimes(1);
  });

  it('discards a stale in-flight response when a newer load resolves first', async () => {
    const { result } = await ready();

    let resolveStale;
    mocks.topology.mockReturnValueOnce(
      new Promise((res) => {
        resolveStale = res;
      })
    );
    let stalePromise;
    act(() => {
      stalePromise = result.current.reload();
    });

    mocks.topology.mockResolvedValueOnce({ nodes: [{ name: 'current' }], edges: [] });
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.topology.nodes).toEqual([{ name: 'current' }]);

    await act(async () => {
      resolveStale({ nodes: [{ name: 'stale' }], edges: [] });
      await stalePromise;
    });
    expect(result.current.topology.nodes).toEqual([{ name: 'current' }]);
  });

  describe('addEdge', () => {
    it('adds the edge, toasts success, reloads the graph, and returns true', async () => {
      mocks.addEdge.mockResolvedValue({});
      const { result } = await ready();
      mocks.topology.mockClear();

      let ok;
      await act(async () => {
        ok = await result.current.addEdge({ service: 'orders-api', depends_on: 'orders-db' });
      });

      expect(mocks.addEdge).toHaveBeenCalledWith({
        service: 'orders-api',
        depends_on: 'orders-db',
      });
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Edge added — orders-api → orders-db');
      expect(mocks.topology).toHaveBeenCalledTimes(1); // quiet reload after the write
      expect(ok).toBe(true);
      expect(result.current.addingEdge).toBe(false);
    });

    it('sets addingEdge while the call is in flight', async () => {
      let resolveAdd;
      mocks.addEdge.mockReturnValue(
        new Promise((res) => {
          resolveAdd = res;
        })
      );
      const { result } = await ready();

      let p;
      act(() => {
        p = result.current.addEdge({ service: 'orders-api', depends_on: 'orders-db' });
      });
      expect(result.current.addingEdge).toBe(true);

      await act(async () => {
        resolveAdd({});
        await p;
      });
      expect(result.current.addingEdge).toBe(false);
    });

    it('toasts an error, returns false, and does not reload when the write fails', async () => {
      mocks.addEdge.mockRejectedValue(new Error('cycle detected'));
      const { result } = await ready();
      mocks.topology.mockClear();

      let ok;
      await act(async () => {
        ok = await result.current.addEdge({ service: 'orders-api', depends_on: 'orders-db' });
      });

      expect(mocks.toastError).toHaveBeenCalledWith('cycle detected');
      expect(ok).toBe(false);
      expect(result.current.addingEdge).toBe(false);
      expect(mocks.topology).not.toHaveBeenCalled();
    });

    it('falls back to a default toast message when the add-edge error has none', async () => {
      mocks.addEdge.mockRejectedValue(new Error());
      const { result } = await ready();
      await act(async () => {
        await result.current.addEdge({ service: 'a', depends_on: 'b' });
      });
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to add edge');
    });
  });
});
