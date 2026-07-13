import { describe, expect, it } from 'vitest';

import reducer, { setFlowExecutionSnapshot } from '../flowChatSlice';

describe('setFlowExecutionSnapshot', () => {
  it('stores a pre-normalized flow execution snapshot without rebuilding it from events', () => {
    const state = reducer(
      undefined,
      setFlowExecutionSnapshot({
        agentId: 'flow-123',
        executionId: 'exec-9',
        flowStatus: 'running',
        currentNode: 'request_approval',
        progress: {
          completed_nodes: 2,
          failed_nodes: 0,
          total_nodes: 5,
        },
        nodeStatuses: {
          parse_input: 'Completed',
          request_approval: 'Executing',
        },
        nodeDetails: {
          request_approval: {
            eventId: 'exec-9-request_approval-1',
            executionId: 'exec-9',
            eventType: 'node_started',
            nodeId: 'request_approval',
            nodeName: 'Request Approval',
            nodeType: 'human_approval',
            flowStatus: 'running',
            timestamp: '2026-03-20T10:59:35Z',
            nodeInput: { prompt: 'Approve restart?' },
            nodeOutput: { status: 'waiting' },
          },
        },
        events: [
          {
            id: 'exec-9-request_approval-1',
            executionId: 'exec-9',
            eventType: 'node_started',
            nodeId: 'request_approval',
            nodeName: 'Request Approval',
            nodeType: 'human_approval',
            flowStatus: 'running',
            timestamp: '2026-03-20T10:59:35Z',
          },
        ],
        lastEventType: 'node_started',
        updatedAt: '2026-03-20T10:59:35Z',
        awaitingApproval: {
          executionId: 'exec-9',
          nodeId: 'request_approval',
          nodeType: 'human_approval',
          nodeName: 'Request Approval',
          inputRequest: {
            prompt: 'Approve restart?',
            input_type: 'choice',
            options: ['approve', 'reject'],
          },
          capturedAt: 1710932375000,
        },
      })
    );

    expect(state.chats['flow-123'].flowExecution).toMatchObject({
      executionId: 'exec-9',
      flowStatus: 'running',
      currentNode: 'request_approval',
      progress: {
        completed_nodes: 2,
        failed_nodes: 0,
        total_nodes: 5,
      },
      nodeStatuses: {
        parse_input: 'Completed',
        request_approval: 'Executing',
      },
      nodeDetails: {
        request_approval: {
          nodeInput: { prompt: 'Approve restart?' },
          nodeOutput: { status: 'waiting' },
        },
      },
      events: [
        expect.objectContaining({
          eventType: 'node_started',
          nodeId: 'request_approval',
        }),
      ],
      lastEventType: 'node_started',
      updatedAt: '2026-03-20T10:59:35Z',
      awaitingApproval: {
        executionId: 'exec-9',
        nodeId: 'request_approval',
        nodeType: 'human_approval',
        nodeName: 'Request Approval',
        inputRequest: {
          prompt: 'Approve restart?',
          input_type: 'choice',
          options: ['approve', 'reject'],
        },
        capturedAt: 1710932375000,
      },
    });
  });
});
