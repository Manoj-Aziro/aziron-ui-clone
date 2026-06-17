import { describe, expect, it } from 'vitest';

import {
  unwrapFlowPayload,
  normalizeFlowsListResponse,
  normalizeFlowVersionOptions,
  normalizeFlowExecutionHistory,
  normalizeExecutionConversationPayload,
  normalizeFlowStatusFromExecution,
  resolveFlowBadgeStatus,
  getFlowEdgeStatus,
  buildFlowEdgeStatusMap,
  normalizeExecutionDetailToFlowSnapshot,
  inferNodeStatusFromConversationEvent,
  buildChatMessagesFromExecutionConversation,
  buildFlowEventsFromExecutionConversation,
  backfillCompletedAncestorEvents,
  markAllNodesCompletedForExecution,
} from '../normalizers';

describe('unwrapFlowPayload', () => {
  it('returns the payload unchanged for non-object inputs', () => {
    expect(unwrapFlowPayload(null)).toBeNull();
    expect(unwrapFlowPayload(undefined)).toBeUndefined();
    expect(unwrapFlowPayload('flow')).toBe('flow');
    expect(unwrapFlowPayload(42)).toBe(42);
  });

  it('unwraps the nested data object when present', () => {
    const inner = { id: 'flow-1', name: 'My Flow' };
    expect(unwrapFlowPayload({ data: inner })).toBe(inner);
  });

  it('returns the original object when data is not an object', () => {
    const payload = { id: 'flow-2', data: 'not-an-object' };
    expect(unwrapFlowPayload(payload)).toBe(payload);
  });

  it('returns the original object when there is no data field', () => {
    const payload = { id: 'flow-3' };
    expect(unwrapFlowPayload(payload)).toBe(payload);
  });
});

describe('normalizeFlowsListResponse', () => {
  it('returns empty defaults for non-object payloads', () => {
    expect(normalizeFlowsListResponse(null)).toEqual({ items: [], metadata: null });
    expect(normalizeFlowsListResponse('nope')).toEqual({ items: [], metadata: null });
    expect(normalizeFlowsListResponse(7)).toEqual({ items: [], metadata: null });
  });

  it('treats a top-level array payload as the items list', () => {
    const flows = [{ id: 'a' }, { id: 'b' }];
    expect(normalizeFlowsListResponse(flows)).toEqual({ items: flows, metadata: null });
  });

  it('reads items from data.items', () => {
    const result = normalizeFlowsListResponse({
      data: { items: [{ id: 'x' }], metadata: { total: 1 } },
    });
    expect(result.items).toEqual([{ id: 'x' }]);
    expect(result.metadata).toEqual({ total: 1 });
  });

  it('reads items from data.data array', () => {
    const result = normalizeFlowsListResponse({ data: { data: [{ id: 'y' }] } });
    expect(result.items).toEqual([{ id: 'y' }]);
    expect(result.metadata).toBeNull();
  });

  it('reads items from nested data.data.items array', () => {
    const result = normalizeFlowsListResponse({ data: { data: { items: [{ id: 'z' }] } } });
    expect(result.items).toEqual([{ id: 'z' }]);
  });

  it('falls back to empty items when no array shape matches', () => {
    const result = normalizeFlowsListResponse({ data: { something: 'else' } });
    expect(result.items).toEqual([]);
  });

  it('ignores non-object metadata', () => {
    const result = normalizeFlowsListResponse({ items: [], metadata: 'bad' });
    expect(result.metadata).toBeNull();
  });
});

describe('normalizeFlowVersionOptions edge cases', () => {
  it('returns an empty array for non-version payloads', () => {
    expect(normalizeFlowVersionOptions(null)).toEqual([]);
    expect(normalizeFlowVersionOptions({ data: { foo: 'bar' } })).toEqual([]);
  });

  it('handles a bare array of primitive versions and dedupes', () => {
    const result = normalizeFlowVersionOptions([2, 1, 2]);
    expect(result.map((entry) => entry.value)).toEqual(['2', '1']);
    expect(result[0]).toMatchObject({ id: '2', label: 'v2', shortLabel: 'v2', createdAtLabel: '' });
  });

  it('reads from a versions key array', () => {
    const result = normalizeFlowVersionOptions({ versions: [{ version: 5 }] });
    expect(result[0].value).toBe('5');
  });

  it('honours an explicit label and uuid id', () => {
    const result = normalizeFlowVersionOptions({
      items: [{ version: 7, label: 'Release 7', uuid: 'abc-uuid', createdAt: 'invalid-date' }],
    });
    expect(result[0]).toMatchObject({ value: '7', label: 'Release 7', createdAtLabel: '' });
  });

  it('sorts non-numeric version values lexicographically descending', () => {
    const result = normalizeFlowVersionOptions(['alpha', 'beta']);
    expect(result.map((entry) => entry.value)).toEqual(['beta', 'alpha']);
    expect(result[0].label).toBe('vbeta');
  });

  it('filters out null/undefined/empty version entries', () => {
    const result = normalizeFlowVersionOptions([null, undefined, { version: null }, { version: 9 }]);
    expect(result.map((entry) => entry.value)).toEqual(['9']);
  });
});

