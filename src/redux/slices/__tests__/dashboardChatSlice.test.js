import { describe, expect, it, beforeEach, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  sendSearchMessage: vi.fn(),
  sendAgentStreamMessage: vi.fn(),
  convertVaultMentions: vi.fn((x) => x),
  extractErrorMessage: vi.fn(() => 'normalized-error'),
  isAbortError: vi.fn(() => false),
  buildVoiceModeRequestMessage: vi.fn((x) => `voice:${x}`),
  normalizeFlowStreamDisplayEvent: vi.fn((raw) => ({
    id: 'evt-1',
    eventType: raw?.event_type || 'node_started',
    status: 'running',
    raw,
  })),
  getConversationDetail: vi.fn(),
}));

vi.mock('@/lib/live-voice-config', () => ({
  buildVoiceModeRequestMessage: (...args) => mocks.buildVoiceModeRequestMessage(...args),
}));
vi.mock('@/services/searchService', () => ({
  sendMessage: (...args) => mocks.sendSearchMessage(...args),
}));
vi.mock('@/services/agentStreamService', () => ({
  sendAgentStreamMessage: (...args) => mocks.sendAgentStreamMessage(...args),
}));
vi.mock('@/utils/vault-mentions', () => ({
  convertVaultMentions: (...args) => mocks.convertVaultMentions(...args),
}));
vi.mock('@/utils/chat-error-utils', () => ({
  extractErrorMessage: (...args) => mocks.extractErrorMessage(...args),
  isAbortError: (...args) => mocks.isAbortError(...args),
}));
vi.mock('@/utils/flow-stream-display', () => ({
  normalizeFlowStreamDisplayEvent: (...args) => mocks.normalizeFlowStreamDisplayEvent(...args),
}));
vi.mock('@/services/apiService', () => ({
  getConversationDetail: (...args) => mocks.getConversationDetail(...args),
}));

import dashboardChatReducer, {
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
  loadDashboardConversation,
  mapBackendMessagesToDashboard,
} from '../dashboardChatSlice';

const initial = () => dashboardChatReducer(undefined, { type: '@@INIT' });

const getDispatchedUserMessageContent = (dispatch) =>
  dispatch.mock.calls.map(([action]) => action).find((action) => action?.type === addMessage.type)
    ?.payload?.message?.content;

const getDispatchedUserMessage = (dispatch) =>
  dispatch.mock.calls.map(([action]) => action).find((action) => action?.type === addMessage.type)
    ?.payload?.message;

