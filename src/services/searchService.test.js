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

  it('emits embedded flow events without accumulating them as assistant text', async () => {
    const onChunk = vi.fn();

    authFetchMock.mockResolvedValue(
      createStreamResponse([
        'data: {"event_type":"flow_execution_started","id":"flow-start-top","metadata":{"flow_event":{"event":{"event_type":"flow_execution_started","flow_name":"RCA Flow","type":"flow_execution_started"},"event_id":"flow-start","execution_id":"exec-1","flow_id":"flow-1","status":{"current_node":"start","flow_status":"running"},"timestamp":"2026-06-05T12:00:00Z","type":"event"}}}\n',
        'data: {"event_type":"flow_event","id":"node-start-top","metadata":{"flow_event":{"event":{"event_type":"node_started","node_id":"analyze","node_name":"Analyze","node_type":"agent_call","type":"node_started"},"event_id":"node-start","execution_id":"exec-1","flow_id":"flow-1","status":{"current_node":"analyze","flow_status":"running","progress":{"percentage":10}},"timestamp":"2026-06-05T12:00:01Z","type":"event"}}}\n',
        'data: {"content":"The flow is running.","event_type":"final_response","id":"final-1","done":true}\n',
        'data: {"content":"Stream completed successfully","event_type":"stream_complete","metadata":{"conversation_id":"conv-flow"}}\n',
      ])
    );

    const result = await sendMessage(
      {
        id: 'req-flow',
        conversationId: 'conv-flow',
        message: 'Run the flow',
      },
      {
        token: 'test-token',
        onChunk,
      }
    );

    const flowChunks = onChunk.mock.calls
      .map(([chunk]) => chunk)
      .filter((chunk) => chunk.isFlowEvent);

    expect(flowChunks).toHaveLength(2);
    expect(flowChunks[0]).toMatchObject({
      eventType: 'flow_execution_started',
      flowEvent: {
        event_id: 'flow-start',
        execution_id: 'exec-1',
      },
    });
    expect(flowChunks[1]).toMatchObject({
      eventType: 'flow_event',
      flowEvent: {
        event_id: 'node-start',
        execution_id: 'exec-1',
      },
    });
    expect(result).toMatchObject({
      content: 'The flow is running.',
      conversation_id: 'conv-flow',
    });
  });

  it('keeps flow failure events separate while preserving tool and final response behavior', async () => {
    const onChunk = vi.fn();

    authFetchMock.mockResolvedValue(
      createStreamResponse([
        'data: {"content":"{\\"action\\":\\"call_flow\\"}","event_type":"thinking","id":"thinking-1"}\n',
        'data: {"event_type":"flow_event","id":"node-failed-top","metadata":{"flow_event":{"event":{"event_type":"node_failed","node_id":"upload","node_name":"Upload Files","node_type":"code_block","priority":"high","node_error":"SyntaxError","type":"node_failed"},"event_id":"node-failed","execution_id":"exec-2","flow_id":"flow-1","status":{"current_node":"upload","flow_status":"running","progress":{"percentage":81.25}},"timestamp":"2026-06-05T12:00:02Z","type":"event"}}}\n',
        'data: {"event_type":"flow_event","id":"flow-failed-top","metadata":{"flow_event":{"event":{"event_type":"flow_failed","priority":"critical","type":"flow_failed"},"event_id":"flow-failed","execution_id":"exec-2","flow_id":"flow-1","status":{"flow_status":"failed","progress":{"percentage":81.25}},"timestamp":"2026-06-05T12:00:03Z","type":"event"}}}\n',
        'data: {"event_type":"tool_execution_complete","id":"tool-1","metadata":{"tool_name":"flow-1"},"content":"Flow execution finished."}\n',
        'data: {"content":"The RCA flow failed at upload.","event_type":"final_response","id":"final-2","done":true}\n',
      ])
    );

    const result = await sendMessage(
      {
        id: 'req-flow-fail',
        conversationId: 'conv-flow-fail',
        message: 'Run RCA',
      },
      {
        token: 'test-token',
        onChunk,
      }
    );

    expect(onChunk.mock.calls.some(([chunk]) => chunk.isStreamEvent)).toBe(true);
    expect(onChunk.mock.calls.filter(([chunk]) => chunk.isFlowEvent)).toHaveLength(2);
    expect(result.content).toBe('The RCA flow failed at upload.');
  });
});
