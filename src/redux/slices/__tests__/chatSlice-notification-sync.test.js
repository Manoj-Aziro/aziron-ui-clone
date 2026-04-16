import { describe, expect, it } from 'vitest';

import reducer, {
  addExecutionConversationMessage,
  setFlowExecutionSnapshot,
  syncFlowApprovalFromNotification,
} from '../chatSlice';

const agentId = 'flow-123';
const executionId = 'exec-9';
const approvalNodeId = 'request_approval';

const buildAwaitingApprovalSnapshot = () =>
  setFlowExecutionSnapshot({
    agentId,
    executionId,
    flowStatus: 'running',
    currentNode: approvalNodeId,
    nodeStatuses: {
      [approvalNodeId]: 'Executing',
    },
    nodeDetails: {
      [approvalNodeId]: {
        executionId,
        eventType: 'input_required',
        nodeId: approvalNodeId,
        nodeName: 'Approve or Reject Remediation',
        nodeType: 'human_approval',
        flowStatus: 'running',
        timestamp: '2026-04-01T10:00:00Z',
      },
    },
    events: [],
    updatedAt: '2026-04-01T10:00:00Z',
  });

describe('chatSlice notification approval sync', () => {
  it('clears the matching awaiting approval when notification action succeeds', () => {
    let state = reducer(undefined, buildAwaitingApprovalSnapshot());

    state = reducer(
      state,
      addExecutionConversationMessage({
        agentId,
        message: {
          id: 'msg-initial',
          execution_id: executionId,
          node_id: approvalNodeId,
          node_name: 'Approve or Reject Remediation',
          event_type: 'input_required',
          message: 'Approve remediation?',
          metadata: {
            input_type: 'text',
            options: ['Approve', 'Reject'],
            node_type: 'human_approval',
          },
          created_at: '2026-04-01T10:00:00Z',
        },
      })
    );

    const nextState = reducer(
      state,
      syncFlowApprovalFromNotification({
        agentId,
        executionId,
        nodeId: approvalNodeId,
        actionType: 'approve_flow',
        notificationId: 'notif-1',
      })
    );

    expect(nextState.agentChats[agentId].flowExecution.awaitingApproval).toBeNull();
    expect(nextState.agentChats[agentId].flowExecution.nodeStatuses[approvalNodeId]).toBe(
      'Completed'
    );
    expect(nextState.agentChats[agentId].flowExecution.approvalActionPending).toBeNull();
    expect(nextState.agentChats[agentId].status).toBe('loading');
  });

  it('ignores stale replayed input_required messages after notification approval but accepts new ones', () => {
    let state = reducer(undefined, buildAwaitingApprovalSnapshot());

    state = reducer(
      state,
      syncFlowApprovalFromNotification({
        agentId,
        executionId,
        nodeId: approvalNodeId,
        actionType: 'approve_flow',
        notificationId: 'notif-1',
      })
    );

    const staleReplayState = reducer(
      state,
      addExecutionConversationMessage({
        agentId,
        message: {
          id: 'msg-stale',
          execution_id: executionId,
          node_id: approvalNodeId,
          node_name: 'Approve or Reject Remediation',
          event_type: 'input_required',
          message: 'Approve remediation?',
          metadata: {
            input_type: 'text',
            options: ['Approve', 'Reject'],
            node_type: 'human_approval',
          },
          created_at: '2026-04-01T09:59:59Z',
        },
      })
    );

    expect(staleReplayState.agentChats[agentId].flowExecution.awaitingApproval).toBeNull();

    const nextApprovalState = reducer(
      staleReplayState,
      addExecutionConversationMessage({
        agentId,
        message: {
          id: 'msg-next',
          execution_id: executionId,
          node_id: 'security_approval',
          node_name: 'Security Approval',
          event_type: 'input_required',
          message: 'Security team approval required',
          metadata: {
            input_type: 'text',
            options: ['Approve', 'Reject'],
            node_type: 'human_approval',
          },
          created_at: '2026-04-01T10:01:00Z',
        },
      })
    );

    expect(nextApprovalState.agentChats[agentId].flowExecution.awaitingApproval).toMatchObject({
      executionId,
      nodeId: 'security_approval',
      nodeType: 'human_approval',
    });
    expect(nextApprovalState.agentChats[agentId].status).toBe('idle');
  });
});
