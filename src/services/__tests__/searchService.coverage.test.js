import { beforeEach, describe, expect, it, vi } from 'vitest';

const { post, authFetch, getValidAccessToken } = vi.hoisted(() => ({
  post: vi.fn(),
  authFetch: vi.fn(),
  getValidAccessToken: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  default: { post: (...a) => post(...a) },
  authFetch: (...a) => authFetch(...a),
  getValidAccessToken: (...a) => getValidAccessToken(...a),
}));

import { sendMessage } from '../searchService';
import searchService from '../searchService';

// joinBackendUrl resolves against the browser origin in jsdom, so derive the
// expected absolute URL from window.location rather than hardcoding a host.
const SEARCH_URL = new URL('/api/v1/search', `${window.location.origin}/`).toString();

// Builds a fake fetch Response whose body.getReader() streams the provided
// string chunks. Each chunk is encoded with TextEncoder, mirroring a real SSE
// byte stream so the service's decoder/buffer logic is exercised.
const makeStreamResponse = (chunks, { ok = true, status = 200 } = {}) => {
  const encoder = new TextEncoder();
  const queue = chunks.map((c) => encoder.encode(c));
  let index = 0;

  return {
    ok,
    status,
    body: {
      getReader: () => ({
        read: () =>
          index < queue.length
            ? Promise.resolve({ done: false, value: queue[index++] })
            : Promise.resolve({ done: true, value: undefined }),
      }),
    },
    text: () => Promise.resolve(''),
  };
};

const sse = (obj) => `data: ${JSON.stringify(obj)}\n\n`;

beforeEach(() => {
  post.mockReset();
  authFetch.mockReset();
  getValidAccessToken.mockReset();
});

describe('searchService default export', () => {
  it('exposes sendMessage', () => {
    expect(typeof searchService.sendMessage).toBe('function');
    expect(searchService.sendMessage).toBe(sendMessage);
  });
});

describe('sendMessage non-streaming path', () => {
  it('posts via apiClient when stream_direct_response is false and returns data', async () => {
    post.mockResolvedValue({ data: { answer: 'hello' } });

    const result = await sendMessage({ query: 'hi', stream_direct_response: false });

    expect(post).toHaveBeenCalledTimes(1);
    const [url, body] = post.mock.calls[0];
    expect(url).toBe('/api/v1/search');
    expect(body).toEqual({ query: 'hi', stream_direct_response: false });
    expect(result).toEqual({ answer: 'hello' });
    expect(authFetch).not.toHaveBeenCalled();
  });

  it('falls back to the raw response when data is absent', async () => {
    const raw = { answer: 'no-data-field' };
    post.mockResolvedValue(raw);

    const result = await sendMessage({ query: 'q', stream_direct_response: false });

    expect(result).toBe(raw);
  });
});

describe('sendMessage streaming auth handling', () => {
  it('uses provided token without calling getValidAccessToken', async () => {
    authFetch.mockResolvedValue(makeStreamResponse([sse({ content: 'hi', id: 'm1' }), 'data: [DONE]\n\n']));

    await sendMessage({ query: 'q' }, { token: 'provided-token' });

    expect(getValidAccessToken).not.toHaveBeenCalled();
    const [url, opts] = authFetch.mock.calls[0];
    expect(url).toBe(SEARCH_URL);
    expect(opts.method).toBe('POST');
    expect(opts.headers.Authorization).toBe('Bearer provided-token');
    expect(opts.headers['Content-Type']).toBe('application/json');
    // DEFAULT_SEARCH_PAYLOAD merged in
    expect(JSON.parse(opts.body)).toEqual({ stream_direct_response: true, query: 'q' });
  });

  it('fetches a token via getValidAccessToken when none provided', async () => {
    getValidAccessToken.mockResolvedValue('fetched-token');
    authFetch.mockResolvedValue(makeStreamResponse(['data: [DONE]\n\n']));

    await sendMessage({ query: 'q' });

    expect(getValidAccessToken).toHaveBeenCalledTimes(1);
    expect(authFetch.mock.calls[0][1].headers.Authorization).toBe('Bearer fetched-token');
  });

  it('throws when no token is available', async () => {
    getValidAccessToken.mockResolvedValue(null);

    await expect(sendMessage({ query: 'q' })).rejects.toThrow('Missing authentication token');
    expect(authFetch).not.toHaveBeenCalled();
  });

  it('passes the abort signal through to authFetch', async () => {
    const controller = new AbortController();
    authFetch.mockResolvedValue(makeStreamResponse(['data: [DONE]\n\n']));

    await sendMessage({ query: 'q' }, { token: 't', signal: controller.signal });

    expect(authFetch.mock.calls[0][1].signal).toBe(controller.signal);
  });
});

