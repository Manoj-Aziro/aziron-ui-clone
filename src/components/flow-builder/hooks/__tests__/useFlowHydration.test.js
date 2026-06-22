import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { useFlowHydration } from '../useFlowHydration';

const mocks = vi.hoisted(() => ({
  getFlow: vi.fn(),
  toastError: vi.fn(),
  serializeFlow: vi.fn(() => 'SERIALIZED'),
  loadFlow: vi.fn(),
  unwrapFlowResponse: vi.fn((p) => p),
}));

vi.mock('@/services/apiService', () => ({
  getFlow: (...a) => mocks.getFlow(...a),
}));

vi.mock('sonner', () => ({
  toast: { error: (...a) => mocks.toastError(...a) },
}));

vi.mock('../../utils', () => ({
  serializeFlow: (...a) => mocks.serializeFlow(...a),
  loadFlow: (...a) => mocks.loadFlow(...a),
  unwrapFlowResponse: (...a) => mocks.unwrapFlowResponse(...a),
}));

vi.mock('../../constants', () => ({
  LOCAL_STORAGE_KEY: 'test-flow-key',
}));

// Stable references for hook deps to avoid render loops
const EMPTY_NODES = [];
const EMPTY_EDGES = [];

const makeArgs = (overrides = {}) => ({
  flowId: null,
  hasPreloadedFlowData: false,
  normalizedPreloadedFlowData: null,
  hydrateFlowData: vi.fn(),
  setIsFlowHydrationLoading: vi.fn(),
  setSelectedVersion: vi.fn(),
  loadedFlowRawRef: { current: null },
  shouldUseLocalStorage: false,
  hasHydrated: true,
  setHasHydrated: vi.fn(),
  setNodes: vi.fn(),
  setEdges: vi.fn(),
  nodes: EMPTY_NODES,
  edges: EMPTY_EDGES,
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.unwrapFlowResponse.mockImplementation((p) => p);
  mocks.serializeFlow.mockReturnValue('SERIALIZED');
  window.localStorage.clear();
});

