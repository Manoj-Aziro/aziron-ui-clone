import { describe, expect, it } from 'vitest';

import dashboardChatReducer, {
  addMessage,
  ensureConversationExists,
  sendDashboardMessage,
  setConversationVoiceSummary,
  upsertStreamingAssistantMessage,
} from '../dashboardChatSlice';

describe('dashboardChatSlice abort handling', () => {
  it('removes the in-flight assistant message when generation is stopped', () => {
    const conversationId = 'conv-stop';
    const streamingMessageId = 'assistant-streaming';

    let state = dashboardChatReducer(undefined, ensureConversationExists({ conversationId }));
    state = dashboardChatReducer(
      state,
      addMessage({
        conversationId,
        message: {
          id: 'user-1',
          role: 'user',
          content: 'After this',
        },
      })
    );
    state = dashboardChatReducer(
      state,
      upsertStreamingAssistantMessage({
        conversationId,
        messageId: streamingMessageId,
        content: 'You are welcome',
        metadata: { streaming: true },
      })
    );
    state = dashboardChatReducer(
      state,
      setConversationVoiceSummary({
        conversationId,
        summary: 'You are welcome',
      })
    );

    state = dashboardChatReducer(state, {
      type: sendDashboardMessage.rejected.type,
      payload: {
        conversationId,
        agentMessageId: streamingMessageId,
        error: 'Aborted',
      },
      meta: {
        aborted: true,
        arg: {
          conversationId,
          message: 'After this',
          model: 'gpt-test',
          provider: 'openai',
        },
      },
      error: {
        message: 'Aborted',
      },
    });

    const conversation = state.conversations[conversationId];

    expect(conversation.status).toBe('idle');
    expect(conversation.voiceSummary).toBeNull();
    expect(conversation.messages).toHaveLength(1);
    expect(conversation.messages[0]).toMatchObject({
      id: 'user-1',
      role: 'user',
      aborted: true,
    });
  });
});
