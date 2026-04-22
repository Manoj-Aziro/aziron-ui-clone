import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFlowExecutionHistory } from '../hooks/useFlowExecutionHistory';

const mockDispatch = vi.fn();
const mockGetFlowExecutions = vi.fn();
const mockGetExecutionDetail = vi.fn();
const mockGetExecutionConversation = vi.fn();

vi.mock('@/services/apiService', () => ({
  getFlowExecutions: (...args) => mockGetFlowExecutions(...args),
  getExecutionDetail: (...args) => mockGetExecutionDetail(...args),
  getExecutionConversation: (...args) => mockGetExecutionConversation(...args),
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

  it('restores awaiting approval state when execution history includes a human approval gate', async () => {
    mockGetFlowExecutions.mockResolvedValue({
      data: {
        executions: [
          {
            id: 'exec-approval',
            status: 'pending',
            created_at: '2026-04-22T06:08:00Z',
          },
        ],
      },
    });
    mockGetExecutionConversation.mockResolvedValue({
      data: {
        execution_id: 'exec-approval',
        messages: [
          {
            id: 'msg-approval',
            message: 'Select Approve to execute kubectl rollout restart via SSH MCP tools.',
            event_type: 'input_required',
            created_at: '2026-04-22T06:08:23Z',
            execution_id: 'exec-approval',
            node_id: 'approval_gate',
            node_name: 'Approval Gate',
            metadata: {
              node_type: 'human_approval',
              input_type: 'text',
              options: ['Approve', 'Reject'],
            },
          },
        ],
      },
    });
    mockGetExecutionDetail.mockResolvedValue({
      data: {
        id: 'exec-approval',
        status: 'pending',
        current_node: 'approval_gate',
        node_statuses: {
          approval_gate: 'pending',
        },
      },
    });

    const { result } = renderHook(() =>
      useFlowExecutionHistory({
        flowId: 'flow-approval',
        nodes: [
          { id: 'approval_gate', data: { label: 'Approval Gate', nodeType: 'human_approval' } },
        ],
        flowExecution: null,
      })
    );

    await flushAsyncState();

    await act(async () => {
      await result.current.handleExecutionSelect({ id: 'exec-approval' });
    });

    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'flowChat/setFlowExecutionSnapshot',
        payload: expect.objectContaining({
          agentId: 'flow-approval',
          executionId: 'exec-approval',
          awaitingApproval: expect.objectContaining({
            executionId: 'exec-approval',
            nodeId: 'approval_gate',
            nodeType: 'human_approval',
            nodeName: 'Approval Gate',
          }),
        }),
      })
    );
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
    expect(mockGetFlowExecutions).toHaveBeenCalledTimes(2);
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
});
