import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import chatReducer, { sendAgentMessage } from '../chatSlice';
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
        chat: chatReducer,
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

    const messages = store.getState().chat.agentChats['agent-1'].messages;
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
});
