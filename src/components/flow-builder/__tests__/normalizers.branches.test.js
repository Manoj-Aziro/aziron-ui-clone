import { describe, expect, it } from 'vitest';

import {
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

const NODES = [
  { id: 'n1', data: { label: 'Node One', nodeType: 'agent' } },
  { id: 'approval', data: { label: 'Approve', nodeType: 'human_approval' } },
];

describe('normalizeFlowStatusFromExecution', () => {
  it.each([
    ['', 'idle'],
    ['  ', 'idle'],
    ['FAILED', 'failed'],
    ['some error', 'failed'],
    ['exception thrown', 'failed'],
    ['cancelled', 'cancelled'],
    ['running', 'running'],
    ['in progress', 'running'],
    ['pending', 'running'],
    ['queued', 'running'],
    ['completed', 'completed'],
    ['success', 'completed'],
    ['succeeded', 'completed'],
    ['done', 'completed'],
    ['weird', 'idle'],
  ])('maps %p to %p', (input, expected) => {
    expect(normalizeFlowStatusFromExecution(input)).toBe(expected);
  });
});

describe('resolveFlowBadgeStatus', () => {
  it.each([
    ['completed', false, 'success'],
    ['failed', false, 'error'],
    ['cancelled', false, 'error'],
    ['', true, 'running'],
    ['', false, 'idle'],
  ])('status %p isExecuting %p -> %p', (status, isExecuting, expected) => {
    expect(resolveFlowBadgeStatus(status, isExecuting)).toBe(expected);
  });
});

describe('getFlowEdgeStatus', () => {
  it.each([
    ['Executing', 'executing'],
    ['Completed', 'completed'],
    ['Failed', 'failed'],
    ['Unknown', 'idle'],
    [null, 'idle'],
  ])('maps %p to %p', (input, expected) => {
    expect(getFlowEdgeStatus(input)).toBe(expected);
  });
});

describe('inferNodeStatusFromConversationEvent', () => {
  it.each([
    ['node_failed', 'running', 'Failed'],
    ['error_thrown', 'running', 'Failed'],
    ['exception', 'running', 'Failed'],
    ['node_started', 'running', 'Executing'],
    ['processing', 'running', 'Executing'],
    ['creating', 'running', 'Executing'],
    ['pending', 'running', 'Executing'],
    ['monitoring', 'running', 'Executing'],
    ['node_started', 'failed', 'Failed'],
    ['node_started', 'cancelled', 'Failed'],
    ['node_completed', 'completed', 'Completed'],
    ['', 'running', 'Completed'],
  ])('event %p flowStatus %p -> %p', (eventType, flowStatus, expected) => {
    expect(inferNodeStatusFromConversationEvent(eventType, flowStatus)).toBe(expected);
  });
});

describe('buildFlowEdgeStatusMap branches', () => {
  it('returns empty map when edges or events are missing', () => {
    expect(buildFlowEdgeStatusMap({ edges: null, events: [] })).toEqual({});
    expect(buildFlowEdgeStatusMap({ edges: [], events: [{ nodeId: 'a' }] })).toEqual({});
    expect(buildFlowEdgeStatusMap({ edges: [{ source: 'a', target: 'b' }], events: [] })).toEqual(
      {}
    );
  });

  it('builds statuses from transition and terminal events', () => {
    const edges = [
      { source: 'a', target: 'b' },
      { source: 'b', target: 'c' },
    ];
    const events = [
      { nodeId: 'a', eventType: 'node_completed', nodeStatus: 'Completed' },
      { nodeId: 'b', eventType: 'node_started', nodeStatus: 'Executing' },
      { nodeId: 'b', eventType: 'node_completed', nodeStatus: 'Completed' },
      { nodeId: 'c', eventType: 'node_started', nodeStatus: 'Executing' },
    ];
    const map = buildFlowEdgeStatusMap({ edges, events });
    expect(typeof map).toBe('object');
    expect(Object.keys(map).length).toBeGreaterThan(0);
  });

  it('skips events without a node id', () => {
    const edges = [{ source: 'a', target: 'b' }];
    const events = [{ eventType: 'node_started' }, { nodeId: 'b', eventType: 'node_completed' }];
    expect(() => buildFlowEdgeStatusMap({ edges, events })).not.toThrow();
  });
});

describe('buildChatMessagesFromExecutionConversation branches', () => {
  it('returns [] for non-arrays', () => {
    expect(buildChatMessagesFromExecutionConversation(null)).toEqual([]);
  });

  it('maps a plain agent message with fallback data', () => {
    const out = buildChatMessagesFromExecutionConversation([
      { id: 'm1', eventType: 'node_started', message: '   ' },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].sender).toBe('agent');
    expect(out[0].data).toContain('Event:');
  });

  it.each([
    [{ result: 'r' }],
    [{ metrics: { a: 1 } }],
    [{ inference_metrics: { a: 1 } }],
    [{ artifact_path: '/x' }],
    [{ artifact_url: 'http://x' }],
    [{ training_metrics: {} }],
    [{ adaptive_card: {} }],
    [{ media_type: 'image' }],
    [{ panels: [{}] }],
  ])('emits a rich result card for node_completed with %p', (nodeOutput) => {
    const out = buildChatMessagesFromExecutionConversation([
      {
        id: 'm2',
        eventType: 'node_completed',
        nodeName: 'N',
        nodeId: 'n',
        nodeOutput,
        message: 'done',
      },
    ]);
    expect(out).toHaveLength(2);
    expect(out[1].model).toBe('flow-node-result');
  });

  it('unwraps a code_block style nested output', () => {
    const out = buildChatMessagesFromExecutionConversation([
      {
        id: 'm3',
        eventType: 'node_completed',
        nodeName: 'Code',
        nodeOutput: { output: { result: 'inner' } },
        message: 'ok',
      },
    ]);
    expect(out).toHaveLength(2);
    expect(out[1].metadata.nodeOutput).toEqual({ result: 'inner' });
  });

  it('does not emit a result card for non-rich output', () => {
    const out = buildChatMessagesFromExecutionConversation([
      { id: 'm4', eventType: 'node_completed', nodeOutput: { foo: 'bar' }, message: 'x' },
    ]);
    expect(out).toHaveLength(1);
  });
});

describe('buildFlowEventsFromExecutionConversation branches', () => {
  it('returns [] for non-arrays', () => {
    expect(
      buildFlowEventsFromExecutionConversation(null, { executionId: 'e', flowStatus: 'running' })
    ).toEqual([]);
  });

  it('applies defaults for missing fields', () => {
    const out = buildFlowEventsFromExecutionConversation([{}], {
      executionId: 'exec-1',
      flowStatus: 'completed',
    });
    expect(out[0].eventType).toBe('node_completed');
    expect(out[0].priority).toBe('low');
    expect(out[0].executionId).toBe('exec-1');
  });
});

describe('backfillCompletedAncestorEvents branches', () => {
  it('returns events unchanged when no edges or events', () => {
    const events = [{ nodeId: 'a', nodeStatus: 'Completed' }];
    expect(backfillCompletedAncestorEvents({ events, edges: [], nodes: [] })).toBe(events);
    expect(
      backfillCompletedAncestorEvents({ events: [], edges: [{ source: 'a', target: 'b' }] })
    ).toEqual([]);
  });

  it('returns events unchanged when there are no completed seeds', () => {
    const events = [{ nodeId: 'b', nodeStatus: 'Executing' }];
    const edges = [{ source: 'a', target: 'b' }];
    expect(backfillCompletedAncestorEvents({ events, edges, nodes: [] })).toBe(events);
  });

  it('synthesizes completed ancestor events', () => {
    const events = [
      { nodeId: 'c', nodeStatus: 'Completed', timestamp: '2026-06-15T00:00:00.000Z' },
    ];
    const edges = [
      { source: 'a', target: 'b' },
      { source: 'b', target: 'c' },
    ];
    const nodes = [
      { id: 'a', data: { label: 'A node' } },
      { id: 'b', data: { label: 'B node' } },
      { id: 'c', data: { label: 'C node' } },
    ];
    const out = backfillCompletedAncestorEvents({
      events,
      edges,
      nodes,
      executionId: 'exec-9',
      flowStatus: 'completed',
    });
    expect(out.length).toBeGreaterThan(events.length);
    const synthetic = out.find((e) => String(e.id || '').startsWith('synthetic-completed-'));
    expect(synthetic.nodeStatus).toBe('Completed');
  });

  it('does not backfill ancestors that already failed', () => {
    const events = [
      { nodeId: 'a', nodeStatus: 'Failed', timestamp: '2026-06-15T00:00:00.000Z' },
      { nodeId: 'c', nodeStatus: 'Completed', timestamp: '2026-06-15T00:00:01.000Z' },
    ];
    const edges = [
      { source: 'a', target: 'b' },
      { source: 'b', target: 'c' },
    ];
    const out = backfillCompletedAncestorEvents({ events, edges, nodes: [], executionId: 'e' });
    // b should be synthesized but a (failed) should not
    expect(out.some((e) => e.id === 'synthetic-completed-e-a')).toBe(false);
  });
});

describe('normalizeExecutionDetailToFlowSnapshot branches', () => {
  it('returns an idle snapshot for empty payloads', () => {
    const snap = normalizeExecutionDetailToFlowSnapshot(null);
    expect(snap.flowStatus).toBe('idle');
    expect(snap.events).toEqual([]);
    expect(snap.nodeStatuses).toEqual({});
  });

  it('normalizes a completed execution with snake_case executed nodes', () => {
    const snap = normalizeExecutionDetailToFlowSnapshot(
      {
        data: {
          execution_id: 'exec-1',
          status: 'completed',
          node_statuses: { n1: 'completed', '': 'skip' },
          executed_nodes: [
            {
              node_id: 'n1',
              status: 'completed',
              started_at: '2026-06-15T00:00:00.000Z',
              completed_at: '2026-06-15T00:00:01.000Z',
              input: { foo: 1 },
              output: { result: 'ok' },
            },
          ],
        },
      },
      { nodes: NODES }
    );
    expect(snap.executionId).toBe('exec-1');
    expect(snap.flowStatus).toBe('completed');
    expect(snap.nodeStatuses.n1).toBeTruthy();
    expect(snap.events[0].nodeInput).toEqual({ foo: 1 });
    expect(snap.events[0].nodeOutput).toEqual({ result: 'ok' });
  });

  it('normalizes a running execution with camelCase fields and current node', () => {
    const snap = normalizeExecutionDetailToFlowSnapshot(
      {
        executionId: 'exec-2',
        status: 'running',
        currentNode: 'n1',
        progress: { done: 1, total: 3 },
        nodeStatuses: { n1: 'running' },
        executedNodes: [{ nodeId: 'n1', startedAt: '2026-06-15T00:00:00.000Z' }],
      },
      { nodes: NODES }
    );
    expect(snap.flowStatus).toBe('running');
    expect(snap.currentNode).toBe('n1');
    expect(snap.nodeStatuses.n1).toBe('Executing');
    expect(snap.progress).toEqual({ done: 1, total: 3 });
  });

  it('builds an awaitingApproval payload for a human_approval current node', () => {
    const snap = normalizeExecutionDetailToFlowSnapshot(
      {
        execution_id: 'exec-3',
        status: 'running',
        current_node: 'approval',
        input_request: {
          prompt: 'Approve?',
          input_type: 'choice',
          options: ['yes', 'no'],
        },
        executed_nodes: [],
      },
      { nodes: NODES }
    );
    expect(snap.awaitingApproval).toBeTruthy();
    expect(snap.awaitingApproval.nodeType).toBe('human_approval');
    expect(snap.awaitingApproval.inputRequest.prompt).toBe('Approve?');
    expect(snap.awaitingApproval.inputRequest.options).toEqual(['yes', 'no']);
  });

  it('skips executed nodes without an id and ignores non-object progress', () => {
    const snap = normalizeExecutionDetailToFlowSnapshot(
      {
        id: 'exec-4',
        status: 'failed',
        progress: 'not-an-object',
        executed_nodes: [{ status: 'failed' }, { node_id: 'n1', status: 'failed' }],
      },
      { nodes: NODES }
    );
    expect(snap.progress).toBeNull();
    expect(snap.flowStatus).toBe('failed');
    expect(Object.keys(snap.nodeDetails)).toEqual(['n1']);
  });
});

describe('markAllNodesCompletedForExecution branches', () => {
  it('returns events unchanged when there are no nodes', () => {
    const events = [{ nodeId: 'a' }];
    expect(markAllNodesCompletedForExecution({ events, nodes: [] })).toBe(events);
  });

  it('appends completion events for all valid nodes', () => {
    const out = markAllNodesCompletedForExecution({
      events: [{ nodeId: 'a', timestamp: '2026-06-15T00:00:00.000Z' }],
      nodes: [{ id: 'a', data: { label: 'A' } }, { id: 'b' }, null],
      executionId: 'exec-1',
      flowStatus: 'completed',
    });
    expect(out.length).toBeGreaterThan(1);
    const synthetic = out.filter((e) => String(e.id || '').startsWith('synthetic-all-completed-'));
    expect(synthetic).toHaveLength(2);
    expect(synthetic.every((e) => e.eventType === 'node_completed')).toBe(true);
  });

  it('falls back to a generated timestamp when none present', () => {
    const out = markAllNodesCompletedForExecution({
      events: [],
      nodes: [{ id: 'x' }],
      executionId: null,
      flowStatus: 'completed',
    });
    expect(out[0].nodeId).toBe('x');
    expect(out[0].id).toContain('history');
  });
});