describe('dashboardChatSlice reducers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('has the expected initial state', () => {
    expect(initial()).toEqual({
      conversations: {},
      conversationOrder: [],
      activeConversationId: null,
      hydrated: false,
    });
  });

  describe('hydrateFromStorage', () => {
    it('marks hydrated and ignores invalid payloads', () => {
      const state = dashboardChatReducer(initial(), hydrateFromStorage(null));
      expect(state.hydrated).toBe(true);
      expect(state.conversations).toEqual({});
    });

    it('does nothing once already hydrated', () => {
      let state = dashboardChatReducer(initial(), hydrateFromStorage({}));
      state = dashboardChatReducer(
        state,
        hydrateFromStorage({ conversations: { c1: { messages: [] } } })
      );
      expect(state.conversations).toEqual({});
    });

    it('rebuilds conversations from a valid payload', () => {
      const state = dashboardChatReducer(
        initial(),
        hydrateFromStorage({
          conversations: {
            c1: {
              messages: [{ id: 'm1', role: 'user', content: 'hi' }, { content: 'no-id-no-role' }],
              status: 'succeeded',
            },
          },
          conversationOrder: ['c1'],
          activeConversationId: 'c1',
        })
      );
      expect(state.hydrated).toBe(true);
      expect(state.conversationOrder).toEqual(['c1']);
      expect(state.activeConversationId).toBe('c1');
      const msgs = state.conversations.c1.messages;
      expect(msgs[0]).toMatchObject({ id: 'm1', role: 'user', content: 'hi' });
      expect(msgs[1]).toMatchObject({ role: 'assistant', content: 'no-id-no-role' });
      expect(typeof msgs[1].id).toBe('string');
    });

    it('handles a conversation whose messages are not an array', () => {
      const state = dashboardChatReducer(
        initial(),
        hydrateFromStorage({ conversations: { c1: { messages: 'nope' } } })
      );
      expect(state.conversations.c1.messages).toEqual([]);
    });
  });

  describe('ensureConversationExists', () => {
    it('creates a conversation', () => {
      const state = dashboardChatReducer(
        initial(),
        ensureConversationExists({ conversationId: 'c1' })
      );
      expect(state.conversations.c1.status).toBe('idle');
      expect(state.conversationOrder).toContain('c1');
    });

    it('ignores a missing conversationId', () => {
      const state = dashboardChatReducer(initial(), ensureConversationExists({}));
      expect(state.conversations).toEqual({});
    });
  });

  describe('addMessage', () => {
    it('pushes a normalized message', () => {
      const state = dashboardChatReducer(
        initial(),
        addMessage({ conversationId: 'c1', message: { role: 'user', content: 'hello', error: 1 } })
      );
      const msg = state.conversations.c1.messages[0];
      expect(msg).toMatchObject({ role: 'user', content: 'hello', error: true });
      expect(typeof msg.id).toBe('string');
    });

    it('ignores calls without conversationId or message', () => {
      let state = dashboardChatReducer(initial(), addMessage({ message: { content: 'x' } }));
      state = dashboardChatReducer(state, addMessage({ conversationId: 'c1' }));
      expect(state.conversations).toEqual({});
    });
  });

  describe('upsertStreamingAssistantMessage', () => {
    it('creates an assistant message when none exists', () => {
      const state = dashboardChatReducer(
        initial(),
        upsertStreamingAssistantMessage({
          conversationId: 'c1',
          messageId: 'a1',
          content: 'partial',
          metadata: { model: 'gpt' },
        })
      );
      expect(state.conversations.c1.messages[0]).toMatchObject({
        id: 'a1',
        role: 'assistant',
        content: 'partial',
        model: 'gpt',
      });
    });

    it('updates an existing assistant message', () => {
      let state = dashboardChatReducer(
        initial(),
        upsertStreamingAssistantMessage({ conversationId: 'c1', messageId: 'a1', content: 'a' })
      );
      state = dashboardChatReducer(
        state,
        upsertStreamingAssistantMessage({
          conversationId: 'c1',
          messageId: 'a1',
          content: 'ab',
          metadata: { usage: 5 },
        })
      );
      expect(state.conversations.c1.messages).toHaveLength(1);
      expect(state.conversations.c1.messages[0].content).toBe('ab');
      expect(state.conversations.c1.messages[0].metadata).toMatchObject({ usage: 5 });
    });

    it('ignores calls without ids', () => {
      const state = dashboardChatReducer(
        initial(),
        upsertStreamingAssistantMessage({ conversationId: 'c1' })
      );
      expect(state.conversations).toEqual({});
    });
  });

  describe('setConversationVoiceSummary', () => {
    it('sets and clears the voice summary', () => {
      let state = dashboardChatReducer(
        initial(),
        setConversationVoiceSummary({ conversationId: 'c1', summary: 'spoke' })
      );
      expect(state.conversations.c1.voiceSummary).toBe('spoke');
      state = dashboardChatReducer(state, setConversationVoiceSummary({ conversationId: 'c1' }));
      expect(state.conversations.c1.voiceSummary).toBeNull();
    });

    it('ignores missing conversationId', () => {
      const state = dashboardChatReducer(initial(), setConversationVoiceSummary({}));
      expect(state.conversations).toEqual({});
    });
  });

  describe('addDashboardStreamEvent', () => {
    it('ignores missing fields', () => {
      const state = dashboardChatReducer(initial(), addDashboardStreamEvent({}));
      expect(state.conversations).toEqual({});
    });

    it('pushes no message when content is empty (but ensures the conversation exists)', () => {
      const state = dashboardChatReducer(
        initial(),
        addDashboardStreamEvent({ conversationId: 'c1', event: { content: '' } })
      );
      expect(state.conversations.c1.messages).toEqual([]);
    });

    it('drops reasoning events regardless of their content shape', () => {
      for (const eventType of ['thinking', 'agent_thinking', 'reasoning', 'reasoning_chunk']) {
        const state = dashboardChatReducer(
          initial(),
          addDashboardStreamEvent({
            conversationId: 'c1',
            event: { eventType, content: 'private model reasoning' },
          })
        );
        expect(state.conversations.c1.messages).toEqual([]);
      }
    });

    it('reads tool_name from metadata for tool events', () => {
      const state = dashboardChatReducer(
        initial(),
        addDashboardStreamEvent({
          conversationId: 'c1',
          event: {
            eventType: 'tool_execution_start',
            content: 'running tool',
            metadata: { tool_name: 'search' },
          },
        })
      );
      expect(state.conversations.c1.messages[0].metadata.tool_name).toBe('search');
    });

    it('parses tool_name from fenced JSON content for tool events', () => {
      const state = dashboardChatReducer(
        initial(),
        addDashboardStreamEvent({
          conversationId: 'c1',
          event: {
            eventType: 'tool_execution_complete',
            content: '```json\n{"tool_name":"calculator"}\n```',
          },
        })
      );
      expect(state.conversations.c1.messages[0].metadata.tool_name).toBe('calculator');
    });

    it('leaves tool_name undefined when content is not JSON', () => {
      const state = dashboardChatReducer(
        initial(),
        addDashboardStreamEvent({
          conversationId: 'c1',
          event: { eventType: 'tool_execution_start', content: 'plain text' },
        })
      );
      expect(state.conversations.c1.messages[0].metadata.tool_name).toBeUndefined();
    });

    // Completion events remain available for lifecycle handling, but result
    // metadata is intentionally not promoted into visible card content.
    it('does not copy completion metadata.result into display content', () => {
      const state = dashboardChatReducer(
        initial(),
        addDashboardStreamEvent({
          conversationId: 'c1',
          event: {
            eventType: 'tool_execution_complete',
            content: '',
            metadata: {
              tool_name: 'terraform_validate',
              result: '{"valid": true}',
            },
          },
        })
      );
      const msg = state.conversations.c1.messages[0];
      expect(msg).toBeDefined();
      expect(msg.role).toBe('stream-event');
      expect(msg.metadata.eventType).toBe('tool_execution_complete');
      expect(msg.metadata.tool_name).toBe('terraform_validate');
      expect(msg.content).toBe('');
    });

    it('does not serialise non-string completion results into content', () => {
      const state = dashboardChatReducer(
        initial(),
        addDashboardStreamEvent({
          conversationId: 'c1',
          event: {
            eventType: 'tool_execution_complete',
            content: '',
            metadata: { tool_name: 'x', result: { ok: true } },
          },
        })
      );
      expect(state.conversations.c1.messages[0].content).toBe('');
    });

    // Empty tool events remain available for lifecycle handling even though only
    // starts with action JSON produce a visible tool step.
    it('does not drop a tool_execution_start with empty content', () => {
      const state = dashboardChatReducer(
        initial(),
        addDashboardStreamEvent({
          conversationId: 'c1',
          event: {
            eventType: 'tool_execution_start',
            content: '',
            metadata: { tool_name: 'terraform_init' },
          },
        })
      );
      expect(state.conversations.c1.messages).toHaveLength(1);
      expect(state.conversations.c1.messages[0].metadata.tool_name).toBe('terraform_init');
    });

    // The guard still drops genuinely-empty NON-tool events (e.g. an emptied
    // reasoning bubble) so they don't render as blank cards.
    it('still drops empty non-tool events', () => {
      const state = dashboardChatReducer(
        initial(),
        addDashboardStreamEvent({
          conversationId: 'c1',
          event: { eventType: 'thinking', content: '' },
        })
      );
      expect(state.conversations.c1.messages).toEqual([]);
    });
  });

  describe('upsertDashboardFlowProgressEvent', () => {
    const displayEvent = (overrides = {}) => ({
      id: 'step-1',
      eventType: 'node_started',
      status: 'running',
      ...overrides,
    });

    it('ignores invalid payloads', () => {
      let state = dashboardChatReducer(initial(), upsertDashboardFlowProgressEvent({}));
      state = dashboardChatReducer(
        state,
        upsertDashboardFlowProgressEvent({ conversationId: 'c1', displayEvent: 'bad' })
      );
      expect(state.conversations).toEqual({});
    });

    it('creates a flow-progress message on first event', () => {
      const state = dashboardChatReducer(
        initial(),
        upsertDashboardFlowProgressEvent({
          conversationId: 'c1',
          displayEvent: displayEvent(),
          executionId: 'exec-1',
          flowStatus: 'running',
          progress: { percentage: 10 },
        })
      );
      const msg = state.conversations.c1.messages[0];
      expect(msg.model).toBe('flow-progress');
      expect(msg.metadata.executionId).toBe('exec-1');
      expect(msg.metadata.steps).toHaveLength(1);
    });

    it('appends a new step to an existing flow-progress message', () => {
      let state = dashboardChatReducer(
        initial(),
        upsertDashboardFlowProgressEvent({
          conversationId: 'c1',
          displayEvent: displayEvent({ id: 'step-1' }),
          executionId: 'exec-1',
        })
      );
      state = dashboardChatReducer(
        state,
        upsertDashboardFlowProgressEvent({
          conversationId: 'c1',
          displayEvent: displayEvent({ id: 'step-2', eventType: 'node_completed' }),
          executionId: 'exec-1',
        })
      );
      expect(state.conversations.c1.messages).toHaveLength(1);
      expect(state.conversations.c1.messages[0].metadata.steps).toHaveLength(2);
    });

    it('merges into an existing step when ids match', () => {
      let state = dashboardChatReducer(
        initial(),
        upsertDashboardFlowProgressEvent({
          conversationId: 'c1',
          displayEvent: displayEvent({ id: 'step-1', title: 'A' }),
          executionId: 'exec-1',
        })
      );
      state = dashboardChatReducer(
        state,
        upsertDashboardFlowProgressEvent({
          conversationId: 'c1',
          displayEvent: displayEvent({ id: 'step-1', title: 'B' }),
          executionId: 'exec-1',
        })
      );
      const steps = state.conversations.c1.messages[0].metadata.steps;
      expect(steps).toHaveLength(1);
      expect(steps[0].title).toBe('B');
    });

    it('derives flow status from displayEvent.status when not provided', () => {
      const state = dashboardChatReducer(
        initial(),
        upsertDashboardFlowProgressEvent({
          conversationId: 'c1',
          displayEvent: displayEvent({ status: 'completed' }),
        })
      );
      expect(state.conversations.c1.messages[0].metadata.flowStatus).toBe('completed');
    });
  });

  describe('setConversationStatus', () => {
    it('updates status and error', () => {
      const state = dashboardChatReducer(
        initial(),
        setConversationStatus({ conversationId: 'c1', status: 'loading', error: 'oops' })
      );
      expect(state.conversations.c1.status).toBe('loading');
      expect(state.conversations.c1.error).toBe('oops');
    });

    it('ignores missing conversationId', () => {
      const state = dashboardChatReducer(initial(), setConversationStatus({ status: 'loading' }));
      expect(state.conversations).toEqual({});
    });
  });

  describe('setActiveConversation', () => {
    it('nulls active id when payload is falsy', () => {
      const state = dashboardChatReducer(initial(), setActiveConversation(null));
      expect(state.activeConversationId).toBeNull();
    });

    it('creates a missing conversation and activates it', () => {
      const state = dashboardChatReducer(initial(), setActiveConversation('c1'));
      expect(state.activeConversationId).toBe('c1');
      expect(state.conversations.c1).toBeTruthy();
      expect(state.conversationOrder).toContain('c1');
    });
  });

  describe('clearConversation', () => {
    it('removes a conversation and re-points the active id', () => {
      let state = dashboardChatReducer(initial(), setActiveConversation('c1'));
      state = dashboardChatReducer(state, setActiveConversation('c2'));
      // c2 is active; clear c2 -> active falls back to remaining order entry
      state = dashboardChatReducer(state, clearConversation({ conversationId: 'c2' }));
      expect(state.conversations.c2).toBeUndefined();
      expect(state.conversationOrder).not.toContain('c2');
      expect(state.activeConversationId).toBe('c1');
    });

    it('ignores missing conversationId', () => {
      const state = dashboardChatReducer(initial(), clearConversation({}));
      expect(state.conversations).toEqual({});
    });
  });

  describe('extraReducers — sendMessage lifecycle', () => {
    it('fulfilled pushes a new assistant message', () => {
      const state = dashboardChatReducer(initial(), {
        type: 'dashboardChat/sendMessage/fulfilled',
        payload: {
          conversationId: 'c1',
          agentMessage: { id: 'a1', role: 'assistant', content: 'final', createdAt: 'ts' },
        },
      });
      expect(state.conversations.c1.status).toBe('succeeded');
      expect(state.conversations.c1.messages[0]).toMatchObject({ id: 'a1', content: 'final' });
    });

    it('fulfilled replaces an existing assistant message', () => {
      let state = dashboardChatReducer(
        initial(),
        upsertStreamingAssistantMessage({
          conversationId: 'c1',
          messageId: 'a1',
          content: 'streaming',
        })
      );
      state = dashboardChatReducer(state, {
        type: 'dashboardChat/sendMessage/fulfilled',
        payload: {
          conversationId: 'c1',
          agentMessage: { id: 'a1', role: 'assistant', content: 'final' },
        },
      });
      expect(state.conversations.c1.messages).toHaveLength(1);
      expect(state.conversations.c1.messages[0].content).toBe('final');
    });

    it('rejected with empty streaming message rewrites it as an error', () => {
      let state = dashboardChatReducer(
        initial(),
        upsertStreamingAssistantMessage({ conversationId: 'c1', messageId: 'a1', content: '' })
      );
      state = dashboardChatReducer(state, {
        type: 'dashboardChat/sendMessage/rejected',
        payload: { conversationId: 'c1', agentMessageId: 'a1', error: 'failed badly' },
        meta: { aborted: false, arg: { conversationId: 'c1' } },
      });
      expect(state.conversations.c1.status).toBe('failed');
      expect(state.conversations.c1.messages[0]).toMatchObject({
        content: 'failed badly',
        error: true,
      });
    });

    it('rejected with non-empty streaming message appends a new error message', () => {
      let state = dashboardChatReducer(
        initial(),
        upsertStreamingAssistantMessage({
          conversationId: 'c1',
          messageId: 'a1',
          content: 'partial',
        })
      );
      state = dashboardChatReducer(state, {
        type: 'dashboardChat/sendMessage/rejected',
        payload: { conversationId: 'c1', agentMessageId: 'a1', error: 'boom' },
        meta: { aborted: false },
      });
      expect(state.conversations.c1.messages).toHaveLength(2);
      expect(state.conversations.c1.messages[1]).toMatchObject({ content: 'boom', error: true });
    });

    it('rejected with no streaming id appends an error message and uses fallbacks', () => {
      const state = dashboardChatReducer(initial(), {
        type: 'dashboardChat/sendMessage/rejected',
        payload: null,
        meta: { aborted: false, arg: { conversationId: 'c1' } },
        error: { message: 'transport boom' },
      });
      expect(state.conversations.c1.messages[0]).toMatchObject({
        content: 'transport boom',
        error: true,
      });
    });

    it('rejected without any conversationId is a no-op', () => {
      const state = dashboardChatReducer(initial(), {
        type: 'dashboardChat/sendMessage/rejected',
        payload: null,
        meta: { aborted: false, arg: {} },
        error: {},
      });
      expect(state.conversations).toEqual({});
    });
  });
});

