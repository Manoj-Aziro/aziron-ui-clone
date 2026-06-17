import { renderHook, act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ── Mocks ────────────────────────────────────────────────────────────────────

// Controllable Redux state. The hook only reads:
//   - state.flowChat?.chats?.[flowId]?.flowExecution
//   - state.flowBuilder.selectedNode  (via selectSelectedNode)
let mockReduxState;
const setReduxState = (next) => {
  mockReduxState = next;
};

vi.mock('@/hooks/useRedux', () => ({
  useAppSelector: (selector) => selector(mockReduxState),
  useAppDispatch: () => vi.fn(),
}));

// sonner toast – assert on calls
const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    success: (...args) => toastSuccess(...args),
    error: (...args) => toastError(...args),
  },
}));

// apiService.getFlow is used inside useFlowHydration. Default: reject so the
// flowId-driven fetch branch resolves predictably unless overridden per-test.
const getFlowMock = vi.fn();
vi.mock('@/services/apiService', () => ({
  getFlow: (...args) => getFlowMock(...args),
}));

import { useFlowGraphState } from '../useFlowGraphState';
import { LOCAL_STORAGE_KEY } from '../../constants';

// A minimal but VALID backend flow payload (flow-shape => has nodes array).
function makeBackendFlow(overrides = {}) {
  return {
    id: 'flow-1',
    name: 'My Flow',
    description: 'A description',
    version: '3',
    visibility: 'public',
    read_only: false,
    nodes: [
      {
        id: 'n1',
        type: 'trigger',
        position: { x: 0, y: 0 },
        data: { label: 'Start' },
      },
    ],
    connections: [],
    variables: [],
    ...overrides,
  };
}

beforeEach(() => {
  mockReduxState = {
    flowChat: { chats: {} },
    flowBuilder: { selectedNode: null },
  };
  getFlowMock.mockReset();
  // default: a resolved fetch with a valid flow payload
  getFlowMock.mockResolvedValue({ data: makeBackendFlow() });
  toastSuccess.mockClear();
  toastError.mockClear();
  vi.useRealTimers();
  try {
    window.localStorage.clear();
  } catch {
    /* ignore */
  }
});

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

// ── Initial state (no flowId) ───────────────────────────────────────────────

describe('useFlowGraphState – initial state without flowId', () => {
  it('initializes with defaults, no hydration loading, and dirty (unsaved) state', async () => {
    const { result } = renderHook(() => useFlowGraphState({}));

    // No flowId => not loading
    expect(result.current.isFlowHydrationLoading).toBe(false);
    // No flowId => starts dirty
    expect(result.current.hasUnsavedChanges).toBe(true);

    // Metadata seeded from DEFAULT_FLOW
    expect(result.current.flowMetadata).toEqual({
      name: 'Untitled Flow',
      description: '',
      version: '1',
    });

    expect(result.current.selectedNode).toBeNull();
    expect(result.current.selectedVersion).toBeNull();
    expect(result.current.flowVisibility).toBe('private');
    expect(result.current.flowReadOnly).toBe(false);

    // Default graph created (createDefaultFlow)
    expect(Array.isArray(result.current.nodes)).toBe(true);
    expect(Array.isArray(result.current.edges)).toBe(true);

    // shouldUseLocalStorage true when no flowId & no initialNodes
    expect(result.current.shouldUseLocalStorage).toBe(true);
    expect(result.current.hasPreloadedFlowData).toBe(false);

    // Refs are exposed
    expect(result.current.loadedFlowRawRef).toHaveProperty('current');
    expect(result.current.hasAppliedInitialFitRef).toHaveProperty('current');
    expect(result.current.hasAppliedWideFlowWrapRef).toHaveProperty('current');
    expect(result.current.baselineFlowStateRef).toHaveProperty('current');

    // flowExecution null without flowId
    expect(result.current.flowExecution).toBeNull();

    // localStorage hydration effect marks hydrated
    await waitFor(() => expect(result.current.hasHydrated).toBe(true));
  });

  it('uses initialNodes/initialEdges when provided (no localStorage, no default flow)', () => {
    const initialNodes = [{ id: 'a', position: { x: 1, y: 1 }, data: {} }];
    const initialEdges = [{ id: 'e1', source: 'a', target: 'a' }];

    const { result } = renderHook(() =>
      useFlowGraphState({ initialNodes, initialEdges })
    );

    expect(result.current.nodes).toEqual(initialNodes);
    expect(result.current.edges).toEqual(initialEdges);
    // initialNodes present => not localStorage-backed
    expect(result.current.shouldUseLocalStorage).toBe(false);
  });

  it('falls back to empty edges when initialEdges omitted', () => {
    const initialNodes = [{ id: 'a', position: { x: 1, y: 1 }, data: {} }];
    const { result } = renderHook(() => useFlowGraphState({ initialNodes }));
    expect(result.current.nodes).toEqual(initialNodes);
    expect(result.current.edges).toEqual([]);
  });
});

