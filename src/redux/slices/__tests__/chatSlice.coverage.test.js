/**
 * Complementary coverage for chatSlice.js — targets reducer branches not
 * exercised by the existing sibling tests:
 *  - addExecutionConversationMessage node_progress panel card (create + append)
 *  - addExecutionConversationMessage node_completed rich-output card (create + merge)
 *  - addExecutionConversationMessage input_required awaiting-approval path
 *  - shouldIgnoreExecutionConversationMessage dedupe via resolvedApproval
 *  - addAgentStreamEvent tool_name extraction branches + thinking reasoning
 *  - updateFileUploadProgress fallback (latest user message with attachments)
 *  - exported pure helpers (findMatchingFlowApprovalAgentId, buildFlowExecuteStreamUrl,
 *    buildGenerateFlowDynamicUrl)
 *
 * These are intentionally distinct from the cases in chatSlice-reducers-extra,
 * chatSlice.extra-reducers, chatSlice.reducer-basic and flowChatSlice tests.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import chatReducer, {
  addAgentStreamEvent,
  addExecutionConversationMessage,
  buildFlowExecuteStreamUrl,
  buildGenerateFlowDynamicUrl,
  findMatchingFlowApprovalAgentId,
  syncFlowApprovalFromNotification,
  updateAgentStreamingMessage,
  updateFileUploadProgress,
} from '../chatSlice';

const A = 'agent-cov';
const init = () => chatReducer(undefined, { type: '@@INIT' });

describe('addExecutionConversationMessage — node_progress panel card', () => {
  it('creates a running flow-node-result card from a node_progress panel', () => {
    let s = init();
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: A,
        message: {
          id: 'm1',
          event_type: 'node_progress',
          node_id: 'np1',
          node_name: 'Crunching',
          node_type: 'task',
          execution_id: 'exec-1',
          panel: { id: 'panel-a' },
          created_at: '2026-01-01T00:00:00.000Z',
        },
      })
    );

    const cards = s.agentChats[A].messages.filter((m) => m.model === 'flow-node-result');
    expect(cards).toHaveLength(1);
    expect(cards[0].metadata.eventType).toBe('node_progress');
    expect(cards[0].metadata.nodeId).toBe('np1');
    expect(cards[0].metadata.nodeOutput.status).toBe('running');
    expect(cards[0].metadata.nodeOutput.panels).toEqual([{ id: 'panel-a' }]);
  });

  it('appends subsequent panels into the same running card in place', () => {
    let s = init();
    const base = {
      event_type: 'node_progress',
      node_id: 'np2',
      node_name: 'Crunching',
      execution_id: 'exec-2',
    };
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: A,
        message: { ...base, id: 'p1', panel: { id: 'first' }, created_at: '2026-01-01T00:00:00Z' },
      })
    );
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: A,
        message: { ...base, id: 'p2', panel: { id: 'second' }, created_at: '2026-01-01T00:01:00Z' },
      })
    );

    const cards = s.agentChats[A].messages.filter((m) => m.model === 'flow-node-result');
    expect(cards).toHaveLength(1);
    expect(cards[0].metadata.nodeOutput.panels).toEqual([{ id: 'first' }, { id: 'second' }]);
  });
});

describe('addExecutionConversationMessage — node_completed rich output card', () => {
  it('creates a completion card when output has rich fields', () => {
    let s = init();
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: A,
        message: {
          id: 'c1',
          event_type: 'node_completed',
          node_id: 'nc1',
          node_name: 'Trainer',
          node_type: 'ml',
          execution_id: 'exec-3',
          node_output: { output: { training_metrics: { loss: 0.1 } } },
          created_at: '2026-01-01T00:02:00Z',
        },
      })
    );

    const cards = s.agentChats[A].messages.filter((m) => m.model === 'flow-node-result');
    expect(cards).toHaveLength(1);
    expect(cards[0].metadata.eventType).toBe('node_completed');
    expect(cards[0].metadata.nodeOutput.training_metrics.loss).toBe(0.1);
  });

  it('merges node_completed output into an existing running panel card (keeps live panels)', () => {
    let s = init();
    // First create a running card via node_progress
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: A,
        message: {
          id: 'r1',
          event_type: 'node_progress',
          node_id: 'nc2',
          node_name: 'Worker',
          execution_id: 'exec-4',
          panel: { id: 'live-panel' },
          created_at: '2026-01-01T00:03:00Z',
        },
      })
    );
    // Then complete it with rich output that also carries final panels
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: A,
        message: {
          id: 'r2',
          event_type: 'node_completed',
          node_id: 'nc2',
          node_name: 'Worker',
          execution_id: 'exec-4',
          node_output: { result: 'done', panels: [{ id: 'final-panel' }] },
          created_at: '2026-01-01T00:04:00Z',
        },
      })
    );

    const cards = s.agentChats[A].messages.filter((m) => m.model === 'flow-node-result');
    expect(cards).toHaveLength(1);
    expect(cards[0].metadata.eventType).toBe('node_completed');
    expect(cards[0].metadata.nodeOutput.result).toBe('done');
    // live panels take precedence over the final panels
    expect(cards[0].metadata.nodeOutput.panels).toEqual([{ id: 'live-panel' }]);
  });
});

describe('addExecutionConversationMessage — input_required awaiting approval', () => {
  it('captures awaitingApproval state and sets status idle', () => {
    let s = init();
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: A,
        message: {
          id: 'i1',
          event_type: 'input_required',
          node_id: 'gate-1',
          node_name: 'Approval Gate',
          execution_id: 'exec-5',
          message: 'Please approve',
          metadata: {
            node_type: 'human_input',
            input_type: 'text',
            options: ['approve', 'reject'],
          },
          created_at: '2026-01-01T00:05:00Z',
        },
      })
    );

    const fe = s.agentChats[A].flowExecution;
    expect(fe.awaitingApproval).toMatchObject({
      executionId: 'exec-5',
      nodeId: 'gate-1',
      nodeName: 'Approval Gate',
      nodeType: 'human_input',
    });
    expect(fe.awaitingApproval.inputRequest.prompt).toBe('Please approve');
    expect(fe.awaitingApproval.inputRequest.options).toEqual(['approve', 'reject']);
    expect(fe.nodeStatuses['gate-1']).toBe('Executing');
    expect(fe.lastEventType).toBe('input_required');
    expect(s.agentChats[A].status).toBe('idle');
  });

  it('ignores stale input_required after the approval was already resolved', () => {
    let s = init();
    // Resolve an approval for exec-9/gate-9 (sets resolvedApproval with a recent resolvedAt)
    s = chatReducer(
      s,
      syncFlowApprovalFromNotification({
        agentId: A,
        executionId: 'exec-9',
        nodeId: 'gate-9',
        actionType: 'approve_flow',
        notificationId: 'note-9',
      })
    );
    const beforeCount = s.agentChats[A].messages.length;

    // An older input_required event for the same node should be dropped by
    // shouldIgnoreExecutionConversationMessage (timestamp <= resolvedAt).
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: A,
        message: {
          id: 'stale-1',
          event_type: 'input_required',
          node_id: 'gate-9',
          execution_id: 'exec-9',
          message: 'stale prompt',
          created_at: '2000-01-01T00:00:00Z',
        },
      })
    );

    expect(s.agentChats[A].messages.length).toBe(beforeCount);
  });

  it('guards against null payload / missing message', () => {
    let s = init();
    const before = JSON.stringify(s);
    s = chatReducer(s, addExecutionConversationMessage(undefined));
    s = chatReducer(s, addExecutionConversationMessage({ agentId: A }));
    s = chatReducer(s, addExecutionConversationMessage({ message: { id: 'x' } }));
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('addAgentStreamEvent — tool_name resolution branches', () => {
  it('reads tool_name from event.metadata.tool_name', () => {
    let s = chatReducer(undefined, { type: '@@INIT' });
    s = chatReducer(
      s,
      addAgentStreamEvent({
        agentId: A,
        event: {
          event_type: 'tool_execution_start',
          content: 'starting tool',
          metadata: { tool_name: 'sql_runner' },
        },
      })
    );
    const ev = s.agentChats[A].messages.find((m) => m.model === 'stream-event');
    expect(ev.metadata.tool_name).toBe('sql_runner');
  });

  it('reads tool_name from event.tool_name fallback', () => {
    let s = chatReducer(undefined, { type: '@@INIT' });
    s = chatReducer(
      s,
      addAgentStreamEvent({
        agentId: A,
        event: {
          event_type: 'tool_execution_complete',
          content: 'done',
          tool_name: 'calculator',
        },
      })
    );
    const ev = s.agentChats[A].messages.find((m) => m.model === 'stream-event');
    expect(ev.metadata.tool_name).toBe('calculator');
  });

  it('extracts tool_name from markdown-wrapped JSON content', () => {
    let s = chatReducer(undefined, { type: '@@INIT' });
    s = chatReducer(
      s,
      addAgentStreamEvent({
        agentId: A,
        event: {
          event_type: 'tool_execution_start',
          content: '```json\n{"result":{"metadata":{"tool_name":"vector_db"}}}\n```',
        },
      })
    );
    const ev = s.agentChats[A].messages.find((m) => m.model === 'stream-event');
    expect(ev.metadata.tool_name).toBe('vector_db');
  });

  it('leaves tool_name undefined when content JSON is unparseable', () => {
    let s = chatReducer(undefined, { type: '@@INIT' });
    s = chatReducer(
      s,
      addAgentStreamEvent({
        agentId: A,
        event: {
          event_type: 'tool_execution_complete',
          content: 'not json at all {',
        },
      })
    );
    const ev = s.agentChats[A].messages.find((m) => m.model === 'stream-event');
    expect(ev.metadata.tool_name).toBeUndefined();
  });

  it('extracts only the reasoning text from a thinking event with tool_calls', () => {
    let s = chatReducer(undefined, { type: '@@INIT' });
    const content =
      'prefix ```json\n{"tool_calls":[{"name":"x"}],"reasoning":"I should search"}\n``` suffix';
    s = chatReducer(
      s,
      addAgentStreamEvent({
        agentId: A,
        event: { event_type: 'thinking', content },
      })
    );
    const ev = s.agentChats[A].messages.find((m) => m.model === 'stream-event');
    expect(ev.data).toBe('I should search');
  });

  it('rejects stream events from non-active requests', () => {
    let s = chatReducer(undefined, { type: '@@INIT' });
    // ensure an agent state exists with a known activeRequestId
    s = chatReducer(
      s,
      addAgentStreamEvent({
        agentId: A,
        requestId: 'wrong-id',
        event: { event_type: 'thinking', content: 'hello' },
      })
    );
    // activeRequestId starts null; requestId 'wrong-id' !== null -> rejected
    expect(s.agentChats[A].messages.filter((m) => m.model === 'stream-event')).toHaveLength(0);
  });
});

describe('updateAgentStreamingMessage', () => {
  it('creates a new streaming message then updates it by id', () => {
    let s = chatReducer(undefined, { type: '@@INIT' });
    s = chatReducer(
      s,
      updateAgentStreamingMessage({ agentId: A, id: 'stream-1', content: 'Hel', model: 'gpt' })
    );
    let msg = s.agentChats[A].messages.find((m) => m.id === 'stream-1');
    expect(msg.data).toBe('Hel');
    expect(msg.metadata.streaming).toBe(true);

    s = chatReducer(
      s,
      updateAgentStreamingMessage({ agentId: A, id: 'stream-1', content: 'Hello', model: 'gpt' })
    );
    msg = s.agentChats[A].messages.find((m) => m.id === 'stream-1');
    expect(msg.data).toBe('Hello');
    // still only one message
    expect(s.agentChats[A].messages.filter((m) => m.id === 'stream-1')).toHaveLength(1);
  });
});

describe('updateFileUploadProgress — fallback to latest user message with attachments', () => {
  it('updates the most recent user message carrying file attachments', () => {
    let s = chatReducer(undefined, { type: '@@INIT' });
    // Seed two user messages directly into state via setAgentConversationHistory-like push.
    // Use addExecutionConversationMessage-independent path: build state through reducer chain.
    // Simplest: dispatch addAgentStreamEvent to create the agent state, then mutate via reducers.
    s = chatReducer(
      s,
      updateAgentStreamingMessage({ agentId: A, id: 'seed', content: 'x', model: 'gpt' })
    );

    // Manually inject user messages by reconstructing with a fresh action is not available,
    // so push through setAgentConversationHistory.
    s = chatReducer(s, {
      type: 'chat/setAgentConversationHistory',
      payload: {
        agentId: A,
        messages: [
          { id: 'u1', sender: 'user', data: 'first', fileAttachments: [{ name: 'a', progress: 0 }] },
          { id: 'u2', sender: 'user', data: 'second', fileAttachments: [{ name: 'b', progress: 0 }] },
        ],
        conversationId: null,
      },
    });

    // currentUploadMessageId is null here -> reducer falls back to latest user msg with attachments
    s = chatReducer(
      s,
      updateFileUploadProgress({
        agentId: A,
        fileAttachments: [{ name: 'b', progress: 100 }],
      })
    );

    const u2 = s.agentChats[A].messages.find((m) => m.id === 'u2');
    expect(u2.fileAttachments).toEqual([{ name: 'b', progress: 100 }]);
    // u1 untouched
    const u1 = s.agentChats[A].messages.find((m) => m.id === 'u1');
    expect(u1.fileAttachments).toEqual([{ name: 'a', progress: 0 }]);
  });
});

describe('exported pure helpers', () => {
  it('findMatchingFlowApprovalAgentId returns the agent awaiting the given gate', () => {
    const agentChats = {
      agentX: {
        flowExecution: { awaitingApproval: { executionId: 'e1', nodeId: 'n1' } },
      },
      agentY: {
        flowExecution: { awaitingApproval: { executionId: 'e2', nodeId: 'n2' } },
      },
    };
    expect(findMatchingFlowApprovalAgentId(agentChats, 'e2', 'n2')).toBe('agentY');
    expect(findMatchingFlowApprovalAgentId(agentChats, 'nope', 'n2')).toBeNull();
    // missing args -> null
    expect(findMatchingFlowApprovalAgentId(agentChats, '', 'n2')).toBeNull();
    expect(findMatchingFlowApprovalAgentId(agentChats, 'e2', '')).toBeNull();
  });

  it('buildFlowExecuteStreamUrl encodes version query when provided', () => {
    expect(buildFlowExecuteStreamUrl('flow-1', null)).toMatch(
      /\/api\/v1\/flows\/flow-1\/execute\/stream$/
    );
    expect(buildFlowExecuteStreamUrl('flow-1', undefined)).toMatch(
      /\/api\/v1\/flows\/flow-1\/execute\/stream$/
    );
    expect(buildFlowExecuteStreamUrl('flow-1', '2.0')).toMatch(/\?version=2\.0$/);
    // value needing encoding
    expect(buildFlowExecuteStreamUrl('flow-1', 'a b')).toMatch(/\?version=a%20b$/);
  });

  it('buildGenerateFlowDynamicUrl points at the generate-flow-dynamic endpoint', () => {
    expect(buildGenerateFlowDynamicUrl()).toMatch(
      /\/api\/v1\/flows\/generate-flow-dynamic$/
    );
  });
});

describe('agent state seeding', () => {
  beforeEach(() => {
    // no shared state; each test builds its own
  });

  it('creates flow execution state lazily on first execution message', () => {
    let s = init();
    s = chatReducer(
      s,
      addExecutionConversationMessage({
        agentId: 'fresh-agent',
        message: { id: 'm', message: 'hi', created_at: '2026-01-01T00:00:00Z' },
      })
    );
    expect(s.agentChats['fresh-agent'].flowExecution).toBeTruthy();
    expect(s.agentChats['fresh-agent'].messages.some((m) => m.data === 'hi')).toBe(true);
  });
});
