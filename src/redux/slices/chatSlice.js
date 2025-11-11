import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

const generateId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;

const initialState = {
  agentChats: {}, // { [agentId]: { messages: [], currentQuery: '', status: 'idle', error: null } }
};

const ensureAgentState = (state, agentId) => {
  if (!state.agentChats[agentId]) {
    state.agentChats[agentId] = { messages: [], currentQuery: '', status: 'idle', error: null };
  }
  return state.agentChats[agentId];
};

export const sendAgentMessage = createAsyncThunk(
  'chat/sendAgentMessage',
  async (
    {
      agentId,
      message,
      orchestration_mode = 'buffer',
      agent,
      files = null,
      fileAttachments = null,
    },
    { rejectWithValue, dispatch, getState }
  ) => {
    try {
      const baseUrl = import.meta.env.VITE_BACKEND_BASE_URL || 'http://localhost:8080';
      const token = getState().auth.token;

      // TEMPORARY: Handle file uploads with mock service
      // TODO: Remove this block when real backend is ready
      // TODO: Send fileAttachments (with base64 data) to backend instead of files
      if (files && files.length > 0) {
        const mockDocumentService = (await import('@/services/mockDocumentService')).default;

        // Create FormData with all files
        const formData = new FormData();
        files.forEach((file) => {
          formData.append('files', file);
        });
        formData.append('agentId', agentId);

        // Process the document using the mock service, passing agentId and token for real API call
        const result = await mockDocumentService.processDocument(formData, null, agentId, token);

        if (result.success && result.adaptiveCard) {
          // Return the adaptive card as the response
          const adaptiveCardMessage = JSON.stringify({
            payload: result.adaptiveCard,
          });

          return {
            agentId,
            response: {
              content: adaptiveCardMessage,
              model: 'document-processor',
            },
          };
        } else {
          throw new Error('Document processing failed');
        }
      }

      // Check if this is a flow
      if (agent?.isFlow) {
        // Execute flow with SSE streaming using fetch
        const response = await fetch(`${baseUrl}/api/v1/flows/${agentId}/execute/stream`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ variables: { user_prompt: message } }),
        });

        if (!response.ok) {
          throw new Error(`Flow execution failed: ${response.statusText}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let hasReceivedData = false;
        let buffer = '';

        const processStream = async () => {
          try {
            while (true) {
              const { done, value } = await reader.read();

              if (done) break;

              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() || ''; // Keep incomplete line in buffer

              for (const line of lines) {
                if (!line.trim() || line.startsWith(':')) continue;

                if (line.startsWith('event:')) {
                  const eventType = line.substring(6).trim();
                  continue;
                }

                if (line.startsWith('data:')) {
                  const data = line.substring(5).trim();

                  if (data === '[DONE]') {
                    // Stream completed
                    break;
                  }

                  try {
                    const parsed = JSON.parse(data);
                    hasReceivedData = true;

                    // Only show notifications with type === 'notification' and priority 'high' or 'medium'
                    if (parsed.type === 'notification') {
                      const priority = parsed.event?.priority || parsed.priority || '';
                      if (priority === 'high' || priority === 'medium') {
                        dispatch(addFlowNotification({ agentId, notification: parsed }));
                      }
                    } else if (parsed.type === 'complete' || parsed.status === 'completed') {
                      // Flow completed
                      return {
                        agentId,
                        response: {
                          content: '✅ Flow execution completed',
                          model: 'flow',
                          data: parsed,
                        },
                      };
                    } else if (parsed.type === 'error') {
                      throw new Error(parsed.error || 'Flow execution failed');
                    }
                    // Silently ignore other event types (progress, status updates, low priority notifications, etc.)
                  } catch (parseError) {
                    console.error('Failed to parse SSE data:', parseError, data);
                  }
                }
              }
            }

            // Stream ended
            return {
              agentId,
              response: {
                content: hasReceivedData
                  ? '✅ Flow execution completed'
                  : '⚠️ Flow execution completed without notifications',
                model: 'flow',
              },
            };
          } catch (error) {
            console.error('Stream processing error:', error);
            if (!hasReceivedData) {
              throw error;
            }
            return {
              agentId,
              response: { content: '⚠️ Flow execution completed with errors', model: 'flow' },
            };
          }
        };

        return await processStream();
      } else {
        // Regular agent message with enhanced streaming
        const response = await fetch(`${baseUrl}/api/v1/agents/${agentId}/stream`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            message,
            orchestration_mode,
            stream: true,
          }),
        });

        if (!response.ok) {
          throw new Error(`Agent streaming failed: ${response.statusText}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullResponse = '';
        let lastMessageId = null;
        let lastModel = null;

        const processAgentStream = async () => {
          try {
            while (true) {
              const { done, value } = await reader.read();

              if (done) break;

              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() || ''; // Keep incomplete line in buffer

              for (const line of lines) {
                if (!line.trim() || line.startsWith(':')) continue;

                if (line.startsWith('data:')) {
                  const data = line.substring(5).trim();

                  if (data === '[DONE]') {
                    // Stream completed
                    break;
                  }

                  try {
                    const parsed = JSON.parse(data);

                    // Update message ID and model if available
                    if (parsed.id) lastMessageId = parsed.id;
                    if (parsed.model) lastModel = parsed.model;

                    // Handle different event types
                    const eventType = parsed.event_type || parsed.type;

                    // Show adaptive card notifications for specific events
                    if (
                      eventType === 'agent_thinking' ||
                      eventType === 'tool_execution_start' ||
                      eventType === 'tool_start' ||
                      eventType === 'tool_complete' ||
                      eventType === 'tool_execution_complete' ||
                      eventType === 'vector_search_start' ||
                      eventType === 'vector_search_progress' ||
                      eventType === 'vector_search_complete'
                    ) {
                      // Dispatch adaptive card event
                      dispatch(
                        addAgentStreamEvent({
                          agentId,
                          event: {
                            ...parsed,
                            eventType,
                          },
                        })
                      );
                    }

                    // Accumulate response content
                    if (parsed.content) {
                      fullResponse += parsed.content;

                      // For agent response chunks, update the message in real-time
                      if (eventType === 'agent_response_chunk') {
                        dispatch(
                          updateAgentStreamingMessage({
                            agentId,
                            content: fullResponse,
                            id: lastMessageId,
                            model: lastModel,
                          })
                        );
                      }
                    }

                    // Handle final response
                    if (
                      eventType === 'final_response' ||
                      eventType === 'stream_complete' ||
                      parsed.done === true
                    ) {
                      return {
                        agentId,
                        response: {
                          id: lastMessageId,
                          content: fullResponse || parsed.content || '✅ Agent response completed',
                          model: lastModel,
                          usage: parsed.usage,
                        },
                      };
                    }

                    // Handle errors
                    if (eventType === 'error' || parsed.error) {
                      throw new Error(parsed.error || parsed.content || 'Agent streaming failed');
                    }
                  } catch (parseError) {
                    console.error('Failed to parse agent stream data:', parseError, data);
                  }
                }
              }
            }

            // Stream ended normally
            return {
              agentId,
              response: {
                id: lastMessageId,
                content: fullResponse || '✅ Agent response completed',
                model: lastModel,
              },
            };
          } catch (error) {
            console.error('Agent stream processing error:', error);
            throw error;
          }
        };

        return await processAgentStream();
      }
    } catch (error) {
      const messageText =
        error?.response?.data?.message ??
        error?.message ??
        'Unable to send message. Please try again.';
      return rejectWithValue({ agentId, error: messageText });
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
        id: generateId(),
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
        id: response?.id ?? generateId(),
        sender: 'agent',
        data: response?.content ?? '',
        model: response?.model ?? undefined,
        error: false,
      });
      agentState.currentQuery = '';
      agentState.status = 'succeeded';
      agentState.error = null;
    },
    addFlowNotification(state, action) {
      const { agentId, notification } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Extract message content from notification
      const messageContent =
        notification?.message?.content ||
        notification?.event?.message ||
        'Flow notification received';
      const eventType = notification?.event?.type || notification?.type || 'notification';
      const nodeId = notification?.event?.node_id || notification?.node_id || '';
      const nodeName = notification?.event?.node_name || notification?.node_name || '';

      agentState.messages.push({
        id: notification?.event_id || notification?.id || generateId(),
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
      const { agentId, event } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Extract event details
      const eventType = event?.event_type || event?.type || 'stream_event';
      const content = event?.content || event?.card_summary || '';
      const visualStatus = event?.visual_status || 'working';

      // Only add messages for important events
      const importantEvents = [
        'agent_thinking',
        'tool_execution_start',
        'tool_execution_complete',
        'vector_search_complete',
      ];

      if (importantEvents.includes(eventType) && content) {
        agentState.messages.push({
          id: event?.card_id || event?.id || generateId(),
          sender: 'agent',
          data: content,
          model: 'stream-event',
          error: false,
          metadata: {
            eventType,
            visualStatus,
            adaptiveCard: event?.adaptive_card,
            progressPct: event?.progress_pct,
            eventContext: event?.event_context,
            timestamp: event?.timestamp || new Date().toISOString(),
          },
        });
      }
    },
    updateAgentStreamingMessage(state, action) {
      const { agentId, content, id, model } = action.payload;
      const agentState = ensureAgentState(state, agentId);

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
          id: id || generateId(),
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
    addErrorMessage(state, action) {
      const { agentId, error } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: generateId(),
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
    resetChat(state, action) {
      const { agentId } = action.payload;
      state.agentChats[agentId] = { messages: [], currentQuery: '', status: 'idle', error: null };
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(sendAgentMessage.pending, (state, action) => {
        const { agentId, message, fileAttachments } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);

        if (message?.trim() || fileAttachments) {
          agentState.messages.push({
            id: generateId(),
            sender: 'user',
            data: message || '',
            model: null,
            error: false,
            fileAttachments: fileAttachments || undefined,
          });
        }

        agentState.status = 'loading';
        agentState.error = null;
      })
      .addCase(sendAgentMessage.fulfilled, (state, action) => {
        const { agentId, response } = action.payload;
        const agentState = ensureAgentState(state, agentId);

        agentState.messages.push({
          id: response?.id ?? generateId(),
          sender: 'agent',
          data: response?.content ?? '',
          model: response?.model ?? undefined,
          error: false,
        });
        agentState.currentQuery = '';
        agentState.status = 'succeeded';
        agentState.error = null;
      })
      .addCase(sendAgentMessage.rejected, (state, action) => {
        const {
          payload,
          meta: {
            arg: { agentId },
          },
          error,
        } = action;
        const agentState = ensureAgentState(state, agentId);
        const errorMessage =
          payload?.error ?? error?.message ?? 'Something went wrong. Please try again.';

        agentState.messages.push({
          id: generateId(),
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
  addErrorMessage,
  setCurrentQuery,
  resetChat,
} = chatSlice.actions;

export default chatSlice.reducer;
