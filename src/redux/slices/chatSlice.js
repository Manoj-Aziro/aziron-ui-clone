import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { sanitizeFileName } from '@/utils';
import { createDocumentPreviewAdaptiveCard } from '@/utils/document-preview';
import {
  trackDocumentFormattingSuccess,
  trackDocumentFormattingFailure,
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
      currentUploadMessageId: null,
    };
  }
  return state.agentChats[agentId];
};

const tryParseJson = (value) => {
  if (typeof value !== 'string') return null;
  try {
    return JSON.parse(value);
  } catch (e) {
    return null;
  }
};

const extractJsonSubstring = (content) => {
  if (typeof content !== 'string') return null;
  const start = content.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let end = -1;
  for (let i = start; i < content.length; i += 1) {
    const char = content[i];
    if (char === '{') depth += 1;
    if (char === '}') depth -= 1;
    if (depth === 0) {
      end = i;
      break;
    }
  }
  if (end === -1) return null;
  return content.slice(start, end + 1);
};

const extractToolCallReasoning = (content) => {
  if (typeof content !== 'string') return null;

  const codeBlockRegex = /```json\s*([\s\S]*?)```/gi;
  let match = codeBlockRegex.exec(content);
  while (match) {
    const block = match[1]?.trim();
    const parsed = tryParseJson(block);
    if (parsed?.tool_calls && typeof parsed.reasoning === 'string') {
      return parsed.reasoning;
    }
    match = codeBlockRegex.exec(content);
  }

  const substring = extractJsonSubstring(content);
  const parsedSubstring = tryParseJson(substring);
  if (parsedSubstring?.tool_calls && typeof parsedSubstring.reasoning === 'string') {
    return parsedSubstring.reasoning;
  }

  return null;
};

