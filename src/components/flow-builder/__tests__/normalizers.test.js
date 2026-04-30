import { describe, expect, it } from 'vitest';

import {
  buildFlowEdgeStatusMap,
  buildChatMessagesFromExecutionConversation,
  getFlowEdgeStatus,
  normalizeExecutionConversationPayload,
  normalizeExecutionDetailToFlowSnapshot,
  normalizeFlowExecutionHistory,
  normalizeFlowVersionOptions,
  resolveFlowVersionValue,
} from '../normalizers';
import { analyzeDependencies, evaluateFormulaExpression } from '../utils';

describe('flow normalizers', () => {
  it('normalizes and sorts flow version options across payload shapes', () => {
    const payload = {
      data: {
        items: [
          { version_number: 1, created_at: '2026-03-20T07:56:42.01507Z' },
          { version: '2', created_at: '2026-03-20T08:08:51.820956Z' },
          { id: 3, created_at: '2026-03-20T11:25:52.877657Z' },
          { latest_version: 2 },
          null,
          { version: '' },
        ],
      },
    };

    expect(normalizeFlowVersionOptions(payload)).toEqual([
      {
        value: '3',
        label: 'v3',
        shortLabel: 'v3',
        createdAtLabel: '20-03-26 11:25',
        createdAt: '2026-03-20T11:25:52.877657Z',
      },
      {
        value: '2',
        label: 'v2',
        shortLabel: 'v2',
        createdAtLabel: '20-03-26 08:08',
        createdAt: '2026-03-20T08:08:51.820956Z',
      },
      {
        value: '1',
        label: 'v1',
        shortLabel: 'v1',
        createdAtLabel: '20-03-26 07:56',
        createdAt: '2026-03-20T07:56:42.01507Z',
      },
    ]);
  });

  it('resolves flow version from latest or version fields', () => {
    expect(resolveFlowVersionValue({ latest_version: 5, version: 3 })).toBe('5');
    expect(resolveFlowVersionValue({ latestVersion: 4, version: 3 })).toBe('4');
    expect(resolveFlowVersionValue({ version_number: 3 })).toBe('3');
    expect(resolveFlowVersionValue({ versionNumber: 2 })).toBe('2');
    expect(resolveFlowVersionValue({ version: 1 })).toBe('1');
    expect(resolveFlowVersionValue({ version: '' })).toBeNull();
    expect(resolveFlowVersionValue(null)).toBeNull();
  });

  it('normalizes execution history entries with mixed response formats', () => {
    const payload = {
      data: {
        executions: [
          {
            execution_id: 'run-1',
            status: 'completed',
            started_at: '2026-01-01T00:00:00Z',
            name: 'First Run',
          },
          {
            execution_id: 'run-4',
            status: 'pending',
            started_at: '2026-01-03T00:00:00Z',
          },
          'run-2',
          { runId: 'run-3', flow_status: 'running' },
          null,
        ],
      },
    };

    expect(normalizeFlowExecutionHistory(payload)).toEqual([
      {
        id: 'run-4',
        label: '',
        status: 'pending',
        createdAt: '2026-01-03T00:00:00Z',
      },
      {
        id: 'run-1',
        label: 'First Run',
        status: 'completed',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'run-2',
        label: 'Execution 3',
        status: '',
        createdAt: null,
      },
      {
        id: 'run-3',
        label: '',
        status: 'running',
        createdAt: null,
      },
    ]);
  });

  it('normalizes and time-sorts execution conversation messages', () => {
    const payload = {
      data: {
        execution_id: 'exec-1',
        messages: [
          { id: 'm2', message: 'second', created_at: '2026-01-02T00:00:00Z' },
          { id: 'm1', message: 'first', created_at: '2026-01-01T00:00:00Z' },
        ],
      },
    };

    const normalized = normalizeExecutionConversationPayload(payload);
    expect(normalized.executionId).toBe('exec-1');
    expect(normalized.messages.map((entry) => entry.id)).toEqual(['m1', 'm2']);
  });

  it('maps persisted execution user prompts to user chat bubbles', () => {
    const chatMessages = buildChatMessagesFromExecutionConversation([
      {
        id: 'prompt-1',
        eventType: 'user_prompt',
        message: 'Restart the failing pod',
        metadata: {
          role: 'user',
          message_type: 'user_prompt',
          is_user_prompt: true,
        },
        createdAt: '2026-04-24T08:00:00Z',
      },
      {
        id: 'reply-1',
        eventType: 'node_completed',
        message: 'Pod restart requested',
        metadata: {},
        createdAt: '2026-04-24T08:00:01Z',
      },
    ]);

    expect(chatMessages).toEqual([
      expect.objectContaining({
        id: 'prompt-1',
        sender: 'user',
        role: 'user',
        data: 'Restart the failing pod',
      }),
      expect.objectContaining({
        id: 'reply-1',
        sender: 'agent',
        role: 'assistant',
        data: 'Pod restart requested',
      }),
    ]);
  });

  it('normalizes execution detail into a direct flow snapshot', () => {
    const payload = {
      data: {
        execution_id: 'exec-42',
        status: 'completed',
        current_node: 'notify',
        progress: {
          completed_nodes: 3,
          failed_nodes: 1,
          total_nodes: 4,
        },
        node_statuses: {
          webhook: 'completed',
          diagnose: 'failed',
          notify: 'completed',
          approval: 'pending',
        },
        executed_nodes: [
          {
            node_id: 'webhook',
            status: 'completed',
            started_at: '2026-01-01T00:00:00Z',
            completed_at: '2026-01-01T00:00:01Z',
            input: {
              node_type: 'webhook',
              payload: { source: 'grafana' },
            },
            output: {
              triggered_by: 'webhook',
            },
          },
          {
            node_id: 'diagnose',
            status: 'failed',
            started_at: '2026-01-01T00:00:02Z',
            completed_at: '2026-01-01T00:00:03Z',
            input: {
              node_type: 'agent_call',
            },
            output: {
              error: 'SSH timeout',
            },
          },
        ],
      },
    };

    const normalized = normalizeExecutionDetailToFlowSnapshot(payload, {
      nodes: [
        { id: 'webhook', data: { label: 'Webhook Receive', nodeType: 'webhook' } },
        { id: 'diagnose', data: { label: 'Diagnose Pod', nodeType: 'agent_call' } },
        { id: 'notify', data: { label: 'Notify Team', nodeType: 'notification' } },
      ],
    });

    expect(normalized).toMatchObject({
      executionId: 'exec-42',
      flowStatus: 'completed',
      currentNode: 'notify',
      progress: {
        completed_nodes: 3,
        failed_nodes: 1,
        total_nodes: 4,
      },
      nodeStatuses: {
        webhook: 'Completed',
        diagnose: 'Failed',
        notify: 'Completed',
        approval: 'Idle',
      },
    });

    expect(normalized.nodeDetails.webhook).toMatchObject({
      nodeId: 'webhook',
      nodeName: 'Webhook Receive',
      nodeType: 'webhook',
      nodeInput: {
        node_type: 'webhook',
        payload: { source: 'grafana' },
      },
      nodeOutput: {
        triggered_by: 'webhook',
      },
    });

    expect(normalized.events.map((event) => event.eventType)).toEqual([
      'node_completed',
      'node_failed',
    ]);
  });

  it('forces the current node into executing state for active execution detail payloads', () => {
    const payload = {
      data: {
        execution_id: 'exec-live',
        status: 'pending',
        current_node: 'request_approval',
        input_request: {
          prompt: 'Approve restart?',
          input_type: 'choice',
          options: ['approve', 'reject'],
        },
        node_statuses: {
          parse_input: 'completed',
          request_approval: 'pending',
          restart_pod: 'pending',
        },
      },
    };

    const normalized = normalizeExecutionDetailToFlowSnapshot(payload, {
      nodes: [
        {
          id: 'request_approval',
          data: { label: 'Request Approval', nodeType: 'human_approval' },
        },
      ],
    });

    expect(normalized.flowStatus).toBe('running');
    expect(normalized.currentNode).toBe('request_approval');
    expect(normalized.nodeStatuses).toEqual({
      parse_input: 'Completed',
      request_approval: 'Executing',
      restart_pod: 'Idle',
    });
    expect(normalized.awaitingApproval).toMatchObject({
      executionId: 'exec-live',
      nodeId: 'request_approval',
      nodeType: 'human_approval',
      nodeName: 'Request Approval',
      inputRequest: {
        prompt: 'Approve restart?',
        input_type: 'choice',
        options: ['approve', 'reject'],
      },
    });
    expect(normalized.events).toEqual([]);
  });

  it('keeps edges idle until the target node becomes active in the resumed stream', () => {
    expect(getFlowEdgeStatus('Idle')).toBe('idle');
    expect(getFlowEdgeStatus(undefined)).toBe('idle');
    expect(getFlowEdgeStatus('Executing')).toBe('executing');
    expect(getFlowEdgeStatus('Completed')).toBe('completed');
    expect(getFlowEdgeStatus('Failed')).toBe('failed');
  });

  it('tracks only the traversed incoming edge for resumed multi-input targets', () => {
    const edgeStatusMap = buildFlowEdgeStatusMap({
      edges: [
        { source: 'check_auto_remediable', target: 'restart_pod' },
        { source: 'request_approval', target: 'restart_pod' },
      ],
      events: [
        {
          eventType: 'node_completed',
          nodeId: 'request_approval',
        },
        {
          eventType: 'execution_resumed',
          prevNodeId: 'request_approval',
          nodeId: 'restart_pod',
        },
        {
          eventType: 'node_started',
          nodeId: 'restart_pod',
        },
      ],
    });

    expect(edgeStatusMap).toEqual({
      'request_approval::restart_pod': 'executing',
    });
  });

  it('marks the traversed incoming edge completed when the resumed node completes', () => {
    const edgeStatusMap = buildFlowEdgeStatusMap({
      edges: [
        { source: 'check_auto_remediable', target: 'restart_pod' },
        { source: 'request_approval', target: 'restart_pod' },
      ],
      events: [
        {
          eventType: 'execution_resumed',
          prevNodeId: 'request_approval',
          nodeId: 'restart_pod',
        },
        {
          eventType: 'node_started',
          nodeId: 'restart_pod',
        },
        {
          eventType: 'node_completed',
          nodeId: 'restart_pod',
        },
      ],
    });

    expect(edgeStatusMap).toEqual({
      'request_approval::restart_pod': 'completed',
    });
  });
});

describe('flow dependency and formula utilities', () => {
  it('flags cyclic graphs in dependency analysis', () => {
    const analysis = analyzeDependencies(
      [{ id: 'node-a' }, { id: 'node-b' }],
      [
        { source: 'node-a', target: 'node-b' },
        { source: 'node-b', target: 'node-a' },
      ]
    );

    expect(analysis.hasCycle).toBe(true);
    expect(analysis.executionOrder).toEqual([]);
    expect(analysis.unresolvedNodeIds.sort()).toEqual(['node-a', 'node-b']);
  });

  it('evaluates arithmetic formulas without JS execution', () => {
    expect(evaluateFormulaExpression('((2 + 3) * 4) / 2')).toBe(10);
    expect(evaluateFormulaExpression('2 ** 3 + 1')).toBe(9);
    expect(() => evaluateFormulaExpression('Math.max(1, 2)')).toThrow(
      /Unsupported token|Unexpected token/
    );
  });
});
