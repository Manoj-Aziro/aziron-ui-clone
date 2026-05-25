import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowExecutionHistory } from '../hooks/useFlowExecutionHistory';

const mockDispatch = vi.fn();
const mockGetFlowExecutions = vi.fn();
const mockGetExecutionDetail = vi.fn();
const mockGetExecutionConversation = vi.fn();
const mockStopExecution = vi.fn();

vi.mock('@/services/apiService', () => ({
  getFlowExecutions: (...args) => mockGetFlowExecutions(...args),
  getExecutionDetail: (...args) => mockGetExecutionDetail(...args),
  getExecutionConversation: (...args) => mockGetExecutionConversation(...args),
  stopExecution: (...args) => mockStopExecution(...args),
}));

vi.mock('@/hooks/useRedux', () => ({
  useAppDispatch: () => mockDispatch,
}));

vi.mock('@/redux/slices/flowChatSlice', () => ({
  setAgentConversationHistory: (payload) => ({
    type: 'flowChat/setAgentConversationHistory',
    payload,
  }),
  setFlowExecutionSnapshot: (payload) => ({
    type: 'flowChat/setFlowExecutionSnapshot',
    payload,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

describe('useFlowExecutionHistory', () => {
  const flushAsyncState = async () => {
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    mockDispatch.mockReset();
    mockGetFlowExecutions.mockReset();
    mockGetExecutionDetail.mockReset();
    mockGetExecutionConversation.mockReset();
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('polls execution detail every 5 seconds while the selected execution is running', async () => {
    const runningHistory = {
      data: {
        executions: [
          {
            id: 'exec-1',
            status: 'running',
            created_at: '2026-04-15T10:00:00Z',
          },
        ],
      },
    };
    const completedHistory = {
      data: {
        executions: [
          {
            id: 'exec-1',
            status: 'completed',
            created_at: '2026-04-15T10:00:00Z',
          },
        ],
      },
    };

    mockGetFlowExecutions.mockResolvedValue(completedHistory);
    mockGetFlowExecutions.mockResolvedValueOnce(runningHistory);

    mockGetExecutionConversation.mockResolvedValue({
      data: {
        messages: [],
      },
    });
    mockGetExecutionConversation.mockResolvedValueOnce({
      data: {
        messages: [
          {
            id: 'msg-1',
            message: 'Calling tool',
            event_type: 'tool_execution_start',
            created_at: '2026-04-15T10:00:01Z',
            execution_id: 'exec-1',
          },
        ],
      },
    });
    mockGetExecutionConversation.mockResolvedValueOnce({
      data: {
        messages: [
          {
            id: 'msg-1',
            message: 'Calling tool',
            event_type: 'tool_execution_start',
            created_at: '2026-04-15T10:00:01Z',
            execution_id: 'exec-1',
          },
          {
            id: 'msg-2',
            message: 'Tool completed',
            event_type: 'tool_execution_complete',
            created_at: '2026-04-15T10:00:04Z',
            execution_id: 'exec-1',
          },
        ],
      },
    });

    mockGetExecutionDetail
      .mockResolvedValueOnce({
        data: {
          id: 'exec-1',
          status: 'running',
          current_node: 'node-1',
          node_statuses: {
            'node-1': 'running',
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          id: 'exec-1',
          status: 'completed',
          current_node: '',
          node_statuses: {
            'node-1': 'completed',
          },
        },
      });

    const { result, unmount } = renderHook(() =>
      useFlowExecutionHistory({
        flowId: 'flow-1',
        nodes: [],
        flowExecution: null,
      })
    );

    await flushAsyncState();

    expect(result.current.executionHistory).toHaveLength(1);
    expect(result.current.executionHistory[0].status).toBe('running');

    await act(async () => {
      await result.current.handleExecutionSelect(result.current.executionHistory[0]);
    });

    expect(result.current.selectedExecutionId).toBe('exec-1');
    expect(mockGetExecutionDetail).toHaveBeenCalledTimes(1);
    expect(mockGetExecutionConversation).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockGetExecutionDetail).toHaveBeenCalledTimes(2);

    expect(mockGetExecutionConversation).toHaveBeenCalledTimes(2);

    await flushAsyncState();

    expect(result.current.executionHistory[0].status).toBe('completed');
    expect(mockGetFlowExecutions).toHaveBeenCalledTimes(1);
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'flowChat/setAgentConversationHistory',
        payload: expect.objectContaining({
          agentId: 'flow-1',
          conversationId: null,
          messages: expect.arrayContaining([
            expect.objectContaining({ id: 'msg-1' }),
            expect.objectContaining({ id: 'msg-2' }),
          ]),
        }),
      })
    );

    await act(async () => {
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockGetExecutionDetail).toHaveBeenCalledTimes(2);

    unmount();
  });

  it('does not refetch execution history when selecting a historical execution', async () => {
    const historyResponse = {
      data: {
        executions: [
          {
            id: 'exec-2',
            status: 'completed',
            created_at: '2026-04-15T10:00:00Z',
          },
        ],
      },
    };

    mockGetFlowExecutions.mockResolvedValue(historyResponse);
    mockGetExecutionConversation.mockResolvedValue({
      data: {
        messages: [],
      },
    });
    mockGetExecutionDetail.mockResolvedValue({
      data: {
        id: 'exec-2',
        status: 'completed',
        current_node: '',
        node_statuses: {},
      },
    });

    const { result, rerender } = renderHook(
      ({ flowExecution }) =>
        useFlowExecutionHistory({
          flowId: 'flow-1',
          nodes: [],
          flowExecution,
        }),
      {
        initialProps: {
          flowExecution: null,
        },
      }
    );

    await flushAsyncState();

    expect(mockGetFlowExecutions).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.handleExecutionSelect(result.current.executionHistory[0]);
    });

    rerender({
      flowExecution: {
        executionId: 'exec-2',
        flowStatus: 'completed',
      },
    });

    await flushAsyncState();

    expect(mockGetFlowExecutions).toHaveBeenCalledTimes(1);
    expect(result.current.selectedExecutionId).toBe('exec-2');
  });

  it('preserves awaiting approval when selecting a running human approval execution', async () => {
    mockGetFlowExecutions.mockResolvedValue({
      data: {
        executions: [
          {
            id: 'exec-approval',
            status: 'pending',
            created_at: '2026-04-15T10:00:00Z',
          },
        ],
      },
    });

    mockGetExecutionConversation.mockResolvedValue({
      data: {
        messages: [
          {
            id: 'approval-msg-1',
            message: 'Please approve the deployment',
            event_type: 'input_required',
            execution_id: 'exec-approval',
            node_id: 'request_approval',
            node_name: 'Request Approval',
            metadata: {
              node_type: 'human_approval',
            },
            created_at: '2026-04-15T10:00:01Z',
          },
        ],
      },
    });

    mockGetExecutionDetail.mockResolvedValue({
      data: {
        id: 'exec-approval',
        status: 'pending',
        current_node: 'request_approval',
        input_request: {
          prompt: 'Approve deployment?',
          input_type: 'choice',
          options: ['approve', 'reject'],
        },
        node_statuses: {
          request_approval: 'pending',
        },
      },
    });

    const { result } = renderHook(() =>
      useFlowExecutionHistory({
        flowId: 'flow-1',
        nodes: [
          {
            id: 'request_approval',
            data: { label: 'Request Approval', nodeType: 'human_approval' },
          },
        ],
        flowExecution: null,
      })
    );

    await flushAsyncState();

    await act(async () => {
      await result.current.handleExecutionSelect(result.current.executionHistory[0]);
    });

    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'flowChat/setFlowExecutionSnapshot',
        payload: expect.objectContaining({
          awaitingApproval: expect.objectContaining({
            executionId: 'exec-approval',
            nodeId: 'request_approval',
            nodeType: 'human_approval',
            inputRequest: expect.objectContaining({
              prompt: 'Approve deployment?',
              input_type: 'choice',
            }),
          }),
        }),
      })
    );
  });

  it('reloads selected execution details after stopping the selected execution', async () => {
    mockGetFlowExecutions.mockResolvedValue({
      data: {
        executions: [
          {
            id: 'exec-1',
            status: 'running',
            created_at: '2026-04-15T10:00:00Z',
          },
        ],
      },
    });

    mockGetExecutionConversation
      .mockResolvedValueOnce({ data: { messages: [] } })
      .mockResolvedValueOnce({ data: { messages: [] } });

    mockGetExecutionDetail
      .mockResolvedValueOnce({
        data: {
          id: 'exec-1',
          status: 'running',
          current_node: 'node-1',
          node_statuses: {
            'node-1': 'running',
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          id: 'exec-1',
          status: 'cancelled',
          current_node: '',
          node_statuses: {
            'node-1': 'stopped',
          },
        },
      });

    mockStopExecution.mockResolvedValue({});

    const { result } = renderHook(() =>
      useFlowExecutionHistory({ flowId: 'flow-1', nodes: [], flowExecution: null })
    );

    await flushAsyncState();

    await act(async () => {
      await result.current.handleExecutionSelect(result.current.executionHistory[0]);
    });

    mockGetExecutionDetail.mockClear();
    mockGetExecutionConversation.mockClear();

    await act(async () => {
      await result.current.handleStopExecution('exec-1');
    });

    expect(mockStopExecution).toHaveBeenCalledWith('exec-1');
    expect(mockGetFlowExecutions).toHaveBeenCalledTimes(2);
    expect(mockGetExecutionDetail).toHaveBeenCalledTimes(1);
    expect(mockGetExecutionConversation).toHaveBeenCalledTimes(1);
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'flowChat/setFlowExecutionSnapshot',
        payload: expect.objectContaining({
          executionId: 'exec-1',
          flowStatus: 'cancelled',
        }),
      })
    );
  });
});