describe('normalizeFlowExecutionHistory edge cases', () => {
  it('returns empty for non-array, non-shaped payloads', () => {
    expect(normalizeFlowExecutionHistory(null)).toEqual([]);
    expect(normalizeFlowExecutionHistory({ data: { foo: 'bar' } })).toEqual([]);
  });

  it('reads executions from items key and computes numeric duration', () => {
    const result = normalizeFlowExecutionHistory({
      items: [
        {
          id: 'run-x',
          status: 'done',
          duration_ms: '1500',
          completed_at: '2026-02-01T00:00:00Z',
        },
      ],
    });
    expect(result[0]).toMatchObject({ id: 'run-x', status: 'done', duration: 1500 });
  });

  it('drops object entries without an id', () => {
    const result = normalizeFlowExecutionHistory([{ status: 'completed' }]);
    expect(result).toEqual([]);
  });

  it('orders entries with valid timestamps before those without', () => {
    const result = normalizeFlowExecutionHistory([
      { id: 'no-time' },
      { id: 'with-time', started_at: '2026-01-01T00:00:00Z' },
    ]);
    expect(result.map((entry) => entry.id)).toEqual(['with-time', 'no-time']);
  });

  it('keeps original order for entries that both lack timestamps', () => {
    const result = normalizeFlowExecutionHistory([{ id: 'first' }, { id: 'second' }]);
    expect(result.map((entry) => entry.id)).toEqual(['first', 'second']);
  });
});

describe('normalizeExecutionConversationPayload edge cases', () => {
  it('returns zero count and empty messages for empty payloads', () => {
    const result = normalizeExecutionConversationPayload(null);
    expect(result).toEqual({ count: 0, executionId: '', messages: [] });
  });

  it('reads messages from items and a bare array', () => {
    const fromItems = normalizeExecutionConversationPayload({
      items: [{ id: 'a', message: 'hi', created_at: '2026-01-01T00:00:00Z' }],
    });
    expect(fromItems.messages).toHaveLength(1);

    const fromArray = normalizeExecutionConversationPayload([
      { id: 'b', message: 'yo', created_at: '2026-01-01T00:00:00Z' },
    ]);
    expect(fromArray.messages[0].id).toBe('b');
  });

  it('synthesizes ids and derives executionId from first message', () => {
    const result = normalizeExecutionConversationPayload({
      messages: [
        { execution_id: 'exec-from-msg', message: 'a', created_at: '2026-01-01T00:00:00Z' },
      ],
    });
    expect(result.messages[0].id).toBe('execution-message-1');
    expect(result.executionId).toBe('exec-from-msg');
  });

  it('skips non-object message entries and captures rich node output fields', () => {
    const result = normalizeExecutionConversationPayload({
      execution_id: 'exec-7',
      count: 99,
      messages: [
        null,
        'not-an-object',
        {
          id: 'm1',
          node_output: { result: 'ok' },
          node_type: 'agent_call',
          message: 12345,
          metadata: { node_type: 'fallback' },
        },
      ],
    });
    expect(result.count).toBe(99);
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0]).toMatchObject({
      id: 'm1',
      nodeOutput: { result: 'ok' },
      nodeType: 'agent_call',
      message: '',
      priority: 'low',
    });
  });

  it('falls back to camelCase nodeOutput and metadata node_type', () => {
    const result = normalizeExecutionConversationPayload({
      messages: [
        {
          id: 'm2',
          nodeOutput: { result: 'cc' },
          metadata: { node_type: 'meta_type' },
          created_at: '2026-01-01T00:00:00Z',
        },
      ],
    });
    expect(result.messages[0].nodeOutput).toEqual({ result: 'cc' });
    expect(result.messages[0].nodeType).toBe('meta_type');
  });
});

