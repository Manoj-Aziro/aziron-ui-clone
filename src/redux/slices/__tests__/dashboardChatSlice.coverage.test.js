import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// --- Mock thunk dependencies ---------------------------------------------
vi.mock('@/lib/live-voice-config', () => ({
  buildVoiceModeRequestMessage: (message) => `VOICE::${message}`,
}));

vi.mock('@/services/searchService', () => ({
  sendMessage: vi.fn(),
}));

vi.mock('@/services/agentStreamService', () => ({
  sendAgentStreamMessage: vi.fn(),
}));

vi.mock('@/utils/vault-mentions', () => ({
  convertVaultMentions: (message) => `API::${message}`,
}));

vi.mock('@/utils/chat-error-utils', () => ({
  isAbortError: (error) => Boolean(error?.__abort),
  extractErrorMessage: (error, fallback) => error?.message || fallback,
}));

vi.mock('@/utils/flow-stream-display', () => ({
  normalizeFlowStreamDisplayEvent: (event) =>
    event
      ? { id: event.id || 'norm-evt', status: event.status || 'running', raw: event.raw }
      : null,
}));

import { sendMessage as mockSendMessage } from '@/services/searchService';
import { sendAgentStreamMessage as mockSendAgentStreamMessage } from '@/services/agentStreamService';

import dashboardChatReducer, {
  DASHBOARD_CHAT_STORAGE_KEY,
  hydrateFromStorage,
  ensureConversationExists,
  addMessage,
  upsertStreamingAssistantMessage,
  setConversationVoiceSummary,
  addDashboardStreamEvent,
  upsertDashboardFlowProgressEvent,
  setConversationStatus,
  setActiveConversation,
  clearConversation,
  sendDashboardMessage,
} from '../dashboardChatSlice';

const reduce = (action, state) => dashboardChatReducer(state, action);

const baseState = () => dashboardChatReducer(undefined, { type: '@@INIT' });

