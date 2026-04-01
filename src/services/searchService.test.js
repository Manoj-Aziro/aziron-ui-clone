import { beforeEach, describe, expect, it, vi } from 'vitest';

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
    global.fetch = vi.fn();
  });

  it('routes voice_summary chunks separately and keeps them out of the final assistant content', async () => {
    const onChunk = vi.fn();

    global.fetch.mockResolvedValue(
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