describe('sendMessage streaming error responses', () => {
  it('throws message from JSON error body (message field)', async () => {
    authFetch.mockResolvedValue({
      ok: false,
      status: 400,
      text: () => Promise.resolve(JSON.stringify({ message: 'bad query' })),
    });

    await expect(sendMessage({ query: 'q' }, { token: 't' })).rejects.toThrow('bad query');
  });

  it('throws error field when message is absent', async () => {
    authFetch.mockResolvedValue({
      ok: false,
      status: 500,
      text: () => Promise.resolve(JSON.stringify({ error: 'server boom' })),
    });

    await expect(sendMessage({ query: 'q' }, { token: 't' })).rejects.toThrow('server boom');
  });

  it('throws generic status message for non-JSON body', async () => {
    authFetch.mockResolvedValue({
      ok: false,
      status: 503,
      text: () => Promise.resolve('not json at all'),
    });

    await expect(sendMessage({ query: 'q' }, { token: 't' })).rejects.toThrow(
      'Search request failed with status 503. Please try again.'
    );
  });
});

describe('sendMessage streaming with no readable body', () => {
  it('parses JSON text fallback when body is missing', async () => {
    authFetch.mockResolvedValue({
      ok: true,
      status: 200,
      body: null,
      text: () => Promise.resolve(JSON.stringify({ content: 'plain json' })),
    });

    const result = await sendMessage({ query: 'q' }, { token: 't' });
    expect(result).toEqual({ content: 'plain json' });
  });

  it('wraps non-JSON text fallback in a content object', async () => {
    authFetch.mockResolvedValue({
      ok: true,
      status: 200,
      body: { getReader: undefined },
      text: () => Promise.resolve('raw text response'),
    });

    const result = await sendMessage({ query: 'q' }, { token: 't' });
    expect(result).toEqual({ content: 'raw text response' });
  });
});

describe('sendMessage streaming reader: content accumulation', () => {
  it('accumulates delta content and emits chunks; returns final aggregate', async () => {
    const onChunk = vi.fn();
    authFetch.mockResolvedValue(
      makeStreamResponse([
        ': this is a comment line\n\n',
        sse({ content: 'Hello', id: 'msg-1', model: 'gpt', conversation_id: 'conv-1' }),
        sse({ content: ' world', usage: { tokens: 5 }, metadata: { foo: 'bar' } }),
        'data: [DONE]\n\n',
      ])
    );

    const result = await sendMessage({ query: 'q' }, { token: 't', onChunk });

    expect(result).toEqual({
      id: 'msg-1',
      content: 'Hello world',
      model: 'gpt',
      usage: { tokens: 5 },
      metadata: { foo: 'bar' },
      conversation_id: 'conv-1',
      streaming: true,
    });
    // Two content chunks emitted (comment + DONE produce nothing)
    expect(onChunk).toHaveBeenCalledTimes(2);
    expect(onChunk.mock.calls[1][0].content).toBe('Hello world');
    expect(onChunk.mock.calls[1][0].delta).toBe(' world');
  });

  it('uses nested chunk payload fields and event content fallback', async () => {
    const onChunk = vi.fn();
    authFetch.mockResolvedValue(
      makeStreamResponse([
        // chunk payload object carries content/model/etc.
        sse({ chunk: { content: 'A', id: 'c1', model: 'm1', conversation_id: 'cv', usage: { t: 1 }, metadata: { k: 1 } } }),
        // event-level content (no chunk.content) -> resolveDeltaContent event branch
        sse({ content: 'B' }),
      ])
    );

    const result = await sendMessage({ query: 'q' }, { token: 't', onChunk });

    expect(result.content).toBe('AB');
    expect(result.id).toBe('c1');
    expect(result.model).toBe('m1');
    expect(result.conversation_id).toBe('cv');
    expect(result.usage).toEqual({ t: 1 });
    expect(result.metadata).toEqual({ k: 1 });
  });

  it('handles works when onChunk is not provided', async () => {
    authFetch.mockResolvedValue(makeStreamResponse([sse({ content: 'solo', id: 'x' })]));

    const result = await sendMessage({ query: 'q' }, { token: 't' });
    expect(result.content).toBe('solo');
    expect(result.id).toBe('x');
  });
});

