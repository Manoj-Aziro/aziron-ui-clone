import { afterEach, describe, expect, it, vi } from 'vitest';

import reducer, {
  recordFlowExecutionEvent,
  resumeFlowExecution,
  setFlowExecutionSnapshot,
} from '../chatSlice';

const agentId = 'flow-123';
const executionId = 'exec-9';

const buildPausedExecutionState = () =>
  reducer(
    undefined,
    setFlowExecutionSnapshot({
      agentId,
      executionId,
      flowStatus: 'running',
      currentNode: 'request_approval',
      progress: {
        completed_nodes: 7,
        failed_nodes: 0,
        pending_nodes: 5,
        total_nodes: 13,
      },
      nodeStatuses: {
        diagnose_pod: 'Completed',
        request_approval: 'Completed',
      },
      nodeDetails: {
        request_approval: {
          eventId: 'exec-9-request_approval-2',
          executionId,
          eventType: 'node_completed',
          nodeId: 'request_approval',
          nodeName: 'Approve or Reject Remediation',
          nodeType: 'human_approval',
          flowStatus: 'running',
          timestamp: '2026-03-20T11:54:52Z',
        },
      },
      events: [
        {
          id: 'exec-9-request_approval-1',
          executionId,
          eventType: 'node_started',
          nodeId: 'request_approval',
          nodeName: 'Approve or Reject Remediation',
          nodeType: 'human_approval',
          flowStatus: 'running',
          timestamp: '2026-03-20T11:52:19Z',
        },
        {
          id: 'exec-9-request_approval-2',
          executionId,
          eventType: 'node_completed',
          nodeId: 'request_approval',
          nodeName: 'Approve or Reject Remediation',
          nodeType: 'human_approval',
          flowStatus: 'running',
          timestamp: '2026-03-20T11:54:52Z',
        },
      ],
      lastEventType: 'node_completed',
      updatedAt: '2026-03-20T11:54:52Z',
    })
  );