describe('sendDashboardMessage thunk', () => {
  const baseState = { auth: { user: { id: 'u1' }, token: 'tok' } };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isAbortError.mockReturnValue(false);
  });

  it('rejects empty messages before doing any work', async () => {
    const dispatch = vi.fn();
    const action = await sendDashboardMessage({ conversationId: 'c1', message: '   ' })(
      dispatch,
      () => baseState,
      undefined
    );
    expect(action.type).toBe('dashboardChat/sendMessage/rejected');
    expect(action.payload).toMatchObject({ error: 'Message cannot be empty.' });
  });

  it('rejects when no model is selected', async () => {
    const dispatch = vi.fn();
    const action = await sendDashboardMessage({ conversationId: 'c1', message: 'hi' })(
      dispatch,
      () => baseState,
      undefined
    );
    expect(action.type).toBe('dashboardChat/sendMessage/rejected');
    expect(action.payload.error).toMatch(/select a model/i);
  });

  it('streams chunks and resolves a fulfilled assistant message', async () => {
    mocks.sendSearchMessage.mockImplementation(async (_payload, { onChunk }) => {
      onChunk({ content: 'Hello', model: 'gpt-x', conversationId: 'conv-x', id: 'srv-1' });
      onChunk({ content: 'Hello world' });
      return { model: 'gpt-x', conversation_id: 'conv-x', usage: { total: 3 } };
    });
    const dispatch = vi.fn();

    const action = await sendDashboardMessage({
      conversationId: 'c1',
      message: 'Say hi',
      model: 'gpt-x',
      provider: 'openai',
      toolCategories: ['search', '', 123],
      allowedTools: ['calc'],
      skills: [
        { file_path: 'skill/SKILL.md', content: '# Skill' },
        { file_path: 'skill/SKILL.codex.md', content: '# Codex Skill' },
        { file_path: 'skill/SKILL.aziron.md', content: '# Aziron Skill' },
        { file_path: 'skill/scripts/helper.js', content: 'helper();' },
        { filePath: 'skill-2/SKILL.md', body: '# Skill 2' },
      ],
      skillNames: ['Skill One', 'Skill Two'],
      skillMetadata: [
        { id: 'skill-1', name: 'Skill One' },
        { id: 'skill-2', name: 'Skill Two' },
      ],
      webSearchEnabled: true,
      timeout: 30,
    })(dispatch, () => baseState, undefined);

    expect(action.type).toBe('dashboardChat/sendMessage/fulfilled');
    expect(action.payload.agentMessage.content).toBe('Hello world');
    expect(action.payload.agentMessage.metadata.model).toBe('gpt-x');
    expect(action.payload.agentMessage.metadata.toolsEnabled).toBe(true);
    // request payload normalization
    const [payload] = mocks.sendSearchMessage.mock.calls[0];
    expect(payload.config.tool_categories).toEqual(['search']);
    expect(payload.config.allowed_tools).toEqual(['calc']);
    expect(payload.skills).toBeUndefined();
    expect(payload.system_prompt).toBeUndefined();
    // Skill contents are no longer inlined into the message. The client sends only
    // the skill ids in config.skill_ids; the backend resolves the file contents and
    // injects them as system prompt.
    expect(payload.message).toBe('Say hi');
    expect(payload.config.skill_ids).toEqual(['skill-1', 'skill-2']);
    expect(payload.config).not.toHaveProperty('max_iterations');
    expect(action.payload.agentMessage.metadata.skills).toEqual([
      { id: 'skill-1', name: 'Skill One' },
      { id: 'skill-2', name: 'Skill Two' },
    ]);
    expect(getDispatchedUserMessageContent(dispatch)).toBe('/Skill One /Skill Two Say hi');
    expect(getDispatchedUserMessage(dispatch).metadata).toEqual({
      attachedAgentName: '',
      skillNames: ['Skill One', 'Skill Two'],
      originalContent: 'Say hi',
    });
  });

  it('can skip adding the user message when it was already rendered optimistically', async () => {
    mocks.sendSearchMessage.mockResolvedValue({
      content: 'Hello world',
      model: 'gpt-x',
      conversation_id: 'conv-x',
    });
    const dispatch = vi.fn();

    const action = await sendDashboardMessage({
      conversationId: 'c1',
      message: 'Say hi',
      model: 'gpt-x',
      provider: 'openai',
      skipUserMessage: true,
    })(dispatch, () => baseState, undefined);

    expect(action.type).toBe('dashboardChat/sendMessage/fulfilled');
    expect(getDispatchedUserMessage(dispatch)).toBeUndefined();
    expect(mocks.sendSearchMessage).toHaveBeenCalledTimes(1);
    expect(mocks.sendSearchMessage.mock.calls[0][0].config).not.toHaveProperty('max_iterations');
  });

  it('uses the selected agent stream API when an agent is attached', async () => {
    mocks.sendAgentStreamMessage.mockImplementation(async (_payload, { onChunk }) => {
      onChunk({ content: 'Agent says hi', model: 'agent-model', conversationId: 'agent-conv-1' });
      return { content: 'Agent says hi', conversation_id: 'agent-conv-1', streaming: true };
    });
    const dispatch = vi.fn();

    const action = await sendDashboardMessage({
      conversationId: 'c1',
      message: 'Say hi',
      model: 'gpt-x',
      attachedAgent: { id: 'agent-123', name: 'Policy Agent' },
      webSearchEnabled: true,
      databaseId: 'db-1',
      vectordbCollections: ['collection-1'],
      skills: [{ path: 'skill/SKILL.md', body: '# Agent Skill' }],
      skillNames: ['Agent Skill'],
      skillMetadata: [{ id: 'agent-skill', name: 'Agent Skill' }],
    })(dispatch, () => baseState, undefined);

    expect(action.type).toBe('dashboardChat/sendMessage/fulfilled');
    expect(mocks.sendSearchMessage).not.toHaveBeenCalled();
    expect(mocks.sendAgentStreamMessage).toHaveBeenCalledTimes(1);
    expect(getDispatchedUserMessageContent(dispatch)).toBe('/Policy Agent /Agent Skill Say hi');
    expect(getDispatchedUserMessage(dispatch).metadata).toEqual({
      attachedAgentName: 'Policy Agent',
      skillNames: ['Agent Skill'],
      originalContent: 'Say hi',
    });
    const [payload] = mocks.sendAgentStreamMessage.mock.calls[0];
    // Skill contents are no longer inlined into the message on any path. The agent
    // stream endpoint does not carry skill ids (config.skill_ids is search-only),
    // so the message is exactly the user's text.
    expect(payload).toMatchObject({
      agentId: 'agent-123',
      message: 'Say hi',
      conversationId: null,
      webSearchEnabled: true,
      databaseIds: ['db-1'],
      vectordbCollections: ['collection-1'],
    });
    expect(payload.skills).toBeUndefined();
    expect(payload.systemPrompt).toBeUndefined();
    expect(action.payload.agentMessage.metadata).toMatchObject({
      attachedAgentId: 'agent-123',
      attachedAgentName: 'Policy Agent',
      conversationId: 'agent-conv-1',
      skills: [{ id: 'agent-skill', name: 'Agent Skill' }],
    });
  });

  it('does not require a dashboard model when an agent is attached', async () => {
    mocks.sendAgentStreamMessage.mockResolvedValue({
      content: 'Agent answer',
      conversation_id: 'agent-conv-2',
      streaming: true,
    });
    const dispatch = vi.fn();

    const action = await sendDashboardMessage({
      conversationId: 'c1',
      message: 'Use the agent',
      attachedAgent: { id: 'agent-123', name: 'Policy Agent' },
    })(dispatch, () => baseState, undefined);

    expect(action.type).toBe('dashboardChat/sendMessage/fulfilled');
    expect(mocks.sendSearchMessage).not.toHaveBeenCalled();
    expect(mocks.sendAgentStreamMessage).toHaveBeenCalledTimes(1);
    expect(mocks.sendAgentStreamMessage.mock.calls[0][0]).toMatchObject({
      agentId: 'agent-123',
      message: 'Use the agent',
    });
  });

  it('dispatches voice summary chunks and a flow progress event', async () => {
    mocks.sendSearchMessage.mockImplementation(async (_payload, { onChunk }) => {
      onChunk({ eventType: 'voice_summary', content: 'spoken summary' });
      onChunk({ isFlowEvent: true, flowEvent: { event_type: 'node_started', execution_id: 'e1' } });
      onChunk({ isStreamEvent: true, eventType: 'thinking', content: 'reasoning' });
      onChunk({ content: 'final text' });
      return { content: 'final text' };
    });
    const dispatch = vi.fn();

    const action = await sendDashboardMessage({
      conversationId: 'c1',
      message: 'go',
      model: 'gpt-x',
      voiceMode: true,
    })(dispatch, () => baseState, undefined);

    expect(action.type).toBe('dashboardChat/sendMessage/fulfilled');
    expect(mocks.buildVoiceModeRequestMessage).toHaveBeenCalled();
    const dispatchedTypes = dispatch.mock.calls.map(([a]) => a.type);
    expect(dispatchedTypes).toContain('dashboardChat/setConversationVoiceSummary');
    expect(dispatchedTypes).toContain('dashboardChat/upsertDashboardFlowProgressEvent');
    expect(dispatchedTypes).toContain('dashboardChat/addDashboardStreamEvent');
  });

  it('falls back to a placeholder when the response content is empty', async () => {
    mocks.sendSearchMessage.mockResolvedValue({ content: '   ' });
    const dispatch = vi.fn();

    const action = await sendDashboardMessage({
      conversationId: 'c1',
      message: 'go',
      model: 'gpt-x',
    })(dispatch, () => baseState, undefined);

    expect(action.payload.agentMessage.content).toBe('The assistant returned an empty response.');
  });

  it('rejects with null error when aborted', async () => {
    mocks.isAbortError.mockReturnValue(true);
    mocks.sendSearchMessage.mockRejectedValue(new Error('aborted'));
    const dispatch = vi.fn();

    const action = await sendDashboardMessage({
      conversationId: 'c1',
      message: 'go',
      model: 'gpt-x',
    })(dispatch, () => baseState, undefined);

    expect(action.type).toBe('dashboardChat/sendMessage/rejected');
    expect(action.payload).toMatchObject({ conversationId: 'c1', error: null });
  });

  it('rejects with a normalized error for non-abort failures', async () => {
    mocks.isAbortError.mockReturnValue(false);
    mocks.sendSearchMessage.mockRejectedValue(new Error('500'));
    const dispatch = vi.fn();

    const action = await sendDashboardMessage({
      conversationId: 'c1',
      message: 'go',
      model: 'gpt-x',
    })(dispatch, () => baseState, undefined);

    expect(action.type).toBe('dashboardChat/sendMessage/rejected');
    expect(action.payload.error).toBe('normalized-error');
  });

  it('uses unknown-user and generated conversation id when state lacks them', async () => {
    mocks.sendSearchMessage.mockResolvedValue({ content: 'ok' });
    const dispatch = vi.fn();

    const action = await sendDashboardMessage({
      message: 'go',
      model: 'gpt-x',
      displayMessage: '  custom display  ',
    })(dispatch, () => ({ auth: {} }), undefined);

    expect(action.type).toBe('dashboardChat/sendMessage/fulfilled');
    const [payload] = mocks.sendSearchMessage.mock.calls[0];
    expect(payload.userId).toBe('unknown-user');
    expect(typeof payload.conversationId).toBe('string');
  });
});