describe('sendMessage streaming reader: special event types', () => {
  it('routes thinking / tool events as stream events without accumulating content', async () => {
    const onChunk = vi.fn();
    authFetch.mockResolvedValue(
      makeStreamResponse([
        sse({ event_type: 'thinking', id: 't1', content: 'pondering', metadata: { a: 1 }, timestamp: 10 }),
        sse({ type: 'tool_execution_start', id: 't2', content: 'calling tool' }),
        sse({ event_type: 'tool_execution_complete', id: 't3' }),
        sse({ content: 'final answer', id: 'fa' }),
      ])
    );

    const result = await sendMessage({ query: 'q' }, { token: 't', onChunk });

    const thinking = onChunk.mock.calls[0][0];
    expect(thinking.isStreamEvent).toBe(true);
    expect(thinking.eventType).toBe('thinking');
    expect(thinking.id).toBe('t1');
    expect(thinking.content).toBe('pondering');
    expect(thinking.metadata).toEqual({ a: 1 });
    expect(thinking.timestamp).toBe(10);

    const toolStart = onChunk.mock.calls[1][0];
    expect(toolStart.isStreamEvent).toBe(true);
    expect(toolStart.eventType).toBe('tool_execution_start');
    // default content/metadata branches
    expect(onChunk.mock.calls[2][0].content).toBe('');
    expect(onChunk.mock.calls[2][0].metadata).toEqual({});

    // thinking/tool content must NOT pollute final content
    expect(result.content).toBe('final answer');
  });

  it('surfaces nested flow events via metadata.flow_event', async () => {
    const onChunk = vi.fn();
    authFetch.mockResolvedValue(
      makeStreamResponse([
        sse({
          event_type: 'something',
          id: 'f1',
          timestamp: 99,
          metadata: { flow_event: { step: 'node-a', status: 'running' } },
        }),
      ])
    );

    const result = await sendMessage({ query: 'q' }, { token: 't', onChunk });

    const flow = onChunk.mock.calls[0][0];
    expect(flow.isFlowEvent).toBe(true);
    expect(flow.eventType).toBe('something');
    expect(flow.id).toBe('f1');
    expect(flow.timestamp).toBe(99);
    expect(flow.flowEvent).toEqual({ step: 'node-a', status: 'running' });
    // no content accumulated
    expect(result.content).toBe('');
  });

  it('surfaces flow events by recognized event type', async () => {
    const onChunk = vi.fn();
    authFetch.mockResolvedValue(
      makeStreamResponse([sse({ event_type: 'node_completed', id: 'nc1' })])
    );

    await sendMessage({ query: 'q' }, { token: 't', onChunk });

    const flow = onChunk.mock.calls[0][0];
    expect(flow.isFlowEvent).toBe(true);
    expect(flow.eventType).toBe('node_completed');
    expect(flow.flowEvent.id).toBe('nc1');
    expect(flow.metadata).toEqual({});
  });

  it('emits voice_summary chunks separately and does not accumulate content', async () => {
    const onChunk = vi.fn();
    authFetch.mockResolvedValue(
      makeStreamResponse([
        sse({ content: 'spoken', id: 'first' }),
        sse({
          event_type: 'voice_summary',
          chunk: {
            content: 'say this aloud',
            id: 'vs1',
            model: 'tts',
            conversation_id: 'cvx',
            usage: { t: 2 },
            metadata: { v: 1 },
          },
        }),
      ])
    );

    const result = await sendMessage({ query: 'q' }, { token: 't', onChunk });

    const voice = onChunk.mock.calls[1][0];
    expect(voice.eventType).toBe('voice_summary');
    expect(voice.id).toBe('vs1');
    expect(voice.delta).toBe('say this aloud');
    expect(voice.content).toBe('say this aloud');
    expect(voice.model).toBe('tts');
    expect(voice.conversationId).toBe('cvx');
    expect(voice.usage).toEqual({ t: 2 });
    expect(voice.metadata).toEqual({ v: 1 });
    // final content only from the normal chunk
    expect(result.content).toBe('spoken');
  });

  it('captures conversation id from stream_complete without emitting a chunk', async () => {
    const onChunk = vi.fn();
    authFetch.mockResolvedValue(
      makeStreamResponse([
        sse({ content: 'answer', id: 'a1' }),
        sse({ event_type: 'stream_complete', id: 'sc1', metadata: { conversation_id: 'final-conv' } }),
      ])
    );

    const result = await sendMessage({ query: 'q' }, { token: 't', onChunk });

    // only the content chunk emitted (stream_complete emits nothing)
    expect(onChunk).toHaveBeenCalledTimes(1);
    expect(result.id).toBe('sc1');
    expect(result.conversation_id).toBe('final-conv');
    expect(result.content).toBe('answer');
  });

  it('reads stream_complete conversation_id from top-level field too', async () => {
    authFetch.mockResolvedValue(
      makeStreamResponse([sse({ event_type: 'stream_complete', conversation_id: 'top-conv' })])
    );

    const result = await sendMessage({ query: 'q' }, { token: 't' });
    expect(result.conversation_id).toBe('top-conv');
  });
});