describe('normalizeFlowStatusFromExecution', () => {
  it('returns idle for empty/whitespace input', () => {
    expect(normalizeFlowStatusFromExecution('')).toBe('idle');
    expect(normalizeFlowStatusFromExecution('   ')).toBe('idle');
    expect(normalizeFlowStatusFromExecution(null)).toBe('idle');
    expect(normalizeFlowStatusFromExecution(undefined)).toBe('idle');
  });

  it('maps failure-like statuses to failed', () => {
    expect(normalizeFlowStatusFromExecution('FAILED')).toBe('failed');
    expect(normalizeFlowStatusFromExecution('runtime error')).toBe('failed');
    expect(normalizeFlowStatusFromExecution('exception thrown')).toBe('failed');
  });

  it('maps cancel-like statuses to cancelled', () => {
    expect(normalizeFlowStatusFromExecution('Cancelled')).toBe('cancelled');
  });

  it('maps in-flight statuses to running', () => {
    expect(normalizeFlowStatusFromExecution('running')).toBe('running');
    expect(normalizeFlowStatusFromExecution('in progress')).toBe('running');
    expect(normalizeFlowStatusFromExecution('pending')).toBe('running');
    expect(normalizeFlowStatusFromExecution('queued')).toBe('running');
  });

  it('maps success-like statuses to completed', () => {
    expect(normalizeFlowStatusFromExecution('complete')).toBe('completed');
    expect(normalizeFlowStatusFromExecution('success')).toBe('completed');
    expect(normalizeFlowStatusFromExecution('succeeded')).toBe('completed');
    expect(normalizeFlowStatusFromExecution('done')).toBe('completed');
  });

  it('falls back to idle for unrecognized statuses', () => {
    expect(normalizeFlowStatusFromExecution('paused')).toBe('idle');
  });
});

describe('resolveFlowBadgeStatus', () => {
  it('returns success for completed flows', () => {
    expect(resolveFlowBadgeStatus('completed', false)).toBe('success');
  });

  it('returns error for failed or cancelled flows', () => {
    expect(resolveFlowBadgeStatus('failed', false)).toBe('error');
    expect(resolveFlowBadgeStatus('cancelled', false)).toBe('error');
  });

  it('returns running when actively executing without a terminal status', () => {
    expect(resolveFlowBadgeStatus('queued', true)).toBe('running');
    expect(resolveFlowBadgeStatus('', true)).toBe('running');
  });

  it('returns idle otherwise', () => {
    expect(resolveFlowBadgeStatus('', false)).toBe('idle');
    expect(resolveFlowBadgeStatus('unknown', false)).toBe('idle');
  });
});

describe('getFlowEdgeStatus', () => {
  it('maps known node statuses and falls back to idle', () => {
    expect(getFlowEdgeStatus('Executing')).toBe('executing');
    expect(getFlowEdgeStatus('Completed')).toBe('completed');
    expect(getFlowEdgeStatus('Failed')).toBe('failed');
    expect(getFlowEdgeStatus('   Completed   ')).toBe('completed');
    expect(getFlowEdgeStatus(null)).toBe('idle');
    expect(getFlowEdgeStatus('Unknown')).toBe('idle');
  });
});

