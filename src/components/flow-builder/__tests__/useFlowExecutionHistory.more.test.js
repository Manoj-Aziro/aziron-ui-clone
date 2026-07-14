import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowExecutionHistory } from '../hooks/useFlowExecutionHistory';

const mockDispatch = vi.fn();
const mockGetFlowExecutions = vi.fn();
const mockGetExecutionDetail = vi.fn();
const mockGetExecutionConversation = vi.fn();
const mockStopExecution = vi.fn();
const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();

vi.mock('@/services/apiService', () => ({
  getFlowExecutions: (...args) => mockGetFlowExecutions(...args),
  getExecutionDetail: (...args) => mockGetExecutionDetail(...args),
  getExecutionConversation: (...args) => mockGetExecutionConversation(...args),
  stopExecution: (...args) => mockStopExecution(...args),
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => mockDispatch,
}));

vi.mock('@/redux/slices/chatSlice', () => ({
  setAgentConversationHistory: (payload) => ({ type: 'sach', payload }),
  setFlowExecutionSnapshot: (payload) => ({ type: 'sfes', payload }),
}));

vi.mock('@/redux/slices/flowBuilderSlice', () => ({
  setFlowExecutionsRaw: (payload) => ({ type: 'sfer', payload }),
  setExecutionHistory: (payload) => ({ type: 'seh', payload }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a) => mockToastError(...a),
    success: (...a) => mockToastSuccess(...a),
  },
}));

const baseArgs = {
  flowId: 'flow-1',
  nodes: [{ id: 'node-1', data: { label: 'Node 1' } }],
  flowExecution: null,
  enabled: true,
};