const buildAwaitingApprovalState = () =>
  reducer(
    undefined,
    setFlowExecutionSnapshot({
      agentId,
      executionId,
      flowStatus: 'running',
      currentNode: 'request_approval',
      progress: {
        completed_nodes: 6,
        failed_nodes: 0,
        pending_nodes: 6,
        total_nodes: 13,
      },
      nodeStatuses: {
        diagnose_pod: 'Completed',
        request_approval: 'Executing',
      },
      nodeDetails: {
        request_approval: {
          eventId: 'exec-9-request_approval-2',
          executionId,
          eventType: 'input_required',
          nodeId: 'request_approval',
          nodeName: 'Approve or Reject Remediation',
          nodeType: 'human_approval',
          flowStatus: 'running',
          timestamp: '2026-03-20T11:54:52Z',
        },
      },
      events: [
        {
          id: 'exec-9-request_approval-1',
          executionId,
          eventType: 'node_started',
          nodeId: 'request_approval',
          nodeName: 'Approve or Reject Remediation',
          nodeType: 'human_approval',
          flowStatus: 'running',
          timestamp: '2026-03-20T11:52:19Z',
        },
        {
          id: 'exec-9-request_approval-2',
          executionId,
          eventType: 'input_required',
          nodeId: 'request_approval',
          nodeName: 'Approve or Reject Remediation',
          nodeType: 'human_approval',
          flowStatus: 'running',
          timestamp: '2026-03-20T11:54:52Z',
        },
      ],
      lastEventType: 'input_required',
      updatedAt: '2026-03-20T11:54:52Z',
    })
  );

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('chatSlice resume flow execution', () => {
  it('does not mutate node status when the resume request resolves before continuation events', () => {
    const pausedState = buildPausedExecutionState();

    const nextState = reducer(
      pausedState,
      resumeFlowExecution.fulfilled(
        {
          agentId,
          awaitingApproval: null,
        },
        'resume-1',
        {
          agentId,
          executionId,
          nodeId: 'request_approval',
          inputValue: 'Approve',
        }
      )
    );

    expect(nextState.agentChats[agentId].flowExecution).toMatchObject({
      executionId,
      flowStatus: 'running',
      currentNode: 'request_approval',
      nodeStatuses: {
        diagnose_pod: 'Completed',
        request_approval: 'Completed',
      },
      awaitingApproval: null,
    });
  });

  it('advances the active node only when continuation events arrive from the resume stream', () => {
    let state = buildPausedExecutionState();

    state = reducer(
      state,
      resumeFlowExecution.fulfilled(
        {
          agentId,
          awaitingApproval: null,
        },
        'resume-2',
        {
          agentId,
          executionId,
          nodeId: 'request_approval',
          inputValue: 'Approve',
        }
      )
    );

    expect(state.agentChats[agentId].flowExecution.currentNode).toBe('request_approval');

    state = reducer(
      state,
      recordFlowExecutionEvent({
        agentId,
        event: {
          type: 'notification',
          execution_id: executionId,
          timestamp: '2026-03-20T11:54:52Z',
          status: {
            current_node: 'request_approval',
            flow_status: 'running',
          },
          event: {
            type: 'node_completed',
            node_id: 'request_approval',
            node_name: 'Approve or Reject Remediation',
            node_type: 'human_approval',
          },
        },
      })
    );

    expect(state.agentChats[agentId].flowExecution).toMatchObject({
      currentNode: 'request_approval',
      nodeStatuses: {
        diagnose_pod: 'Completed',
        request_approval: 'Completed',
      },
    });

    state = reducer(
      state,
      recordFlowExecutionEvent({
        agentId,
        event: {
          type: 'notification',
          execution_id: executionId,
          timestamp: '2026-03-20T11:54:53Z',
          status: {
            flow_status: 'running',
          },
          event: {
            type: 'execution_resumed',
            node_id: 'restart_pod',
            node_name: 'Restart Pod / Deployment',
            node_type: 'agent_call',
          },
        },
      })
    );

    expect(state.agentChats[agentId].flowExecution.currentNode).toBe('restart_pod');
    expect(state.agentChats[agentId].flowExecution.nodeStatuses.restart_pod).toBe('Idle');

    state = reducer(
      state,
      recordFlowExecutionEvent({
        agentId,
        event: {
          type: 'notification',
          execution_id: executionId,
          timestamp: '2026-03-20T11:54:53.259Z',
          status: {
            current_node: 'restart_pod',
            flow_status: 'running',
          },
          event: {
            type: 'node_started',
            node_id: 'restart_pod',
            node_name: 'Restart Pod / Deployment',
            node_type: 'agent_call',
          },
        },
      })
    );

    expect(state.agentChats[agentId].flowExecution).toMatchObject({
      currentNode: 'restart_pod',
      nodeStatuses: {
        diagnose_pod: 'Completed',
        request_approval: 'Completed',
        restart_pod: 'Executing',
      },
      lastEventType: 'node_started',
    });
  });

  it('marks an awaiting approval node completed once the resume request succeeds', () => {
    const awaitingApprovalState = buildAwaitingApprovalState();

    const nextState = reducer(
      awaitingApprovalState,
      resumeFlowExecution.fulfilled(
        {
          agentId,
          awaitingApproval: null,
        },
        'resume-approval-finished',
        {
          agentId,
          executionId,
          nodeId: 'request_approval',
          inputValue: 'Approve',
        }
      )
    );

    expect(nextState.agentChats[agentId].flowExecution).toMatchObject({
      currentNode: 'request_approval',
      nodeStatuses: {
        diagnose_pod: 'Completed',
        request_approval: 'Completed',
      },
      awaitingApproval: null,
    });
  });

  it('ignores late non-active events when choosing the current node without stream status', () => {
    let state = buildPausedExecutionState();

    state = reducer(
      state,
      recordFlowExecutionEvent({
        agentId,
        event: {
          type: 'notification',
          execution_id: executionId,
          timestamp: '2026-03-20T11:54:53Z',
          status: {
            flow_status: 'running',
          },
          event: {
            type: 'execution_resumed',
            node_id: 'restart_pod',
            node_name: 'Restart Pod / Deployment',
            node_type: 'agent_call',
          },
        },
      })
    );

    state = reducer(
      state,
      recordFlowExecutionEvent({
        agentId,
        event: {
          type: 'notification',
          execution_id: executionId,
          timestamp: '2026-03-20T11:54:54Z',
          status: {
            flow_status: 'running',
          },
          event: {
            type: 'node_completed',
            node_id: 'request_approval',
            node_name: 'Approve or Reject Remediation',
            node_type: 'human_approval',
          },
        },
      })
    );

    expect(state.agentChats[agentId].flowExecution.currentNode).toBe('restart_pod');
  });

  it('records full resume stream payloads so edge-path reconstruction keeps predecessor data', async () => {
    const dispatch = vi.fn();
    const getState = () => ({
      auth: {
        token: 'token-123',
      },
    });
    const encoder = new TextEncoder();
    const executionResumedPayload = {
      type: 'notification',
      execution_id: executionId,
      timestamp: '2026-03-20T11:54:53Z',
      status: {
        flow_status: 'running',
      },
      event: {
        type: 'execution_resumed',
        node_id: 'restart_pod',
        node_name: 'Restart Pod / Deployment',
        node_type: 'agent_call',
        prev_node_id: 'request_approval',
      },
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        statusText: 'OK',
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(executionResumedPayload)}\n\n`)
            );
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
          },
        }),
      })
    );

    await resumeFlowExecution({
      agentId,
      executionId,
      nodeId: 'request_approval',
      inputValue: 'Approve',
    })(dispatch, getState, undefined);

    const recordedEventAction = dispatch.mock.calls
      .map(([action]) => action)
      .find((action) => recordFlowExecutionEvent.match(action));

    expect(recordedEventAction.payload.event).toMatchObject({
      execution_id: executionId,
      status: {
        flow_status: 'running',
      },
      event: {
        type: 'execution_resumed',
        node_id: 'restart_pod',
        node_type: 'agent_call',
        prev_node_id: 'request_approval',
      },
    });
  });
});