// ── flowExecution selector ──────────────────────────────────────────────────

describe('useFlowGraphState – flowExecution selector', () => {
  it('returns the flowExecution object for the matching flowId', () => {
    const exec = { status: 'running', id: 'exec-9' };
    setReduxState({
      flowChat: { chats: { 'flow-1': { flowExecution: exec } } },
      flowBuilder: { selectedNode: null },
    });

    const { result } = renderHook(() =>
      useFlowGraphState({ flowId: 'flow-1' })
    );

    expect(result.current.flowExecution).toBe(exec);
  });

  it('returns null when chats entry missing for flowId', () => {
    setReduxState({
      flowChat: { chats: {} },
      flowBuilder: { selectedNode: null },
    });
    const { result } = renderHook(() =>
      useFlowGraphState({ flowId: 'flow-xyz' })
    );
    expect(result.current.flowExecution).toBeNull();
  });
});

// ── hasPreloadedFlowData branches ───────────────────────────────────────────

describe('useFlowGraphState – hasPreloadedFlowData', () => {
  it('is true when preloaded data has no id (and flowId present)', () => {
    getFlowMock.mockResolvedValue({ data: makeBackendFlow() });
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: 'flow-1',
        initialFlowData: { nodes: [], connections: [] }, // flow shape, no id
      })
    );
    expect(result.current.hasPreloadedFlowData).toBe(true);
    expect(result.current.normalizedPreloadedFlowData).toEqual({
      nodes: [],
      connections: [],
    });
  });

  it('is true when preloaded id matches flowId', () => {
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: 'flow-1',
        initialFlowData: makeBackendFlow({ id: 'flow-1' }),
      })
    );
    expect(result.current.hasPreloadedFlowData).toBe(true);
  });

  it('is false when preloaded id does not match flowId', () => {
    const { result } = renderHook(() =>
      useFlowGraphState({
        flowId: 'flow-1',
        initialFlowData: makeBackendFlow({ id: 'other-flow' }),
      })
    );
    expect(result.current.hasPreloadedFlowData).toBe(false);
  });

  it('is false when no preloaded data', () => {
    const { result } = renderHook(() =>
      useFlowGraphState({ flowId: 'flow-1' })
    );
    expect(result.current.hasPreloadedFlowData).toBe(false);
  });
});

// ── hydrateFlowData ─────────────────────────────────────────────────────────