describe('useFlowHydration', () => {
  it('clears state when there is no flowId', async () => {
    const args = makeArgs({ flowId: null });
    renderHook(() => useFlowHydration(args));

    await waitFor(() => {
      expect(args.setIsFlowHydrationLoading).toHaveBeenCalledWith(false);
    });
    expect(args.setSelectedVersion).toHaveBeenCalledWith(null);
    expect(args.loadedFlowRawRef.current).toBeNull();
    expect(mocks.getFlow).not.toHaveBeenCalled();
  });

  it('fetches the flow and hydrates when flowId is present', async () => {
    mocks.getFlow.mockResolvedValue({ data: { nodes: [{ id: 'n1' }] } });
    const args = makeArgs({ flowId: 'flow-99' });
    renderHook(() => useFlowHydration(args));

    await waitFor(() => {
      expect(args.hydrateFlowData).toHaveBeenCalled();
    });
    expect(mocks.getFlow).toHaveBeenCalledWith('flow-99');
    expect(args.hydrateFlowData).toHaveBeenCalledWith(
      { nodes: [{ id: 'n1' }] },
      { showSuccessToast: true }
    );
    // loading flag toggled on then off
    expect(args.setIsFlowHydrationLoading).toHaveBeenCalledWith(true);
    expect(args.setIsFlowHydrationLoading).toHaveBeenCalledWith(false);
  });

  it('uses the raw response when no .data field exists', async () => {
    mocks.getFlow.mockResolvedValue({ nodes: [{ id: 'raw' }] });
    const args = makeArgs({ flowId: 'flow-raw' });
    renderHook(() => useFlowHydration(args));

    await waitFor(() => {
      expect(args.hydrateFlowData).toHaveBeenCalled();
    });
    expect(mocks.unwrapFlowResponse).toHaveBeenCalledWith({ nodes: [{ id: 'raw' }] });
  });

  it('skips hydration when the unwrapped payload is empty', async () => {
    mocks.getFlow.mockResolvedValue({ data: null });
    mocks.unwrapFlowResponse.mockReturnValue(null);
    const args = makeArgs({ flowId: 'flow-empty' });
    renderHook(() => useFlowHydration(args));

    await waitFor(() => {
      expect(args.setIsFlowHydrationLoading).toHaveBeenCalledWith(false);
    });
    expect(args.hydrateFlowData).not.toHaveBeenCalled();
  });

  it('shows an error toast when the fetch fails', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.getFlow.mockRejectedValue(new Error('boom'));
    const args = makeArgs({ flowId: 'flow-err' });
    renderHook(() => useFlowHydration(args));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith('Failed to load flow data');
    });
    expect(args.setIsFlowHydrationLoading).toHaveBeenCalledWith(false);
    errSpy.mockRestore();
  });

  it('marks hydrated without reading storage when local storage is disabled', () => {
    const args = makeArgs({ shouldUseLocalStorage: false });
    renderHook(() => useFlowHydration(args));
    expect(args.setHasHydrated).toHaveBeenCalledWith(true);
  });

  it('loads nodes and edges from local storage when enabled', () => {
    window.localStorage.setItem('test-flow-key', 'STORED_VALUE');
    mocks.loadFlow.mockReturnValue({
      nodes: [{ id: 's1' }],
      edges: [{ id: 'e1' }],
    });
    const args = makeArgs({ shouldUseLocalStorage: true });
    renderHook(() => useFlowHydration(args));

    expect(mocks.loadFlow).toHaveBeenCalledWith('STORED_VALUE');
    expect(args.setNodes).toHaveBeenCalledWith([{ id: 's1' }]);
    expect(args.setEdges).toHaveBeenCalledWith([{ id: 'e1' }]);
    expect(args.setHasHydrated).toHaveBeenCalledWith(true);
  });

  it('does not set nodes when stored flow has no nodes', () => {
    window.localStorage.setItem('test-flow-key', 'STORED_VALUE');
    mocks.loadFlow.mockReturnValue({ nodes: [], edges: undefined });
    const args = makeArgs({ shouldUseLocalStorage: true });
    renderHook(() => useFlowHydration(args));

    expect(args.setNodes).not.toHaveBeenCalled();
    expect(args.setEdges).not.toHaveBeenCalled();
    expect(args.setHasHydrated).toHaveBeenCalledWith(true);
  });

  it('handles local storage parse errors gracefully', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    window.localStorage.setItem('test-flow-key', 'STORED_VALUE');
    mocks.loadFlow.mockImplementation(() => {
      throw new Error('parse fail');
    });
    const args = makeArgs({ shouldUseLocalStorage: true });
    renderHook(() => useFlowHydration(args));

    expect(errSpy).toHaveBeenCalled();
    expect(args.setHasHydrated).toHaveBeenCalledWith(true);
    errSpy.mockRestore();
  });

  it('does nothing on the persistence effect when storage is disabled', () => {
    vi.useFakeTimers();
    const args = makeArgs({ shouldUseLocalStorage: false, hasHydrated: true });
    renderHook(() => useFlowHydration(args));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(mocks.serializeFlow).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('debounces a localStorage save when storage is enabled and hydrated', () => {
    vi.useFakeTimers();
    const setItemSpy = vi.spyOn(window.localStorage, 'setItem');
    const args = makeArgs({
      shouldUseLocalStorage: true,
      hasHydrated: true,
      nodes: EMPTY_NODES,
      edges: EMPTY_EDGES,
    });
    renderHook(() => useFlowHydration(args));

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(mocks.serializeFlow).toHaveBeenCalledWith(EMPTY_NODES, EMPTY_EDGES);
    expect(setItemSpy).toHaveBeenCalledWith('test-flow-key', 'SERIALIZED');
    setItemSpy.mockRestore();
    vi.useRealTimers();
  });

  it('does not persist before hydration completes', () => {
    vi.useFakeTimers();
    const args = makeArgs({ shouldUseLocalStorage: true, hasHydrated: false });
    renderHook(() => useFlowHydration(args));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(mocks.serializeFlow).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