describe('dashboardChatSlice - constants and reducers', () => {
  it('exports the storage key', () => {
    expect(DASHBOARD_CHAT_STORAGE_KEY).toBe('aziron:dashboard-chat');
  });

  describe('hydrateFromStorage', () => {
    it('hydrates conversations, order and active id from a valid payload', () => {
      const state = reduce(
        hydrateFromStorage({
          conversations: {
            c1: {
              id: 'c1',
              messages: [{ id: 'm1', role: 'user', content: 'hi' }, { role: 'assistant' }],
              status: 'succeeded',
              error: 'oops',
            },
            c2: { id: 'c2', messages: 'not-an-array' },
          },
          conversationOrder: ['c1', 'c2'],
          activeConversationId: 'c1',
        })
      );

      expect(state.hydrated).toBe(true);
      expect(state.activeConversationId).toBe('c1');
      expect(state.conversationOrder).toEqual(['c1', 'c2']);
      expect(state.conversations.c1.status).toBe('succeeded');
      expect(state.conversations.c1.error).toBe('oops');
      expect(state.conversations.c1.messages).toHaveLength(2);
      expect(state.conversations.c1.messages[1].role).toBe('assistant');
      expect(state.conversations.c1.messages[1].content).toBe('');
      expect(typeof state.conversations.c1.messages[1].id).toBe('string');
      expect(state.conversations.c2.messages).toEqual([]);
    });

    it('marks hydrated and returns early when payload is not an object', () => {
      const state = reduce(hydrateFromStorage(null));
      expect(state.hydrated).toBe(true);
      expect(state.conversations).toEqual({});
    });

    it('does nothing once already hydrated', () => {
      let state = reduce(hydrateFromStorage({ conversationOrder: ['a'] }));
      state = reduce(hydrateFromStorage({ conversationOrder: ['b'] }), state);
      expect(state.conversationOrder).toEqual(['a']);
    });

    it('falls back to defaults when optional fields are absent', () => {
      const state = reduce(hydrateFromStorage({}));
      expect(state.conversationOrder).toEqual([]);
      expect(state.activeConversationId).toBeNull();
      expect(state.hydrated).toBe(true);
    });

    it('handles a non-array conversationOrder', () => {
      const state = reduce(
        hydrateFromStorage({
          conversations: {},
          conversationOrder: 'nope',
          activeConversationId: 'x',
        })
      );
      expect(state.conversationOrder).toEqual([]);
      expect(state.activeConversationId).toBe('x');
    });
  });

  describe('ensureConversationExists', () => {
    it('creates a conversation and registers it in the order', () => {
      const state = reduce(ensureConversationExists({ conversationId: 'conv-a' }));
      expect(state.conversations['conv-a']).toBeDefined();
      expect(state.conversations['conv-a'].status).toBe('idle');
      expect(state.conversationOrder).toContain('conv-a');
    });

    it('is a no-op when conversationId is missing', () => {
      const state = reduce(ensureConversationExists({}));
      expect(state.conversationOrder).toEqual([]);
      expect(state.conversations).toEqual({});
    });

    it('does not duplicate an existing conversation in the order', () => {
      let state = reduce(ensureConversationExists({ conversationId: 'dup' }));
      state = reduce(ensureConversationExists({ conversationId: 'dup' }), state);
      expect(state.conversationOrder.filter((id) => id === 'dup')).toHaveLength(1);
    });
  });

  describe('addMessage', () => {
    it('appends a message with explicit fields', () => {
      const state = reduce(
        addMessage({
          conversationId: 'conv',
          message: {
            id: 'm1',
            role: 'user',
            content: 'hello',
            model: 'gpt',
            createdAt: '2026-01-01T00:00:00Z',
            metadata: { a: 1 },
            error: true,
          },
        })
      );
      const conv = state.conversations.conv;
      expect(conv.messages[0]).toMatchObject({
        id: 'm1',
        role: 'user',
        content: 'hello',
        model: 'gpt',
        createdAt: '2026-01-01T00:00:00Z',
        metadata: { a: 1 },
        error: true,
      });
      expect(conv.updatedAt).toBe('2026-01-01T00:00:00Z');
    });

    it('applies defaults for omitted message fields', () => {
      const state = reduce(addMessage({ conversationId: 'conv', message: {} }));
      const msg = state.conversations.conv.messages[0];
      expect(msg.role).toBe('assistant');
      expect(msg.content).toBe('');
      expect(msg.error).toBe(false);
      expect(typeof msg.id).toBe('string');
    });

    it('is a no-op when conversationId or message is missing', () => {
      const noConv = reduce(addMessage({ message: { content: 'x' } }));
      expect(noConv.conversations).toEqual({});
      const noMsg = reduce(addMessage({ conversationId: 'c' }));
      expect(noMsg.conversations).toEqual({});
    });
  });

  describe('upsertStreamingAssistantMessage', () => {
    it('creates a new assistant message when none exists', () => {
      const state = reduce(
        upsertStreamingAssistantMessage({
          conversationId: 'conv',
          messageId: 'a1',
          content: 'partial',
          metadata: { model: 'm', streaming: true },
        })
      );
      const msg = state.conversations.conv.messages[0];
      expect(msg).toMatchObject({
        id: 'a1',
        role: 'assistant',
        content: 'partial',
        model: 'm',
        error: false,
      });
    });

    it('creates a new message with empty content when content is not a string', () => {
      const state = reduce(
        upsertStreamingAssistantMessage({ conversationId: 'conv', messageId: 'a1', content: 123 })
      );
      expect(state.conversations.conv.messages[0].content).toBe('');
      expect(state.conversations.conv.messages[0].metadata).toBeUndefined();
    });

    it('updates an existing assistant message and merges metadata', () => {
      let state = reduce(
        upsertStreamingAssistantMessage({
          conversationId: 'conv',
          messageId: 'a1',
          content: 'one',
          metadata: { provider: 'p' },
        })
      );
      state = reduce(
        upsertStreamingAssistantMessage({
          conversationId: 'conv',
          messageId: 'a1',
          content: 'one two',
          metadata: { model: 'm2' },
        }),
        state
      );
      const msg = state.conversations.conv.messages[0];
      expect(state.conversations.conv.messages).toHaveLength(1);
      expect(msg.content).toBe('one two');
      expect(msg.metadata).toEqual({ provider: 'p', model: 'm2' });
      expect(msg.error).toBe(false);
    });

    it('keeps existing content when no string content is supplied on update', () => {
      let state = reduce(
        upsertStreamingAssistantMessage({
          conversationId: 'conv',
          messageId: 'a1',
          content: 'keep',
        })
      );
      state = reduce(
        upsertStreamingAssistantMessage({ conversationId: 'conv', messageId: 'a1' }),
        state
      );
      expect(state.conversations.conv.messages[0].content).toBe('keep');
    });

    it('is a no-op without conversationId or messageId', () => {
      expect(reduce(upsertStreamingAssistantMessage({})).conversations).toEqual({});
      expect(
        reduce(upsertStreamingAssistantMessage({ conversationId: 'c' })).conversations
      ).toEqual({});
      expect(reduce({ type: upsertStreamingAssistantMessage.type }).conversations).toEqual({});
    });
  });

  describe('setConversationVoiceSummary', () => {
    it('sets the summary', () => {
      const state = reduce(setConversationVoiceSummary({ conversationId: 'conv', summary: 'sum' }));
      expect(state.conversations.conv.voiceSummary).toBe('sum');
    });

    it('defaults missing summary to null', () => {
      const state = reduce(setConversationVoiceSummary({ conversationId: 'conv' }));
      expect(state.conversations.conv.voiceSummary).toBeNull();
    });

    it('is a no-op without conversationId', () => {
      expect(reduce(setConversationVoiceSummary({})).conversations).toEqual({});
    });
  });

  describe('addDashboardStreamEvent', () => {
    it('pushes a stream-event message with plain content', () => {
      const state = reduce(
        addDashboardStreamEvent({
          conversationId: 'conv',
          event: { id: 'e1', eventType: 'thinking', content: 'just thinking', timestamp: 't1' },
        })
      );
      const msg = state.conversations.conv.messages[0];
      expect(msg).toMatchObject({
        id: 'e1',
        role: 'stream-event',
        content: 'just thinking',
        createdAt: 't1',
        metadata: { eventType: 'thinking', tool_name: undefined },
        error: false,
      });
    });

    it('strips a tool_calls JSON block from thinking content, keeping reasoning', () => {
      const json = JSON.stringify({ tool_calls: [{ x: 1 }], reasoning: 'the why' });
      const state = reduce(
        addDashboardStreamEvent({
          conversationId: 'conv',
          event: { eventType: 'thinking', content: 'pre ```json\n' + json + '\n``` post' },
        })
      );
      expect(state.conversations.conv.messages[0].content).toBe('the why');
    });

    it('keeps full thinking content when the JSON block fails to parse', () => {
      const state = reduce(
        addDashboardStreamEvent({
          conversationId: 'conv',
          event: { eventType: 'thinking', content: '```json\n{not valid}\n```' },
        })
      );
      expect(state.conversations.conv.messages[0].content).toBe('```json\n{not valid}\n```');
    });

    it('uses metadata.tool_name when present for tool events', () => {
      const state = reduce(
        addDashboardStreamEvent({
          conversationId: 'conv',
          event: {
            eventType: 'tool_execution_start',
            content: 'running',
            metadata: { tool_name: 'search' },
          },
        })
      );
      expect(state.conversations.conv.messages[0].metadata.tool_name).toBe('search');
    });

    it('parses tool_name from fenced JSON content for tool events', () => {
      const state = reduce(
        addDashboardStreamEvent({
          conversationId: 'conv',
          event: {
            eventType: 'tool_execution_complete',
            content: '```json\n' + JSON.stringify({ tool_name: 'calc' }) + '\n```',
          },
        })
      );
      expect(state.conversations.conv.messages[0].metadata.tool_name).toBe('calc');
    });

    it('parses tool_name from nested result for tool events', () => {
      const state = reduce(
        addDashboardStreamEvent({
          conversationId: 'conv',
          event: {
            eventType: 'tool_execution_complete',
            content: JSON.stringify({ result: { tool_name: 'nested' } }),
          },
        })
      );
      expect(state.conversations.conv.messages[0].metadata.tool_name).toBe('nested');
    });

    it('leaves tool_name undefined when content is not parseable JSON', () => {
      const state = reduce(
        addDashboardStreamEvent({
          conversationId: 'conv',
          event: { eventType: 'tool_execution_start', content: 'not json at all' },
        })
      );
      expect(state.conversations.conv.messages[0].metadata.tool_name).toBeUndefined();
    });

    it('returns early when there is no content', () => {
      const state = reduce(
        addDashboardStreamEvent({
          conversationId: 'conv',
          event: { eventType: 'thinking', content: '' },
        })
      );
      expect(state.conversations.conv.messages).toEqual([]);
    });

    it('is a no-op without conversationId or event', () => {
      expect(reduce(addDashboardStreamEvent({ conversationId: 'c' })).conversations).toEqual({});
      expect(reduce(addDashboardStreamEvent({ event: {} })).conversations).toEqual({});
      expect(reduce({ type: addDashboardStreamEvent.type }).conversations).toEqual({});
    });
  });

  describe('upsertDashboardFlowProgressEvent', () => {
    it('creates a new flow-progress message resolving status from displayEvent', () => {
      const state = reduce(
        upsertDashboardFlowProgressEvent({
          conversationId: 'conv',
          displayEvent: { id: 'step-1', status: 'completed', timestamp: 'ts1' },
        })
      );
      const msg = state.conversations.conv.messages[0];
      expect(msg.model).toBe('flow-progress');
      expect(msg.metadata.flowStatus).toBe('completed');
      expect(msg.metadata.executionId).toBeNull();
      expect(msg.metadata.steps).toHaveLength(1);
    });

    it('resolves pending and failed statuses from displayEvent', () => {
      const pending = reduce(
        upsertDashboardFlowProgressEvent({
          conversationId: 'p',
          displayEvent: { id: 's', status: 'pending' },
        })
      );
      expect(pending.conversations.p.messages[0].metadata.flowStatus).toBe('pending');

      const failed = reduce(
        upsertDashboardFlowProgressEvent({
          conversationId: 'f',
          displayEvent: { id: 's', status: 'failed' },
        })
      );
      expect(failed.conversations.f.messages[0].metadata.flowStatus).toBe('failed');
    });

    it('defaults to running when status is unknown', () => {
      const state = reduce(
        upsertDashboardFlowProgressEvent({
          conversationId: 'conv',
          displayEvent: { id: 's', status: 'mystery' },
        })
      );
      expect(state.conversations.conv.messages[0].metadata.flowStatus).toBe('running');
    });

    it('matches an existing event by absence of executionId and appends a new step', () => {
      let state = reduce(
        upsertDashboardFlowProgressEvent({
          conversationId: 'conv',
          displayEvent: { id: 'step-1', status: 'running' },
        })
      );
      state = reduce(
        upsertDashboardFlowProgressEvent({
          conversationId: 'conv',
          displayEvent: { id: 'step-2', status: 'running' },
        }),
        state
      );
      const progress = state.conversations.conv.messages.filter((m) => m.model === 'flow-progress');
      expect(progress).toHaveLength(1);
      expect(progress[0].metadata.steps.map((s) => s.id)).toEqual(['step-1', 'step-2']);
    });

    it('resolves executionId from displayEvent.raw and merges existing steps', () => {
      let state = reduce(
        upsertDashboardFlowProgressEvent({
          conversationId: 'conv',
          displayEvent: { id: 'step-1', status: 'running', raw: { executionId: 'exec-x' } },
        })
      );
      state = reduce(
        upsertDashboardFlowProgressEvent({
          conversationId: 'conv',
          executionId: 'exec-x',
          progress: { percentage: 99 },
          displayEvent: { id: 'step-1', status: 'completed', timestamp: 'ts2' },
        }),
        state
      );
      const msg = state.conversations.conv.messages.find((m) => m.model === 'flow-progress');
      expect(msg.metadata.executionId).toBe('exec-x');
      expect(msg.metadata.steps).toHaveLength(1);
      expect(msg.metadata.steps[0].status).toBe('completed');
      expect(msg.metadata.progress).toEqual({ percentage: 99 });
    });

    it('is a no-op for an invalid displayEvent', () => {
      expect(
        reduce(upsertDashboardFlowProgressEvent({ conversationId: 'c', displayEvent: 'x' }))
          .conversations
      ).toEqual({});
      expect(reduce(upsertDashboardFlowProgressEvent({ displayEvent: {} })).conversations).toEqual(
        {}
      );
      expect(reduce({ type: upsertDashboardFlowProgressEvent.type }).conversations).toEqual({});
    });
  });

  describe('setConversationStatus', () => {
    it('sets status and error', () => {
      const state = reduce(
        setConversationStatus({ conversationId: 'conv', status: 'failed', error: 'boom' })
      );
      expect(state.conversations.conv.status).toBe('failed');
      expect(state.conversations.conv.error).toBe('boom');
    });

    it('keeps the prior status when none supplied and defaults error to null', () => {
      let state = reduce(setConversationStatus({ conversationId: 'conv', status: 'loading' }));
      state = reduce(setConversationStatus({ conversationId: 'conv' }), state);
      expect(state.conversations.conv.status).toBe('loading');
      expect(state.conversations.conv.error).toBeNull();
    });

    it('is a no-op without conversationId', () => {
      expect(reduce(setConversationStatus({ status: 'x' })).conversations).toEqual({});
    });
  });

  describe('setActiveConversation', () => {
    it('sets the active conversation, creating it if needed', () => {
      const state = reduce(setActiveConversation('conv'));
      expect(state.activeConversationId).toBe('conv');
      expect(state.conversations.conv).toBeDefined();
      expect(state.conversationOrder).toContain('conv');
    });

    it('does not recreate an existing conversation', () => {
      let state = reduce(ensureConversationExists({ conversationId: 'conv' }));
      const before = state.conversations.conv;
      state = reduce(setActiveConversation('conv'), state);
      expect(state.conversations.conv).toBe(before);
      expect(state.conversationOrder.filter((id) => id === 'conv')).toHaveLength(1);
    });

    it('clears the active id when given a falsy value', () => {
      let state = reduce(setActiveConversation('conv'));
      state = reduce(setActiveConversation(null), state);
      expect(state.activeConversationId).toBeNull();
    });
  });

  describe('clearConversation', () => {
    it('deletes the conversation and updates the order', () => {
      let state = reduce(ensureConversationExists({ conversationId: 'a' }));
      state = reduce(ensureConversationExists({ conversationId: 'b' }), state);
      state = reduce(setActiveConversation('a'), state);
      state = reduce(clearConversation({ conversationId: 'a' }), state);
      expect(state.conversations.a).toBeUndefined();
      expect(state.conversationOrder).not.toContain('a');
      expect(state.activeConversationId).toBe('b');
    });

    it('resets active id to null when no conversations remain', () => {
      let state = reduce(setActiveConversation('only'));
      state = reduce(clearConversation({ conversationId: 'only' }), state);
      expect(state.activeConversationId).toBeNull();
    });

    it('keeps a different active id intact', () => {
      let state = reduce(ensureConversationExists({ conversationId: 'a' }));
      state = reduce(ensureConversationExists({ conversationId: 'b' }), state);
      state = reduce(setActiveConversation('b'), state);
      state = reduce(clearConversation({ conversationId: 'a' }), state);
      expect(state.activeConversationId).toBe('b');
    });

    it('is a no-op without conversationId', () => {
      const start = baseState();
      const state = reduce(clearConversation({}), start);
      expect(state).toBe(start);
      expect(reduce(clearConversation(undefined)).conversations).toEqual({});
    });
  });
});

