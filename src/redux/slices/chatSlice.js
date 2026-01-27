import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { sanitizeFileName } from '@/utils';
import {
  trackChatSuccess,
  trackChatFailure,
} from '@/utils/analytics';

const generateId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;

const initialState = {
  agentChats: {}, // { [agentId]: { messages: [], currentQuery: '', status: 'idle', error: null, conversationId: null } }
};

const ensureAgentState = (state, agentId) => {
  if (!state.agentChats[agentId]) {
    state.agentChats[agentId] = {
      messages: [],
      currentQuery: '',
      status: 'idle',
      error: null,
      conversationId: null,
    };
  }
  return state.agentChats[agentId];
};



const EMPTY_RESPONSE_FALLBACK =
  '⚠️ The agent did not return any content. Please try again or adjust your request.';


const parseSseLikeEvents = (rawBody) => {
  if (typeof rawBody !== 'string' || !rawBody.includes('data:')) return [];
  const events = [];
  rawBody.split('\n').forEach((line) => {
    const trimmedLine = line.trim();
    if (trimmedLine.startsWith('data:')) {
      const dataStr = trimmedLine.substring(5).trim();
      if (!dataStr) return;
      try {
        events.push(JSON.parse(dataStr));
      } catch (eventParseError) {
        console.error('Failed to parse SSE data line:', eventParseError, dataStr);
      }
    }
  });
  return events;
};