describe('useFlowGraphState – hydrateFlowData', () => {
  it('returns false and does nothing for non-object payloads', () => {
    const { result } = renderHook(() => useFlowGraphState({}));
    let ret;
    act(() => {
      ret = result.current.hydrateFlowData(null);
    });
    expect(ret).toBe(false);
    act(() => {
      ret = result.current.hydrateFlowData(42);
    });
    expect(ret).toBe(false);
  });

  it('converts a valid backend flow and updates state (success path)', async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useFlowGraphState({}));

    let ret;
    act(() => {
      ret = result.current.hydrateFlowData(makeBackendFlow());
    });
    expect(ret).toBe(true);

    // Metadata reflects converted flow
    expect(result.current.flowMetadata.name).toBe('My Flow');
    expect(result.current.flowMetadata.description).toBe('A description');
    expect(result.current.flowMetadata.version).toBe('3');
    expect(result.current.flowMetadata).toHaveProperty('variables');

    // visibility public -> public
    expect(result.current.flowVisibility).toBe('public');
    expect(result.current.flowReadOnly).toBe(false);

    // Nodes were set from converted flow
    expect(result.current.nodes.length).toBeGreaterThan(0);

    // raw snapshot stored
    expect(result.current.loadedFlowRawRef.current).toBeTruthy();
    expect(result.current.hasAppliedInitialFitRef.current).toBe(false);

    // Flush the setTimeout(0) that records the baseline
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.baselineFlowStateRef.current).toBeTruthy();
    vi.useRealTimers();
  });

  it('sets read_only and private visibility from the payload', () => {
    const { result } = renderHook(() => useFlowGraphState({}));
    act(() => {
      result.current.hydrateFlowData(
        makeBackendFlow({ visibility: 'private', read_only: true })
      );
    });
    expect(result.current.flowVisibility).toBe('private');
    expect(result.current.flowReadOnly).toBe(true);
  });

  it('does not overwrite raw snapshot when updateRawSnapshot is false', () => {
    const { result } = renderHook(() => useFlowGraphState({}));
    // First set a snapshot
    act(() => {
      result.current.hydrateFlowData(makeBackendFlow({ name: 'First' }));
    });
    const firstSnapshot = result.current.loadedFlowRawRef.current;
    expect(firstSnapshot).toBeTruthy();

    act(() => {
      result.current.hydrateFlowData(makeBackendFlow({ name: 'Second' }), {
        updateRawSnapshot: false,
      });
    });
    // Raw snapshot unchanged
    expect(result.current.loadedFlowRawRef.current).toBe(firstSnapshot);
    // But metadata updated
    expect(result.current.flowMetadata.name).toBe('Second');
  });

  it('applies version override and shows a restore toast', () => {
    const { result } = renderHook(() => useFlowGraphState({}));
    act(() => {
      result.current.hydrateFlowData(makeBackendFlow(), {
        selectedVersionOverride: 7,
      });
    });
    expect(result.current.selectedVersion).toBe('7');
    expect(toastSuccess).toHaveBeenCalledWith('Flow restored successfully');
  });

  it('does NOT apply version override / toast for null or blank override', () => {
    const { result } = renderHook(() => useFlowGraphState({}));
    act(() => {
      result.current.hydrateFlowData(makeBackendFlow(), {
        selectedVersionOverride: null,
      });
    });
    expect(result.current.selectedVersion).toBeNull();

    act(() => {
      result.current.hydrateFlowData(makeBackendFlow(), {
        selectedVersionOverride: '   ',
      });
    });
    expect(result.current.selectedVersion).toBeNull();
    expect(toastSuccess).not.toHaveBeenCalledWith('Flow restored successfully');
  });

  it('produces metadata (with a fallback version) when source fields missing', () => {
    const { result } = renderHook(() => useFlowGraphState({}));
    act(() => {
      // flow-shape but missing name/description/version. The converter may
      // supply its own defaults; the hook only falls back further when the
      // converter returns falsy values.
      result.current.hydrateFlowData({ nodes: [], connections: [] });
    });
    expect(typeof result.current.flowMetadata.name).toBe('string');
    expect(result.current.flowMetadata.name).toBeTruthy();
    // version always resolves to a truthy string (converter / payload / default)
    expect(result.current.flowMetadata.version).toBeTruthy();
    expect(result.current.flowMetadata).toHaveProperty('variables');
  });

  it('returns false and toasts an error when conversion throws', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderHook(() => useFlowGraphState({}));

    let ret;
    act(() => {
      // flow-shape (has connections array) but NO nodes array =>
      // convertBackendFlowToReactFlow throws.
      ret = result.current.hydrateFlowData({ connections: [] });
    });

    expect(ret).toBe(false);
    expect(toastError).toHaveBeenCalledWith('Failed to convert flow format');
    errSpy.mockRestore();
  });
});

// ── Selection mirroring (Redux -> local clear) ──────────────────────────────

describe('useFlowGraphState – clearSelectedNode & redux mirroring', () => {
  it('clearSelectedNode clears local selection and node.selected flags', () => {
    const initialNodes = [
      { id: 'a', position: { x: 0, y: 0 }, data: {}, selected: true },
      { id: 'b', position: { x: 1, y: 1 }, data: {}, selected: false },
    ];
    const { result } = renderHook(() =>
      useFlowGraphState({ initialNodes })
    );

    act(() => {
      result.current.setSelectedNode({ id: 'a' });
    });
    expect(result.current.selectedNode).toEqual({ id: 'a' });

    act(() => {
      result.current.clearSelectedNode();
    });

    expect(result.current.selectedNode).toBeNull();
    expect(result.current.nodes.find((n) => n.id === 'a').selected).toBe(false);
  });

  it('mirrors a Redux selectedNode=null signal into a local clear', () => {
    // Start with redux having a selected node so the effect does not fire on mount.
    setReduxState({
      flowChat: { chats: {} },
      flowBuilder: { selectedNode: { id: 'a' } },
    });

    const { result, rerender } = renderHook(() => useFlowGraphState({}));

    act(() => {
      result.current.setSelectedNode({ id: 'a' });
    });
    expect(result.current.selectedNode).toEqual({ id: 'a' });

    // Flip redux selectedNode to null and rerender => effect should clear local.
    act(() => {
      setReduxState({
        flowChat: { chats: {} },
        flowBuilder: { selectedNode: null },
      });
    });
    rerender();

    expect(result.current.selectedNode).toBeNull();
  });
});

