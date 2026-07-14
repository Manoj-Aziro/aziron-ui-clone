import { describe, expect, it } from 'vitest';

import {
  unwrapFlowPayload,
  normalizeFlowsListResponse,
  normalizeFlowExecutionHistory,
  normalizeExecutionConversationPayload,
  normalizeFlowStatusFromExecution,
  resolveFlowBadgeStatus,
  getFlowEdgeStatus,
  buildFlowEdgeStatusMap,
  inferNodeStatusFromConversationEvent,
  buildChatMessagesFromExecutionConversation,
  buildFlowEventsFromExecutionConversation,
  backfillCompletedAncestorEvents,
  markAllNodesCompletedForExecution,
  normalizeExecutionDetailToFlowSnapshot,
} from '../normalizers';

describe('unwrapFlowPayload', () => {
  it('returns non-objects unchanged', () => {
    expect(unwrapFlowPayload(null)).toBeNull();
    expect(unwrapFlowPayload('x')).toBe('x');
  });
  it('unwraps a .data wrapper', () => {
    expect(unwrapFlowPayload({ data: { id: 1 } })).toEqual({ id: 1 });
  });
  it('returns the payload when no data field', () => {
    expect(unwrapFlowPayload({ id: 2 })).toEqual({ id: 2 });
  });
});

describe('normalizeFlowsListResponse', () => {
  it('returns empty for invalid payloads', () => {
    expect(normalizeFlowsListResponse(null)).toEqual({ items: [], metadata: null });
  });
  it('handles array payloads', () => {
    expect(normalizeFlowsListResponse([{ id: 1 }]).items).toHaveLength(1);
  });
  it('reads nested items and metadata', () => {
    const result = normalizeFlowsListResponse({
      data: { items: [{ id: 1 }], metadata: { total: 1 } },
    });
    expect(result.items).toHaveLength(1);
    expect(result.metadata).toEqual({ total: 1 });
  });
});

describe('normalizeFlowExecutionHistory', () => {
  it('returns sorted executions newest-first', () => {
    const result = normalizeFlowExecutionHistory({
      executions: [
        { id: 'a', started_at: '2026-01-01T00:00:00Z', status: 'completed' },
        { id: 'b', started_at: '2026-01-02T00:00:00Z', status: 'running' },
        'plain-id',
        null,
        { name: 'no id' },
      ],
    });
    expect(result[0].id).toBe('b');
    expect(result.find((e) => e.id === 'plain-id')).toBeTruthy();
  });
});

describe('normalizeExecutionConversationPayload', () => {
  it('normalizes messages and resolves executionId', () => {
    const result = normalizeExecutionConversationPayload({
      execution_id: 'exec-9',
      messages: [
        { id: 'm1', message: 'hi', created_at: '2026-01-01T00:00:01Z' },
        'bad',
        { id: 'm2', message: 'later', created_at: '2026-01-01T00:00:02Z' },
      ],
    });
    expect(result.executionId).toBe('exec-9');
    expect(result.messages).toHaveLength(2);
  });
  it('handles array payload form', () => {
    const result = normalizeExecutionConversationPayload([{ id: 'm1' }]);
    expect(result.count).toBe(1);
  });
});

describe('normalizeFlowStatusFromExecution', () => {
  it('maps various status strings', () => {
    expect(normalizeFlowStatusFromExecution('')).toBe('idle');
    expect(normalizeFlowStatusFromExecution('FAILED')).toBe('failed');
    expect(normalizeFlowStatusFromExecution('cancelled')).toBe('cancelled');
    expect(normalizeFlowStatusFromExecution('in progress')).toBe('running');
    expect(normalizeFlowStatusFromExecution('succeeded')).toBe('completed');
    expect(normalizeFlowStatusFromExecution('weird')).toBe('idle');
  });
});

describe('resolveFlowBadgeStatus', () => {
  it('maps execution status to badge status', () => {
    expect(resolveFlowBadgeStatus('completed', false)).toBe('success');
    expect(resolveFlowBadgeStatus('failed', false)).toBe('error');
    expect(resolveFlowBadgeStatus('idle', true)).toBe('running');
    expect(resolveFlowBadgeStatus('idle', false)).toBe('idle');
  });
});

