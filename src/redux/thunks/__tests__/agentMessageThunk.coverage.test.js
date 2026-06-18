import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TextEncoder } from 'util';

// Configurable mocks so each test can drive the stream-processing branches.
const mocks = vi.hoisted(() => ({
  convertVaultMentions: vi.fn((msg) => msg),
  buildVoiceModeRequestMessage: vi.fn((msg) => `voice:${msg}`),
  extractErrorMessage: vi.fn(() => 'pretty error'),
  isAbortError: vi.fn(() => false),
  resolveAgentStreamPayload: vi.fn((parsed) => parsed?.payload ?? parsed ?? {}),
  resolveAgentStreamEventType: vi.fn(
    (parsed, payload) => payload?.event_type || parsed?.event_type || parsed?.type || ''
  ),
  resolveAgentStreamContent: vi.fn(
    (parsed, payload) => payload?.content ?? parsed?.content ?? ''
  ),
  buildDocumentPreviewPayload: vi.fn((x) => ({ preview: true, ...x })),
  normalizePreviewContent: vi.fn(() => ({ documentData: null })),
  generateId: vi.fn(() => 'generated-id'),
  joinBackendUrl: vi.fn((p) => `BASE${p}`),
  mergeStreamText: vi.fn((a, b) => `${a}${b ?? ''}`),
  addAgentStreamEvent: vi.fn((payload) => ({ type: 'addAgentStreamEvent', payload })),
  setVoiceSummary: vi.fn((payload) => ({ type: 'setVoiceSummary', payload })),
}));

vi.mock('@/utils/vault-mentions', () => ({
  convertVaultMentions: (...args) => mocks.convertVaultMentions(...args),
}));
vi.mock('@/lib/live-voice-config', () => ({
  buildVoiceModeRequestMessage: (...args) => mocks.buildVoiceModeRequestMessage(...args),
}));
vi.mock('@/utils/chat-error-utils', () => ({
  extractErrorMessage: (...args) => mocks.extractErrorMessage(...args),
  isAbortError: (...args) => mocks.isAbortError(...args),
}));
vi.mock('@/utils/agent-util', () => ({
  resolveAgentStreamContent: (...args) => mocks.resolveAgentStreamContent(...args),
  resolveAgentStreamEventType: (...args) => mocks.resolveAgentStreamEventType(...args),
  resolveAgentStreamPayload: (...args) => mocks.resolveAgentStreamPayload(...args),
}));
vi.mock('@/redux/slices/chat/preview-utils', () => ({
  buildDocumentPreviewPayload: (...args) => mocks.buildDocumentPreviewPayload(...args),
  normalizePreviewContent: (...args) => mocks.normalizePreviewContent(...args),
}));
vi.mock('@/components/flow-builder/utils', () => ({
  generateId: (...args) => mocks.generateId(...args),
}));
vi.mock('@/lib/backendUrl', () => ({ joinBackendUrl: (...args) => mocks.joinBackendUrl(...args) }));
vi.mock('@/utils/mergeStreamText', () => ({ default: (...args) => mocks.mergeStreamText(...args) }));
vi.mock('@/constants/agents-constants', () => ({ EMPTY_RESPONSE_FALLBACK: 'fallback' }));
vi.mock('@/redux/slices/agentChatSlice', () => ({
  addAgentStreamEvent: (...args) => mocks.addAgentStreamEvent(...args),
  setVoiceSummary: (...args) => mocks.setVoiceSummary(...args),
}));

import { sendAgentMessage } from '../agentMessageThunk';

const enc = new TextEncoder();

// Build a streaming reader yielding each provided chunk (string) then done.
function readerFromChunks(chunks) {
  const queue = chunks.map((c) => enc.encode(c));
  let i = 0;
  return {
    read: () =>
      i < queue.length
        ? Promise.resolve({ done: false, value: queue[i++] })
        : Promise.resolve({ done: true, value: undefined }),
    cancel: vi.fn(),
  };
}

function fetchResolving(reader, { ok = true, statusText = 'OK' } = {}) {
  return vi.fn().mockResolvedValue({
    ok,
    statusText,
    body: { getReader: () => reader },
  });
}