describe('mapBackendMessagesToDashboard', () => {
  it('maps backend roles into dashboard message shapes and sorts by sequence', () => {
    const result = mapBackendMessagesToDashboard({
      id: 'c1',
      messages: [
        {
          id: 'a1',
          role: 'assistant',
          content: 'Final answer',
          sequence: 3,
          metadata: { event_type: 'final_response', model: 'gpt' },
        },
        {
          id: 't1',
          role: 'tool',
          content: '{"action":"execute_tool","tool_name":"search"}',
          sequence: 2,
          metadata: { tool_name: 'search', event_type: 'tool_execution_start' },
        },
        {
          id: 'u1',
          role: 'user',
          message: 'Use {{VAULT_KEY}}',
          content: 'Use resolved',
          sequence: 1,
        },
      ],
    });

    expect(result.map((m) => [m.role, m.metadata?.eventType])).toEqual([
      ['user', undefined],
      ['stream-event', 'tool_execution_start'],
      ['assistant', undefined],
    ]);
    // user text prefers `message` and converts {{VAR}} -> /VAR
    expect(result[0].content).toBe('Use /VAULT_KEY');
    expect(result[1]).toMatchObject({
      role: 'stream-event',
      content: '{"action":"execute_tool","tool_name":"search"}',
      metadata: { eventType: 'tool_execution_start', tool_name: 'search' },
    });
    expect(result[2]).toMatchObject({ role: 'assistant', content: 'Final answer', model: 'gpt' });
  });

  it('drops assistant reasoning and internal continuations', () => {
    const result = mapBackendMessagesToDashboard({
      id: 'c1',
      messages: [
        {
          id: 'th',
          role: 'assistant',
          content: 'reasoning...',
          sequence: 1,
          metadata: { event_type: 'thinking' },
        },
        {
          id: 'cont',
          role: 'user',
          content: 'internal continuation',
          sequence: 2,
          metadata: { continuation_request: true },
        },
        {
          id: 'legacy-tool-result',
          role: 'user',
          message: '[Result of \'execute_tool\']:\n{"result":"hidden"}',
          sequence: 3,
          metadata: {
            defer_assistant_persistence: true,
            iteration: 2,
          },
        },
        {
          id: 'leaked-assistant-result',
          role: 'assistant',
          content: "[Result of 'execute_tool']:" + String.fromCharCode(10) + 'private result',
          sequence: 4,
          metadata: { event_type: 'final_response', iteration: 2 },
        },
      ],
    });

    expect(result).toEqual([]);
  });

  it('drops persisted tool completion and legacy raw-result rows', () => {
    const result = mapBackendMessagesToDashboard({
      id: 'c1',
      messages: [
        {
          id: 'old-complete',
          role: 'tool',
          content: '{"result":"complete payload"}',
          sequence: 1,
          metadata: { event_type: 'tool_execution_complete', tool_name: 'search' },
        },
        {
          id: 'old-native-result',
          role: 'tool',
          content: '{"tool_name":"search","result":{"items":[]},"status":"completed"}',
          sequence: 2,
          metadata: { tool_name: 'search' },
        },
      ],
    });

    expect(result).toEqual([]);
  });
  it('keeps user-authored text that resembles a tool-result envelope', () => {
    const result = mapBackendMessagesToDashboard({
      id: 'c1',
      messages: [
        {
          id: 'user-result-text',
          role: 'user',
          content: "[Result of 'execute_tool']:\nthis is user-authored",
          sequence: 1,
        },
      ],
    });

    expect(result).toEqual([
      expect.objectContaining({
        id: 'user-result-text',
        role: 'user',
        content: "[Result of 'execute_tool']:\nthis is user-authored",
      }),
    ]);
  });
  it('returns an empty array when there are no messages', () => {
    expect(mapBackendMessagesToDashboard(null)).toEqual([]);
    expect(mapBackendMessagesToDashboard({ id: 'c1' })).toEqual([]);
  });
});