describe('dashboardChatSlice - extraReducers (sendMessage thunk results)', () => {
  it('fulfilled inserts a new assistant message and marks succeeded', () => {
    const agentMessage = {
      id: 'agent-1',
      role: 'assistant',
      content: 'done',
      createdAt: '2026-02-02T00:00:00Z',
    };
    const state = reduce({
      type: 'dashboardChat/sendMessage/fulfilled',
      payload: { conversationId: 'conv', agentMessage },
    });
    const conv = state.conversations.conv;
    expect(conv.messages[0]).toMatchObject(agentMessage);
    expect(conv.status).toBe('succeeded');
    expect(conv.error).toBeNull();
    expect(conv.updatedAt).toBe('2026-02-02T00:00:00Z');
  });

  it('fulfilled replaces an existing streaming assistant message in place', () => {
    let state = reduce(
      upsertStreamingAssistantMessage({
        conversationId: 'conv',
        messageId: 'agent-1',
        content: 'partial',
      })
    );
    state = reduce(
      {
        type: 'dashboardChat/sendMessage/fulfilled',
        payload: {
          conversationId: 'conv',
          agentMessage: { id: 'agent-1', role: 'assistant', content: 'final' },
        },
      },
      state
    );
    const assistantMsgs = state.conversations.conv.messages.filter((m) => m.role === 'assistant');
    expect(assistantMsgs).toHaveLength(1);
    expect(assistantMsgs[0].content).toBe('final');
    expect(assistantMsgs[0].error).toBe(false);
  });

  it('rejected (no streaming msg) appends an error assistant message', () => {
    const state = reduce({
      type: 'dashboardChat/sendMessage/rejected',
      payload: { conversationId: 'conv', error: 'failed badly' },
      meta: { aborted: false, arg: { conversationId: 'conv' } },
    });
    const conv = state.conversations.conv;
    expect(conv.status).toBe('failed');
    expect(conv.error).toBe('failed badly');
    expect(conv.messages[conv.messages.length - 1]).toMatchObject({
      role: 'assistant',
      content: 'failed badly',
      error: true,
    });
  });

  it('rejected uses fallback error message when none provided', () => {
    const state = reduce({
      type: 'dashboardChat/sendMessage/rejected',
      payload: { conversationId: 'conv' },
      meta: { arg: { conversationId: 'conv' } },
      error: {},
    });
    expect(state.conversations.conv.error).toBe('Unable to reach the assistant. Please try again.');
  });

  it('rejected fills an empty streaming message with the error in place', () => {
    let state = reduce(
      upsertStreamingAssistantMessage({ conversationId: 'conv', messageId: 'a1', content: '   ' })
    );
    state = reduce(
      {
        type: 'dashboardChat/sendMessage/rejected',
        payload: { conversationId: 'conv', agentMessageId: 'a1', error: 'oops' },
        meta: { aborted: false },
      },
      state
    );
    const assistantMsgs = state.conversations.conv.messages.filter((m) => m.role === 'assistant');
    expect(assistantMsgs).toHaveLength(1);
    expect(assistantMsgs[0]).toMatchObject({ content: 'oops', error: true });
  });

  it('rejected appends a new error message when the streaming message has content', () => {
    let state = reduce(
      upsertStreamingAssistantMessage({
        conversationId: 'conv',
        messageId: 'a1',
        content: 'has content',
      })
    );
    state = reduce(
      {
        type: 'dashboardChat/sendMessage/rejected',
        payload: { conversationId: 'conv', agentMessageId: 'a1', error: 'oops' },
        meta: { aborted: false },
      },
      state
    );
    const assistantMsgs = state.conversations.conv.messages.filter((m) => m.role === 'assistant');
    expect(assistantMsgs).toHaveLength(2);
    expect(assistantMsgs[1]).toMatchObject({ content: 'oops', error: true });
  });

  it('rejected derives conversationId from meta.arg when payload lacks it', () => {
    const state = reduce({
      type: 'dashboardChat/sendMessage/rejected',
      payload: { error: 'meta path' },
      meta: { arg: { conversationId: 'from-meta' } },
    });
    expect(state.conversations['from-meta'].error).toBe('meta path');
  });

  it('rejected returns early when there is no conversationId at all', () => {
    const start = baseState();
    const state = reduce(
      { type: 'dashboardChat/sendMessage/rejected', payload: {}, meta: {} },
      start
    );
    expect(state.conversations).toEqual({});
  });

  it('rejected (aborted) without a last user message simply resets status', () => {
    const state = reduce({
      type: 'dashboardChat/sendMessage/rejected',
      payload: { conversationId: 'conv' },
      meta: { aborted: true, arg: { conversationId: 'conv' } },
    });
    expect(state.conversations.conv.status).toBe('idle');
    expect(state.conversations.conv.error).toBeNull();
    expect(state.conversations.conv.messages).toEqual([]);
  });

  it('rejected (aborted) removes the streaming assistant message and flags the user message', () => {
    let state = reduce(
      addMessage({ conversationId: 'conv', message: { id: 'user-1', role: 'user', content: 'q' } })
    );
    state = reduce(
      upsertStreamingAssistantMessage({
        conversationId: 'conv',
        messageId: 'streaming-1',
        content: 'partial',
        metadata: { streaming: true },
      }),
      state
    );
    state = reduce(
      {
        type: 'dashboardChat/sendMessage/rejected',
        payload: { conversationId: 'conv', agentMessageId: 'streaming-1', error: null },
        meta: { aborted: true, arg: { conversationId: 'conv' } },
      },
      state
    );
    const conv = state.conversations.conv;
    expect(conv.status).toBe('idle');
    expect(conv.messages).toHaveLength(1);
    expect(conv.messages[0]).toMatchObject({ id: 'user-1', role: 'user', aborted: true });
  });
});

