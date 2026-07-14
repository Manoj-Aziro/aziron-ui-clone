import { describe, expect, it, vi, beforeEach } from 'vitest';

const { apiClientMock, authFetchMock, getValidAccessTokenMock } = vi.hoisted(() => ({
  apiClientMock: { post: vi.fn() },
  authFetchMock: vi.fn(),
  getValidAccessTokenMock: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  default: apiClientMock,
  authFetch: authFetchMock,
  getValidAccessToken: getValidAccessTokenMock,
}));
vi.mock('@/lib/backendUrl', () => ({ joinBackendUrl: (p) => `https://api.local${p}` }));
vi.mock('@/constants', () => ({
  API_ENDPOINTS: { SEARCH: { MESSAGE: '/api/v1/search' } },
}));

import { sendMessage } from '../searchService';

// Build a fetch Response whose body streams the given SSE text in one or more chunks.
function sseResponse(chunks, { ok = true, status = 200 } = {}) {
  const encoder = new TextEncoder();
  const queue = Array.isArray(chunks) ? [...chunks] : [chunks];
  return {
    ok,
    status,
    body: {
      getReader: () => ({
        read: vi.fn(async () => {
          if (queue.length === 0) return { done: true, value: undefined };
          return { done: false, value: encoder.encode(queue.shift()) };
        }),
      }),
    },
    text: vi.fn(async () => queue.join('')),
  };
}

const sse = (obj) => `data: ${JSON.stringify(obj)}\n\n`;

