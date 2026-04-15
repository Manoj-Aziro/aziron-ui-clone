import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiClientPostMock, authFetchMock, getValidAccessTokenMock } = vi.hoisted(() => ({
  apiClientPostMock: vi.fn(),
  authFetchMock: vi.fn(),
  getValidAccessTokenMock: vi.fn(),
}));

vi.mock('@/lib/apiClient', () => ({
  __esModule: true,
  default: {
    post: apiClientPostMock,
  },
  authFetch: authFetchMock,
  getValidAccessToken: getValidAccessTokenMock,
}));

import { sendMessage } from './searchService';

const encoder = new globalThis.TextEncoder();

const createStreamResponse = (lines) => ({
  ok: true,
  body: {
    getReader() {
      let index = 0;
      return {
        read: vi.fn().mockImplementation(async () => {
          if (index >= lines.length) {
            return { done: true, value: undefined };
          }

          const nextLine = lines[index];
          index += 1;
          return { done: false, value: encoder.encode(nextLine) };
        }),
      };
    },
  },
});

describe('searchService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses the caller token for streaming requests without triggering token resolution side effects', async () => {
    const onChunk = vi.fn();

    getValidAccessTokenMock.mockRejectedValue(new Error('session expired'));
    authFetchMock.mockResolvedValue(
      createStreamResponse([
        'data: {"content":"Thinking...","event_type":"thinking","id":"thinking-1"}\n',
        'data: {"content":"We have a total of 40 customers in our system.","event_type":"voice_summary","id":"voice-1"}\n',
        'data: {"content":"We have a total of **40 customers** in our system.","event_type":"final_response","id":"final-1","done":true}\n',
        'data: {"content":"Stream completed successfully","event_type":"stream_complete","metadata":{"conversation_id":"conv-search"}}\n',
      ])
    );

    const result = await sendMessage(
      {
        id: 'req-1',
        conversationId: 'conv-search',
        message: 'How many customers do we have?',
      },
      {
        token: 'test-token',
        onChunk,
      }
    );

    const voiceSummaryChunk = onChunk.mock.calls.find(
      ([chunk]) => chunk.eventType === 'voice_summary'
    )?.[0];

    expect(getValidAccessTokenMock).not.toHaveBeenCalled();
    expect(authFetchMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer test-token',
        }),
      })
    );
    expect(voiceSummaryChunk).toMatchObject({
      eventType: 'voice_summary',
      content: 'We have a total of 40 customers in our system.',
    });
    expect(result).toMatchObject({
      content: 'We have a total of **40 customers** in our system.',
      conversation_id: 'conv-search',
    });
  });
});