describe('buildFlowEdgeStatusMap branches', () => {
  it('returns empty object when edges or events are empty', () => {
    expect(buildFlowEdgeStatusMap({ edges: [], events: [] })).toEqual({});
    expect(buildFlowEdgeStatusMap({ edges: null, events: null })).toEqual({});
    expect(buildFlowEdgeStatusMap({ edges: [{ source: 'a', target: 'b' }], events: [] })).toEqual(
      {}
    );
  });

  it('skips events with no nodeId', () => {
    const result = buildFlowEdgeStatusMap({
      edges: [{ source: 'a', target: 'b' }],
      events: [{ eventType: 'node_started', nodeId: '' }],
    });
    expect(result).toEqual({});
  });

  it('uses prevNodeId directly when it matches a known edge', () => {
    const result = buildFlowEdgeStatusMap({
      edges: [{ source: 'a', target: 'b' }],
      events: [{ eventType: 'node_started', nodeId: 'b', prevNodeId: 'a' }],
    });
    expect(result).toEqual({ 'a::b': 'executing' });
  });

  it('falls back to the nearest preceding event node as edge source', () => {
    const result = buildFlowEdgeStatusMap({
      edges: [{ source: 'a', target: 'b' }],
      events: [
        { eventType: 'node_completed', nodeId: 'a' },
        { eventType: 'node_started', nodeId: 'b' },
      ],
    });
    expect(result).toEqual({ 'a::b': 'executing' });
  });

  it('ignores events when no source can be resolved and there is no active edge', () => {
    const result = buildFlowEdgeStatusMap({
      edges: [{ source: 'a', target: 'b' }],
      events: [{ eventType: 'node_started', nodeId: 'b' }],
    });
    expect(result).toEqual({});
  });

  it('marks the active edge failed on node_error', () => {
    const result = buildFlowEdgeStatusMap({
      edges: [{ source: 'a', target: 'b' }],
      events: [
        { eventType: 'node_started', nodeId: 'b', prevNodeId: 'a' },
        { eventType: 'node_error', nodeId: 'b' },
      ],
    });
    expect(result).toEqual({ 'a::b': 'failed' });
  });

  it('ignores terminal events that resolve to an unknown edge', () => {
    const result = buildFlowEdgeStatusMap({
      edges: [{ source: 'a', target: 'b' }],
      events: [{ eventType: 'node_completed', nodeId: 'c', prevNodeId: 'x' }],
    });
    expect(result).toEqual({});
  });
});

describe('normalizeExecutionDetailToFlowSnapshot edge cases', () => {
  it('returns an idle skeleton for empty payloads', () => {
    const result = normalizeExecutionDetailToFlowSnapshot(null);
    expect(result).toMatchObject({
      executionId: null,
      flowStatus: 'idle',
      currentNode: '',
      progress: null,
      nodeStatuses: {},
      nodeDetails: {},
      events: [],
      lastEventType: null,
    });
    expect(typeof result.updatedAt).toBe('string');
  });

  it('reads camelCase keys and skips executed nodes without ids', () => {
    const result = normalizeExecutionDetailToFlowSnapshot(
      {
        executionId: 'exec-cc',
        status: 'running',
        currentNode: 'live',
        nodeStatuses: { live: 'running', other: 'completed' },
        executedNodes: [
          { node_id: '', status: 'completed' },
          { nodeId: 'other', status: 'completed', startedAt: '2026-01-01T00:00:00Z' },
        ],
      },
      { nodes: [{ id: 'live', data: { label: 'Live Node', nodeType: 'agent_call' } }] }
    );

    expect(result.executionId).toBe('exec-cc');
    expect(result.flowStatus).toBe('running');
    expect(result.nodeStatuses.live).toBe('Executing');
    expect(result.nodeStatuses.other).toBe('Completed');
    expect(Object.keys(result.nodeDetails)).toEqual(['other']);
    expect(result.lastEventType).toBe('node_completed');
  });

  it('derives node type and name from input fields and skips blank node-status keys', () => {
    const result = normalizeExecutionDetailToFlowSnapshot(
      {
        id: 'exec-id-only',
        status: 'completed',
        node_statuses: { '  ': 'completed', real: 'completed' },
        executed_nodes: [
          {
            input: { node_id: 'real', node_type: 'webhook' },
            node_name: 'Real Node',
            status: 'completed',
          },
        ],
      },
      { nodes: [{ data: { label: 'no-id' } }, null] }
    );

    expect(result.executionId).toBe('exec-id-only');
    expect(result.nodeStatuses).toMatchObject({ real: 'Completed' });
    expect(result.nodeStatuses['  ']).toBeUndefined();
    expect(result.nodeDetails.real).toMatchObject({
      nodeId: 'real',
      nodeName: 'Real Node',
      nodeType: 'webhook',
    });
  });

  it('builds an approval object only when the current node is a human_approval node', () => {
    const result = normalizeExecutionDetailToFlowSnapshot(
      {
        execution_id: 'exec-approve',
        status: 'pending',
        current_node: 'approve',
        current_input_request: {
          prompt: 'Approve?',
          inputType: 'choice',
          customFields: [{ name: 'reason' }],
          defaultValue: 'yes',
          options: ['yes', 'no'],
        },
      },
      { nodes: [{ id: 'approve', data: { label: 'Approve Step', nodeType: 'human_approval' } }] }
    );

    expect(result.awaitingApproval).toMatchObject({
      nodeId: 'approve',
      nodeType: 'human_approval',
      nodeName: 'Approve Step',
      inputRequest: {
        prompt: 'Approve?',
        input_type: 'choice',
        custom_fields: [{ name: 'reason' }],
        default_value: 'yes',
        options: ['yes', 'no'],
      },
    });
    expect(typeof result.awaitingApproval.capturedAt).toBe('number');
  });

  it('returns a null inputRequest when the approval payload lacks a structured request', () => {
    const result = normalizeExecutionDetailToFlowSnapshot(
      {
        execution_id: 'exec-approve-2',
        status: 'running',
        current_node: 'approve',
      },
      { nodes: [{ id: 'approve', data: { label: 'Approve', nodeType: 'human_approval' } }] }
    );
    expect(result.awaitingApproval).toMatchObject({ nodeId: 'approve', inputRequest: null });
  });

  it('truncates the events list to the last 150 entries', () => {
    const executedNodes = Array.from({ length: 160 }, (_, index) => ({
      node_id: `node-${index}`,
      status: 'completed',
      started_at: `2026-01-01T00:00:${String(index).padStart(2, '0')}Z`,
    }));
    const result = normalizeExecutionDetailToFlowSnapshot(
      { execution_id: 'big', status: 'completed', executed_nodes: executedNodes },
      { nodes: [] }
    );
    expect(result.events).toHaveLength(150);
  });
});

