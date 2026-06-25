import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TextEncoder } from 'util';

const mocks = vi.hoisted(() => ({
  convertVaultMentions: vi.fn((x) => x),
  buildVoiceModeRequestMessage: vi.fn((x) => `voice:${x}`),
  extractErrorMessage: vi.fn(() => 'agent-error'),
  isAbortError: vi.fn(() => false),
  normalizePreviewContent: vi.fn((content) => ({ documentData: null, cleanedContent: content })),
  buildDocumentPreviewPayload: vi.fn((x) => x),
  createAgent: vi.fn(),
  invalidateQueries: vi.fn(),
}));

vi.mock('@/utils/vault-mentions', () => ({
  convertVaultMentions: (...a) => mocks.convertVaultMentions(...a),
}));
vi.mock('@/lib/live-voice-config', () => ({
  buildVoiceModeRequestMessage: (...a) => mocks.buildVoiceModeRequestMessage(...a),
}));
vi.mock('@/utils/chat-error-utils', () => ({
  extractErrorMessage: (...a) => mocks.extractErrorMessage(...a),
  isAbortError: (...a) => mocks.isAbortError(...a),
}));
vi.mock('@/redux/slices/agentChatActions', () => ({
  addAgentStreamEvent: vi.fn((payload) => ({ type: 'addAgentStreamEvent', payload })),
  setVoiceSummary: vi.fn((payload) => ({ type: 'setVoiceSummary', payload })),
}));
vi.mock('@/redux/slices/chat/preview-utils', () => ({
  normalizePreviewContent: (...a) => mocks.normalizePreviewContent(...a),
  buildDocumentPreviewPayload: (...a) => mocks.buildDocumentPreviewPayload(...a),
}));
vi.mock('@/components/flow-builder/utils', () => ({ generateId: () => 'gen-id' }));
vi.mock('@/lib/backendUrl', () => ({
  joinBackendUrl: (path) => `https://backend.test${path}`,
}));
vi.mock('@/services/apiService', () => ({
  createAgent: (...args) => mocks.createAgent(...args),
}));
vi.mock('@/lib/queryUtils', () => ({
  queryClient: { invalidateQueries: (...args) => mocks.invalidateQueries(...args) },
}));
vi.mock('@/constants/agents-constants', () => ({
  AGNTS_KEY: 'agents-key',
  EMPTY_RESPONSE_FALLBACK: 'fallback',
}));
// agent-util and mergeStreamText run for real to exercise content resolution.

import { sendAgentMessage } from '../agentMessageThunk';

const encode = (lines) => new TextEncoder().encode(lines.join('\n'));

const streamFetch = (chunks) => {
  const reads = chunks.map((c) => ({ done: false, value: encode(c) }));
  reads.push({ done: true });
  const read = vi.fn();
  reads.forEach((r) => read.mockResolvedValueOnce(r));
  return vi.fn().mockResolvedValue({
    ok: true,
    body: { getReader: () => ({ read }) },
  });
};

const getState =
  (agentId, chat = {}) =>
  () => ({
    auth: { token: 'tok' },
    agentChat: { chats: { [agentId]: chat } },
  });