beforeEach(() => {
  mockDispatch.mockReset();
  mockGetFlowExecutions.mockReset();
  mockGetExecutionDetail.mockReset();
  mockGetExecutionConversation.mockReset();
  mockStopExecution.mockReset();
  mockToastError.mockReset();
  mockToastSuccess.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useFlowExecutionHistory (more)', () => {
  it('fetches execution history on mount when enabled', async () => {
    mockGetFlowExecutions.mockResolvedValue({
      data: {
        executions: [{ id: 'e1', status: 'completed', created_at: '2026-01-01T00:00:00Z' }],
        has_more: true,
      },
    });
    const { result } = renderHook(() => useFlowExecutionHistory(baseArgs));
    await waitFor(() => expect(result.current.executionHistory.length).toBe(1));
    expect(result.current.hasMoreExecutions).toBe(true);
  });

  it('clears state when there is no flowId', async () => {
    const { result } = renderHook(() => useFlowExecutionHistory({ ...baseArgs, flowId: null }));
    await act(async () => {
      await result.current.fetchExecutionHistory();
    });
    expect(result.current.executionHistory).toEqual([]);
    expect(mockGetFlowExecutions).not.toHaveBeenCalled();
  });

  it('sets an error when fetch fails', async () => {
    mockGetFlowExecutions.mockRejectedValue(new Error('network down'));
    const { result } = renderHook(() => useFlowExecutionHistory(baseArgs));
    await waitFor(() => expect(result.current.executionHistoryError).toBe('network down'));
  });

  it('does not fetch while disabled', async () => {
    mockGetFlowExecutions.mockResolvedValue({ data: { executions: [] } });
    renderHook(() => useFlowExecutionHistory({ ...baseArgs, enabled: false }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockGetFlowExecutions).not.toHaveBeenCalled();
  });

  it('loads more executions and appends deduped rows', async () => {
    mockGetFlowExecutions
      .mockResolvedValueOnce({
        data: {
          executions: [{ id: 'e1', status: 'completed', created_at: '2026-01-01T00:00:00Z' }],
          has_more: true,
        },
      })
      .mockResolvedValueOnce({
        data: {
          executions: [
            { id: 'e1', status: 'completed', created_at: '2026-01-01T00:00:00Z' },
            { id: 'e2', status: 'completed', created_at: '2026-01-02T00:00:00Z' },
          ],
          has_more: false,
        },
      });
    const { result } = renderHook(() => useFlowExecutionHistory(baseArgs));
    await waitFor(() => expect(result.current.executionHistory.length).toBe(1));
    await act(async () => {
      await result.current.loadMoreExecutions();
    });
    expect(result.current.executionHistory.map((e) => e.id)).toContain('e2');
  });

  it('selects an execution and loads its conversation + detail', async () => {
    mockGetFlowExecutions.mockResolvedValue({
      data: { executions: [{ id: 'e1', status: 'completed', created_at: '2026-01-01T00:00:00Z' }] },
    });
    mockGetExecutionDetail.mockResolvedValue({
      data: {
        id: 'e1',
        status: 'completed',
        node_statuses: { 'node-1': 'completed' },
        variables: { v: 1 },
      },
    });
    mockGetExecutionConversation.mockResolvedValue({ data: { messages: [] } });
    const onExecutionVariablesLoaded = vi.fn();
    const { result } = renderHook(() =>
      useFlowExecutionHistory({ ...baseArgs, onExecutionVariablesLoaded })
    );
    await waitFor(() => expect(result.current.executionHistory.length).toBe(1));
    await act(async () => {
      await result.current.handleExecutionSelect({ id: 'e1' });
    });
    expect(result.current.selectedExecutionId).toBe('e1');
    expect(onExecutionVariablesLoaded).toHaveBeenCalledWith({ v: 1 });
  });

  it('reports failures when both conversation and detail fail', async () => {
    mockGetFlowExecutions.mockResolvedValue({
      data: { executions: [{ id: 'e1', status: 'completed', created_at: '2026-01-01T00:00:00Z' }] },
    });
    mockGetExecutionDetail.mockRejectedValue(new Error('detail fail'));
    mockGetExecutionConversation.mockRejectedValue(new Error('convo fail'));
    const { result } = renderHook(() => useFlowExecutionHistory(baseArgs));
    await waitFor(() => expect(result.current.executionHistory.length).toBe(1));
    await act(async () => {
      await result.current.handleExecutionSelect({ id: 'e1' });
    });
    expect(mockToastError).toHaveBeenCalled();
  });

  it('ignores selection with no execution id', async () => {
    mockGetFlowExecutions.mockResolvedValue({ data: { executions: [] } });
    const { result } = renderHook(() => useFlowExecutionHistory(baseArgs));
    await act(async () => {
      await result.current.handleExecutionSelect({});
    });
    expect(mockGetExecutionDetail).not.toHaveBeenCalled();
  });

  it('stops an execution and refreshes history', async () => {
    mockGetFlowExecutions.mockResolvedValue({
      data: { executions: [{ id: 'e1', status: 'running', created_at: '2026-01-01T00:00:00Z' }] },
    });
    mockStopExecution.mockResolvedValue({});
    mockGetExecutionDetail.mockResolvedValue({ data: { id: 'e1', status: 'cancelled' } });
    mockGetExecutionConversation.mockResolvedValue({ data: { messages: [] } });
    const { result } = renderHook(() => useFlowExecutionHistory(baseArgs));
    await waitFor(() => expect(result.current.executionHistory.length).toBe(1));
    await act(async () => {
      await result.current.handleStopExecution('e1');
    });
    expect(mockStopExecution).toHaveBeenCalledWith('e1');
    expect(mockToastSuccess).toHaveBeenCalled();
  });

  it('toasts when stopping an execution fails', async () => {
    mockGetFlowExecutions.mockResolvedValue({ data: { executions: [] } });
    mockStopExecution.mockRejectedValue(new Error('stop fail'));
    const { result } = renderHook(() => useFlowExecutionHistory(baseArgs));
    await act(async () => {
      await result.current.handleStopExecution('e9');
    });
    expect(mockToastError).toHaveBeenCalledWith('Failed to stop execution. Please try again.');
  });

  it('ignores stop with empty execution id', async () => {
    mockGetFlowExecutions.mockResolvedValue({ data: { executions: [] } });
    const { result } = renderHook(() => useFlowExecutionHistory(baseArgs));
    await act(async () => {
      await result.current.handleStopExecution('');
    });
    expect(mockStopExecution).not.toHaveBeenCalled();
  });

  it('upserts the active execution from flowExecution prop', async () => {
    mockGetFlowExecutions.mockResolvedValue({ data: { executions: [] } });
    const { result, rerender } = renderHook((props) => useFlowExecutionHistory(props), {
      initialProps: baseArgs,
    });
    await waitFor(() => expect(mockGetFlowExecutions).toHaveBeenCalled());
    rerender({
      ...baseArgs,
      flowExecution: {
        executionId: 'live-1',
        flowStatus: 'running',
        updatedAt: '2026-01-03T00:00:00Z',
        events: [{ timestamp: '2026-01-03T00:00:00Z' }],
      },
    });
    await waitFor(() =>
      expect(result.current.executionHistory.some((e) => e.id === 'live-1')).toBe(true)
    );
  });
});