const selectContentFromEvents = (events) => {
  const result = {
    content: '',
    model: undefined,
    conversationId: undefined,
    usage: undefined,
    metadata: undefined,
  };
  if (!Array.isArray(events) || events.length === 0) return result;

  const contentEvents = events.filter((ev) => typeof ev?.content === 'string' && ev.content.trim());

  if (contentEvents.length > 0) {
    const nonCompleteEvents = contentEvents.filter((ev) => ev.event_type !== 'stream_complete');
    const chosenEvent =
      nonCompleteEvents[nonCompleteEvents.length - 1] || contentEvents[contentEvents.length - 1];
    result.content = chosenEvent?.content || result.content;
    result.model = chosenEvent?.model || result.model;
    result.metadata = chosenEvent?.metadata || result.metadata;
  }

  const convEvent = events.find((ev) => ev?.conversation_id);
  if (convEvent?.conversation_id) {
    result.conversationId = convEvent.conversation_id;
  }

  const usageEvent = events.find((ev) => ev?.usage);
  if (usageEvent?.usage) {
    result.usage = usageEvent.usage;
  }

  // Merge metadata from stream_complete event (contains files_metadata)
  const streamCompleteEvent = events.find(
    (ev) => ev?.metadata && ev.event_type === 'stream_complete'
  );
  if (streamCompleteEvent?.metadata) {
    result.metadata = {
      ...result.metadata,
      ...streamCompleteEvent.metadata,
    };
  }

  return result;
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
      onUploadProgress = null,
    },
    { rejectWithValue, dispatch, getState }
  ) => {
    try {
      const baseUrl = import.meta.env.VITE_BACKEND_BASE_URL || 'http://localhost:8080';
      const state = getState();
      const token = state.auth.token;
      const existingConversationId = state.chat?.agentChats?.[agentId]?.conversationId ?? null;
      const isFlowAgent = agent?.isFlow === true;
      const firstFile = files && files.length > 0 ? files[0] : null;

      // Handle file uploads through flow execution API
      if (isFlowAgent && files && files.length > 0) {
        let documentData = null;

        // Call the flow execution API to get document data
        try {
          // Prepare FormData with the required parameters
          const apiFormData = new FormData();
          apiFormData.append('embedding_provider', 'openai');
          apiFormData.append('embedding_model', 'text-embedding-3-large');
          apiFormData.append('user_request', message || '');

          // For inputs, append as Blob without filename
          const inputsBlob = new Blob(['{}'], { type: 'application/json' });
          apiFormData.append('inputs', inputsBlob, '');

          // Append all files
          files.forEach((fileItem) => {
            apiFormData.append('files', fileItem, sanitizeFileName(fileItem.name));
          });

          // Use XMLHttpRequest for upload progress tracking and streaming response
          const xhrResponse = await new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            let streamedData = '';

            // Track upload progress for all files combined
            if (onUploadProgress) {
              xhr.upload.addEventListener('progress', (event) => {
                if (event.lengthComputable) {
                  onUploadProgress({
                    loaded: event.loaded,
                    total: event.total,
                  });
                }
              });
            }

            // Handle streaming response data as it arrives
            xhr.addEventListener('progress', () => {
              streamedData = xhr.responseText;
            });

            // Handle completion - return the accumulated response
            xhr.addEventListener('load', () => {
              if (xhr.status >= 200 && xhr.status < 300) {
                resolve({ body: streamedData || xhr.responseText, status: xhr.status });
              } else {
                reject(new Error(`Upload failed with status ${xhr.status}`));
              }
            });

            xhr.addEventListener('error', () => reject(new Error('Network error during upload')));
            xhr.addEventListener('abort', () => reject(new Error('Upload aborted')));

            xhr.open('POST', `${baseUrl}/api/v1/flows/${agentId}/execute/stream`);
            xhr.setRequestHeader('Authorization', `Bearer ${token}`);
            xhr.send(apiFormData);
          });

          // Process the XHR response as SSE stream
          if (xhrResponse.status >= 200 && xhrResponse.status < 300) {
            // Process the XHR response text directly
            const lines = xhrResponse.body.split('\n');

            for (const line of lines) {
              if (!line.trim() || line.startsWith(':')) continue;

              if (line.startsWith('data:')) {
                const data = line.substring(5).trim();

                if (data === '[DONE]') {
                  break;
                }

                try {
                  const parsed = JSON.parse(data);

                  // Handle resume_json_preview event specifically
                  if (parsed.event?.type === 'resume_json_preview') {
                    dispatch(addFlowNotification({ agentId, notification: parsed }));

                    // Extract document data from resume_json_preview notification
                    if (parsed.message?.content) {
                      try {
                        documentData = JSON.parse(parsed.message.content);
                        console.log('Successfully extracted document data from API');
                      } catch (contentParseError) {
                        console.error('Failed to parse message content:', contentParseError);
                      }
                    }
                  }
                  // Handle other notifications with priority
                  else if (parsed.type === 'notification') {
                    const priority = parsed.event?.priority || parsed.priority || '';
                    if (priority === 'high' || priority === 'medium') {
                      dispatch(addFlowNotification({ agentId, notification: parsed }));
                    }
                  }
                } catch (parseError) {
                  console.error('Failed to parse SSE data:', parseError, data);
                }
              }
            }

            if (!documentData) {
              console.warn('No document data received from API stream');
            }
          } else {
            const errorMessage = `Flow execution failed with status ${xhrResponse.status}`;
            console.error(errorMessage);
            // Set documentData to special error state to distinguish from empty response
            documentData = { error: errorMessage, statusCode: xhrResponse.status };
          }
        } catch (error) {
          const errorMessage = `Error calling flow execution API: ${error.message}`;
          console.error(errorMessage, error);
          // Set documentData to special error state for network/fetch errors
          documentData = { error: errorMessage, isNetworkError: true };
        }

        // Handle missing or error document data
        const rawFileName = firstFile?.name || 'document.pdf';
        const fileName = sanitizeFileName(rawFileName);
        if (!documentData || documentData.error) {
          const errorDetails = documentData?.error || 'No document data received from API';
          const isNetworkError = documentData?.isNetworkError || false;
          console.error('Document processing failed:', errorDetails);

          const docFailureMsg = `Failed to process "${fileName}".`;
          let errorMessage;
          if (isNetworkError) {
            errorMessage = `${docFailureMsg} Network error occurred while communicating with the server. Please check your internet connection and try again.`;
          } else if (documentData?.statusCode) {
            errorMessage = `${docFailureMsg} Something went wrong! Please try again or contact support if the issue persists.`;
          } else {
            errorMessage = `${docFailureMsg} The document could not be parsed or no data was returned from the server. Please try uploading the document again.`;
          }

          return {
            agentId,
            response: {
              content: errorMessage,
              model: 'document-processor-error',
            },
            conversationId: existingConversationId,
          };
        }

        // Return document data as content string
        const contentStr = typeof documentData === 'string'
          ? documentData
          : JSON.stringify(documentData);

        return {
          agentId,
          response: {
            content: contentStr,
            model: 'document-processor',
          },
          conversationId: existingConversationId,
        };
      }

      // Check if this is a flow
      if (isFlowAgent) {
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

                    // Handle resume_json_preview event specifically
                    if (parsed.event?.type === 'resume_json_preview') {
                      dispatch(addFlowNotification({ agentId, notification: parsed }));
                    }
                    // Only show notifications with type === 'notification' and priority 'high' or 'medium'
                    else if (parsed.type === 'notification') {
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
                        conversationId: existingConversationId,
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
              conversationId: existingConversationId,
            };
          } catch (error) {
            console.error('Stream processing error:', error);
            if (!hasReceivedData) {
              throw error;
            }
            return {
              agentId,
              response: { content: '⚠️ Flow execution completed with errors', model: 'flow' },
              conversationId: existingConversationId,
            };
          }
        };

        return await processStream();
      } else {
        // Regular agent message
        const baseStreamUrl = `${baseUrl}/api/v1/agents/${agentId}/stream`;

        const streamEndpoint = existingConversationId
          ? `${baseStreamUrl}/${existingConversationId}`
          : baseStreamUrl;

        const hasFileUpload = Boolean(files && files.length > 0);
        let requestBody;
        const headers = {
          Authorization: `Bearer ${token}`,
        };

        if (hasFileUpload) {
          const formData = new FormData();
          if (message) {
            formData.append('message', message);
          }
          formData.append('orchestration_mode', orchestration_mode);

          // Loop through each file and append individually
          files.forEach((fileItem) => {
            formData.append('files', fileItem, sanitizeFileName(fileItem.name));
          });

          requestBody = formData;
        } else {
          headers['Content-Type'] = 'application/json';
          requestBody = JSON.stringify({
            message,
            orchestration_mode,
          });
        }

        // Streamed responses for text-only requests, regular POST (stream endpoint) for file uploads
        if (!hasFileUpload) {
          const response = await fetch(streamEndpoint, {
            method: 'POST',
            headers,
            body: requestBody,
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
          let usageData = null;
          let newConversationId = existingConversationId;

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
                      break;
                    }

                    try {
                      const parsed = JSON.parse(data);

                      if (parsed.id) lastMessageId = parsed.id;
                      if (parsed.model) lastModel = parsed.model;
                      if (parsed.conversation_id) newConversationId = parsed.conversation_id;
                      if (parsed.usage) usageData = parsed.usage;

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

                      const chunkContent =
                        typeof parsed.content === 'string'
                          ? parsed.content
                          : typeof parsed.message === 'string'
                            ? parsed.message
                            : '';

                      if (chunkContent) {
                        fullResponse += chunkContent;
                      }

                      if (eventType === 'agent_response_chunk' && parsed.content) {
                        dispatch(
                          updateAgentStreamingMessage({
                            agentId,
                            content: fullResponse,
                            id: lastMessageId,
                            model: lastModel,
                          })
                        );
                      }

                      if (
                        eventType === 'agent_response_complete' ||
                        eventType === 'final_response' ||
                        parsed.done === true
                      ) {
                        return {
                          agentId,
                          response: {
                            id: lastMessageId ?? generateId(),
                            content:
                              fullResponse ||
                              chunkContent ||
                              parsed.content ||
                              parsed.message ||
                              EMPTY_RESPONSE_FALLBACK,
                            model: lastModel,
                            usage: usageData,
                          },
                          conversationId: newConversationId,
                        };
                      }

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
                  id: lastMessageId ?? generateId(),
                  content: fullResponse || EMPTY_RESPONSE_FALLBACK,
                  model: lastModel,
                  usage: usageData,
                },
                conversationId: newConversationId,
              };
            } catch (error) {
              console.error('Agent stream processing error:', error);
              throw error;
            }
          };

          return await processAgentStream();
        }

        // File upload using XHR (to support progress tracking if callback provided)
        // File upload using XHR (to support progress tracking if callback provided)
        const { rawBody, status, statusText } = await new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();

          // Track upload progress if callback is provided
          if (onUploadProgress) {
            xhr.upload.addEventListener('progress', (event) => {
              if (event.lengthComputable) {
                onUploadProgress({
                  loaded: event.loaded,
                  total: event.total,
                });
              }
            });
          }

          // Handle completion and return response with status
          xhr.addEventListener('load', () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve({
                rawBody: xhr.responseText,
                status: xhr.status,
                statusText: xhr.statusText,
              });
            } else {
              reject(new Error(`Upload failed with status ${xhr.status}`));
            }
          });

          xhr.addEventListener('error', () => reject(new Error('Network error during upload')));
          xhr.addEventListener('abort', () => reject(new Error('Upload aborted')));

          xhr.open('POST', streamEndpoint);
          Object.entries(headers).forEach(([key, value]) => {
            xhr.setRequestHeader(key, value);
          });
          xhr.send(requestBody);
        });

        let parsedBody = null;
        if (rawBody) {
          try {
            parsedBody = JSON.parse(rawBody);
          } catch (parseError) {
            const events = parseSseLikeEvents(rawBody);
            if (events.length > 0) {
              parsedBody = { events };
            } else {
              console.error('Failed to parse agent response JSON:', parseError, rawBody);
            }
          }
        }

        // Check if response indicates an error (status will be 2xx if successful)
        if (status < 200 || status >= 300) {
          const errorMessage =
            parsedBody?.message || parsedBody?.error || `Agent message failed: ${statusText}`;
          throw new Error(errorMessage);
        }

        let content =
          typeof parsedBody?.content === 'string'
            ? parsedBody.content
            : parsedBody?.content
              ? JSON.stringify(parsedBody.content)
              : '';

        let newConversationId = parsedBody?.conversation_id ?? existingConversationId ?? null;
        let usage = parsedBody?.usage;
        let model = parsedBody?.model;

        // Handle parsed SSE-style events for file uploads
        if (parsedBody?.events && Array.isArray(parsedBody.events)) {
          const selected = selectContentFromEvents(parsedBody.events);
          content = selected.content || content;
          model = selected.model || model;
          newConversationId = selected.conversationId ?? newConversationId;
          usage = selected.usage || usage;
        }

        // Return regular agent response
        return {
          agentId,
          response: {
            id: parsedBody?.id ?? generateId(),
            content: content || EMPTY_RESPONSE_FALLBACK,
            model,
            usage,
          },
          conversationId: newConversationId,
        };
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

      // Skip adding resume_json_preview to chat messages (handled separately as adaptive card)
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
    updateFileUploadProgress(state, action) {
      const { agentId, fileAttachments } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Find the last user message with file attachments
      const lastUserMessage = [...agentState.messages]
        .reverse()
        .find((msg) => msg.sender === 'user' && msg.fileAttachments);

      if (lastUserMessage) {
        // Update file attachments with progress
        lastUserMessage.fileAttachments = fileAttachments;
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
      state.agentChats[agentId] = {
        messages: [],
        currentQuery: '',
        status: 'idle',
        error: null,
        conversationId: null,
      };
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
        const { agentId, response, conversationId } = action.payload;
        const agentState = ensureAgentState(state, agentId);
        const requestedConversationId = action.meta?.arg?.conversationId ?? null;
        const targetConversationId = conversationId ?? requestedConversationId ?? null;
        const currentConversationId = agentState.conversationId ?? null;

        if (
          currentConversationId &&
          targetConversationId &&
          currentConversationId !== targetConversationId
        ) {
          return;
        }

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
        if (targetConversationId !== null) {
          agentState.conversationId = targetConversationId;
        }

        // Track chat success (only for non-document responses to avoid double counting)
        const isDocumentResponse =
          response?.model === 'document-processor' ||
          response?.model === 'document-processor-error';
        if (!isDocumentResponse) {
          const hasFileAttachment = Boolean(
            action.meta?.arg?.files?.length || action.meta?.arg?.fileAttachments?.length
          );
          trackChatSuccess({
            agentId,
            model: response?.model,
            hasFileAttachment,
          });
        }
      })
      .addCase(sendAgentMessage.rejected, (state, action) => {
        const {
          payload,
          meta: {
            arg: { agentId, files, fileAttachments },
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

        // Track chat failure
        const hasFileAttachment = Boolean(files?.length || fileAttachments?.length);
        trackChatFailure({
          agentId,
          errorMessage,
          hasFileAttachment,
        });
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
  setAgentConversationId,
} = chatSlice.actions;

export default chatSlice.reducer;
