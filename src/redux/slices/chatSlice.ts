import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';

import { sanitizeFileName } from '@/utils';
import { createDocumentPreviewAdaptiveCard } from '@/utils/document-preview';
import type {
  ChatMessage,
  AgentChatsState,
  ChatState,
  FileAttachment,
  Agent,
} from '@/types';

// ============================================================================
// Type Definitions
// ============================================================================

interface RootState {
  auth: {
    token: string | null;
  };
  chat: {
    agentChats: AgentChatsState;
  };
}

interface SendAgentMessageArgs {
  agentId: string;
  message: string;
  orchestration_mode?: string;
  agent?: Agent;
  file?: File | null;
  conversationId?: string | null;
  fileAttachments?: FileAttachment[];
}

interface SendAgentMessageResponse {
  agentId: string;
  response: {
    id?: string;
    content: string;
    model?: string;
    usage?: UsageData;
    conversation_id?: string;
    conversationId?: string;
  };
  conversationId?: string | null;
}

interface UsageData {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
}

interface SSEEvent {
  id?: string;
  content?: string;
  message?: string;
  model?: string;
  conversation_id?: string;
  usage?: UsageData;
  event_type?: string;
  type?: string;
  done?: boolean;
  error?: string;
  event?: {
    type?: string;
    priority?: string;
    message?: string;
    node_id?: string;
    node_name?: string;
  };
  message_content?: {
    content?: string;
  };
  priority?: string;
  event_id?: string;
  timestamp?: string;
  flow_id?: string;
  execution_id?: string;
  node_id?: string;
  node_name?: string;
  status?: string;
  card_id?: string;
  card_summary?: string;
  visual_status?: string;
  adaptive_card?: unknown;
  progress_pct?: number;
  event_context?: unknown;
  data?: unknown;
}

interface DocumentData {
  metadata?: {
    viewType?: string;
    title?: string;
    type?: string;
    [key: string]: unknown;
  };
  error?: string;
  statusCode?: number;
  isNetworkError?: boolean;
  [key: string]: unknown;
}

interface NormalizePreviewResult {
  documentData: DocumentData | null;
  cleanedContent: string;
}

interface SelectContentResult {
  content: string;
  model?: string;
  conversationId?: string;
  usage?: UsageData;
}

interface AddUserMessagePayload {
  agentId: string;
  message: string;
  fileAttachments?: FileAttachment[];
}

interface AddAgentMessagePayload {
  agentId: string;
  response: {
    id?: string;
    content: string;
    model?: string;
    conversation_id?: string;
    conversationId?: string;
  };
}

interface AddFlowNotificationPayload {
  agentId: string;
  notification: SSEEvent;
}

interface AddAgentStreamEventPayload {
  agentId: string;
  event: SSEEvent;
}

interface UpdateAgentStreamingMessagePayload {
  agentId: string;
  content: string;
  id?: string;
  model?: string;
}

interface AddErrorMessagePayload {
  agentId: string;
  error: string;
}

interface SetCurrentQueryPayload {
  agentId: string;
  query: string;
}

interface SetAgentConversationHistoryPayload {
  agentId: string;
  messages?: ChatMessage[];
  conversationId?: string | null;
}

interface ResetChatPayload {
  agentId: string;
}

interface SetAgentConversationIdPayload {
  agentId: string;
  conversationId: string | null;
}

interface ChatSliceState {
  agentChats: AgentChatsState;
}

// ============================================================================
// Helper Functions
// ============================================================================

const generateId = (): string =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;

const initialState: ChatSliceState = {
  agentChats: {},
};

