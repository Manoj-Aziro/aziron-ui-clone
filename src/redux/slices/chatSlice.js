import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import {
  createInitialAgentChatState,
  createMessageId,
  ensureAgentState,
  initialState,
} from './chat/shared';

export const sendAgentMessage = createAsyncThunk(
  'chat/sendAgentMessage',
  async (args, { rejectWithValue, dispatch, getState, signal }) => {
    try {
      const { executeSendAgentMessage } = await import('./chat/sendAgentMessageExecutor');

      return await executeSendAgentMessage(
        args,
        { getState, signal },
        {
          notifyFlowNotification: (payload) => dispatch(addFlowNotification(payload)),
          notifyAgentStreamEvent: (payload) => dispatch(addAgentStreamEvent(payload)),
        }
      );
    } catch (error) {
      const messageText =
        error?.response?.data?.message ??
        error?.message ??
        'Unable to send message. Please try again.';
      return rejectWithValue({ agentId: args?.agentId, error: messageText });
    }
  }
);

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    addUserMessage(state, action) {
      const { agentId, message, fileAttachments } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: createMessageId(),
        sender: 'user',
        data: message,
        model: null,
        error: false,
        fileAttachments: fileAttachments || [],
      });
    },
    addAgentMessage(state, action) {
      const { agentId, response } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: response?.id ?? createMessageId(),
        sender: 'agent',
        data: response?.content ?? '',
        model: response?.model ?? undefined,
        error: false,
        metadata: response?.metadata ?? undefined,
      });
      agentState.currentQuery = '';
      agentState.status = 'succeeded';
      agentState.error = null;

      const nextConversationId = response?.conversation_id ?? response?.conversationId;
      if (nextConversationId) {
        agentState.conversationId = nextConversationId;
      }
    },
    addFlowNotification(state, action) {
      const { agentId, notification } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Extract event type
      const eventType = notification?.event?.type || notification?.type || 'notification';

      // Skip adding resume_json_preview to chat messages (handled by document preview responses)
      if (eventType === 'resume_json_preview') {
        return;
      }

      // Extract message content from notification
      const messageContent =
        notification?.message?.content ||
        notification?.event?.message ||
        'Flow notification received';
      const nodeId = notification?.event?.node_id || notification?.node_id || '';
      const nodeName = notification?.event?.node_name || notification?.node_name || '';

      agentState.messages.push({
        id: notification?.event_id || notification?.id || createMessageId(),
        sender: 'agent',
        data: messageContent,
        model: 'flow-notification',
        error: false,
        metadata: {
          eventType,
          nodeId,
          nodeName,
          timestamp: notification?.timestamp || new Date().toISOString(),
          flowId: notification?.flow_id,
          executionId: notification?.execution_id,
        },
      });
    },
    addAgentStreamEvent(state, action) {
      const { agentId, requestId, event } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Reject updates from old/cancelled requests (prevents stale responses in new chats)
      if (requestId && agentState.activeRequestId !== requestId) {
        return;
      }

      // Extract event details
      const eventType = event?.event_type || '';
      let content = event?.content || '';
      const visualStatus = event?.visual_status || '';

      // For thinking events, extract only the reasoning text (not tool_calls JSON)
      if (eventType === 'thinking' || eventType === 'agent_thinking') {
        if (content) {
          // Try to parse the JSON block to extract reasoning field
          const jsonMatch = content.match(/```json\n([\s\S]*?)\n```/);
          if (jsonMatch) {
            try {
              const thinkingData = JSON.parse(jsonMatch[1]);
              // If tool_calls and reasoning exist, show only reasoning
              if (thinkingData.tool_calls && thinkingData.reasoning) {
                content = thinkingData.reasoning;
              }
              // If no tool_calls, keep full content as is
            } catch {
              // Failed to parse JSON, keep the full content
            }
          }
          // If no JSON block found, keep entire content as is
        }
      }

      // Only add messages for important events
      const importantEvents = [
        'thinking',
        'agent_thinking',
        'tool_execution_start',
        'tool_execution_complete',
        'vector_search_complete',
      ];

      if (importantEvents.includes(eventType) && content) {
        agentState.messages.push({
          id: event?.card_id || event?.id || createMessageId(),
          sender: 'agent',
          data: content,
          model: 'stream-event',
          error: false,
          metadata: {
            eventType,
            visualStatus,
            progressPct: event?.progress_pct,
            eventContext: event?.event_context,
            timestamp: event?.timestamp || new Date().toISOString(),
          },
        });
      }
    },
    updateAgentStreamingMessage(state, action) {
      const { agentId, requestId, content, id, model } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Reject updates from old/cancelled requests (prevents stale responses in new chats)
      if (requestId && agentState.activeRequestId !== requestId) {
        return;
      }

      // Find existing streaming message or create new one
      let streamingMessage = agentState.messages.find(
        (msg) => msg.sender === 'agent' && msg.id === id
      );

      if (streamingMessage) {
        // Update existing message
        streamingMessage.data = content;
        streamingMessage.model = model;
      } else {
        // Create new streaming message
        agentState.messages.push({
          id: id || createMessageId(),
          sender: 'agent',
          data: content,
          model: model || 'streaming',
          error: false,
          metadata: {
            streaming: true,
            timestamp: new Date().toISOString(),
          },
        });
      }
    },
    updateFileUploadProgress(state, action) {
      const { agentId, fileAttachments } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Prefer the tracked upload message ID; fallback to latest user message with files.
      const currentUploadMessageId = agentState.currentUploadMessageId;
      let targetMessage = null;
      if (currentUploadMessageId) {
        targetMessage =
          agentState.messages.find((msg) => msg.id === currentUploadMessageId) || null;
      }

      if (!targetMessage) {
        targetMessage =
          [...agentState.messages]
            .reverse()
            .find(
              (msg) =>
                msg.sender === 'user' &&
                Array.isArray(msg.fileAttachments) &&
                msg.fileAttachments.length > 0
            ) || null;
      }

      if (targetMessage && targetMessage.fileAttachments) {
        targetMessage.fileAttachments = fileAttachments;
      }
    },
    addErrorMessage(state, action) {
      const { agentId, error } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: createMessageId(),
        sender: 'agent',
        data: error ?? 'Something went wrong. Please try again.',
        model: undefined,
        error: true,
      });
      agentState.status = 'failed';
      agentState.error = error ?? 'Something went wrong. Please try again.';
    },
    setCurrentQuery(state, action) {
      const { agentId, query } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.currentQuery = query;
    },
    setAgentConversationHistory(state, action) {
      const { agentId, messages = [], conversationId = null } = action.payload ?? {};
      if (!agentId) {
        return;
      }
      const agentState = ensureAgentState(state, agentId);
      agentState.messages = Array.isArray(messages) ? messages : [];
      agentState.currentQuery = '';
      agentState.status = 'idle';
      agentState.error = null;
      if (conversationId) {
        agentState.conversationId = conversationId;
      }
    },
    resetChat(state, action) {
      const { agentId } = action.payload;
      state.agentChats[agentId] = createInitialAgentChatState();
    },
    stopMessage(state, action) {
      const { agentId } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.status = 'idle';
    },
    setAgentConversationId(state, action) {
      const { agentId, conversationId = null } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.conversationId = conversationId;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(sendAgentMessage.pending, (state, action) => {
        const { agentId, message, fileAttachments } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);
        // Set active request ID to track this specific request
        agentState.activeRequestId = action.meta.requestId;

        if (message?.trim() || fileAttachments) {
          const messageId = createMessageId();
          agentState.messages.push({
            id: messageId,
            sender: 'user',
            data: message || '',
            model: null,
            error: false,
            fileAttachments: fileAttachments || undefined,
          });
          // Track the current message ID for file upload progress updates
          agentState.currentUploadMessageId = messageId;
        }

        agentState.status = 'loading';
        agentState.error = null;
      })
      .addCase(sendAgentMessage.fulfilled, (state, action) => {
        const { agentId, response, conversationId } = action.payload;
        const agentState = ensureAgentState(state, agentId);
        const requestedConversationId = action.meta?.arg?.conversationId ?? null;
        const targetConversationId = conversationId ?? requestedConversationId ?? null;

        // Clear the upload message ID tracking
        agentState.currentUploadMessageId = null;

        // Reject response if this request was cancelled/superseded by a new chat
        if (action.meta.requestId !== agentState.activeRequestId) {
          return;
        }

        // Clear active request ID
        agentState.activeRequestId = null;

        const currentConversationId = agentState.conversationId ?? null;

        // Reject response if conversation ID mismatch (prevents race conditions)
        if (
          currentConversationId &&
          targetConversationId &&
          currentConversationId !== targetConversationId
        ) {
          return;
        }

        agentState.messages.push({
          id: response?.id ?? createMessageId(),
          sender: 'agent',
          data: response?.content ?? '',
          model: response?.model ?? undefined,
          error: false,
        });
        agentState.status = 'succeeded';
        agentState.error = null;

        // Update conversationId when present to enable successive requests
        if (targetConversationId !== null) {
          agentState.conversationId = targetConversationId;
        }
      })
      .addCase(sendAgentMessage.rejected, (state, action) => {
        const {
          payload,
          meta: {
            arg: { agentId, message },
            aborted,
            requestId,
          },
          error,
        } = action;
        const agentState = ensureAgentState(state, agentId);

        // Only process if this is the active request
        if (requestId !== agentState.activeRequestId) {
          return;
        }

        // Clear active request ID
        agentState.activeRequestId = null;

        // If aborted, restore the message to currentQuery but keep the user message in chat
        if (aborted) {
          agentState.status = 'idle';
          agentState.currentQuery = message || '';
          agentState.currentUploadMessageId = null; // Clear upload tracking
          // Mark the last user message as aborted
          if (agentState.messages.length > 0) {
            const lastMessage = agentState.messages[agentState.messages.length - 1];
            if (lastMessage.sender === 'user') {
              lastMessage.aborted = true;
            }
          }
          return;
        }

        const errorMessage =
          payload?.error ?? error?.message ?? 'Something went wrong. Please try again.';

        agentState.currentUploadMessageId = null; // Clear upload tracking
        agentState.messages.push({
          id: createMessageId(),
          sender: 'agent',
          data: errorMessage,
          model: undefined,
          error: true,
        });
        agentState.status = 'failed';
        agentState.error = errorMessage;
      });
  },
});

export const {
  addUserMessage,
  addAgentMessage,
  addFlowNotification,
  addAgentStreamEvent,
  updateAgentStreamingMessage,
  updateFileUploadProgress,
  addErrorMessage,
  setCurrentQuery,
  setAgentConversationHistory,
  resetChat,
  stopMessage,
  setAgentConversationId,
} = chatSlice.actions;

export default chatSlice.reducer;