// --- Thunk integration ---------------------------------------------------
const makeStore = (authState = {}) =>
  configureStore({
    reducer: {
      dashboardChat: dashboardChatReducer,
      auth: (state = authState) => state,
    },
  });

describe('sendDashboardMessage thunk', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects when the message is empty', async () => {
    const store = makeStore();
    const result = await store.dispatch(
      sendDashboardMessage({ conversationId: 'c', message: '   ', model: 'm' })
    );
    expect(result.type).toBe('dashboardChat/sendMessage/rejected');
    expect(result.payload).toEqual({ conversationId: 'c', error: 'Message cannot be empty.' });
    expect(mockSendMessage).not.toHaveBeenCalled();
  });

  it('rejects when no model is selected but still records the user message', async () => {
    const store = makeStore();
    const result = await store.dispatch(
      sendDashboardMessage({ conversationId: 'c', message: 'hi' })
    );
    expect(result.type).toBe('dashboardChat/sendMessage/rejected');
    expect(result.payload.error).toBe('Please select a model before sending a message.');
    const conv = store.getState().dashboardChat.conversations.c;
    expect(conv.messages.some((m) => m.role === 'user' && m.content === 'hi')).toBe(true);
  });

  it('dispatches a successful streamed response and fulfills', async () => {
    mockSendMessage.mockImplementation(async (payload, opts) => {
      opts.onChunk({
        content: 'streamed answer',
        model: 'srv-model',
        id: 'backend-1',
        usage: { t: 1 },
      });
      return { conversation_id: 'srv-conv', model: 'srv-model', streaming: true };
    });

    const store = makeStore({ user: { id: 'user-9' }, token: 'tok' });
    const result = await store.dispatch(
      sendDashboardMessage({
        conversationId: 'c',
        message: 'question',
        provider: ' openai ',
        model: 'gpt',
        databaseId: ' db1 ',
        toolCategories: [' cat ', '', 5],
        allowedTools: [' toolA ', 7],
        webSearchEnabled: true,
        maxIterations: '3',
        timeout: -1,
        voiceMode: true,
      })
    );

    expect(result.type).toBe('dashboardChat/sendMessage/fulfilled');
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
    const [sentPayload, sentOpts] = mockSendMessage.mock.calls[0];
    expect(sentPayload.message).toBe('VOICE::API::question');
    expect(sentPayload.provider).toBe('openai');
    expect(sentPayload.database_id).toBe('db1');
    expect(sentPayload.userId).toBe('user-9');
    expect(sentPayload.config.tool_categories).toEqual(['cat']);
    expect(sentPayload.config.allowed_tools).toEqual(['toolA']);
    expect(sentPayload.config.mcp_tools_enabled).toBe(true);
    expect(sentPayload.config.max_iterations).toBe(3);
    expect(sentPayload.config.timeout).toBe(60);
    expect(sentOpts.token).toBe('tok');

    const conv = store.getState().dashboardChat.conversations.c;
    const assistant = conv.messages.find((m) => m.role === 'assistant');
    expect(assistant.content).toBe('streamed answer');
    expect(conv.status).toBe('succeeded');
    expect(result.payload.agentMessage.metadata.conversationId).toBe('srv-conv');
  });

  it('routes attached-agent dashboard prompts through the agent stream API', async () => {
    mockSendAgentStreamMessage.mockImplementation(async (payload, opts) => {
      opts.onChunk({
        content: 'agent answer',
        model: 'agent-model',
        conversationId: 'agent-conv',
        id: 'agent-msg',
      });
      return { content: 'agent answer', conversation_id: 'agent-conv', streaming: true };
    });

    const store = makeStore({ user: { id: 'user-9' }, token: 'tok' });
    const result = await store.dispatch(
      sendDashboardMessage({
        conversationId: 'c',
        message: 'question',
        provider: 'openai',
        model: 'gpt',
        databaseId: 'db1',
        vectordbCollections: ['col1'],
        webSearchEnabled: true,
        attachedAgent: { id: 'agent-1', name: 'Agent One' },
      })
    );

    expect(result.type).toBe('dashboardChat/sendMessage/fulfilled');
    expect(mockSendMessage).not.toHaveBeenCalled();
    expect(mockSendAgentStreamMessage).toHaveBeenCalledTimes(1);
    const [sentPayload, sentOpts] = mockSendAgentStreamMessage.mock.calls[0];
    expect(sentPayload).toMatchObject({
      agentId: 'agent-1',
      message: 'API::question',
      conversationId: null,
      databaseIds: ['db1'],
      vectordbCollections: ['col1'],
      webSearchEnabled: true,
    });
    expect(sentOpts.token).toBe('tok');
    expect(result.payload.agentMessage.metadata).toMatchObject({
      attachedAgentId: 'agent-1',
      attachedAgentName: 'Agent One',
      conversationId: 'agent-conv',
    });
  });

  it('handles voice_summary, flow, and stream-event chunks', async () => {
    mockSendMessage.mockImplementation(async (payload, opts) => {
      opts.onChunk({ eventType: 'voice_summary', raw: { content: 'tts summary' } });
      opts.onChunk({
        isFlowEvent: true,
        flowEvent: {
          execution_id: 'exec-1',
          status: { flow_status: 'running', progress: { p: 1 } },
        },
        raw: { id: 'flow-evt', status: 'running' },
      });
      opts.onChunk({ isStreamEvent: true, eventType: 'thinking', content: 'pondering' });
      opts.onChunk({ content: 'final text' });
      return { content: 'final text' };
    });

    const store = makeStore({ user: { user_id: 'u2' } });
    const result = await store.dispatch(
      sendDashboardMessage({ conversationId: 'c', message: 'go', model: 'm' })
    );

    expect(result.type).toBe('dashboardChat/sendMessage/fulfilled');
    const conv = store.getState().dashboardChat.conversations.c;
    expect(conv.voiceSummary).toBe('tts summary');
    expect(conv.messages.some((m) => m.model === 'flow-progress')).toBe(true);
    expect(conv.messages.some((m) => m.role === 'stream-event')).toBe(true);
    expect(conv.messages.some((m) => m.role === 'assistant' && m.content === 'final text')).toBe(
      true
    );
  });

  it('skips a flow chunk when normalize returns null', async () => {
    mockSendMessage.mockImplementation(async (payload, opts) => {
      opts.onChunk({ isFlowEvent: true, flowEvent: null, raw: null });
      return { content: 'ok' };
    });
    const store = makeStore();
    const result = await store.dispatch(
      sendDashboardMessage({ conversationId: 'c', message: 'go', model: 'm' })
    );
    expect(result.type).toBe('dashboardChat/sendMessage/fulfilled');
    const conv = store.getState().dashboardChat.conversations.c;
    expect(conv.messages.some((m) => m.model === 'flow-progress')).toBe(false);
  });

  it('falls back to an empty-response message and resolves model/usage from response', async () => {
    mockSendMessage.mockResolvedValue({
      response: { content: '   ' },
      model: 'resp-model',
      usage: { tokens: 10 },
      id: 'resp-id',
    });
    const store = makeStore();
    const result = await store.dispatch(
      sendDashboardMessage({ conversationId: 'c', message: 'go', model: 'm' })
    );
    expect(result.payload.agentMessage.content).toBe('The assistant returned an empty response.');
    expect(result.payload.agentMessage.metadata.model).toBe('resp-model');
    expect(result.payload.agentMessage.metadata.usage).toEqual({ tokens: 10 });
    expect(result.payload.agentMessage.metadata.backendMessageId).toBe('resp-id');
  });

  it('rejects with an abort payload when the service throws an abort error', async () => {
    mockSendMessage.mockRejectedValue({ __abort: true, message: 'aborted!' });
    const store = makeStore();
    const result = await store.dispatch(
      sendDashboardMessage({ conversationId: 'c', message: 'go', model: 'm' })
    );
    expect(result.type).toBe('dashboardChat/sendMessage/rejected');
    expect(result.payload).toEqual({
      conversationId: 'c',
      agentMessageId: expect.any(String),
      error: null,
    });
  });

  it('rejects with an extracted error message for a normal failure', async () => {
    mockSendMessage.mockRejectedValue(new Error('network down'));
    const store = makeStore();
    const result = await store.dispatch(
      sendDashboardMessage({ conversationId: 'c', message: 'go', model: 'm' })
    );
    expect(result.type).toBe('dashboardChat/sendMessage/rejected');
    expect(result.payload.error).toBe('network down');
    const conv = store.getState().dashboardChat.conversations.c;
    expect(conv.status).toBe('failed');
  });

  it('generates a conversationId and uses unknown-user when state lacks identity', async () => {
    mockSendMessage.mockResolvedValue({ content: 'hi' });
    const store = makeStore({});
    const result = await store.dispatch(
      sendDashboardMessage({ message: 'no convo', model: 'm', displayMessage: ' shown ' })
    );
    expect(result.type).toBe('dashboardChat/sendMessage/fulfilled');
    const [sentPayload] = mockSendMessage.mock.calls[0];
    expect(sentPayload.userId).toBe('unknown-user');
    expect(typeof sentPayload.conversationId).toBe('string');
    const convId = result.payload.conversationId;
    const conv = store.getState().dashboardChat.conversations[convId];
    expect(conv.messages.some((m) => m.role === 'user' && m.content === 'shown')).toBe(true);
  });
});