describe('sendAgentMessage streaming', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isAbortError.mockReturnValue(false);
    mocks.createAgent.mockResolvedValue({ data: { id: 'new-agent-id', name: 'New Skill Agent' } });
    mocks.normalizePreviewContent.mockImplementation((content) => ({
      documentData: null,
      cleanedContent: content,
    }));
  });

  it('rejects when response is not ok', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, statusText: 'Bad' });
    const action = await sendAgentMessage({ agentId: 'a1', message: 'hi', agent: {} })(
      vi.fn(),
      getState('a1'),
      undefined
    );
    expect(action.type).toBe('chat/sendAgentMessage/rejected');
    expect(action.payload).toEqual({ agentId: 'a1', error: 'agent-error' });
  });

  it('accumulates content and resolves on agent_response_complete', async () => {
    global.fetch = streamFetch([
      [
        'data: {"content":"Hello ","event_type":"chunk"}',
        'data: {"content":"world","event_type":"agent_response_complete","done":true,"id":"m1","model":"gpt","usage":{"total_tokens":5},"conversation_id":"conv-1"}',
        '',
      ],
    ]);

    const action = await sendAgentMessage({ agentId: 'a3', message: 'hi', agent: {} })(
      vi.fn(),
      getState('a3'),
      undefined
    );

    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload.response.id).toBe('m1');
    expect(action.payload.response.content).toBe('Hello world');
    expect(action.payload.response.model).toBe('gpt');
    expect(action.payload.conversationId).toBe('conv-1');
  });

  it('dispatches stream events for thinking/tool event types', async () => {
    global.fetch = streamFetch([
      [
        'data: {"event_type":"thinking","content":"pondering"}',
        'data: {"event_type":"tool_start","content":"calling tool"}',
        'data: {"content":"done","event_type":"final_response","done":true}',
        '',
      ],
    ]);

    const dispatch = vi.fn();
    await sendAgentMessage({ agentId: 'a4', message: 'hi', agent: {} })(
      dispatch,
      getState('a4', { activeRequestId: 'req-1' }),
      undefined
    );

    const streamEventCalls = dispatch.mock.calls.filter(
      (c) => c[0]?.type === 'addAgentStreamEvent'
    );
    expect(streamEventCalls.length).toBe(2);
    expect(streamEventCalls[0][0].payload.requestId).toBe('req-1');
  });

  it('dispatches voice summary and applies voiceMode message transform', async () => {
    global.fetch = streamFetch([
      [
        'data: {"event_type":"voice_summary","content":"a quick summary"}',
        'data: {"content":"final","event_type":"agent_response_complete","done":true}',
        '',
      ],
    ]);

    const dispatch = vi.fn();
    await sendAgentMessage({ agentId: 'a5', message: 'hi', agent: {}, voiceMode: true })(
      dispatch,
      getState('a5'),
      undefined
    );

    expect(mocks.buildVoiceModeRequestMessage).toHaveBeenCalledWith('hi');
    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.voice_mode).toBe(true);
    const voiceCalls = dispatch.mock.calls.filter((c) => c[0]?.type === 'setVoiceSummary');
    expect(voiceCalls.length).toBe(1);
    expect(voiceCalls[0][0].payload).toEqual({ agentId: 'a5', summary: 'a quick summary' });
  });

  it('returns a fallback response and preserves existing conversation when stream is empty', async () => {
    global.fetch = streamFetch([['', ': comment line', '']]);
    const action = await sendAgentMessage({ agentId: 'a6', message: 'hi', agent: {} })(
      vi.fn(),
      getState('a6', { conversationId: 'existing' }),
      undefined
    );
    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload.response.id).toBe('gen-id');
    expect(action.payload.conversationId).toBe('existing');
    expect(action.payload.response.content).toBeTruthy();
  });

  it('uses the knowledge hub endpoint and body for KHub agents', async () => {
    global.fetch = streamFetch([
      ['data: {"content":"kb answer","event_type":"agent_response_complete","done":true}', ''],
    ]);

    await sendAgentMessage({
      agentId: 'kb1',
      message: 'q',
      agent: { isKnowledgeHub: true, collectionId: 'col1', fileId: 'f1' },
    })(vi.fn(), getState('kb1'), undefined);

    expect(global.fetch.mock.calls[0][0]).toBe('https://backend.test/api/v1/vectordb/kb1/chat');
    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.collection_id).toBe('col1');
    expect(body.file_ids).toEqual(['f1']);
  });

  it('uses the conversation-scoped endpoint when a conversation id exists', async () => {
    global.fetch = streamFetch([
      ['data: {"content":"x","event_type":"agent_response_complete","done":true}', ''],
    ]);
    await sendAgentMessage({ agentId: 'a7', message: 'hi', agent: {} })(
      vi.fn(),
      getState('a7', { conversationId: 'conv-9' }),
      undefined
    );
    expect(global.fetch.mock.calls[0][0]).toBe(
      'https://backend.test/api/v1/agents/a7/stream/conv-9'
    );
  });

  it('sends file_metadata_ids when provided', async () => {
    global.fetch = streamFetch([
      ['data: {"content":"x","event_type":"agent_response_complete","done":true}', ''],
    ]);
    await sendAgentMessage({
      agentId: 'a8',
      message: 'hi',
      agent: {},
      fileMetadataIds: ['fm1', 'fm2'],
    })(vi.fn(), getState('a8'), undefined);
    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.file_metadata_ids).toEqual(['fm1', 'fm2']);
  });

  it('swallows per-line error events (inner try/catch) and still fulfills with a fallback', async () => {
    // The throw on an "error" event is caught by the per-line JSON.parse try/catch,
    // so the stream completes and resolves with the fallback content.
    global.fetch = streamFetch([['data: {"event_type":"error","error":"backend exploded"}', '']]);
    const action = await sendAgentMessage({ agentId: 'a9', message: 'hi', agent: {} })(
      vi.fn(),
      getState('a9'),
      undefined
    );
    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload.agentId).toBe('a9');
  });

  it('rejects when the reader itself throws mid-stream', async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce({
        done: false,
        value: new TextEncoder().encode('data: {"content":"partial"}\n'),
      })
      .mockRejectedValueOnce(new Error('reader exploded'));
    global.fetch = vi.fn().mockResolvedValue({ ok: true, body: { getReader: () => ({ read }) } });
    const action = await sendAgentMessage({ agentId: 'a14', message: 'hi', agent: {} })(
      vi.fn(),
      getState('a14'),
      undefined
    );
    expect(action.type).toBe('chat/sendAgentMessage/rejected');
    expect(action.payload).toEqual({ agentId: 'a14', error: 'agent-error' });
  });

  it('builds a document preview payload when preview metadata is returned', async () => {
    mocks.normalizePreviewContent.mockReturnValue({
      documentData: {
        metadata: { viewType: 'preview', title: 'Resume', type: 'resume', size: 10 },
      },
    });
    mocks.buildDocumentPreviewPayload.mockReturnValue({ preview: true });

    global.fetch = streamFetch([
      ['data: {"content":"doc","event_type":"agent_response_complete","done":true}', ''],
    ]);
    const action = await sendAgentMessage({ agentId: 'a10', message: 'hi', agent: {} })(
      vi.fn(),
      getState('a10'),
      undefined
    );
    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload.response.content).toBe(JSON.stringify({ preview: true }));
    expect(action.payload.response.model).toBe('document-processor');
  });

  it('builds preview payload on the end-of-stream path too', async () => {
    mocks.normalizePreviewContent.mockReturnValue({
      documentData: { metadata: { viewType: 'preview', title: 'End', type: 'doc', size: 1 } },
    });
    mocks.buildDocumentPreviewPayload.mockReturnValue({ end: true });
    global.fetch = streamFetch([['data: {"content":"streamed chunk","event_type":"chunk"}', '']]);
    const action = await sendAgentMessage({ agentId: 'a12', message: 'hi', agent: {} })(
      vi.fn(),
      getState('a12'),
      undefined
    );
    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload.response.content).toBe(JSON.stringify({ end: true }));
  });

  it('creates a generated skill agent when Create Skill Agent returns a complete JSON payload', async () => {
    const generatedPayload = {
      name: 'Research Assistant',
      description: 'Researches market signals and prepares briefs.',
      provider: 'openai',
      model: 'gpt-4.1-mini',
      config: {
        system_prompt: 'You research markets and summarize evidence.',
        allowed_tools: ['web_search'],
        tool_categories: ['search'],
      },
    };

    global.fetch = streamFetch([
      [
        `data: ${JSON.stringify({
          content: `\`\`\`json\n${JSON.stringify(generatedPayload)}\n\`\`\``,
          event_type: 'agent_response_complete',
          done: true,
        })}`,
        '',
      ],
    ]);

    const action = await sendAgentMessage({
      agentId: 'create-skill',
      message: 'build an agent',
      agent: { name: 'Create Skill Agent' },
      databaseIds: ['db-1'],
      vectordbCollections: ['col-1'],
    })(vi.fn(), getState('create-skill'), undefined);

    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(mocks.createAgent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Research Assistant',
        database_ids: ['db-1'],
        vectordb_collections: ['col-1'],
        config: expect.objectContaining({
          system_prompt: 'You research markets and summarize evidence.',
          allowed_tools: ['web_search'],
          tool_categories: ['search'],
        }),
      })
    );
    expect(mocks.invalidateQueries).toHaveBeenCalledWith({
      queryKey: ['agents-key'],
      refetchType: 'all',
    });
    expect(action.payload.response.metadata.generated_skill_agent).toEqual({
      id: 'new-agent-id',
      name: 'New Skill Agent',
    });
  });

  it('skips non-JSON lines without crashing', async () => {
    global.fetch = streamFetch([
      [
        'random non json text',
        'data: {"content":"ok","event_type":"agent_response_complete","done":true}',
        '',
      ],
    ]);
    const action = await sendAgentMessage({ agentId: 'a11', message: 'hi', agent: {} })(
      vi.fn(),
      getState('a11'),
      undefined
    );
    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload.response.content).toBe('ok');
  });

  it('captures generated_image metadata from stream chunks', async () => {
    global.fetch = streamFetch([
      [
        'data: {"metadata":{"generated_image":"img-data"},"content":"see image","event_type":"agent_response_complete","done":true}',
        '',
      ],
    ]);
    const action = await sendAgentMessage({ agentId: 'a13', message: 'hi', agent: {} })(
      vi.fn(),
      getState('a13'),
      undefined
    );
    expect(action.payload.response.metadata).toEqual({ generated_image: 'img-data' });
  });
});