const normalizePreviewContent = (rawContent) => {
  if (!rawContent) return { documentData: null, cleanedContent: '' };
  const candidates = [];
  const trimmed = rawContent.trim();
  const containsPreviewFlag =
    typeof rawContent === 'string' &&
    rawContent.includes('"viewType"') &&
    rawContent.includes('"preview"');

  // Full string parse
  const parsedFull = tryParseJson(trimmed);
  if (parsedFull) {
    candidates.push(parsedFull);
  }

  // Code block matches
  const codeBlockRegex = /```json\s*([\s\S]*?)```/gi;
  let match = codeBlockRegex.exec(rawContent);
  while (match) {
    const block = match[1]?.trim();
    const parsedBlock = tryParseJson(block);
    if (parsedBlock) {
      candidates.push(parsedBlock);
    }
    match = codeBlockRegex.exec(rawContent);
  }

  // Substring between first/last brace
  const braceSubstring = extractJsonSubstring(rawContent);
  const parsedSubstring = tryParseJson(braceSubstring);
  if (parsedSubstring) {
    candidates.push(parsedSubstring);
  }

  // Fallback: attempt to parse the last code block with trailing backticks stripped
  if (!parsedFull && !parsedSubstring && candidates.length === 0) {
    const cleaned = trimmed.replace(/^```json\s*/i, '').replace(/\s*```$/, '');
    const parsedCleaned = tryParseJson(cleaned);
    if (parsedCleaned) {
      candidates.push(parsedCleaned);
    }
  }

  if (!candidates.length) {
    // Last-resort recovery: if the string clearly contains preview markers, try a permissive cleanup.
    if (containsPreviewFlag) {
      const stripped = rawContent
        .replace(/```json\s*/gi, '')
        .replace(/```\s*$/g, '')
        .replace(/\\"/g, '"')
        .replace(/\\n/g, '\n')
        .trim();
      const recovered = tryParseJson(stripped);
      if (recovered) {
        candidates.push(recovered);
      }
    }
  }

  if (!candidates.length) {
    return { documentData: null, cleanedContent: rawContent };
  }

  const previewCandidate = candidates.find((c) => c?.metadata?.viewType === 'preview');
  if (previewCandidate) {
    return { documentData: previewCandidate, cleanedContent: rawContent };
  }

  return { documentData: null, cleanedContent: rawContent };
};

const EMPTY_RESPONSE_FALLBACK =
  '⚠️ The agent did not return any content. Please try again or adjust your request.';

const convertFileToBase64 = async (file) => {
  if (!file) return null;
  return new Promise((resolve, reject) => {
    const fileReader = new FileReader();
    fileReader.readAsDataURL(file);
    fileReader.onload = () => resolve(fileReader.result);
    fileReader.onerror = (error) => reject(error);
  });
};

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

const selectContentFromEvents = (events, normalizeFn = normalizePreviewContent) => {
  const result = {
    content: '',
    model: undefined,
    conversationId: undefined,
    usage: undefined,
    metadata: undefined,
  };
  if (!Array.isArray(events) || events.length === 0) return result;

  const contentEvents = events.filter((ev) => typeof ev?.content === 'string' && ev.content.trim());

  // Prefer preview-bearing event content
  for (const ev of contentEvents) {
    const { documentData } = normalizeFn(ev.content);
    if (documentData?.metadata?.viewType === 'preview') {
      result.content = ev.content;
      result.model = ev.model || result.model;
      result.metadata = ev.metadata || result.metadata;
      break;
    }
  }

  if (!result.content && contentEvents.length > 0) {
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
    { rejectWithValue, dispatch, getState, signal }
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

            // Listen to abort signal from thunk
            if (signal) {
              signal.addEventListener('abort', () => {
                xhr.abort();
              });
            }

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

        // Handle missing or error document data by creating error response
        const rawFileName = firstFile?.name || 'document.pdf';
        const fileType = firstFile?.type || 'application/pdf';
        const fileSize = firstFile?.size || 0;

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

          // Determine error type for analytics
          let errorType = 'unknown';
          if (isNetworkError) {
            errorType = 'network';
          } else if (documentData?.statusCode) {
            errorType = 'server';
          } else {
            errorType = 'parsing';
          }

          // Track document formatting failure
          trackDocumentFormattingFailure({
            fileName,
            fileType,
            fileSize,
            agentId,
            errorMessage: errorDetails,
            errorType,
          });

          return {
            agentId,
            response: {
              content: JSON.stringify({ payload: errorCard }),
              model: 'document-processor-error',
            },
            conversationId: existingConversationId,
          };
        }

        // Convert first file to base64 for preview
        const fileBase64 = await convertFileToBase64(firstFile);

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

        // Track document formatting success
        trackDocumentFormattingSuccess({
          fileName,
          fileType,
          fileSize,
          agentId,
          model: 'document-processor',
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

      // Flow agent without file upload
      if (isFlowAgent) {
        // Execute flow with SSE streaming using fetch
        const response = await fetch(`${baseUrl}/api/v1/flows/${agentId}/execute/stream`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ variables: { user_prompt: message } }),
          signal, // Pass abort signal to fetch for proper cancellation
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
            signal, // Pass abort signal to fetch for proper cancellation
          });

          if (!response.ok) {
            throw new Error(`Agent streaming failed: ${response.statusText}`);
          }

          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let lastMessageId = null;
          let lastMessageEventId = null; // Track last ID from message events only
          let lastModel = null;
          let usageData = null;
          let newConversationId = existingConversationId;
          const messageBuffers = {};
          const resolveEventId = (parsed, eventType, fallbackConversationId, lastEventId) => {
            const rawId =
              typeof parsed?.id === 'string'
                ? parsed.id.trim()
                : parsed?.id != null
                  ? String(parsed.id)
                  : '';
            if (rawId) return rawId;
            if (parsed?.event_id) return parsed.event_id;
            const convoId = parsed?.conversation_id || fallbackConversationId;
            if (convoId && parsed?.timestamp) {
              return `${convoId}:${eventType}:${parsed.timestamp}`;
            }
            if (parsed?.timestamp) {
              return `${eventType}:${parsed.timestamp}`;
            }
            return lastEventId || null;
          };

          const getMessageBuffer = (messageId) =>
            messageId && typeof messageBuffers[messageId] === 'string'
              ? messageBuffers[messageId]
              : '';

          const setMessageBuffer = (messageId, value) => {
            if (!messageId) return;
            messageBuffers[messageId] = value;
          };

          const processAgentStream = async () => {
            try {
              while (true) {
                const { done, value } = await reader.read();

                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || ''; // Keep incomplete line in buffer

                for (const line of lines) {
                  const trimmedLine = line.trim();
                  if (!trimmedLine || trimmedLine.startsWith(':') || trimmedLine.startsWith('event:')) {
                    continue;
                  }

                  let payload = null;
                  if (trimmedLine.startsWith('data:')) {
                    const data = trimmedLine.substring(5).trim();
                    if (data === '[DONE]') {
                      break;
                    }
                    payload = data;
                  } else {
                    payload = trimmedLine;
                  }

                  if (!payload) continue;

                  try {
                    const parsed = JSON.parse(payload);
                    const eventType = parsed.event_type || parsed.type;

                      // Store the previous message event ID before updating
                      const previousMessageEventId = lastMessageEventId;
                      const effectiveEventId = resolveEventId(
                        parsed,
                        eventType,
                        newConversationId,
                        lastMessageEventId
                      );


                      // Check if this event type should create a chat message
                      const isMessageEvent =
                        eventType === 'agent_response_chunk' ||
                        eventType === 'agent_continuation_chunk' ||
                        eventType === 'thinking' ||
                        eventType === 'agent_thinking' ||
                        eventType === 'agent_response_complete' ||
                        eventType === 'final_response';

                      // Detect if message ID has changed (only for message events)
                      const messageIdChanged =
                        isMessageEvent &&
                        lastMessageEventId &&
                        effectiveEventId &&
                        effectiveEventId !== lastMessageEventId;

                      // If message ID changed, mark previous message complete
                      if (messageIdChanged) {
                        const previousContent = getMessageBuffer(previousMessageEventId);

                        if (previousMessageEventId && previousContent.length > 0) {
                          // Mark the previous message as complete
                          dispatch(
                            updateAgentStreamingMessage({
                              agentId,
                              content: previousContent,
                              id: previousMessageEventId,
                              model: lastModel,
                              markComplete: true,
                            })
                          );
                        }
                      }

                      // Update lastMessageId for all events (for conversation tracking)
                      if (effectiveEventId) lastMessageId = effectiveEventId;

                      // Update lastMessageEventId only for message events
                      if (effectiveEventId && isMessageEvent) lastMessageEventId = effectiveEventId;
                      if (parsed.model) lastModel = parsed.model;
                      if (parsed.conversation_id) newConversationId = parsed.conversation_id;
                      if (parsed.usage) usageData = parsed.usage;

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

                      // Only accumulate content for events that should create chat messages
                      // Skip tool execution events, stream_complete, etc.
                      let chunkContent =
                        typeof parsed.content === 'string'
                          ? parsed.content
                          : typeof parsed.message === 'string'
                            ? parsed.message
                            : '';

                      const toolReasoning = extractToolCallReasoning(chunkContent);
                      if (toolReasoning) {
                        chunkContent = toolReasoning;
                      }

                      if (chunkContent && isMessageEvent) {
                        const bufferId = effectiveEventId || lastMessageEventId;
                        const previousContent = getMessageBuffer(bufferId);
                        const nextContent = toolReasoning
                          ? chunkContent
                          : previousContent + chunkContent;
                        setMessageBuffer(bufferId, nextContent);
                      }

                      const currentMessageId = effectiveEventId || lastMessageEventId;
                      const currentMessageContent = getMessageBuffer(currentMessageId);


                      // Create/update message for content-bearing events
                      if (
                        (eventType === 'agent_response_chunk' ||
                          eventType === 'agent_continuation_chunk' ||
                          eventType === 'thinking' ||
                          eventType === 'agent_thinking' ||
                          eventType === 'agent_response_complete' ||
                          eventType === 'final_response') &&
                        chunkContent &&
                        currentMessageContent.length > 0
                      ) {
                        dispatch(
                          updateAgentStreamingMessage({
                            agentId,
                            content: currentMessageContent,
                            id: currentMessageId || lastMessageId,
                            model: lastModel,
                            markComplete:
                              eventType === 'agent_response_complete' ||
                              eventType === 'final_response',
                          })
                        );
                      }

                      if (
                        eventType === 'agent_response_complete' ||
                        eventType === 'final_response' ||
                        parsed.done === true
                      ) {
                        // For final_response, check if it has different content than accumulated chunks
                        const finalContent = parsed.content || parsed.message || '';
                        const responseMessageId =
                          effectiveEventId || previousMessageEventId || lastMessageEventId;
                        const responseBuffer = getMessageBuffer(responseMessageId);
                        const hasDifferentContent =
                          eventType === 'final_response' &&
                          finalContent &&
                          finalContent !== responseBuffer &&
                          responseBuffer.length > 0;


                        // If final_response has different content, mark streaming message as complete first
                        // Use previousMessageEventId to update the correct streaming message
                        if (hasDifferentContent && previousMessageEventId) {
                          dispatch(
                            updateAgentStreamingMessage({
                              agentId,
                              content: responseBuffer,
                              id: previousMessageEventId,
                              model: lastModel,
                              markComplete: true,
                            })
                          );
                        }

                        // Determine the content and ID for the final message
                        const responseContent = hasDifferentContent
                          ? finalContent
                          : (responseBuffer ||
                              chunkContent ||
                              finalContent ||
                              EMPTY_RESPONSE_FALLBACK);

                        // Use effective event ID for final_response with different content, otherwise use previous streaming ID
                        const responseId = hasDifferentContent
                          ? (effectiveEventId || generateId())
                          : (responseMessageId || generateId());


                        const { documentData } = normalizePreviewContent(responseContent);
                        if (documentData?.metadata?.viewType === 'preview') {
                          const metadata = documentData?.metadata || {};
                          const adaptiveCard = createDocumentPreviewAdaptiveCard({
                            documentData,
                            metadata,
                          });

                          // Track document formatting success (streaming)
                          trackDocumentFormattingSuccess({
                            fileName: metadata?.title || 'document',
                            fileType: metadata?.type || 'unknown',
                            fileSize: metadata?.size || 0,
                            agentId,
                            model: lastModel || 'document-processor',
                          });

                          return {
                            agentId,
                            response: {
                              id: responseId,
                              content: JSON.stringify({ payload: adaptiveCard }),
                              model: lastModel || 'document-processor',
                              usage: usageData,
                            },
                            conversationId: newConversationId,
                          };
                        }

                        return {
                          agentId,
                          response: {
                            id: responseId,
                            content: responseContent,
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
                    console.error('Failed to parse agent stream data:', parseError, payload);
                  }
                }
              }

              // Stream ended normally
              const tailMessageId = lastMessageEventId || lastMessageId;
              const tailContent = getMessageBuffer(tailMessageId);
              const { documentData } = normalizePreviewContent(tailContent);
              if (documentData?.metadata?.viewType === 'preview') {
                const metadata = documentData?.metadata || {};
                const adaptiveCard = createDocumentPreviewAdaptiveCard({
                  documentData,
                  metadata,
                });

                // Track document formatting success (stream end)
                trackDocumentFormattingSuccess({
                  fileName: metadata?.title || 'document',
                  fileType: metadata?.type || 'unknown',
                  fileSize: metadata?.size || 0,
                  agentId,
                  model: lastModel || 'document-processor',
                });

                return {
                  agentId,
                  response: {
                    id: lastMessageId ?? generateId(),
                    content: JSON.stringify({ payload: adaptiveCard }),
                    model: lastModel || 'document-processor',
                    usage: usageData,
                  },
                  conversationId: newConversationId,
                };
              }

              return {
                agentId,
                response: {
                  id: lastMessageId ?? generateId(),
                  content: tailContent || EMPTY_RESPONSE_FALLBACK,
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

        const { documentData } = normalizePreviewContent(content);

        if (documentData?.metadata?.viewType === 'preview') {
          const metadata = documentData?.metadata || {};
          const firstFile = files && files.length > 0 ? files[0] : null;
          let fileName = metadata?.title || firstFile?.name || 'document.pdf';
          const fileSize = metadata?.size || 0;
          const fileType =
            metadata?.type === 'resume' ? 'application/pdf' : firstFile?.type || 'application/pdf';

          // Get original file base64 if available from file object
          let fileBase64 = null;
          if (firstFile) {
            try {
              fileBase64 = await convertFileToBase64(firstFile);
            } catch (readError) {
              console.error('Failed to read file as base64:', readError);
            }
          }

          const adaptiveCard = createDocumentPreviewAdaptiveCard({
            documentData,
            metadata,
            fileName,
            fileSize,
            fileType,
            originalFileBase64: fileBase64,
          });

          const adaptiveCardMessage = JSON.stringify({
            payload: adaptiveCard,
          });

          // Track document formatting success (file upload)
          trackDocumentFormattingSuccess({
            fileName,
            fileType,
            fileSize,
            agentId,
            model: model || 'document-processor',
          });

          return {
            agentId,
            response: {
              id: parsedBody?.id ?? generateId(),
              content: adaptiveCardMessage,
              model: model || 'document-processor',
              usage,
            },
            conversationId: newConversationId,
          };
        }

        // Default case - return regular agent response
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
        metadata: {
          ...(response?.metadata ?? {}),
          streaming: false,
          animate: true,
        },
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
            animate: true,
          },
        });
      }
    },
    updateAgentStreamingMessage(state, action) {
      const { agentId, content, id, model, markComplete } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Find existing streaming message or create new one
      let streamingMessage = agentState.messages.find(
        (msg) => msg.sender === 'agent' && msg.id === id
      );


      if (streamingMessage) {
        // Update existing message
        streamingMessage.data = content;
        streamingMessage.model = model;

        // If markComplete is true, set streaming to false
        if (markComplete) {
          if (streamingMessage.metadata) {
            streamingMessage.metadata.streaming = false;
          }
        }
      } else {
        // Create new streaming message
        agentState.messages.push({
          id: id || generateId(),
          sender: 'agent',
          data: content,
          model: model || 'streaming',
          error: false,
          metadata: {
            streaming: markComplete ? false : true,
            animate: true,
            timestamp: new Date().toISOString(),
          },
        });
      }
    },
    updateFileUploadProgress(state, action) {
      const { agentId, fileAttachments } = action.payload;
      const agentState = ensureAgentState(state, agentId);

      // Find the message with the tracked upload ID (not just any last user message)
      const currentUploadMessageId = agentState.currentUploadMessageId;
      if (currentUploadMessageId) {
        const targetMessage = agentState.messages.find((msg) => msg.id === currentUploadMessageId);

        if (targetMessage && targetMessage.fileAttachments) {
          // Update file attachments with progress
          targetMessage.fileAttachments = fileAttachments;
        }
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
        currentUploadMessageId: null,
      };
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

        if (message?.trim() || fileAttachments) {
          const messageId = generateId();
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
        const currentConversationId = agentState.conversationId ?? null;

        if (
          currentConversationId &&
          targetConversationId &&
          currentConversationId !== targetConversationId
        ) {
          return;
        }

        // Find existing streaming message and update it, or add new message
        const messageId = response?.id ?? generateId();
        const existingMessageIndex = agentState.messages.findIndex(
          (msg) => msg.id === messageId && msg.sender === 'agent'
        );


        if (existingMessageIndex !== -1) {
          // Update existing streaming message
          agentState.messages[existingMessageIndex] = {
            ...agentState.messages[existingMessageIndex],
            data: response?.content ?? '',
            model: response?.model ?? undefined,
            error: false,
            metadata: {
              ...agentState.messages[existingMessageIndex].metadata,
              streaming: false,
            },
          };
        } else {
          // Add new message
          agentState.messages.push({
            id: messageId,
            sender: 'agent',
            data: response?.content ?? '',
            model: response?.model ?? undefined,
            error: false,
            metadata: {
              streaming: false,
              animate: true,
            },
          });
        }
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
            arg: { agentId, message, files, fileAttachments },
            aborted,
          },
          error,
        } = action;
        const agentState = ensureAgentState(state, agentId);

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
  stopMessage,
  setAgentConversationId,
} = chatSlice.actions;

export default chatSlice.reducer;