describe('getFlowEdgeStatus', () => {
  it('maps node status to edge status', () => {
    expect(getFlowEdgeStatus('Executing')).toBe('executing');
    expect(getFlowEdgeStatus('Completed')).toBe('completed');
    expect(getFlowEdgeStatus('Failed')).toBe('failed');
    expect(getFlowEdgeStatus('Other')).toBe('idle');
  });
});

describe('buildFlowEdgeStatusMap', () => {
  it('returns empty for missing edges or events', () => {
    expect(buildFlowEdgeStatusMap({ edges: [], events: [] })).toEqual({});
  });
  it('marks edges executing then completed', () => {
    const edges = [{ source: 'a', target: 'b' }];
    const events = [
      { nodeId: 'b', prevNodeId: 'a', eventType: 'node_started' },
      { nodeId: 'b', prevNodeId: 'a', eventType: 'node_completed' },
    ];
    const map = buildFlowEdgeStatusMap({ edges, events });
    expect(map['a::b']).toBe('completed');
  });
  it('falls back to prior event source and marks failed', () => {
    const edges = [{ source: 'a', target: 'b' }];
    const events = [
      { nodeId: 'a', eventType: 'node_completed' },
      { nodeId: 'b', eventType: 'node_started' },
      { nodeId: 'b', eventType: 'node_failed' },
    ];
    const map = buildFlowEdgeStatusMap({ edges, events });
    expect(map['a::b']).toBe('failed');
  });
});

describe('inferNodeStatusFromConversationEvent', () => {
  it('infers status from event type and flow status', () => {
    expect(inferNodeStatusFromConversationEvent('node_failed', 'running')).toBe('Failed');
    expect(inferNodeStatusFromConversationEvent('node_started', 'running')).toBe('Executing');
    expect(inferNodeStatusFromConversationEvent('update', 'failed')).toBe('Failed');
    expect(inferNodeStatusFromConversationEvent('update', 'completed')).toBe('Completed');
  });
});