describe('sendMessage streaming reader: malformed and edge lines', () => {
  it('ignores blank lines, non-data lines and invalid JSON', async () => {
    const onChunk = vi.fn();
    authFetch.mockResolvedValue(
      makeStreamResponse([
        '\n',
        'event: ping\n',
        'data: {not valid json}\n\n',
        'data: \n\n',
        sse({ content: 'kept', id: 'k1' }),
      ])
    );

    const result = await sendMessage({ query: 'q' }, { token: 't', onChunk });

    expect(onChunk).toHaveBeenCalledTimes(1);
    expect(result.content).toBe('kept');
  });

  it('flushes a trailing buffered line that lacks a newline', async () => {
    // last chunk has no trailing newline -> stays in buffer and is flushed at end
    authFetch.mockResolvedValue(
      makeStreamResponse([`data: ${JSON.stringify({ content: 'tail', id: 'last' })}`])
    );

    const result = await sendMessage({ query: 'q' }, { token: 't' });
    expect(result.content).toBe('tail');
    expect(result.id).toBe('last');
  });

  it('returns parsed JSON body when no SSE data was seen', async () => {
    authFetch.mockResolvedValue(
      makeStreamResponse([JSON.stringify({ answer: 'whole-body-json' })])
    );

    const result = await sendMessage({ query: 'q' }, { token: 't' });
    expect(result).toEqual({ answer: 'whole-body-json' });
  });

  it('wraps non-JSON raw body in content when no SSE data was seen', async () => {
    authFetch.mockResolvedValue(makeStreamResponse(['plain non-json body']));

    const result = await sendMessage({ query: 'q' }, { token: 't' });
    expect(result).toEqual({ content: 'plain non-json body' });
  });

  it('flushes remaining bytes from the streaming decoder at end of stream', async () => {
    // Split a multi-byte UTF-8 char across two reads so TextDecoder buffers it
    // and only emits the completed char on the final decode() flush.
    const full = `data: ${JSON.stringify({ content: 'édone', id: 'flush' })}\n\n`;
    const bytes = new TextEncoder().encode(full);
    const split = 6; // splits inside the multi-byte é sequence
    const first = bytes.slice(0, split);
    const second = bytes.slice(split);
    let index = 0;
    const reads = [
      { done: false, value: first },
      { done: false, value: second },
    ];
    authFetch.mockResolvedValue({
      ok: true,
      status: 200,
      body: {
        getReader: () => ({
          read: () =>
            index < reads.length
              ? Promise.resolve(reads[index++])
              : Promise.resolve({ done: true, value: undefined }),
        }),
      },
      text: () => Promise.resolve(''),
    });

    const result = await sendMessage({ query: 'q' }, { token: 't' });
    expect(result.id).toBe('flush');
    expect(result.content).toBe('édone');
  });

  it('uses event-level content when chunk payload content is non-string, else empty', async () => {
    const onChunk = vi.fn();
    authFetch.mockResolvedValue(
      makeStreamResponse([
        // chunk.content is a number (non-string) -> falls through to event.content
        sse({ chunk: { content: 123, id: 'n1' }, content: 'from-event', id: 'n1' }),
        // neither chunk.content nor event.content is a string -> resolves to ''
        sse({ chunk: { id: 'n2' }, id: 'n2' }),
      ])
    );

    const result = await sendMessage({ query: 'q' }, { token: 't', onChunk });
    // first chunk contributes event content; second adds nothing
    expect(result.content).toBe('from-event');
  });

  it('handles a null/undefined payload by applying defaults', async () => {
    authFetch.mockResolvedValue(makeStreamResponse(['data: [DONE]\n\n']));

    await sendMessage(undefined, { token: 't' });
    expect(JSON.parse(authFetch.mock.calls[0][1].body)).toEqual({ stream_direct_response: true });
  });
});