describe('inferNodeStatusFromConversationEvent', () => {
  it('returns Failed for failure-like event types', () => {
    expect(inferNodeStatusFromConversationEvent('node_failed', 'running')).toBe('Failed');
    expect(inferNodeStatusFromConversationEvent('connection_error', 'running')).toBe('Failed');
    expect(inferNodeStatusFromConversationEvent('exception_raised', 'completed')).toBe('Failed');
  });

  it('returns Executing for in-progress events while the flow runs', () => {
    expect(inferNodeStatusFromConversationEvent('node_started', 'running')).toBe('Executing');
    expect(inferNodeStatusFromConversationEvent('processing', 'running')).toBe('Executing');
    expect(inferNodeStatusFromConversationEvent('creating_pod', 'running')).toBe('Executing');
    expect(inferNodeStatusFromConversationEvent('monitor_check', 'running')).toBe('Executing');
  });

  it('returns Failed when the flow itself failed or was cancelled', () => {
    expect(inferNodeStatusFromConversationEvent('node_completed', 'failed')).toBe('Failed');
    expect(inferNodeStatusFromConversationEvent('node_completed', 'cancelled')).toBe('Failed');
  });

  it('defaults to Completed otherwise', () => {
    expect(inferNodeStatusFromConversationEvent('node_completed', 'completed')).toBe('Completed');
    expect(inferNodeStatusFromConversationEvent('', 'idle')).toBe('Completed');
  });
});

describe('buildChatMessagesFromExecutionConversation rich output', () => {
  it('returns an empty array for non-array input', () => {
    expect(buildChatMessagesFromExecutionConversation(null)).toEqual([]);
  });

  it('emits a result card message for node_completed events with rich output', () => {
    const result = buildChatMessagesFromExecutionConversation([
      {
        id: 'evt-1',
        eventType: 'node_completed',
        message: '',
        nodeName: 'Train Model',
        nodeId: 'train',
        nodeType: 'ml_train',
        nodeOutput: { training_metrics: { accuracy: 0.9 } },
        createdAt: '2026-01-01T00:00:00Z',
      },
    ]);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ id: 'evt-1', data: 'Event: node_completed' });
    expect(result[1]).toMatchObject({
      id: 'evt-1-result',
      model: 'flow-node-result',
      data: 'Node **Train Model** completed',
    });
    expect(result[1].metadata.nodeOutput).toEqual({ training_metrics: { accuracy: 0.9 } });
  });

  it('unwraps a nested output object before checking for rich content', () => {
    const result = buildChatMessagesFromExecutionConversation([
      {
        id: 'evt-2',
        eventType: 'node_completed',
        message: 'code finished',
        nodeId: 'code',
        nodeOutput: { output: { artifact_path: '/tmp/result.json' } },
      },
    ]);
    expect(result).toHaveLength(2);
    expect(result[1].metadata.nodeOutput).toEqual({ artifact_path: '/tmp/result.json' });
  });

  it('emits only the base message when the output is not rich', () => {
    const result = buildChatMessagesFromExecutionConversation([
      {
        id: 'evt-3',
        eventType: 'node_completed',
        message: 'plain done',
        nodeOutput: { plain: true },
      },
    ]);
    expect(result).toHaveLength(1);
  });

  it('emits only the base message for non-completed events even with rich output', () => {
    const result = buildChatMessagesFromExecutionConversation([
      {
        id: 'evt-4',
        eventType: 'node_started',
        message: 'starting',
        nodeOutput: { result: 'ignored' },
      },
    ]);
    expect(result).toHaveLength(1);
  });

  it('recognizes panel arrays as rich output and synthesizes ids', () => {
    const result = buildChatMessagesFromExecutionConversation([
      {
        eventType: 'node_completed',
        message: '',
        nodeId: 'dash',
        nodeOutput: { panels: [{ type: 'chart' }] },
      },
    ]);
    expect(result).toHaveLength(2);
    expect(result[0].id).toBe('execution-chat-1');
    expect(result[1].id).toBe('execution-chat-1-result');
  });
});

