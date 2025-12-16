import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { sanitizeFileName } from '@/utils';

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

export const sendAgentMessage = createAsyncThunk(
  'chat/sendAgentMessage',
  async (
    { agentId, message, orchestration_mode = 'buffer', agent, file = null },
    { rejectWithValue, dispatch, getState }
  ) => {
    try {
      const baseUrl = import.meta.env.VITE_BACKEND_BASE_URL || 'http://localhost:8080';
      const state = getState();
      const token = state.auth.token;
      const existingConversationId = state.chat?.agentChats?.[agentId]?.conversationId ?? null;
      const isFlowAgent = agent?.isFlow === true;

      // Handle file uploads through flow execution API
      if (isFlowAgent && file) {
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

          // Append file
          apiFormData.append('file', file);

          // Execute flow with SSE streaming
          const response = await fetch(`${baseUrl}/api/v1/flows/${agentId}/execute/stream`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
            },
            body: apiFormData,
          });

          if (response.ok) {
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            // Process the stream to extract documentData
            while (true) {
              const { done, value } = await reader.read();

              if (done) break;

              buffer += decoder.decode(value, { stream: true });

              const lines = buffer.split('\n');
              buffer = lines.pop() || '';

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

              if (documentData) break;
            }

            if (!documentData) {
              console.warn('No document data received from API stream');
            }
          } else {
            const errorMessage = `Flow execution failed: ${response.statusText}`;
            console.error(errorMessage);
            // Set documentData to special error state to distinguish from empty response
            documentData = { error: errorMessage, statusCode: response.status };
          }
        } catch (error) {
          const errorMessage = `Error calling flow execution API: ${error.message}`;
          console.error(errorMessage, error);
          // Set documentData to special error state for network/fetch errors
          documentData = { error: errorMessage, isNetworkError: true };
        }

        // Handle missing or error document data by creating error response
        const rawFileName = file?.name || 'document.pdf';
        const fileSize = file?.size || 0;
        const fileType = file?.type || 'application/pdf';

        const fileName = sanitizeFileName(rawFileName);
        if (!documentData || documentData.error) {
          const errorDetails = documentData?.error || 'No document data received from API';
          const isNetworkError = documentData?.isNetworkError || false;
          console.error('Document processing failed:', errorDetails);

          // Determine appropriate error message based on error type
          let errorMessage;
          let helpText;

          const docFailureMsg = `Failed to process "${fileName}".`;
          if (isNetworkError) {
            errorMessage = `${docFailureMsg} Network error occurred while communicating with the server.`;
            helpText = 'Please check your internet connection and try again.';
          } else if (documentData?.statusCode) {
            errorMessage = `${docFailureMsg} Something went wrong!`;
            helpText = 'Please try again or contact support if the issue persists.';
          } else {
            errorMessage = `${docFailureMsg} The document could not be parsed or no data was returned from the server.`;
            helpText =
              'Please try uploading the document again or contact support if the issue persists.';
          }

          // Return error adaptive card - simple structure to inherit parent styles
          const errorCard = {
            type: 'AdaptiveCard',
            $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
            version: '1.3',
            body: [
              {
                type: 'TextBlock',
                text: '⚠️ Document Processing Failed',
                weight: 'Bolder',
                size: 'Medium',
                wrap: true,
              },
              {
                type: 'TextBlock',
                text: errorMessage,
                wrap: true,
                spacing: 'Small',
              },
              {
                type: 'TextBlock',
                text: helpText,
                wrap: true,
                spacing: 'Small',
                isSubtle: true,
              },
            ],
          };

          return {
            agentId,
            response: {
              content: JSON.stringify({ payload: errorCard }),
              model: 'document-processor-error',
            },
            conversationId: existingConversationId,
          };
        }

        // Convert file to base64
        let fileBase64 = null;
        if (file) {
          fileBase64 = await new Promise((resolve, reject) => {
            const fileReader = new FileReader();
            fileReader.readAsDataURL(file);
            fileReader.onload = () => resolve(fileReader.result);
            fileReader.onerror = (error) => reject(error);
          });
        }

        const adaptiveCard = {
          type: 'AdaptiveCard',
          $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
          version: '1.3',
          body: [
            {
              type: 'ColumnSet',
              columns: [
                {
                  type: 'Column',
                  width: 'auto',
                  items: [
                    {
                      type: 'TextBlock',
                      text: '📄',
                      size: 'Large',
                    },
                  ],
                },
                {
                  type: 'Column',
                  width: 'stretch',
                  items: [
                    {
                      type: 'TextBlock',
                      text: fileName || 'Document',
                      weight: 'Bolder',
                      wrap: true,
                    },
                    {
                      type: 'TextBlock',
                      text: `${Math.round(fileSize / 1024)} KB`,
                      isSubtle: true,
                      size: 'Small',
                      wrap: true,
                    },
                  ],
                },
              ],
            },
            {
              type: 'ActionSet',
              actions: [
                {
                  type: 'Action.Submit',
                  title: 'Download',
                  data: {
                    action: 'download',
                    parsedData: {
                      name: fileName,
                      type: fileType,
                      size: fileSize,
                      data: documentData,
                      metadata: documentData?.metadata,
                    },
                  },
                },
                {
                  type: 'Action.Submit',
                  title: 'Preview',
                  data: {
                    action: 'preview',
                    parsedData: {
                      name: fileName,
                      type: fileType,
                      size: fileSize,
                      data: documentData,
                      metadata: documentData?.metadata,
                    },
                    originalFile: {
                      name: fileName,
                      type: fileType,
                      data: fileBase64,
                      size: fileSize,
                    },
                  },
                },
              ],
            },
          ],
        };

        const adaptiveCardMessage = JSON.stringify({
          payload: adaptiveCard,
        });

        return {
          agentId,
          response: {
            content: adaptiveCardMessage,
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
        const baseMessageUrl = `${baseUrl}/api/v1/agents/${agentId}/message`;
        const endpoint = existingConversationId
          ? `${baseMessageUrl}/${existingConversationId}`
          : baseMessageUrl;

        const hasFileUpload = Boolean(file);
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
          formData.append('files', file, sanitizeFileName(file.name));
          requestBody = formData;
        } else {
          headers['Content-Type'] = 'application/json';
          requestBody = JSON.stringify({
            message,
            orchestration_mode,
          });
        }

        const response = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: requestBody,
        });

        const rawBody = await response.text();
        let parsedBody = null;
        if (rawBody) {
          try {
            parsedBody = JSON.parse(rawBody);
          } catch (parseError) {
            console.error('Failed to parse agent response JSON:', parseError, rawBody);
          }
        }

        if (!response.ok) {
          const errorMessage =
            parsedBody?.message ||
            parsedBody?.error ||
            `Agent message failed: ${response.statusText}`;
          throw new Error(errorMessage);
        }

        const content =
          typeof parsedBody?.content === 'string'
            ? parsedBody.content
            : parsedBody?.content
              ? JSON.stringify(parsedBody.content)
              : '';

        const newConversationId = parsedBody?.conversation_id ?? existingConversationId ?? null;

        // Check if content string has viewType: "preview" in metadata
        let documentData = null;
        let hasPreviewViewType = false;

        if (content) {
          try {
            // Remove markdown code block syntax (```json ... ```) if present
            let cleanedContent = content.trim();
            cleanedContent = cleanedContent.replace(/^```json\s*/i, '').replace(/\s*```$/, '');

            let contentObj = JSON.parse(cleanedContent);

            if (contentObj?.metadata?.viewType === 'preview') {
              hasPreviewViewType = true;
              documentData = contentObj;
            }
          } catch (parseError) {
            // Content is not JSON or doesn't have the structure, treat as regular message
            console.log(
              'Content is not JSON with preview metadata, treating as regular message',
              parseError
            );
          }
        }

        if (hasPreviewViewType) {
          // Extract common file metadata
          const metadata = documentData?.metadata || {};
          let fileName = metadata?.title || file?.name || 'document.pdf';
          const fileSize = file?.size || 0;
          const fileType =
            metadata?.type === 'resume' ? 'application/pdf' : file?.type || 'application/pdf';

          // Check if documentData has error indicators
          let hasError = false;
          let errorDetails = null;

          if (documentData?.error) {
            hasError = true;
            errorDetails = documentData?.error;
          }

          // Handle error case - create error adaptive card
          if (hasError) {
            const isNetworkError = documentData?.isNetworkError || false;
            const statusCode = documentData?.statusCode;

            let errorMessage;
            let helpText;

            const docFailureMsg = `Failed to process "${fileName}".`;
            if (isNetworkError) {
              errorMessage = `${docFailureMsg} Network error occurred while communicating with the server.`;
              helpText = 'Please check your internet connection and try again.';
            } else if (statusCode) {
              errorMessage = `${docFailureMsg} Something went wrong!`;
              helpText = 'Please try again or contact support if the issue persists.';
            } else {
              errorMessage = `${docFailureMsg} ${errorDetails || 'The document could not be parsed.'}`;
              helpText =
                'Please try uploading the document again or contact support if the issue persists.';
            }

            const errorCard = {
              type: 'AdaptiveCard',
              $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
              version: '1.3',
              body: [
                {
                  type: 'TextBlock',
                  text: '⚠️ Document Processing Failed',
                  weight: 'Bolder',
                  size: 'Medium',
                  wrap: true,
                },
                {
                  type: 'TextBlock',
                  text: errorMessage,
                  wrap: true,
                  spacing: 'Small',
                },
                {
                  type: 'TextBlock',
                  text: helpText,
                  wrap: true,
                  spacing: 'Small',
                  isSubtle: true,
                },
              ],
            };

            return {
              agentId,
              response: {
                id: parsedBody?.id ?? generateId(),
                content: JSON.stringify({ payload: errorCard }),
                model: 'document-processor-error',
                usage: parsedBody?.usage,
              },
              conversationId: newConversationId,
            };
          }

          // Success case - create adaptive card with download and preview buttons

          // Get original file base64 if available from file object
          let fileBase64 = null;
          if (file) {
            try {
              fileBase64 = await new Promise((resolve, reject) => {
                const fileReader = new FileReader();
                fileReader.readAsDataURL(file);
                fileReader.onload = () => resolve(fileReader.result);
                fileReader.onerror = (error) => reject(error);
              });
            } catch (readError) {
              console.error('Failed to read file as base64:', readError);
            }
          }

          const adaptiveCard = {
            type: 'AdaptiveCard',
            $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
            version: '1.3',
            body: [
              {
                type: 'ColumnSet',
                columns: [
                  {
                    type: 'Column',
                    width: 'auto',
                    items: [
                      {
                        type: 'TextBlock',
                        text: '📄',
                        size: 'Large',
                      },
                    ],
                  },
                  {
                    type: 'Column',
                    width: 'stretch',
                    items: [
                      {
                        type: 'TextBlock',
                        text: fileName || 'Document',
                        weight: 'Bolder',
                        wrap: true,
                      },
                      {
                        type: 'TextBlock',
                        text: `${Math.round(fileSize / 1024)} KB`,
                        isSubtle: true,
                        size: 'Small',
                        wrap: true,
                      },
                    ],
                  },
                ],
              },
              {
                type: 'ActionSet',
                actions: [
                  {
                    type: 'Action.Submit',
                    title: 'Download',
                    data: {
                      action: 'download',
                      parsedData: {
                        name: fileName,
                        type: fileType,
                        size: fileSize,
                        data: documentData,
                        metadata: documentData?.metadata,
                      },
                    },
                  },
                  {
                    type: 'Action.Submit',
                    title: 'Preview',
                    data: {
                      action: 'preview',
                      parsedData: {
                        name: fileName,
                        type: fileType,
                        size: fileSize,
                        data: documentData,
                        metadata: documentData?.metadata,
                      },
                      originalFile: fileBase64
                        ? {
                            name: fileName,
                            type: fileType,
                            data: fileBase64,
                            size: fileSize,
                          }
                        : undefined,
                    },
                  },
                ],
              },
            ],
          };

          const adaptiveCardMessage = JSON.stringify({
            payload: adaptiveCard,
          });

          return {
            agentId,
            response: {
              id: parsedBody?.id ?? generateId(),
              content: adaptiveCardMessage,
              model: parsedBody?.model || 'document-processor',
              usage: parsedBody?.usage,
            },
            conversationId: newConversationId,
          };
        }

        // Default case - return regular agent response
        return {
          agentId,
          response: {
            id: parsedBody?.id ?? generateId(),
            content: content || '✅ Agent response completed',
            model: parsedBody?.model,
            usage: parsedBody?.usage,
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
  setAgentConversationHistory,
  resetChat,
  setAgentConversationId,
} = chatSlice.actions;

export default chatSlice.reducer;
