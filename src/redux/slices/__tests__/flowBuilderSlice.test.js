import { describe, expect, it } from 'vitest';

import reducer, {
  setActiveFlowId,
  setPageMode,
  setSelectedNode,
  setIsFlowHydrationLoading,
  setHasUnsavedChanges,
  setFlowMetadata,
  setExecutionStartTime,
  setPanelDock,
  setBuilderSidebarTab,
  setExecutionHistory,
  setFlowOverview,
  setFlowExecutionsRaw,
  resetFlowBuilder,
  selectActiveFlowId,
  selectPageMode,
  selectSelectedNode,
  selectIsFlowHydrationLoading,
  selectHasUnsavedChanges,
  selectFlowMetadata,
  selectFlowMetadataName,
  selectExecutionStartTime,
  selectPanelDock,
  selectBuilderSidebarTab,
  selectExecutionHistory,
  selectFlowOverview,
  selectFlowExecutionsRaw,
} from '../flowBuilderSlice';

const init = () => reducer(undefined, { type: '@@INIT' });

describe('flowBuilderSlice reducers', () => {
  it('initial state', () => {
    const s = init();
    expect(s.activeFlowId).toBeNull();
    expect(s.pageMode).toBe('view');
    expect(s.panelDock).toBe('right');
    expect(s.builderSidebarTab).toBe('node');
    expect(s.flowMetadata).toEqual({ name: '', description: '' });
  });

  it('setActiveFlowId resets transient state when changing flow and sets loading', () => {
    let s = init();
    s = reducer(s, setSelectedNode({ id: 'n1' }));
    s = reducer(s, setHasUnsavedChanges(true));
    s = reducer(s, setExecutionStartTime(123));

    s = reducer(s, setActiveFlowId('flow-1'));
    expect(s.activeFlowId).toBe('flow-1');
    expect(s.selectedNode).toBeNull();
    expect(s.hasUnsavedChanges).toBe(false);
    expect(s.executionStartTime).toBeNull();
    expect(s.isFlowHydrationLoading).toBe(true);
  });

  it('setActiveFlowId(null) clears loading and id', () => {
    let s = reducer(init(), setActiveFlowId('flow-1'));
    s = reducer(s, setActiveFlowId(null));
    expect(s.activeFlowId).toBeNull();
    expect(s.isFlowHydrationLoading).toBe(false);
  });

  it('setActiveFlowId with same id does not reset transient state', () => {
    let s = reducer(init(), setActiveFlowId('flow-1'));
    s = reducer(s, setSelectedNode({ id: 'n9' }));
    s = reducer(s, setActiveFlowId('flow-1')); // same id
    expect(s.selectedNode).toEqual({ id: 'n9' }); // preserved
  });

  it('setActiveFlowId undefined coerces to null', () => {
    const s = reducer(init(), setActiveFlowId(undefined));
    expect(s.activeFlowId).toBeNull();
  });

  it('setPageMode / setSelectedNode (null coercion)', () => {
    let s = reducer(init(), setPageMode('edit'));
    expect(s.pageMode).toBe('edit');
    s = reducer(s, setSelectedNode({ id: 'x' }));
    expect(s.selectedNode).toEqual({ id: 'x' });
    s = reducer(s, setSelectedNode(undefined));
    expect(s.selectedNode).toBeNull();
  });

  it('boolean coercion setters', () => {
    let s = reducer(init(), setIsFlowHydrationLoading('truthy'));
    expect(s.isFlowHydrationLoading).toBe(true);
    s = reducer(s, setIsFlowHydrationLoading(0));
    expect(s.isFlowHydrationLoading).toBe(false);
    s = reducer(s, setHasUnsavedChanges(1));
    expect(s.hasUnsavedChanges).toBe(true);
  });

  it('setFlowMetadata merges fields', () => {
    let s = reducer(init(), setFlowMetadata({ name: 'My Flow' }));
    expect(s.flowMetadata).toEqual({ name: 'My Flow', description: '' });
    s = reducer(s, setFlowMetadata({ description: 'desc' }));
    expect(s.flowMetadata).toEqual({ name: 'My Flow', description: 'desc' });
  });

  it('setExecutionStartTime (value + null)', () => {
    let s = reducer(init(), setExecutionStartTime(999));
    expect(s.executionStartTime).toBe(999);
    s = reducer(s, setExecutionStartTime(null));
    expect(s.executionStartTime).toBeNull();
    s = reducer(s, setExecutionStartTime(undefined));
    expect(s.executionStartTime).toBeNull();
  });

  it('setPanelDock / setBuilderSidebarTab (default fallback)', () => {
    let s = reducer(init(), setPanelDock('float'));
    expect(s.panelDock).toBe('float');
    s = reducer(s, setBuilderSidebarTab('chat'));
    expect(s.builderSidebarTab).toBe('chat');
    s = reducer(s, setBuilderSidebarTab(undefined));
    expect(s.builderSidebarTab).toBe('node');
  });

  it('setExecutionHistory accepts arrays, else []', () => {
    let s = reducer(init(), setExecutionHistory([{ id: 1 }]));
    expect(s.executionHistory).toEqual([{ id: 1 }]);
    s = reducer(s, setExecutionHistory('not-array'));
    expect(s.executionHistory).toEqual([]);
  });

  it('setFlowOverview / setFlowExecutionsRaw (null coercion)', () => {
    let s = reducer(init(), setFlowOverview({ id: 'o' }));
    expect(s.flowOverview).toEqual({ id: 'o' });
    s = reducer(s, setFlowOverview(undefined));
    expect(s.flowOverview).toBeNull();

    s = reducer(s, setFlowExecutionsRaw({ raw: 1 }));
    expect(s.flowExecutionsRaw).toEqual({ raw: 1 });
    s = reducer(s, setFlowExecutionsRaw(undefined));
    expect(s.flowExecutionsRaw).toBeNull();
  });

  it('resetFlowBuilder returns initial state', () => {
    let s = reducer(init(), setPageMode('edit'));
    s = reducer(s, setActiveFlowId('f'));
    s = reducer(s, resetFlowBuilder());
    expect(s.pageMode).toBe('view');
    expect(s.activeFlowId).toBeNull();
  });
});

