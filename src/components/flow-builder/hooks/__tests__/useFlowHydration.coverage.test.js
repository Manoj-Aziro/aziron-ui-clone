import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ---- Mocks ----
vi.mock('@/services/apiService', () => ({
  getFlow: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock('../../utils', () => ({
  serializeFlow: vi.fn(() => 'SERIALIZED'),
  loadFlow: vi.fn(),
  unwrapFlowResponse: vi.fn(),
}));

vi.mock('../../constants', () => ({
  LOCAL_STORAGE_KEY: 'test-flow-key',
}));

import { getFlow } from '@/services/apiService';
import { toast } from 'sonner';
import { serializeFlow, loadFlow, unwrapFlowResponse } from '../../utils';
import { LOCAL_STORAGE_KEY } from '../../constants';
import { useFlowHydration } from '../useFlowHydration';

const LS_KEY = LOCAL_STORAGE_KEY;

function makeProps(overrides = {}) {
  return {
    flowId: 'flow-1',
    hasPreloadedFlowData: false,
    normalizedPreloadedFlowData: null,
    hydrateFlowData: vi.fn(),
    setIsFlowHydrationLoading: vi.fn(),
    setSelectedVersion: vi.fn(),
    loadedFlowRawRef: { current: 'initial' },
    shouldUseLocalStorage: false,
    hasHydrated: false,
    setHasHydrated: vi.fn(),
    setNodes: vi.fn(),
    setEdges: vi.fn(),
    nodes: [],
    edges: [],
    ...overrides,
  };
}

describe('useFlowHydration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
    serializeFlow.mockReturnValue('SERIALIZED');
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Async fetch tests use REAL timers so that waitFor polling works.
  describe('fetch effect', () => {
    it('returns early when flowId is falsy: resets loading, version and ref', async () => {
      const props = makeProps({ flowId: '' });
      renderHook(() => useFlowHydration(props));

      expect(props.setIsFlowHydrationLoading).toHaveBeenCalledWith(false);
      expect(props.setSelectedVersion).toHaveBeenCalledWith(null);
      expect(props.loadedFlowRawRef.current).toBeNull();
      expect(getFlow).not.toHaveBeenCalled();
    });

    it('fetches flow, unwraps response.data and hydrates with success toast flag', async () => {
      getFlow.mockResolvedValue({ data: { id: 'raw' } });
      const payload = { id: 'flow-1', nodes: [] };
      unwrapFlowResponse.mockReturnValue(payload);
      const props = makeProps();

      renderHook(() => useFlowHydration(props));

      await waitFor(() => {
        expect(props.hydrateFlowData).toHaveBeenCalled();
      });

      expect(getFlow).toHaveBeenCalledWith('flow-1');
      // setIsFlowHydrationLoading(true) at start
      expect(props.setIsFlowHydrationLoading).toHaveBeenCalledWith(true);
      // unwrap uses response.data when present
      expect(unwrapFlowResponse).toHaveBeenCalledWith({ id: 'raw' });
      expect(props.hydrateFlowData).toHaveBeenCalledWith(payload, {
        showSuccessToast: true,
      });
      // finally sets loading false
      expect(props.setIsFlowHydrationLoading).toHaveBeenCalledWith(false);
    });

    it('uses raw response when response.data is missing', async () => {
      const raw = { id: 'no-data-wrapper' };
      getFlow.mockResolvedValue(raw);
      unwrapFlowResponse.mockReturnValue({ id: 'unwrapped' });
      const props = makeProps();

      renderHook(() => useFlowHydration(props));

      await waitFor(() => {
        expect(unwrapFlowResponse).toHaveBeenCalledWith(raw);
      });
    });

    it('does not hydrate when unwrapFlowResponse returns falsy', async () => {
      getFlow.mockResolvedValue({ data: {} });
      unwrapFlowResponse.mockReturnValue(null);
      const props = makeProps();

      renderHook(() => useFlowHydration(props));

      await waitFor(() => {
        expect(props.setIsFlowHydrationLoading).toHaveBeenCalledWith(false);
      });
      expect(props.hydrateFlowData).not.toHaveBeenCalled();
    });

    it('shows error toast and logs when getFlow rejects', async () => {
      getFlow.mockRejectedValue(new Error('boom'));
      const props = makeProps();

      renderHook(() => useFlowHydration(props));

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith('Failed to load flow data');
      });
      expect(console.error).toHaveBeenCalled();
      // finally still sets loading false
      expect(props.setIsFlowHydrationLoading).toHaveBeenCalledWith(false);
    });

    it('bails out after unmount: does not hydrate or set loading in async path', async () => {
      let resolveFn;
      getFlow.mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveFn = resolve;
          }),
      );
      unwrapFlowResponse.mockReturnValue({ id: 'x' });
      const props = makeProps();

      const { unmount } = renderHook(() => useFlowHydration(props));

      // initial loading true happened synchronously
      expect(props.setIsFlowHydrationLoading).toHaveBeenCalledWith(true);
      props.setIsFlowHydrationLoading.mockClear();

      unmount();

      await act(async () => {
        resolveFn({ data: { id: 'x' } });
        await Promise.resolve();
      });

      // isMounted is false -> early return, no hydrate, no further loading toggles
      expect(props.hydrateFlowData).not.toHaveBeenCalled();
      expect(props.setIsFlowHydrationLoading).not.toHaveBeenCalledWith(false);
    });
  });

  describe('localStorage load effect', () => {
    it('marks hydrated immediately when shouldUseLocalStorage is false', () => {
      const props = makeProps({ shouldUseLocalStorage: false });
      renderHook(() => useFlowHydration(props));

      expect(props.setHasHydrated).toHaveBeenCalledWith(true);
      expect(props.setNodes).not.toHaveBeenCalled();
      expect(props.setEdges).not.toHaveBeenCalled();
    });

    it('loads stored flow, sets nodes and edges, then marks hydrated', () => {
      window.localStorage.setItem(LS_KEY, '{"some":"json"}');
      loadFlow.mockReturnValue({
        nodes: [{ id: 'n1' }],
        edges: [{ id: 'e1' }],
      });
      const props = makeProps({ shouldUseLocalStorage: true });

      renderHook(() => useFlowHydration(props));

      expect(loadFlow).toHaveBeenCalledWith('{"some":"json"}');
      expect(props.setNodes).toHaveBeenCalledWith([{ id: 'n1' }]);
      expect(props.setEdges).toHaveBeenCalledWith([{ id: 'e1' }]);
      expect(props.setHasHydrated).toHaveBeenCalledWith(true);
    });

    it('skips setNodes when parsed nodes are empty, but still sets edges', () => {
      window.localStorage.setItem(LS_KEY, 'stored');
      loadFlow.mockReturnValue({ nodes: [], edges: [{ id: 'e' }] });
      const props = makeProps({ shouldUseLocalStorage: true });

      renderHook(() => useFlowHydration(props));

      expect(props.setNodes).not.toHaveBeenCalled();
      expect(props.setEdges).toHaveBeenCalledWith([{ id: 'e' }]);
      expect(props.setHasHydrated).toHaveBeenCalledWith(true);
    });

    it('handles parsed with no edges (skips setEdges)', () => {
      window.localStorage.setItem(LS_KEY, 'stored');
      loadFlow.mockReturnValue({ nodes: [{ id: 'a' }] });
      const props = makeProps({ shouldUseLocalStorage: true });

      renderHook(() => useFlowHydration(props));

      expect(props.setNodes).toHaveBeenCalledWith([{ id: 'a' }]);
      expect(props.setEdges).not.toHaveBeenCalled();
      expect(props.setHasHydrated).toHaveBeenCalledWith(true);
    });

    it('does nothing with nodes/edges when nothing is stored but still hydrates', () => {
      const props = makeProps({ shouldUseLocalStorage: true });
      renderHook(() => useFlowHydration(props));

      expect(loadFlow).not.toHaveBeenCalled();
      expect(props.setNodes).not.toHaveBeenCalled();
      expect(props.setEdges).not.toHaveBeenCalled();
      expect(props.setHasHydrated).toHaveBeenCalledWith(true);
    });

    it('catches loadFlow errors, logs, and still marks hydrated', () => {
      window.localStorage.setItem(LS_KEY, 'bad');
      loadFlow.mockImplementation(() => {
        throw new Error('parse fail');
      });
      const props = makeProps({ shouldUseLocalStorage: true });

      renderHook(() => useFlowHydration(props));

      expect(console.error).toHaveBeenCalledWith(
        'Failed to load saved flow',
        expect.any(Error),
      );
      expect(props.setHasHydrated).toHaveBeenCalledWith(true);
    });
  });

  describe('localStorage save effect', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.runOnlyPendingTimers();
      vi.useRealTimers();
    });

    it('does not save when shouldUseLocalStorage is false', () => {
      const props = makeProps({
        shouldUseLocalStorage: false,
        hasHydrated: true,
      });
      renderHook(() => useFlowHydration(props));

      act(() => {
        vi.advanceTimersByTime(400);
      });

      expect(serializeFlow).not.toHaveBeenCalled();
    });

    it('does not save when not yet hydrated', () => {
      const props = makeProps({
        shouldUseLocalStorage: true,
        hasHydrated: false,
      });
      renderHook(() => useFlowHydration(props));

      act(() => {
        vi.advanceTimersByTime(400);
      });

      expect(serializeFlow).not.toHaveBeenCalled();
    });

    it('debounces and persists serialized flow after 300ms', () => {
      const nodes = [{ id: 'n' }];
      const edges = [{ id: 'e' }];
      const props = makeProps({
        shouldUseLocalStorage: true,
        hasHydrated: true,
        nodes,
        edges,
      });

      renderHook(() => useFlowHydration(props));

      // before 300ms nothing is written
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(serializeFlow).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(150);
      });

      expect(serializeFlow).toHaveBeenCalledWith(nodes, edges);
      expect(window.localStorage.getItem(LS_KEY)).toBe('SERIALIZED');
    });

    it('clears pending timer on cleanup so stale save does not fire', () => {
      const props = makeProps({
        shouldUseLocalStorage: true,
        hasHydrated: true,
        nodes: [{ id: 'a' }],
        edges: [],
      });

      const { unmount } = renderHook(() => useFlowHydration(props));
      unmount();

      act(() => {
        vi.advanceTimersByTime(500);
      });

      // timer cleared before firing
      expect(serializeFlow).not.toHaveBeenCalled();
    });
  });
});