describe('buildChatMessagesFromExecutionConversation', () => {
  it('handles non-array and empty', () => {
    expect(buildChatMessagesFromExecutionConversation(null)).toEqual([]);
  });
  it('emits base messages and rich result cards', () => {
    const messages = [
      { id: 'u1', message: 'do it', eventType: 'user_prompt', metadata: {} },
      {
        id: 'c1',
        message: 'done',
        eventType: 'node_completed',
        nodeName: 'Train',
        nodeId: 'n1',
        nodeOutput: { metrics: { acc: 1 } },
        metadata: {},
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];
    const result = buildChatMessagesFromExecutionConversation(messages);
    expect(result.some((m) => m.model === 'flow-node-result')).toBe(true);
  });
  it('unwraps nested code_block output', () => {
    const messages = [
      {
        id: 'c2',
        message: '',
        eventType: 'node_completed',
        nodeId: 'n2',
        nodeOutput: { output: { artifact_path: '/tmp/x' } },
        metadata: {},
      },
    ];
    const result = buildChatMessagesFromExecutionConversation(messages);
    expect(result).toHaveLength(2);
  });
});

describe('buildFlowEventsFromExecutionConversation', () => {
  it('maps messages to events', () => {
    const events = buildFlowEventsFromExecutionConversation(
      [{ id: 'm1', eventType: 'node_completed', nodeId: 'n1' }],
      { executionId: 'exec-1', flowStatus: 'completed' }
    );
    expect(events).toHaveLength(1);
    expect(events[0].executionId).toBe('exec-1');
  });
  it('handles non-array input', () => {
    expect(buildFlowEventsFromExecutionConversation(null, {})).toEqual([]);
  });
});

describe('backfillCompletedAncestorEvents', () => {
  const nodes = [
    { id: 'a', data: { label: 'A' } },
    { id: 'b', data: { label: 'B' } },
    { id: 'c', data: { label: 'C' } },
  ];
  const edges = [
    { source: 'a', target: 'b' },
    { source: 'b', target: 'c' },
  ];

  it('returns events unchanged with no edges', () => {
    const events = [{ nodeId: 'c', nodeStatus: 'Completed', timestamp: '2026-01-01T00:00:00Z' }];
    expect(backfillCompletedAncestorEvents({ events, edges: [], nodes })).toBe(events);
  });

  it('returns events unchanged when no completed seeds', () => {
    const events = [{ nodeId: 'a', nodeStatus: 'Executing', timestamp: '2026-01-01T00:00:00Z' }];
    expect(backfillCompletedAncestorEvents({ events, edges, nodes })).toBe(events);
  });

  it('backfills ancestor completions for a downstream completed node', () => {
    const events = [{ nodeId: 'c', nodeStatus: 'Completed', timestamp: '2026-01-01T00:00:00Z' }];
    const result = backfillCompletedAncestorEvents({
      events,
      edges,
      nodes,
      executionId: 'exec-1',
      flowStatus: 'completed',
    });
    expect(result.length).toBeGreaterThan(events.length);
    expect(result.some((e) => e.nodeId === 'a' && e.nodeOutput.synthetic)).toBe(true);
  });

  it('ignores events without a nodeId during backfill', () => {
    const events = [
      { nodeStatus: 'Completed', timestamp: '2026-01-01T00:00:00Z' },
      { nodeId: 'c', nodeStatus: 'Completed', timestamp: '2026-01-01T00:00:01Z' },
    ];
    const result = backfillCompletedAncestorEvents({ events, edges, nodes });
    expect(result.length).toBeGreaterThanOrEqual(events.length);
  });

  it('does not backfill across failed nodes', () => {
    const events = [
      { nodeId: 'b', nodeStatus: 'Failed', timestamp: '2026-01-01T00:00:00Z' },
      { nodeId: 'c', nodeStatus: 'Completed', timestamp: '2026-01-01T00:00:01Z' },
    ];
    const result = backfillCompletedAncestorEvents({ events, edges, nodes });
    expect(result.some((e) => e.nodeId === 'a' && e.nodeOutput?.synthetic)).toBe(false);
  });
});

describe('markAllNodesCompletedForExecution', () => {
  it('returns events unchanged when no nodes', () => {
    const events = [{ nodeId: 'a' }];
    expect(markAllNodesCompletedForExecution({ events, nodes: [] })).toBe(events);
  });
  it('appends completion events for every node', () => {
    const nodes = [
      { id: 'a', data: { label: 'A' } },
      { id: 'b', data: { label: 'B' } },
    ];
    const result = markAllNodesCompletedForExecution({
      events: [],
      nodes,
      executionId: 'exec-9',
      flowStatus: 'completed',
    });
    expect(result).toHaveLength(2);
    expect(result.every((e) => e.nodeStatus === 'Completed')).toBe(true);
  });
});

describe('normalizeExecutionDetailToFlowSnapshot extra branches', () => {
  it('returns an idle snapshot for invalid payloads', () => {
    const snap = normalizeExecutionDetailToFlowSnapshot(null);
    expect(snap.flowStatus).toBe('idle');
    expect(snap.events).toEqual([]);
  });

  it('builds a snapshot with executed nodes and statuses', () => {
    const payload = {
      execution_id: 'exec-1',
      status: 'completed',
      current_node: 'n2',
      node_statuses: { n1: 'completed', n2: 'running' },
      executed_nodes: [
        {
          node_id: 'n1',
          status: 'completed',
          completed_at: '2026-01-01T00:00:01Z',
          output: { ok: true },
        },
        { node_id: 'n2', status: 'running', started_at: '2026-01-01T00:00:02Z', input: {} },
      ],
    };
    const nodes = [
      { id: 'n1', data: { label: 'One', nodeType: 'agent' } },
      { id: 'n2', data: { label: 'Two', nodeType: 'human_approval' } },
    ];
    const snap = normalizeExecutionDetailToFlowSnapshot(payload, { nodes });
    expect(snap.executionId).toBe('exec-1');
    expect(snap.nodeStatuses.n1).toBe('Completed');
    expect(Object.keys(snap.nodeDetails)).toContain('n1');
  });

  it('captures human approval requests on active executions', () => {
    const payload = {
      execution_id: 'exec-2',
      status: 'running',
      current_node: 'n2',
      node_statuses: { n2: 'running' },
      executed_nodes: [
        {
          node_id: 'n2',
          status: 'running',
          started_at: '2026-01-01T00:00:02Z',
          input: { node_type: 'human_approval' },
        },
      ],
      input_request: { prompt: 'Approve?', input_type: 'text', options: ['yes', 'no'] },
    };
    const nodes = [{ id: 'n2', data: { label: 'Approve', nodeType: 'human_approval' } }];
    const snap = normalizeExecutionDetailToFlowSnapshot(payload, { nodes });
    expect(snap.awaitingApproval).toBeTruthy();
    expect(snap.awaitingApproval.nodeType).toBe('human_approval');
  });
});