describe('loadDashboardConversation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches, maps, and returns messages on success', async () => {
    mocks.getConversationDetail.mockResolvedValue({
      data: {
        id: 'c1',
        messages: [{ id: 'u1', role: 'user', content: 'hello', sequence: 1 }],
      },
    });

    const dispatch = vi.fn();
    const action = await loadDashboardConversation({ conversationId: 'c1' })(
      dispatch,
      () => ({}),
      undefined
    );

    expect(mocks.getConversationDetail).toHaveBeenCalledWith('c1');
    expect(action.type).toBe('dashboardChat/loadConversation/fulfilled');
    expect(action.payload.conversationId).toBe('c1');
    expect(action.payload.messages).toEqual([
      expect.objectContaining({ role: 'user', content: 'hello' }),
    ]);
  });

  it('rejects with the HTTP status when the fetch fails', async () => {
    mocks.getConversationDetail.mockRejectedValue({ response: { status: 404 } });

    const dispatch = vi.fn();
    const action = await loadDashboardConversation({ conversationId: 'missing' })(
      dispatch,
      () => ({}),
      undefined
    );

    expect(action.type).toBe('dashboardChat/loadConversation/rejected');
    expect(action.payload).toMatchObject({ conversationId: 'missing', status: 404 });
  });

  it('fulfilled reducer replaces messages and marks the conversation idle', () => {
    let state = initial();
    state = dashboardChatReducer(state, {
      type: 'dashboardChat/loadConversation/fulfilled',
      payload: {
        conversationId: 'c1',
        messages: [{ id: 'm1', role: 'user', content: 'hi' }],
      },
    });

    expect(state.conversations.c1.messages).toEqual([{ id: 'm1', role: 'user', content: 'hi' }]);
    expect(state.conversations.c1.status).toBe('idle');
  });

  it('rejected reducer marks the conversation failed with the error', () => {
    let state = initial();
    state = dashboardChatReducer(state, {
      type: 'dashboardChat/loadConversation/rejected',
      payload: { conversationId: 'c1', error: 'boom' },
    });

    expect(state.conversations.c1.status).toBe('failed');
    expect(state.conversations.c1.error).toBe('boom');
  });
});
