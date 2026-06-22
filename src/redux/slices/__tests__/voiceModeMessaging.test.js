import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import chatReducer from '../agentChatSlice';
import { sendAgentMessage } from '../../thunks/agentMessageThunk';
import dashboardChatReducer, { sendDashboardMessage } from '../dashboardChatSlice';
import { sendMessage as sendSearchMessage } from '@/services/searchService';

vi.mock('@/services/searchService', () => ({
  sendMessage: vi.fn(),
}));

const encoder = new globalThis.TextEncoder();

const createStreamResponse = (lines) => ({
  ok: true,
  statusText: 'OK',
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

describe('voice mode messaging', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
  });

  it('wraps agent voice requests while keeping the visible user message raw', async () => {
    global.fetch.mockResolvedValue(
      createStreamResponse([
        'data: {"content":"Hello there","id":"assistant-1","model":"gpt-test"}\n',
      ])
    );

    const store = configureStore({
      reducer: {
        agentChat: chatReducer,
        auth: () => ({ token: 'test-token' }),
      },
    });

    await store.dispatch(
      sendAgentMessage({
        agentId: 'agent-1',
        message: 'Please help with payroll',
        agent: { id: 'agent-1' },
        voiceMode: true,
      })
    );

    const [, requestOptions] = global.fetch.mock.calls[0];
    const requestBody = JSON.parse(requestOptions.body);

    expect(requestBody.message).toContain('[VOICE_MODE_POLICY]');
    expect(requestBody.message).toContain('Please help with payroll');

    const messages = store.getState().agentChat.chats['agent-1'].messages;
    expect(messages[0].sender).toBe('user');
    expect(messages[0].data).toBe('Please help with payroll');
  });

  it('wraps dashboard voice requests while keeping the visible user message raw', async () => {
    sendSearchMessage.mockResolvedValue({
      id: 'assistant-2',
      content: 'Sure, let us continue in Indian English.',
      model: 'gpt-test',
      conversation_id: 'conv-1',
    });

    const store = configureStore({
      reducer: {
        dashboardChat: dashboardChatReducer,
        auth: () => ({ token: 'test-token', user: { id: 'user-1' } }),
      },
    });

    await store.dispatch(
      sendDashboardMessage({
        conversationId: 'conv-1',
        message: 'Need project status update',
        model: 'gpt-test',
        provider: 'openai',
        voiceMode: true,
      })
    );

    const [payload] = sendSearchMessage.mock.calls[0];
    expect(payload.message).toContain('[VOICE_MODE_POLICY]');
    expect(payload.message).toContain('Need project status update');

    const conversation = store.getState().dashboardChat.conversations['conv-1'];
    expect(conversation.messages[0].role).toBe('user');
    expect(conversation.messages[0].content).toBe('Need project status update');
  });

  it('uses streamed voice_summary events for agent talk-back without mixing them into the final reply', async () => {
    global.fetch.mockResolvedValue(
      createStreamResponse([
        'data: {"content":"We have a total of 40 customers in our system.","type":"voice_summary","id":"voice-1"}\n',
        'data: {"content":"We have a total of **40 customers** in our system.","type":"final_response","id":"assistant-3","model":"gpt-test","conversation_id":"conv-voice","done":true}\n',
        'data: {"content":"Stream completed successfully","type":"stream_complete","metadata":{"conversation_id":"conv-voice"}}\n',
      ])
    );

    const store = configureStore({
      reducer: {
        agentChat: chatReducer,
        auth: () => ({ token: 'test-token' }),
      },
    });

    await store.dispatch(
      sendAgentMessage({
        agentId: 'agent-voice',
        message: 'How many customers do we have?',
        agent: { id: 'agent-voice' },
        voiceMode: true,
      })
    );

    const chatState = store.getState().agentChat.chats['agent-voice'];
    const assistantMessage = chatState.messages.find((message) => message.sender === 'agent');

    expect(chatState.voiceSummary).toBe('We have a total of 40 customers in our system.');
    expect(assistantMessage.data).toBe('We have a total of **40 customers** in our system.');
    expect(chatState.conversationId).toBe('conv-voice');
  });

  it('stores dashboard voice summaries from streamed search events separately from the final message', async () => {
    sendSearchMessage.mockImplementation(async (_payload, options) => {
      options?.onChunk?.({
        eventType: 'voice_summary',
        raw: {
          event_type: 'voice_summary',
          content: 'We have a total of 40 customers in our system.',
        },
      });
      options?.onChunk?.({
        eventType: 'final_response',
        raw: {
          event_type: 'final_response',
          content: 'We have a total of **40 customers** in our system.',
        },
        content: 'We have a total of **40 customers** in our system.',
      });

      return {
        id: 'assistant-4',
        content: 'We have a total of **40 customers** in our system.',
        model: 'gpt-test',
        conversation_id: 'conv-search',
      };
    });

    const store = configureStore({
      reducer: {
        dashboardChat: dashboardChatReducer,
        auth: () => ({ token: 'test-token', user: { id: 'user-1' } }),
      },
    });

    await store.dispatch(
      sendDashboardMessage({
        conversationId: 'conv-search',
        message: 'How many customers do we have?',
        model: 'gpt-test',
        provider: 'openai',
        voiceMode: true,
      })
    );

    const conversation = store.getState().dashboardChat.conversations['conv-search'];
    const assistantMessage = conversation.messages.find((message) => message.role === 'assistant');

    expect(conversation.voiceSummary).toBe('We have a total of 40 customers in our system.');
    expect(assistantMessage.content).toBe('We have a total of **40 customers** in our system.');
  });
});