const baseState = (agentId, chatRoot = {}) => ({
  auth: { token: 'tok' },
  agentChat: { chats: { [agentId]: chatRoot } },
});

function run(arg, { dispatch = vi.fn((a) => a), state } = {}) {
  return sendAgentMessage(arg)(
    dispatch,
    () => state ?? baseState(arg.agentId),
    undefined
  );
}

describe('sendAgentMessage thunk - coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    mocks.isAbortError.mockReturnValue(false);
    mocks.resolveAgentStreamPayload.mockImplementation((parsed) => parsed?.payload ?? parsed ?? {});
    mocks.resolveAgentStreamEventType.mockImplementation(
      (parsed, payload) => payload?.event_type || parsed?.event_type || parsed?.type || ''
    );
    mocks.resolveAgentStreamContent.mockImplementation(
      (parsed, payload) => payload?.content ?? parsed?.content ?? ''
    );
    mocks.normalizePreviewContent.mockReturnValue({ documentData: null });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('throws (and rejects) when response is not ok', async () => {
    global.fetch = fetchResolving(readerFromChunks([]), { ok: false, statusText: 'Bad Gateway' });

    const action = await run({ agentId: 'a1', message: 'hi' });

    expect(action.type).toBe('chat/sendAgentMessage/rejected');
    expect(action.payload).toEqual({ agentId: 'a1', error: 'pretty error' });
    expect(mocks.extractErrorMessage).toHaveBeenCalled();
  });

  it('uses knowledge-hub endpoint and request body when agent.isKnowledgeHub', async () => {
    const fetchSpy = fetchResolving(readerFromChunks([]));
    global.fetch = fetchSpy;

    await run({
      agentId: 'khub',
      message: 'q',
      agent: { isKnowledgeHub: true, collectionId: 'col1', fileId: 'f1' },
    });

    const [url, opts] = fetchSpy.mock.calls[0];
    expect(url).toBe('BASE/api/v1/vectordb/khub/chat');
    const body = JSON.parse(opts.body);
    expect(body).toMatchObject({ message: 'q', collection_id: 'col1', file_ids: ['f1'] });
    expect(body.stream).toBeUndefined();
  });

  it('includes conversation_id in khub body when an existing conversation exists', async () => {
    const fetchSpy = fetchResolving(readerFromChunks([]));
    global.fetch = fetchSpy;

    await run(
      { agentId: 'khub2', message: 'q', agent: { isKnowledgeHub: true } },
      { state: baseState('khub2', { conversationId: 'conv-9' }) }
    );

    const [, opts] = fetchSpy.mock.calls[0];
    const body = JSON.parse(opts.body);
    expect(body.conversation_id).toBe('conv-9');
  });

  it('uses the per-conversation stream path when an existing conversation exists', async () => {
    const fetchSpy = fetchResolving(readerFromChunks([]));
    global.fetch = fetchSpy;

    await run(
      { agentId: 'a2', message: 'hi' },
      { state: baseState('a2', { conversationId: 'conv-1' }) }
    );

    const [url] = fetchSpy.mock.calls[0];
    expect(url).toBe('BASE/api/v1/agents/a2/stream/conv-1');
  });

  it('uses the base stream path with file metadata + voice mode flags', async () => {
    const fetchSpy = fetchResolving(readerFromChunks([]));
    global.fetch = fetchSpy;

    await run({
      agentId: 'a3',
      message: 'hi',
      fileMetadataIds: ['m1', 'm2'],
      voiceMode: true,
    });

    expect(mocks.buildVoiceModeRequestMessage).toHaveBeenCalledWith('hi');
    const [url, opts] = fetchSpy.mock.calls[0];
    expect(url).toBe('BASE/api/v1/agents/a3/stream');
    const body = JSON.parse(opts.body);
    expect(body).toMatchObject({
      message: 'voice:hi',
      file_metadata_ids: ['m1', 'm2'],
      stream: true,
      voice_mode: true,
    });
  });

  it('merges text chunks and returns the final response on agent_response_complete', async () => {
    const chunks = [
      `data: ${JSON.stringify({ content: 'Hello ', id: 'm-1', model: 'gpt' })}\n`,
      `data: ${JSON.stringify({ content: 'World', usage: { tokens: 5 } })}\n`,
      `data: ${JSON.stringify({ event_type: 'agent_response_complete', content: '' })}\n`,
    ];
    global.fetch = fetchResolving(readerFromChunks(chunks));

    const action = await run({ agentId: 'a4', message: 'hi' });

    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload).toMatchObject({
      agentId: 'a4',
      response: {
        id: 'm-1',
        content: 'Hello World',
        model: 'gpt',
        usage: { tokens: 5 },
      },
    });
  });

  it('strips <FINAL_RESPONSE> markers from the final content', async () => {
    const chunks = [
      `data: ${JSON.stringify({ content: 'keep <FINAL_RESPONSE>secret</FINAL_RESPONSE> tail' })}\n`,
      `data: ${JSON.stringify({ done: true, content: '' })}\n`,
    ];
    global.fetch = fetchResolving(readerFromChunks(chunks));

    const action = await run({ agentId: 'a5', message: 'hi' });

    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload.response.content).toBe('keep  tail');
  });

  it('returns a document preview payload when normalizePreviewContent yields a preview viewType', async () => {
    mocks.normalizePreviewContent.mockReturnValue({
      documentData: {
        metadata: { viewType: 'preview', title: 'doc.pdf', type: 'pdf', size: 100 },
      },
    });
    const chunks = [
      `data: ${JSON.stringify({ content: 'body' })}\n`,
      `data: ${JSON.stringify({ event_type: 'final_response', content: '' })}\n`,
    ];
    global.fetch = fetchResolving(readerFromChunks(chunks));

    const action = await run({ agentId: 'a6', message: 'hi' });

    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(mocks.buildDocumentPreviewPayload).toHaveBeenCalled();
    expect(action.payload.response.model).toBe('document-processor');
    const content = JSON.parse(action.payload.response.content);
    expect(content.preview).toBe(true);
  });

  it('dispatches voice summary and continues without ending the stream', async () => {
    const dispatch = vi.fn((a) => a);
    const chunks = [
      `data: ${JSON.stringify({ event_type: 'voice_summary', content: 'a short summary' })}\n`,
      `data: ${JSON.stringify({ event_type: 'agent_response_complete', content: 'final' })}\n`,
    ];
    global.fetch = fetchResolving(readerFromChunks(chunks));

    const action = await run({ agentId: 'a7', message: 'hi' }, { dispatch });

    expect(mocks.setVoiceSummary).toHaveBeenCalledWith({
      agentId: 'a7',
      summary: 'a short summary',
    });
    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
  });

  it('dispatches intermediate stream events (thinking/tool/vector) and continues', async () => {
    const dispatch = vi.fn((a) => a);
    const chunks = [
      `data: ${JSON.stringify({ event_type: 'thinking', content: 'x' })}\n`,
      `data: ${JSON.stringify({ event_type: 'tool_start', content: 'x' })}\n`,
      `data: ${JSON.stringify({ event_type: 'vector_search_complete', content: 'x' })}\n`,
      `data: ${JSON.stringify({ done: true, content: 'answer' })}\n`,
    ];
    global.fetch = fetchResolving(readerFromChunks(chunks));

    const action = await run(
      { agentId: 'a8', message: 'hi' },
      { dispatch, state: baseState('a8', { activeRequestId: 'req-1' }) }
    );

    expect(mocks.addAgentStreamEvent).toHaveBeenCalledTimes(3);
    expect(mocks.addAgentStreamEvent.mock.calls[0][0]).toMatchObject({
      agentId: 'a8',
      requestId: 'req-1',
      event: { eventType: 'thinking' },
    });
    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
  });

  it('captures conversation_id from the stream and skips create/stream_complete sentinels', async () => {
    const chunks = [
      `data: ${JSON.stringify({ event_type: 'create_conversation', conversation_id: 'cv-new' })}\n`,
      `data: ${JSON.stringify({ content: 'hi' })}\n`,
      `data: ${JSON.stringify({ event_type: 'stream_complete', conversation_id: 'cv-new' })}\n`,
    ];
    global.fetch = fetchResolving(readerFromChunks(chunks));

    const action = await run({ agentId: 'a9', message: 'hi' });

    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload.conversationId).toBe('cv-new');
  });

  it('captures a generated image from chunk metadata and attaches it to the response', async () => {
    const chunks = [
      `data: ${JSON.stringify({ metadata: { generated_image: { url: 'img://1' } }, content: 'pic' })}\n`,
      `data: ${JSON.stringify({ done: true, content: '' })}\n`,
    ];
    global.fetch = fetchResolving(readerFromChunks(chunks));

    const action = await run({ agentId: 'a10', message: 'hi' });

    expect(action.payload.response.metadata).toEqual({ generated_image: { url: 'img://1' } });
  });

  it('reaches the error-event branch which is swallowed by the per-line try/catch', async () => {
    // Note: the `throw` on an `error` event lives inside the per-line try/catch,
    // so it is logged via console.error and the stream still resolves with the
    // (empty) accumulated response rather than rejecting.
    const chunks = [`data: ${JSON.stringify({ event_type: 'error', error: 'kaput' })}\n`];
    global.fetch = fetchResolving(readerFromChunks(chunks));

    const action = await run({ agentId: 'a11', message: 'hi' });

    expect(console.error).toHaveBeenCalled();
    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload.response.content).toBe('fallback');
  });

  it('propagates a top-level stream error (reader.read rejects) to a rejected payload', async () => {
    const badReader = {
      read: vi.fn().mockRejectedValue(new Error('reader exploded')),
      cancel: vi.fn(),
    };
    global.fetch = fetchResolving(badReader);

    const action = await run({ agentId: 'a11b', message: 'hi' });

    expect(action.type).toBe('chat/sendAgentMessage/rejected');
    expect(action.payload).toEqual({ agentId: 'a11b', error: 'pretty error' });
  });

  it('skips comment lines, non-JSON lines, and [DONE], then returns the fallback when empty', async () => {
    const chunks = [
      ': this is a comment\n',
      'plain text not json\n',
      '[DONE]\n',
    ];
    global.fetch = fetchResolving(readerFromChunks(chunks));

    const action = await run({ agentId: 'a12', message: 'hi' });

    expect(console.warn).toHaveBeenCalled();
    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload.response.content).toBe('fallback');
    expect(action.payload.response.id).toBe('generated-id');
  });

  it('logs and recovers from a JSON parse error inside a data line', async () => {
    const chunks = [
      'data: {not valid json\n',
      `data: ${JSON.stringify({ done: true, content: 'ok' })}\n`,
    ];
    global.fetch = fetchResolving(readerFromChunks(chunks));

    const action = await run({ agentId: 'a13', message: 'hi' });

    expect(console.error).toHaveBeenCalled();
    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload.response.content).toBe('ok');
  });

  it('falls through to the post-loop preview return when stream ends with a preview document', async () => {
    mocks.normalizePreviewContent.mockReturnValue({
      documentData: { metadata: { viewType: 'preview', title: 't', type: 'md', size: 1 } },
    });
    const chunks = [`data: ${JSON.stringify({ content: 'body' })}\n`];
    global.fetch = fetchResolving(readerFromChunks(chunks));

    const action = await run({ agentId: 'a14', message: 'hi' });

    expect(action.type).toBe('chat/sendAgentMessage/fulfilled');
    expect(action.payload.response.model).toBe('document-processor');
    expect(mocks.buildDocumentPreviewPayload).toHaveBeenCalled();
  });

  it('returns a null error payload when the underlying error is an abort', async () => {
    mocks.isAbortError.mockReturnValue(true);
    global.fetch = vi.fn().mockRejectedValue(new Error('aborted'));

    const action = await run({ agentId: 'a15', message: 'hi' });

    expect(action.type).toBe('chat/sendAgentMessage/rejected');
    expect(action.payload).toEqual({ agentId: 'a15', error: null });
  });
});