describe('searchService.sendMessage', () => {
  beforeEach(() => {
    apiClientMock.post.mockReset();
    authFetchMock.mockReset();
    getValidAccessTokenMock.mockReset().mockResolvedValue('access-token');
  });

  it('uses apiClient.post (non-streaming) when stream_direct_response is false', async () => {
    apiClientMock.post.mockResolvedValue({ data: { id: 'm1', content: 'hi' } });
    const res = await sendMessage({ stream_direct_response: false, query: 'q' });
    expect(apiClientMock.post).toHaveBeenCalledWith('/api/v1/search', {
      stream_direct_response: false,
      query: 'q',
    });
    expect(res).toEqual({ id: 'm1', content: 'hi' });
  });

  it('non-streaming returns the bare response when no data envelope', async () => {
    apiClientMock.post.mockResolvedValue({ id: 'm2' });
    const res = await sendMessage({ stream_direct_response: false });
    expect(res).toEqual({ id: 'm2' });
  });

  it('throws when no auth token is available for streaming', async () => {
    getValidAccessTokenMock.mockResolvedValue(null);
    await expect(sendMessage({})).rejects.toThrow('Missing authentication token');
  });

  it('uses the supplied token instead of fetching a new one', async () => {
    authFetchMock.mockResolvedValue(sseResponse([sse({ content: 'hello', id: 'a' })]));
    await sendMessage({}, { token: 'supplied-token' });
    expect(getValidAccessTokenMock).not.toHaveBeenCalled();
    const [, init] = authFetchMock.mock.calls[0];
    expect(init.headers.Authorization).toBe('Bearer supplied-token');
  });

  it('streams content chunks and accumulates the final content', async () => {
    authFetchMock.mockResolvedValue(
      sseResponse([sse({ content: 'Hello', id: 'm', model: 'gpt' }), sse({ content: ' world' })])
    );
    const onChunk = vi.fn();
    const result = await sendMessage({}, { onChunk });

    expect(result).toMatchObject({
      id: 'm',
      content: 'Hello world',
      model: 'gpt',
      streaming: true,
    });
    expect(onChunk).toHaveBeenCalled();
    expect(onChunk.mock.calls.at(-1)[0].content).toBe('Hello world');
  });

  it('routes thinking / tool events through onChunk as stream events', async () => {
    authFetchMock.mockResolvedValue(
      sseResponse([
        sse({ event_type: 'thinking', content: 'pondering', id: 't1', metadata: { a: 1 } }),
        sse({ event_type: 'tool_execution_start', id: 't2' }),
        sse({ event_type: 'tool_execution_complete', id: 't3' }),
        sse({ content: 'done', id: 'final' }),
      ])
    );
    const onChunk = vi.fn();
    await sendMessage({}, { onChunk });

    const streamEvents = onChunk.mock.calls.map((c) => c[0]).filter((e) => e.isStreamEvent);
    expect(streamEvents).toHaveLength(3);
    expect(streamEvents[0]).toMatchObject({ eventType: 'thinking', content: 'pondering' });
  });

  it('surfaces embedded flow events separately', async () => {
    authFetchMock.mockResolvedValue(
      sseResponse([
        sse({ event_type: 'node_started', id: 'f1', metadata: {} }),
        sse({ content: 'final answer', id: 'm' }),
      ])
    );
    const onChunk = vi.fn();
    await sendMessage({}, { onChunk });
    const flowEvents = onChunk.mock.calls.map((c) => c[0]).filter((e) => e.isFlowEvent);
    expect(flowEvents).toHaveLength(1);
    expect(flowEvents[0].eventType).toBe('node_started');
  });

  it('reads a nested flow_event from metadata', async () => {
    authFetchMock.mockResolvedValue(
      sseResponse([
        sse({ event_type: 'flow_event', metadata: { flow_event: { stage: 'x' } }, id: 'f' }),
        sse({ content: 'reply', id: 'm' }),
      ])
    );
    const onChunk = vi.fn();
    await sendMessage({}, { onChunk });
    const flowEvent = onChunk.mock.calls.map((c) => c[0]).find((e) => e.isFlowEvent);
    expect(flowEvent.flowEvent).toEqual({ stage: 'x' });
  });

  it('emits voice_summary as its own chunk without polluting content', async () => {
    authFetchMock.mockResolvedValue(
      sseResponse([
        sse({ event_type: 'voice_summary', content: 'spoken text', id: 'v1' }),
        sse({ content: 'written answer', id: 'm' }),
      ])
    );
    const onChunk = vi.fn();
    const result = await sendMessage({}, { onChunk });
    const voiceChunk = onChunk.mock.calls
      .map((c) => c[0])
      .find((e) => e.eventType === 'voice_summary');
    expect(voiceChunk.delta).toBe('spoken text');
    expect(result.content).toBe('written answer');
  });

  it('captures conversationId from stream_complete metadata', async () => {
    authFetchMock.mockResolvedValue(
      sseResponse([
        sse({ content: 'answer', id: 'm' }),
        sse({
          event_type: 'stream_complete',
          id: 'final',
          metadata: { conversation_id: 'conv-9' },
        }),
      ])
    );
    const result = await sendMessage({});
    expect(result.conversation_id).toBe('conv-9');
  });

  it('handles chunk payloads nested under event.chunk', async () => {
    authFetchMock.mockResolvedValue(
      sseResponse([
        `data: ${JSON.stringify({ chunk: { content: 'nested', id: 'c1', conversation_id: 'cv' } })}\n\n`,
      ])
    );
    const result = await sendMessage({});
    expect(result.content).toBe('nested');
    expect(result.conversation_id).toBe('cv');
  });

  it('ignores comment lines, [DONE], and blank data', async () => {
    authFetchMock.mockResolvedValue(
      sseResponse([
        ': keep-alive comment\n',
        'data: \n\n',
        'data: [DONE]\n\n',
        sse({ content: 'ok', id: 'm' }),
      ])
    );
    const result = await sendMessage({});
    expect(result.content).toBe('ok');
  });

  it('ignores malformed JSON data lines', async () => {
    authFetchMock.mockResolvedValue(
      sseResponse(['data: {not valid json}\n\n', sse({ content: 'good', id: 'm' })])
    );
    const result = await sendMessage({});
    expect(result.content).toBe('good');
  });

  it('throws a parsed error message when the response is not ok', async () => {
    authFetchMock.mockResolvedValue({
      ok: false,
      status: 422,
      text: vi.fn(async () => JSON.stringify({ message: 'bad request payload' })),
    });
    await expect(sendMessage({})).rejects.toThrow('bad request payload');
  });

  it('throws a default error message when the error body is not JSON', async () => {
    authFetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      text: vi.fn(async () => 'plain text failure'),
    });
    await expect(sendMessage({})).rejects.toThrow('Search request failed with status 500');
  });

  it('falls back to plain-text parse when the body has no getReader', async () => {
    authFetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      body: null,
      text: vi.fn(async () => JSON.stringify({ content: 'json fallback' })),
    });
    const result = await sendMessage({});
    expect(result).toEqual({ content: 'json fallback' });
  });

  it('wraps a non-JSON fallback body in a content object', async () => {
    authFetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      body: {},
      text: vi.fn(async () => 'not json here'),
    });
    const result = await sendMessage({});
    expect(result).toEqual({ content: 'not json here' });
  });

  it('parses a non-SSE JSON body delivered through the stream', async () => {
    // Stream delivers raw JSON (no `data:` prefix) -> sawSseData stays false
    authFetchMock.mockResolvedValue(sseResponse(['{"content":"raw stream json"}']));
    const result = await sendMessage({});
    expect(result).toEqual({ content: 'raw stream json' });
  });

  it('processes a trailing buffered line after the stream closes', async () => {
    // Final chunk has no trailing newline, so it stays in the buffer until flush
    authFetchMock.mockResolvedValue(
      sseResponse([`data: ${JSON.stringify({ content: 'tail', id: 'm' })}`])
    );
    const result = await sendMessage({});
    expect(result.content).toBe('tail');
  });

  it('defaults the request body to include stream_direct_response', async () => {
    authFetchMock.mockResolvedValue(sseResponse([sse({ content: 'x', id: 'm' })]));
    await sendMessage();
    const [, init] = authFetchMock.mock.calls[0];
    const body = JSON.parse(init.body);
    expect(body.stream_direct_response).toBe(true);
  });
});
