import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowGraphState } from '../useFlowGraphState';

const mocks = vi.hoisted(() => ({
  selectorState: {
    flowChat: { chats: {} },
    flowBuilder: { selectedNode: null },
  },
  hydrationSpy: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useSelector: (selector) => selector(mocks.selectorState),
  useDispatch: () => vi.fn(),
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  selectSelectedNode: (state) => state.flowBuilder.selectedNode,
}));

vi.mock('../useFlowHydration', () => ({
  useFlowHydration: (args) => mocks.hydrationSpy(args),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('../../constants', () => ({
  DEFAULT_FLOW: { name: 'Untitled Flow', description: '', version: '1' },
}));

vi.mock('../../utils', () => ({
  buildBackendFlowPayload: vi.fn(() => ({ payload: true })),
  convertBackendFlowToReactFlow: vi.fn((data) => ({
    nodes: data.nodes || [{ id: 'x', position: { x: 0, y: 0 }, data: {} }],
    edges: data.edges || [],
    name: data.name,
    description: data.description,
    version: data.version,
  })),
  createDefaultFlow: vi.fn(() => ({ nodes: [], edges: [] })),
  unwrapFlowResponse: vi.fn((p) => p),
  normalizeFlowVariables: vi.fn(() => []),
}));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
});

describe('useFlowGraphState', () => {
  it('initializes default state for a new flow (no flowId)', () => {
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: null,
        initialNodes: null,
        initialEdges: null,
        initialFlowData: null,
      })
    );
    expect(result.current.isFlowHydrationLoading).toBe(false);
    expect(result.current.hasUnsavedChanges).toBe(true);
    expect(result.current.flowVisibility).toBe('private');
    expect(result.current.shouldUseLocalStorage).toBe(true);
    expect(mocks.hydrationSpy).toHaveBeenCalled();
  });

  it('uses provided initial nodes/edges', () => {
    const initialNodes = [{ id: 'n1', position: { x: 0, y: 0 }, data: {} }];
    const { result } = renderHook(() =>
      useFlowGraphState({ flowId: null, initialNodes, initialEdges: [], initialFlowData: null })
    );
    expect(result.current.nodes).toEqual(initialNodes);
    expect(result.current.shouldUseLocalStorage).toBe(false);
  });

  it('flags hydration loading and preloaded data when flowId present', () => {
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: 'flow-1',
        initialNodes: null,
        initialEdges: null,
        initialFlowData: { id: 'flow-1', name: 'My Flow' },
      })
    );
    expect(result.current.isFlowHydrationLoading).toBe(true);
    expect(result.current.hasPreloadedFlowData).toBe(true);
  });

  it('hydrates a flow payload into nodes, edges and metadata', () => {
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: 'flow-1',
        initialNodes: null,
        initialEdges: null,
        initialFlowData: null,
      })
    );
    let outcome;
    act(() => {
      outcome = result.current.hydrateFlowData(
        {
          name: 'Hydrated',
          description: 'desc',
          nodes: [{ id: 'h', position: { x: 1, y: 1 }, data: {} }],
          edges: [],
          visibility: 'public',
        },
        { selectedVersionOverride: '3' }
      );
    });
    expect(outcome).toBe(true);
    expect(result.current.flowMetadata.name).toBe('Hydrated');
    expect(result.current.flowVisibility).toBe('public');
    expect(result.current.selectedVersion).toBe('3');
    act(() => vi.advanceTimersByTime(10));
  });

  it('returns false for invalid hydration payloads', () => {
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: 'flow-1',
        initialNodes: null,
        initialEdges: null,
        initialFlowData: null,
      })
    );
    let outcome;
    act(() => {
      outcome = result.current.hydrateFlowData(null);
    });
    expect(outcome).toBe(false);
  });

  it('clears the selected node', () => {
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: null,
        initialNodes: null,
        initialEdges: null,
        initialFlowData: null,
      })
    );
    act(() => result.current.setSelectedNode({ id: 'n1', data: {} }));
    expect(result.current.selectedNode).not.toBeNull();
    act(() => result.current.clearSelectedNode());
    expect(result.current.selectedNode).toBeNull();
  });

  it('reads flowExecution from the redux slice', () => {
    mocks.selectorState.flowChat.chats['flow-9'] = {
      flowExecution: { flowStatus: 'running' },
    };
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: 'flow-9',
        initialNodes: null,
        initialEdges: null,
        initialFlowData: null,
      })
    );
    expect(result.current.flowExecution).toEqual({ flowStatus: 'running' });
  });

  it('treats preloaded data without an id as valid hydration data', () => {
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: 'flow-1',
        initialNodes: null,
        initialEdges: null,
        initialFlowData: { name: 'No Id Flow' },
      })
    );
    expect(result.current.hasPreloadedFlowData).toBe(true);
  });

  it('rejects preloaded data whose id does not match the route flowId', () => {
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: 'flow-1',
        initialNodes: null,
        initialEdges: null,
        initialFlowData: { id: 'other-flow', name: 'Mismatch' },
      })
    );
    expect(result.current.hasPreloadedFlowData).toBe(false);
  });

  it('skips the restore toast when no version override is provided', async () => {
    const { toast } = await import('sonner');
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: 'flow-1',
        initialNodes: null,
        initialEdges: null,
        initialFlowData: null,
      })
    );
    act(() => {
      result.current.hydrateFlowData({ name: 'NoVersion', nodes: [], edges: [] });
    });
    act(() => vi.advanceTimersByTime(10));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('does not update the raw snapshot when updateRawSnapshot is false', () => {
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: 'flow-1',
        initialNodes: null,
        initialEdges: null,
        initialFlowData: null,
      })
    );
    act(() => {
      result.current.hydrateFlowData(
        { name: 'NoSnap', nodes: [], edges: [] },
        { updateRawSnapshot: false }
      );
    });
    expect(result.current.loadedFlowRawRef.current).toBeNull();
    act(() => vi.advanceTimersByTime(10));
  });

  it('returns false and toasts when conversion throws', async () => {
    const utils = await import('../../utils');
    const { toast } = await import('sonner');
    utils.convertBackendFlowToReactFlow.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: 'flow-1',
        initialNodes: null,
        initialEdges: null,
        initialFlowData: null,
      })
    );
    let outcome;
    act(() => {
      outcome = result.current.hydrateFlowData({ name: 'Bad', nodes: [], edges: [] });
    });
    expect(outcome).toBe(false);
    expect(toast.error).toHaveBeenCalledWith('Failed to convert flow format');
  });

  it('runs change detection when nodes change after a baseline is set', async () => {
    const utils = await import('../../utils');
    // Baseline serialises to one payload; after the edit a different payload so
    // the change-detection effect flips hasUnsavedChanges to true. flowId=null
    // keeps isFlowHydrationLoading false so the effect is not short-circuited.
    utils.buildBackendFlowPayload.mockReturnValue({ payload: 'baseline' });
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: null,
        initialNodes: null,
        initialEdges: null,
        initialFlowData: null,
      })
    );
    act(() => {
      result.current.hydrateFlowData({ name: 'Base', nodes: [], edges: [] });
    });
    // Let the setTimeout(0) baseline snapshot settle.
    act(() => vi.advanceTimersByTime(10));
    // Now make subsequent serialisations differ from the baseline.
    utils.buildBackendFlowPayload.mockReturnValue({ payload: 'edited' });
    act(() => {
      result.current.setNodes([{ id: 'new', position: { x: 5, y: 5 }, data: {} }]);
    });
    expect(result.current.hasUnsavedChanges).toBe(true);
    // Restore default behaviour for other tests.
    utils.buildBackendFlowPayload.mockReturnValue({ payload: true });
  });

  it('ignores serialisation errors in change detection', async () => {
    const utils = await import('../../utils');
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: null,
        initialNodes: null,
        initialEdges: null,
        initialFlowData: null,
      })
    );
    act(() => {
      result.current.hydrateFlowData({ name: 'Base', nodes: [], edges: [] });
    });
    act(() => vi.advanceTimersByTime(10));
    // Throw during the change-detection serialisation; effect must swallow it.
    utils.buildBackendFlowPayload.mockImplementationOnce(() => {
      throw new Error('serialise fail');
    });
    expect(() =>
      act(() => {
        result.current.setNodes([{ id: 'x2', position: { x: 1, y: 1 }, data: {} }]);
      })
    ).not.toThrow();
    utils.buildBackendFlowPayload.mockReturnValue({ payload: true });
  });

  it('clears the selected node when redux selection goes null', () => {
    // Start with a non-null redux selection so the cleanup effect does not fire
    // on mount, then flip it to null to trigger the mirror-to-null path.
    mocks.selectorState.flowBuilder.selectedNode = { id: 'redux-node' };
    const { result, rerender } = renderHook(() =>
      useFlowGraphState({
        flowId: null,
        initialNodes: null,
        initialEdges: null,
        initialFlowData: null,
      })
    );
    act(() => result.current.setSelectedNode({ id: 'n1', data: {} }));
    expect(result.current.selectedNode).not.toBeNull();
    // Redux selection transitions to null → the effect mirrors null back.
    mocks.selectorState.flowBuilder.selectedNode = null;
    act(() => rerender());
    expect(result.current.selectedNode).toBeNull();
  });

  it('resets visibility and read-only state when flowId is absent', () => {
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: null,
        initialNodes: null,
        initialEdges: null,
        initialFlowData: null,
      })
    );
    expect(result.current.flowVisibility).toBe('private');
    expect(result.current.flowReadOnly).toBe(false);
  });
});
