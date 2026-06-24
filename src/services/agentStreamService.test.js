import { beforeEach, describe, expect, it, vi } from 'vitest';

const { authFetchMock, getValidAccessTokenMock } = vi.hoisted(() => ({
  authFetchMock: vi.fn(),
  getValidAccessTokenMock: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  __esModule: true,
  default: {},
  authFetch: authFetchMock,
  getValidAccessToken: getValidAccessTokenMock,
}));

import agentStreamService, { sendAgentStreamMessage } from './agentStreamService';

const encoder = new TextEncoder();

const createStreamResponse = (chunks) => ({
  ok: true,
  body: {
    getReader() {
      let index = 0;
      return {
        read: vi.fn().mockImplementation(async () => {
          if (index >= chunks.length) {
            return { done: true, value: undefined };
          }

          const value = encoder.encode(chunks[index]);
          index += 1;
          return { done: false, value };
        }),
      };
    },
  },
});

const sse = (event) => `data: ${JSON.stringify(event)}\n\n`;

describe('agentStreamService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exposes sendAgentStreamMessage from the default export', () => {
    expect(agentStreamService.sendAgentStreamMessage).toBe(sendAgentStreamMessage);
  });

  it('streams an attached dashboard message through the agent endpoint', async () => {
    const onChunk = vi.fn();
    authFetchMock.mockResolvedValue(
      createStreamResponse([
        sse({ event_type: 'create_conversation', conversation_id: 'agent-conv-1' }),
        sse({ event_type: 'thinking', content: 'planning', id: 'think-1' }),
        JSON.stringify({
          event_type: 'final_response',
          content: 'Agent answer',
          id: 'msg-1',
          model: 'agent-model',
          usage: { total_tokens: 3 },
        }),
        '\n',
        sse({ event_type: 'stream_complete', metadata: { conversation_id: 'agent-conv-1' } }),
      ])
    );

    const result = await sendAgentStreamMessage(
      {
        agentId: 'agent 1',
        message: 'Hello',
        webSearchEnabled: true,
        databaseIds: ['db-1'],
        vectordbCollections: ['collection-1'],
      },
      { token: 'provided-token', onChunk }
    );

    expect(getValidAccessTokenMock).not.toHaveBeenCalled();
    const [url, request] = authFetchMock.mock.calls[0];
    expect(new URL(url).pathname).toBe('/api/v1/agents/agent%201/stream');
    expect(request.headers.Authorization).toBe('Bearer provided-token');
    expect(JSON.parse(request.body)).toEqual({
      message: 'Hello',
      stream: true,
      web_search_enabled: true,
      database_ids: ['db-1'],
      vectordb_collections: ['collection-1'],
    });
    expect(onChunk.mock.calls[0][0]).toMatchObject({
      isStreamEvent: true,
      eventType: 'thinking',
      content: 'planning',
    });
    expect(onChunk.mock.calls[1][0]).toMatchObject({
      content: 'Agent answer',
      conversationId: 'agent-conv-1',
      model: 'agent-model',
    });
    expect(result).toMatchObject({
      id: 'msg-1',
      content: 'Agent answer',
      model: 'agent-model',
      usage: { total_tokens: 3 },
      conversation_id: 'agent-conv-1',
      streaming: true,
    });
  });

  it('uses an existing agent conversation id when provided', async () => {
    authFetchMock.mockResolvedValue(createStreamResponse([sse({ content: 'done' })]));

    await sendAgentStreamMessage(
      {
        agentId: 'agent-1',
        conversationId: 'conv-1',
        message: 'Continue',
      },
      { token: 'provided-token' }
    );

    const [url] = authFetchMock.mock.calls[0];
    expect(new URL(url).pathname).toBe('/api/v1/agents/agent-1/stream/conv-1');
  });
});