describe('flowBuilderSlice selectors', () => {
  it('read each slice field', () => {
    const state = {
      flowBuilder: {
        activeFlowId: 'f1',
        pageMode: 'edit',
        selectedNode: { id: 'n' },
        isFlowHydrationLoading: true,
        hasUnsavedChanges: true,
        flowMetadata: { name: 'Flow', description: 'd' },
        executionStartTime: 42,
        panelDock: 'left',
        builderSidebarTab: 'execute',
        executionHistory: [{ id: 1 }],
        flowOverview: { id: 'o' },
        flowExecutionsRaw: { raw: true },
      },
    };
    expect(selectActiveFlowId(state)).toBe('f1');
    expect(selectPageMode(state)).toBe('edit');
    expect(selectSelectedNode(state)).toEqual({ id: 'n' });
    expect(selectIsFlowHydrationLoading(state)).toBe(true);
    expect(selectHasUnsavedChanges(state)).toBe(true);
    expect(selectFlowMetadata(state)).toEqual({ name: 'Flow', description: 'd' });
    expect(selectFlowMetadataName(state)).toBe('Flow');
    expect(selectExecutionStartTime(state)).toBe(42);
    expect(selectPanelDock(state)).toBe('left');
    expect(selectBuilderSidebarTab(state)).toBe('execute');
    expect(selectExecutionHistory(state)).toEqual([{ id: 1 }]);
    expect(selectFlowOverview(state)).toEqual({ id: 'o' });
    expect(selectFlowExecutionsRaw(state)).toEqual({ raw: true });
  });
});
