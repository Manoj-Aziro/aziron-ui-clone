import { createElement } from 'react';
import { renderHook, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowReduxSync } from '../useFlowReduxSync';
import flowBuilderReducer, {
  selectActiveFlowId,
  selectPageMode,
  selectSelectedNode,
  selectIsFlowHydrationLoading,
  selectHasUnsavedChanges,
  selectFlowMetadata,
  selectExecutionStartTime,
} from '@/redux/slices/flowBuilderSlice';

// Build a fresh real store so dispatched actions actually mutate state and we
// can assert observable behavior through the slice selectors.
function makeStore() {
  return configureStore({
    reducer: { flowBuilder: flowBuilderReducer },
  });
}

function makeWrapper(store) {
  return function Wrapper({ children }) {
    return createElement(Provider, { store }, children);
  };
}

function defaultProps(overrides = {}) {
  return {
    flowId: 'flow-1',
    pageMode: 'edit',
    selectedNode: null,
    isFlowHydrationLoading: false,
    hasUnsavedChanges: false,
    flowMetadata: { name: 'My Flow', description: 'desc' },
    isExecuting: false,
    ...overrides,
  };
}

describe('useFlowReduxSync', () => {
  let store;

  beforeEach(() => {
    store = makeStore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns nothing (pure side-effect hook)', () => {
    const { result } = renderHook(() => useFlowReduxSync(defaultProps()), {
      wrapper: makeWrapper(store),
    });
    expect(result.current).toBeUndefined();
  });

  it('syncs all initial props into the redux slice on mount', () => {
    renderHook(
      () =>
        useFlowReduxSync(
          defaultProps({
            flowId: 'flow-42',
            pageMode: 'edit',
            selectedNode: null,
            isFlowHydrationLoading: true,
            hasUnsavedChanges: true,
            flowMetadata: { name: 'Alpha', description: 'beta' },
            isExecuting: false,
          })
        ),
      { wrapper: makeWrapper(store) }
    );

    const state = store.getState();
    expect(selectActiveFlowId(state)).toBe('flow-42');
    expect(selectPageMode(state)).toBe('edit');
    expect(selectHasUnsavedChanges(state)).toBe(true);
    expect(selectIsFlowHydrationLoading(state)).toBe(true);
    expect(selectFlowMetadata(state)).toEqual({ name: 'Alpha', description: 'beta' });
    expect(selectExecutionStartTime(state)).toBeNull();
  });

  it('dispatches null active flow id when flowId is null', () => {
    renderHook(() => useFlowReduxSync(defaultProps({ flowId: null })), {
      wrapper: makeWrapper(store),
    });
    expect(selectActiveFlowId(store.getState())).toBeNull();
  });

  it('dispatches null active flow id when flowId is undefined', () => {
    renderHook(() => useFlowReduxSync(defaultProps({ flowId: undefined })), {
      wrapper: makeWrapper(store),
    });
    expect(selectActiveFlowId(store.getState())).toBeNull();
  });

  it('sanitizes the selectedNode before storing it (strips non-serializable data keys)', () => {
    // The slice stores whatever sanitizeFlowNodeForRedux returns. We assert the
    // shape is preserved and `data` is an object (sanitized), not the raw node.
    const node = {
      id: 'n1',
      type: 'agent',
      position: { x: 1, y: 2 },
      data: { label: 'Node', onChange: () => {} },
    };
    renderHook(() => useFlowReduxSync(defaultProps({ selectedNode: node })), {
      wrapper: makeWrapper(store),
    });

    const stored = selectSelectedNode(store.getState());
    expect(stored).not.toBeNull();
    expect(stored.id).toBe('n1');
    expect(stored.type).toBe('agent');
    expect(stored.data).toBeTypeOf('object');
  });

  it('stores null selectedNode when given a non-object node', () => {
    renderHook(() => useFlowReduxSync(defaultProps({ selectedNode: undefined })), {
      wrapper: makeWrapper(store),
    });
    expect(selectSelectedNode(store.getState())).toBeNull();
  });

  it('sets executionStartTime to a timestamp when isExecuting is true', () => {
    const now = 1_700_000_000_000;
    vi.spyOn(Date, 'now').mockReturnValue(now);

    renderHook(() => useFlowReduxSync(defaultProps({ isExecuting: true })), {
      wrapper: makeWrapper(store),
    });

    expect(selectExecutionStartTime(store.getState())).toBe(now);
  });

  it('clears executionStartTime (null) when isExecuting is false', () => {
    renderHook(() => useFlowReduxSync(defaultProps({ isExecuting: false })), {
      wrapper: makeWrapper(store),
    });
    expect(selectExecutionStartTime(store.getState())).toBeNull();
  });

  it('re-dispatches updated props on re-render and reacts to dependency changes', () => {
    const now = 1_700_000_111_111;
    vi.spyOn(Date, 'now').mockReturnValue(now);

    const { rerender } = renderHook((props) => useFlowReduxSync(props), {
      wrapper: makeWrapper(store),
      initialProps: defaultProps({
        pageMode: 'view',
        hasUnsavedChanges: false,
        isFlowHydrationLoading: false,
        isExecuting: false,
        flowMetadata: { name: 'First' },
      }),
    });

    expect(selectPageMode(store.getState())).toBe('view');
    expect(selectExecutionStartTime(store.getState())).toBeNull();

    act(() => {
      rerender(
        defaultProps({
          pageMode: 'edit',
          hasUnsavedChanges: true,
          isFlowHydrationLoading: true,
          isExecuting: true,
          flowMetadata: { name: 'Second' },
        })
      );
    });

    const state = store.getState();
    expect(selectPageMode(state)).toBe('edit');
    expect(selectHasUnsavedChanges(state)).toBe(true);
    expect(selectIsFlowHydrationLoading(state)).toBe(true);
    expect(selectExecutionStartTime(state)).toBe(now);
    expect(selectFlowMetadata(state).name).toBe('Second');
  });

  it('resets the flow builder slice on unmount', () => {
    const { unmount } = renderHook(
      () =>
        useFlowReduxSync(
          defaultProps({
            flowId: 'flow-9',
            pageMode: 'edit',
            hasUnsavedChanges: true,
          })
        ),
      { wrapper: makeWrapper(store) }
    );

    // Sanity: slice was populated.
    expect(selectActiveFlowId(store.getState())).toBe('flow-9');
    expect(selectHasUnsavedChanges(store.getState())).toBe(true);

    act(() => {
      unmount();
    });

    // resetFlowBuilder returns initialState.
    const state = store.getState();
    expect(selectActiveFlowId(state)).toBeNull();
    expect(selectPageMode(state)).toBe('view');
    expect(selectHasUnsavedChanges(state)).toBe(false);
    expect(selectExecutionStartTime(state)).toBeNull();
  });

  it('re-registers active flow id when flowId changes between renders', () => {
    const { rerender } = renderHook((props) => useFlowReduxSync(props), {
      wrapper: makeWrapper(store),
      initialProps: defaultProps({ flowId: 'flow-a' }),
    });
    expect(selectActiveFlowId(store.getState())).toBe('flow-a');

    act(() => {
      rerender(defaultProps({ flowId: 'flow-b' }));
    });
    expect(selectActiveFlowId(store.getState())).toBe('flow-b');
  });

  it('uses the dispatch from useAppDispatch (real store wiring)', () => {
    const dispatchSpy = vi.spyOn(store, 'dispatch');
    renderHook(() => useFlowReduxSync(defaultProps()), {
      wrapper: makeWrapper(store),
    });
    // All seven effects dispatch at least once on mount.
    expect(dispatchSpy).toHaveBeenCalled();
    const actionTypes = dispatchSpy.mock.calls.map((c) => c[0]?.type);
    expect(actionTypes).toContain('flowBuilder/setActiveFlowId');
    expect(actionTypes).toContain('flowBuilder/setSelectedNode');
    expect(actionTypes).toContain('flowBuilder/setIsFlowHydrationLoading');
    expect(actionTypes).toContain('flowBuilder/setHasUnsavedChanges');
    expect(actionTypes).toContain('flowBuilder/setFlowMetadata');
    expect(actionTypes).toContain('flowBuilder/setPageMode');
    expect(actionTypes).toContain('flowBuilder/setExecutionStartTime');
  });
});