describe('buildFlowEventsFromExecutionConversation', () => {
  it('returns an empty array for non-array input', () => {
    expect(
      buildFlowEventsFromExecutionConversation(null, { executionId: 'x', flowStatus: 'running' })
    ).toEqual([]);
  });

  it('maps conversation messages into flow events with inferred node status', () => {
    const result = buildFlowEventsFromExecutionConversation(
      [
        {
          id: 'msg-1',
          eventType: 'node_started',
          nodeId: 'n1',
          nodeName: 'Node 1',
          message: 'working',
          createdAt: '2026-01-01T00:00:00Z',
        },
        {
          eventType: 'node_completed',
          nodeId: 'n2',
        },
      ],
      { executionId: 'exec-9', flowStatus: 'running' }
    );

    expect(result[0]).toMatchObject({
      id: 'msg-1',
      eventType: 'node_started',
      nodeId: 'n1',
      nodeName: 'Node 1',
      executionId: 'exec-9',
      flowStatus: 'running',
      nodeStatus: 'Executing',
      nodeOutput: { message: 'working', event_type: 'node_started' },
    });
    expect(result[1]).toMatchObject({
      id: 'execution-event-2',
      eventType: 'node_completed',
      priority: 'low',
      nodeStatus: 'Completed',
    });
    expect(typeof result[1].timestamp).toBe('string');
  });
});