const ensureAgentState = (state: ChatSliceState, agentId: string): ChatState => {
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

const tryParseJson = (value: unknown): unknown | null => {
  if (typeof value !== 'string') return null;
  try {
    return JSON.parse(value);
  } catch (e) {
    return null;
  }
};

const extractJsonSubstring = (content: string): string | null => {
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

const normalizePreviewContent = (rawContent: string): NormalizePreviewResult => {
  if (!rawContent) return { documentData: null, cleanedContent: '' };
  const candidates: unknown[] = [];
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

  const previewCandidate = candidates.find(
    (c): c is DocumentData =>
      typeof c === 'object' &&
      c !== null &&
      'metadata' in c &&
      typeof c.metadata === 'object' &&
      c.metadata !== null &&
      'viewType' in c.metadata &&
      c.metadata.viewType === 'preview'
  );

  if (previewCandidate) {
    return { documentData: previewCandidate, cleanedContent: rawContent };
  }

  return { documentData: null, cleanedContent: rawContent };
};

const EMPTY_RESPONSE_FALLBACK =
  '⚠️ The agent did not return any content. Please try again or adjust your request.';

const convertFileToBase64 = async (file: File): Promise<string | null> => {
  if (!file) return null;
  return new Promise((resolve, reject) => {
    const fileReader = new FileReader();
    fileReader.readAsDataURL(file);
    fileReader.onload = () => resolve(fileReader.result as string);
    fileReader.onerror = (error) => reject(error);
  });
};

const parseSseLikeEvents = (rawBody: string): SSEEvent[] => {
  if (typeof rawBody !== 'string' || !rawBody.includes('data:')) return [];
  const events: SSEEvent[] = [];
  rawBody.split('\n').forEach((line) => {
    const trimmedLine = line.trim();
    if (trimmedLine.startsWith('data:')) {
      const dataStr = trimmedLine.substring(5).trim();
      if (!dataStr) return;
      try {
        events.push(JSON.parse(dataStr) as SSEEvent);
      } catch (eventParseError) {
        console.error('Failed to parse SSE data line:', eventParseError, dataStr);
      }
    }
  });
  return events;
};

const selectContentFromEvents = (
  events: SSEEvent[],
  normalizeFn: (content: string) => NormalizePreviewResult = normalizePreviewContent
): SelectContentResult => {
  const result: SelectContentResult = {
    content: '',
    model: undefined,
    conversationId: undefined,
    usage: undefined,
  };
  if (!Array.isArray(events) || events.length === 0) return result;

  const contentEvents = events.filter((ev) => typeof ev?.content === 'string' && ev.content.trim());

  // Prefer preview-bearing event content
  for (const ev of contentEvents) {
    const { documentData } = normalizeFn(ev.content!);
    if (documentData?.metadata?.viewType === 'preview') {
      result.content = ev.content!;
      result.model = ev.model || result.model;
      break;
    }
  }

  if (!result.content && contentEvents.length > 0) {
    const nonCompleteEvents = contentEvents.filter((ev) => ev.event_type !== 'stream_complete');
    const chosenEvent =
      nonCompleteEvents[nonCompleteEvents.length - 1] || contentEvents[contentEvents.length - 1];
    result.content = chosenEvent?.content || result.content;
    result.model = chosenEvent?.model || result.model;
  }

  const convEvent = events.find((ev) => ev?.conversation_id);
  if (convEvent?.conversation_id) {
    result.conversationId = convEvent.conversation_id;
  }

  const usageEvent = events.find((ev) => ev?.usage);
  if (usageEvent?.usage) {
    result.usage = usageEvent.usage;
  }

  return result;
};

// ============================================================================
// Async Thunks
// ============================================================================

export const sendAgentMessage = createAsyncThunk<
  SendAgentMessageResponse,
  SendAgentMessageArgs,
  { state: RootState; rejectValue: { agentId: string; error: string } }
>(
  'chat/sendAgentMessage',
  async (
    { agentId, message, orchestration_mode = 'buffer', agent, file = null },
    { rejectWithValue, dispatch, getState }
  ) => {
    try {
      const baseUrl = (import.meta.env.VITE_BACKEND_BASE_URL as string) || 'http://localhost:8080';
      const state = getState();
      const token = state.auth.token;
      const existingConversationId = state.chat?.agentChats?.[agentId]?.conversationId ?? null;
      const isFlowAgent = agent?.isFlow === true;

      // Handle file uploads through flow execution API
      if (isFlowAgent && file) {
        let documentData: DocumentData | null = null;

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
            const reader = response.body!.getReader();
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
                    const parsed = JSON.parse(data) as SSEEvent;

                    // Handle resume_json_preview event specifically
                    if (parsed.event?.type === 'resume_json_preview') {
                      dispatch(addFlowNotification({ agentId, notification: parsed }));

                      // Extract document data from resume_json_preview notification
                      if (parsed.message_content?.content) {
                        try {
                          documentData = JSON.parse(parsed.message_content.content) as DocumentData;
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
          const errorMessage = `Error calling flow execution API: ${(error as Error).message}`;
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
          let errorMessage: string;
          let helpText: string;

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
        const fileBase64 = await convertFileToBase64(file);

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

        const reader = response.body!.getReader();
        const decoder = new TextDecoder();
        let hasReceivedData = false;
        let buffer = '';

        const processStream = async (): Promise<SendAgentMessageResponse> => {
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
                  // const eventType = line.substring(6).trim();
                  continue;
                }

                if (line.startsWith('data:')) {
                  const data = line.substring(5).trim();

                  if (data === '[DONE]') {
                    // Stream completed
                    break;
                  }

                  try {
                    const parsed = JSON.parse(data) as SSEEvent;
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
                          data: parsed.data,
                        } as any,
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

        const hasFileUpload = Boolean(file);
        let requestBody: FormData | string;
        const headers: Record<string, string> = {
          Authorization: `Bearer ${token}`,
        };

        if (hasFileUpload) {
          const formData = new FormData();
          if (message) {
            formData.append('message', message);
          }
          formData.append('orchestration_mode', orchestration_mode);
          formData.append('files', file!, sanitizeFileName(file!.name));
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

          const reader = response.body!.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let fullResponse = '';
          let lastMessageId: string | null = null;
          let lastModel: string | null = null;
          let usageData: UsageData | null = null;
          let newConversationId: string | null = existingConversationId;

          const processAgentStream = async (): Promise<SendAgentMessageResponse> => {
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
                      const parsed = JSON.parse(data) as SSEEvent;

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
                            } as any,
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
                            id: lastMessageId ?? undefined,
                            model: lastModel ?? undefined,
                          })
                        );
                      }

                      if (
                        eventType === 'agent_response_complete' ||
                        eventType === 'final_response' ||
                        parsed.done === true
                      ) {
                        const { documentData } = normalizePreviewContent(fullResponse);
                        if (documentData?.metadata?.viewType === 'preview') {
                          const metadata = documentData?.metadata || {};
                          const adaptiveCard = createDocumentPreviewAdaptiveCard({
                            documentData,
                            metadata,
                          });

                          return {
                            agentId,
                            response: {
                              id: lastMessageId ?? generateId(),
                              content: JSON.stringify({ payload: adaptiveCard }),
                              model: lastModel || 'document-processor',
                              usage: usageData ?? undefined,
                            },
                            conversationId: newConversationId,
                          };
                        }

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
                            model: lastModel ?? undefined,
                            usage: usageData ?? undefined,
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
              const { documentData } = normalizePreviewContent(fullResponse);
              if (documentData?.metadata?.viewType === 'preview') {
                const metadata = documentData?.metadata || {};
                const adaptiveCard = createDocumentPreviewAdaptiveCard({
                  documentData,
                  metadata,
                });

                return {
                  agentId,
                  response: {
                    id: lastMessageId ?? generateId(),
                    content: JSON.stringify({ payload: adaptiveCard }),
                    model: lastModel || 'document-processor',
                    usage: usageData ?? undefined,
                  },
                  conversationId: newConversationId,
                };
              }

              return {
                agentId,
                response: {
                  id: lastMessageId ?? generateId(),
                  content: fullResponse || EMPTY_RESPONSE_FALLBACK,
                  model: lastModel ?? undefined,
                  usage: usageData ?? undefined,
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

        const response = await fetch(streamEndpoint, {
          method: 'POST',
          headers,
          body: requestBody,
        });

        const rawBody = await response.text();
        let parsedBody: any = null;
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

        if (!response.ok) {
          const errorMessage =
            parsedBody?.message ||
            parsedBody?.error ||
            `Agent message failed: ${response.statusText}`;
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
          let fileName = metadata?.title || file?.name || 'document.pdf';
          const fileSize = file?.size || 0;
          const fileType =
            metadata?.type === 'resume' ? 'application/pdf' : file?.type || 'application/pdf';

          // Get original file base64 if available from file object
          let fileBase64: string | null = null;
          if (file) {
            try {
              fileBase64 = await convertFileToBase64(file);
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
            originalFileBase64: fileBase64 ?? undefined,
          });

          const adaptiveCardMessage = JSON.stringify({
            payload: adaptiveCard,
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
        (error as any)?.response?.data?.message ??
        (error as Error)?.message ??
        'Unable to send message. Please try again.';
      return rejectWithValue({ agentId, error: messageText });
    }
  }
);

// ============================================================================
// Slice Definition
// ============================================================================

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    addUserMessage(state, action: PayloadAction<AddUserMessagePayload>) {
      const { agentId, message, fileAttachments } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: generateId(),
        sender: 'user',
        data: message,
        model: undefined,
        error: false,
        fileAttachments: fileAttachments || [],
      });
    },
    addAgentMessage(state, action: PayloadAction<AddAgentMessagePayload>) {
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
    addFlowNotification(state, action: PayloadAction<AddFlowNotificationPayload>) {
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
        notification?.message_content?.content ||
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
    addAgentStreamEvent(state, action: PayloadAction<AddAgentStreamEventPayload>) {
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
    updateAgentStreamingMessage(state, action: PayloadAction<UpdateAgentStreamingMessagePayload>) {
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
    addErrorMessage(state, action: PayloadAction<AddErrorMessagePayload>) {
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
    setCurrentQuery(state, action: PayloadAction<SetCurrentQueryPayload>) {
      const { agentId, query } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.currentQuery = query;
    },
    setAgentConversationHistory(state, action: PayloadAction<SetAgentConversationHistoryPayload>) {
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
    resetChat(state, action: PayloadAction<ResetChatPayload>) {
      const { agentId } = action.payload;
      state.agentChats[agentId] = {
        messages: [],
        currentQuery: '',
        status: 'idle',
        error: null,
        conversationId: null,
      };
    },
    setAgentConversationId(state, action: PayloadAction<SetAgentConversationIdPayload>) {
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
            model: undefined,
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
