import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useFlowReduxSync } from '../useFlowReduxSync';

const mockDispatch = vi.fn();
vi.mock('@/hooks/useRedux', () => ({ useAppDispatch: () => mockDispatch }));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  resetFlowBuilder: () => ({ type: 'reset' }),
  setActiveFlowId: (id) => ({ type: 'setActiveFlowId', payload: id }),
  setExecutionStartTime: (t) => ({ type: 'setExecutionStartTime', payload: t }),
  setFlowMetadata: (m) => ({ type: 'setFlowMetadata', payload: m }),
  setHasUnsavedChanges: (v) => ({ type: 'setHasUnsavedChanges', payload: v }),
  setIsFlowHydrationLoading: (v) => ({ type: 'setIsFlowHydrationLoading', payload: v }),
  setPageMode: (m) => ({ type: 'setPageMode', payload: m }),
  setSelectedNode: (n) => ({ type: 'setSelectedNode', payload: n }),
}));

vi.mock('../../serialization', () => ({
  sanitizeFlowNodeForRedux: (n) => (n ? { id: n.id } : null),
}));

const META = { name: 'Flow' };

describe('useFlowReduxSync', () => {
  beforeEach(() => vi.clearAllMocks());

  it('dispatches all sync actions on mount', () => {
    renderHook(() =>
      useFlowReduxSync({
        flowId: 'f1',
        pageMode: 'edit',
        selectedNode: { id: 'n1' },
        isFlowHydrationLoading: true,
        hasUnsavedChanges: false,
        flowMetadata: META,
        isExecuting: false,
      })
    );
    const types = mockDispatch.mock.calls.map((c) => c[0].type);
    expect(types).toContain('setActiveFlowId');
    expect(types).toContain('setSelectedNode');
    expect(types).toContain('setIsFlowHydrationLoading');
    expect(types).toContain('setHasUnsavedChanges');
    expect(types).toContain('setFlowMetadata');
    expect(types).toContain('setPageMode');
    expect(types).toContain('setExecutionStartTime');
  });

  it('resets the store on unmount', () => {
    const { unmount } = renderHook(() =>
      useFlowReduxSync({
        flowId: null,
        pageMode: 'view',
        selectedNode: null,
        isFlowHydrationLoading: false,
        hasUnsavedChanges: false,
        flowMetadata: META,
        isExecuting: false,
      })
    );
    mockDispatch.mockClear();
    unmount();
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'reset' });
  });

  it('sets execution start time when executing', () => {
    renderHook(() =>
      useFlowReduxSync({
        flowId: 'f2',
        pageMode: 'edit',
        selectedNode: null,
        isFlowHydrationLoading: false,
        hasUnsavedChanges: true,
        flowMetadata: META,
        isExecuting: true,
      })
    );
    const startCall = mockDispatch.mock.calls.find((c) => c[0].type === 'setExecutionStartTime');
    expect(typeof startCall[0].payload).toBe('number');
  });
});