describe('backfillCompletedAncestorEvents', () => {
  const baseArgs = { executionId: 'exec-1', flowStatus: 'completed' };

  it('returns events untouched when events or edges are empty', () => {
    const events = [{ nodeId: 'a', nodeStatus: 'Completed', timestamp: '2026-01-01T00:00:00Z' }];
    expect(backfillCompletedAncestorEvents({ ...baseArgs, events, edges: [], nodes: [] })).toBe(
      events
    );
    expect(
      backfillCompletedAncestorEvents({
        ...baseArgs,
        events: [],
        edges: [{ source: 'a', target: 'b' }],
        nodes: [],
      })
    ).toEqual([]);
  });

  it('returns events untouched when there are no completed seeds', () => {
    const events = [{ nodeId: 'b', nodeStatus: 'Executing', timestamp: '2026-01-01T00:00:00Z' }];
    const result = backfillCompletedAncestorEvents({
      ...baseArgs,
      events,
      edges: [{ source: 'a', target: 'b' }],
      nodes: [{ id: 'a', data: { label: 'A' } }],
    });
    expect(result).toBe(events);
  });

  it('synthesizes completed events for un-reported ancestors of completed nodes', () => {
    const events = [
      { nodeId: 'c', nodeStatus: 'Completed', timestamp: '2026-01-01T00:00:05Z' },
    ];
    const result = backfillCompletedAncestorEvents({
      ...baseArgs,
      events,
      edges: [
        { source: 'a', target: 'b' },
        { source: 'b', target: 'c' },
      ],
      nodes: [
        { id: 'a', data: { label: 'Alpha' } },
        { id: 'b', data: { label: 'Beta' } },
        { id: 'c', data: { label: 'Gamma' } },
      ],
    });

    expect(result).toHaveLength(3);
    const synthetic = result.filter((event) => event.nodeOutput?.synthetic);
    expect(synthetic.map((event) => event.nodeId).sort()).toEqual(['a', 'b']);
    expect(synthetic.map((event) => event.nodeName).sort()).toEqual(['Alpha', 'Beta']);
    synthetic.forEach((event) => {
      expect(event.nodeStatus).toBe('Completed');
      expect(event.eventType).toBe('node_completed');
    });
  });

  it('does not backfill an ancestor that explicitly failed', () => {
    const events = [
      { nodeId: 'a', nodeStatus: 'Failed', timestamp: '2026-01-01T00:00:00Z' },
      { nodeId: 'b', nodeStatus: 'Completed', timestamp: '2026-01-01T00:00:05Z' },
    ];
    const result = backfillCompletedAncestorEvents({
      ...baseArgs,
      events,
      edges: [{ source: 'a', target: 'b' }],
      nodes: [
        { id: 'a', data: { label: 'A' } },
        { id: 'b', data: { label: 'B' } },
      ],
    });
    expect(result).toBe(events);
  });

  it('returns events untouched when every ancestor already has an explicit status', () => {
    const events = [
      { nodeId: 'a', nodeStatus: 'Completed', timestamp: '2026-01-01T00:00:00Z' },
      { nodeId: 'b', nodeStatus: 'Completed', timestamp: '2026-01-01T00:00:05Z' },
    ];
    const result = backfillCompletedAncestorEvents({
      ...baseArgs,
      events,
      edges: [{ source: 'a', target: 'b' }],
      nodes: [
        { id: 'a', data: { label: 'A' } },
        { id: 'b', data: { label: 'B' } },
      ],
    });
    expect(result).toBe(events);
  });

  it('skips malformed edges and events without nodeId', () => {
    const events = [
      { nodeStatus: 'Completed', timestamp: '2026-01-01T00:00:00Z' },
      { nodeId: 'c', nodeStatus: 'Completed', timestamp: 'not-a-date' },
    ];
    const result = backfillCompletedAncestorEvents({
      ...baseArgs,
      events,
      edges: [{ source: 'a' }, { target: 'b' }, { source: 'a', target: 'c' }],
      nodes: [{ id: 'a' }],
    });
    // 'a' is an un-reported ancestor of completed 'c' -> one synthetic event added.
    expect(result).toHaveLength(3);
    const synthetic = result.find((event) => event.nodeOutput?.synthetic);
    expect(synthetic.nodeId).toBe('a');
    expect(synthetic.nodeName).toBe('a');
  });
});

describe('markAllNodesCompletedForExecution', () => {
  it('returns events untouched when there are no nodes', () => {
    const events = [{ nodeId: 'a', timestamp: '2026-01-01T00:00:00Z' }];
    expect(markAllNodesCompletedForExecution({ events, nodes: [], executionId: 'x' })).toBe(events);
    expect(markAllNodesCompletedForExecution({ events, nodes: null, executionId: 'x' })).toBe(
      events
    );
  });

  it('appends a completion event for every node', () => {
    const events = [{ nodeId: 'a', timestamp: '2026-01-01T00:00:00Z' }];
    const result = markAllNodesCompletedForExecution({
      events,
      nodes: [
        { id: 'a', data: { label: 'Alpha' } },
        { id: 'b' },
        null,
      ],
      executionId: 'exec-z',
      flowStatus: 'completed',
    });

    expect(result).toHaveLength(3);
    const completion = result.slice(1);
    expect(completion.map((event) => event.nodeId).sort()).toEqual(['a', 'b']);
    completion.forEach((event) => {
      expect(event.nodeStatus).toBe('Completed');
      expect(event.eventType).toBe('node_completed');
      expect(event.nodeOutput.synthetic).toBe(true);
      expect(event.flowStatus).toBe('completed');
      expect(event.executionId).toBe('exec-z');
    });
    expect(completion[0].nodeName).toBe('Alpha');
    expect(completion[1].nodeName).toBe('b');
  });

  it('falls back to a generated timestamp base when events lack valid timestamps', () => {
    const result = markAllNodesCompletedForExecution({
      events: [{ nodeId: 'a', timestamp: 'garbage' }],
      nodes: [{ id: 'a', data: { label: 'A' } }],
    });
    expect(result).toHaveLength(2);
    expect(typeof result[1].timestamp).toBe('string');
    expect(result[1].id).toContain('synthetic-all-completed-history-a');
  });
});