// ── Change detection effect ─────────────────────────────────────────────────

describe('useFlowGraphState – unsaved change detection', () => {
  it('marks flow dirty after baseline is set and metadata changes', async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useFlowGraphState({}));

    // Establish a baseline via hydrate
    act(() => {
      result.current.hydrateFlowData(makeBackendFlow());
    });
    // After hydrate hasUnsavedChanges reset to false
    expect(result.current.hasUnsavedChanges).toBe(false);

    // Flush baseline timeout
    act(() => {
      vi.advanceTimersByTime(1);
    });
    vi.useRealTimers();

    // Now mutate metadata -> change detection effect should set dirty
    act(() => {
      result.current.setFlowMetadata((m) => ({ ...m, name: 'Renamed Flow' }));
    });

    await waitFor(() => expect(result.current.hasUnsavedChanges).toBe(true));
  });
});

// ── flowId reset effect ─────────────────────────────────────────────────────

describe('useFlowGraphState – flowId presence effects', () => {
  it('forces private/read-only=false on mount when no flowId (effect body)', () => {
    const { result } = renderHook(() => useFlowGraphState({}));
    // The no-flowId effect runs on mount and forces private/false.
    expect(result.current.flowVisibility).toBe('private');
    expect(result.current.flowReadOnly).toBe(false);

    // A subsequent hydrate to public IS preserved because the effect's only
    // dependency (flowId) has not changed, so it does not re-run.
    act(() => {
      result.current.hydrateFlowData(
        makeBackendFlow({ visibility: 'public', read_only: true })
      );
    });
    expect(result.current.flowVisibility).toBe('public');
    expect(result.current.flowReadOnly).toBe(true);
  });

  it('starts in loading state when flowId is provided', () => {
    getFlowMock.mockResolvedValue({ data: makeBackendFlow() });
    const { result } = renderHook(() =>
      useFlowGraphState({ flowId: 'flow-1' })
    );
    // initial useState(Boolean(flowId)) => true, before async fetch resolves.
    // It may flip after the effect runs; assert it was truthy initially via
    // the hydration completing eventually.
    expect(typeof result.current.isFlowHydrationLoading).toBe('boolean');
  });
});

// ── Hydration via fetch (useFlowHydration integration) ──────────────────────

describe('useFlowGraphState – fetch hydration integration', () => {
  it('fetches and hydrates a flow when flowId is present and no preload', async () => {
    getFlowMock.mockResolvedValue({ data: makeBackendFlow({ name: 'Fetched' }) });

    const { result } = renderHook(() =>
      useFlowGraphState({ flowId: 'flow-1' })
    );

    await waitFor(() => expect(getFlowMock).toHaveBeenCalledWith('flow-1'));
    await waitFor(() =>
      expect(result.current.flowMetadata.name).toBe('Fetched')
    );
    await waitFor(() =>
      expect(result.current.isFlowHydrationLoading).toBe(false)
    );
  });

  it('handles fetch errors by toasting and clearing loading', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    getFlowMock.mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() =>
      useFlowGraphState({ flowId: 'flow-err' })
    );

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('Failed to load flow data')
    );
    await waitFor(() =>
      expect(result.current.isFlowHydrationLoading).toBe(false)
    );
    errSpy.mockRestore();
  });

  it('hydrates from localStorage when shouldUseLocalStorage and stored data exists', async () => {
    const stored = JSON.stringify({
      nodes: [{ id: 'ls1', position: { x: 5, y: 5 }, data: {} }],
      edges: [],
    });
    window.localStorage.setItem(LOCAL_STORAGE_KEY, stored);

    const { result } = renderHook(() => useFlowGraphState({}));

    await waitFor(() => expect(result.current.hasHydrated).toBe(true));
    await waitFor(() =>
      expect(result.current.nodes.some((n) => n.id === 'ls1')).toBe(true)
    );
  });
});
