import { createAsyncThunk } from '@reduxjs/toolkit';

import { extractErrorMessage, isAbortError } from '@/utils/chat-error-utils';
import { joinBackendUrl } from '@/lib/backendUrl';
import { consumeAgentStream } from './agentStreamReader';

/**
 * Resume an agent run that paused on an ask_human question. Posts the human's
 * structured answers to the resume endpoint and streams the continuation,
 * reusing the same SSE reader as sendAgentMessage.
 *
 * @param {{ agentId: string, conversationId?: string, pauseId?: string,
 *   answers: Array<{ question?: string, selected?: string[], other_text?: string }> }} arg
 */
export const resumeAgentHumanInput = createAsyncThunk(
  'chat/resumeAgentHumanInput',
  async (
    { agentId, conversationId, pauseId, answers },
    { rejectWithValue, dispatch, getState, signal }
  ) => {
    try {
      const state = getState();
      const token = state.auth.token;
      const chatRoot = state.agentChat?.chats?.[agentId];
      const activeConversationId = conversationId ?? chatRoot?.conversationId ?? null;
      const activeRequestId = chatRoot?.activeRequestId ?? null;

      if (!activeConversationId) {
        throw new Error('No conversation to resume');
      }

      const endpoint = joinBackendUrl(
        `/api/v1/agents/${agentId}/resume/${activeConversationId}/stream`
      );

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pause_id: pauseId, answers }),
        signal,
      });

      if (!response.ok) {
        throw new Error(`Resume failed: ${response.statusText}`);
      }

      return await consumeAgentStream({
        response,
        dispatch,
        agentId,
        activeRequestId,
        existingConversationId: activeConversationId,
      });
    } catch (error) {
      if (isAbortError(error)) {
        return rejectWithValue({ agentId, error: null });
      }
      const messageText = extractErrorMessage(
        error,
        'Unable to submit your answer. Please try again.'
      );
      return rejectWithValue({ agentId, error: messageText });
    }
  }
);
