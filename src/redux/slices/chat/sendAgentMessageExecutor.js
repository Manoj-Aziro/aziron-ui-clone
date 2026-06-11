import { authFetch, getValidAccessToken } from '@/lib/apiClient';
import { sanitizeFileName } from '@/utils';
import { convertVaultMentions } from '@/utils/vault-mentions';
import {
  buildFlowCompletionResponse,
  extractFlowEventState,
  FLOW_COMPLETION_MESSAGES,
} from '@/utils/flow-completion';
import { resolveFlowEventType } from '@/utils/flow-util';

import {
  buildDocumentPreviewPayload,
  normalizePreviewContent,
  parseSseLikeEvents,
  selectContentFromEvents,
} from './preview-utils';
import { createMessageId, EMPTY_RESPONSE_FALLBACK } from './shared';

const AGENT_STREAM_EVENT_TYPES = new Set([
  'thinking',
  'agent_thinking',
  'tool_execution_start',
  'tool_start',
  'tool_complete',
  'tool_execution_complete',
  'vector_search_start',
  'vector_search_progress',
  'vector_search_complete',
]);

const parseAgentStreamLine = (line) => {
  if (!line.trim() || line.startsWith(':')) {
    return { skip: true };
  }

  let data = line.trim();
  if (line.startsWith('data:')) {
    data = line.substring(5).trim();
  } else if (data === '[DONE]') {
    return { stopChunk: true };
  } else if (!data.startsWith('{')) {
    console.warn('Skipping non-JSON line in agent stream:', data);
    return { skip: true };
  }

  return { data };
};

const applyAgentStreamMetadata = ({ parsed, streamState }) => {
  const eventType = parsed.event_type;
  if (eventType === 'create_conversation' && parsed.conversation_id) {
    streamState.newConversationId = parsed.conversation_id;
    return true;
  }
  if (eventType === 'stream_complete' && parsed.conversation_id) {
    streamState.newConversationId = streamState.newConversationId || parsed.conversation_id;
    return true;
  }

  if (parsed.id) streamState.lastMessageId = parsed.id;
  if (parsed.model) streamState.lastModel = parsed.model;
  if (parsed.usage) streamState.usageData = parsed.usage;
  return false;
};

const getAgentStreamContent = (parsed) => {
  if (typeof parsed.content === 'string') {
    return parsed.content;
  }
  return typeof parsed.message === 'string' ? parsed.message : '';
};

const buildAgentStreamResult = ({ agentId, content, fallbackContent, streamState }) => {
  const { documentData } = normalizePreviewContent(content);
  if (documentData?.metadata?.viewType === 'preview') {
    const metadata = documentData?.metadata || {};
    const previewPayload = buildDocumentPreviewPayload({
      documentData,
      metadata,
      fileName: metadata?.title,
      fileType: metadata?.type,
      fileSize: metadata?.size,
    });

    return {
      agentId,
      response: {
        id: streamState.lastMessageId ?? createMessageId(),
        content: JSON.stringify(previewPayload),
        model: streamState.lastModel || 'document-processor',
        usage: streamState.usageData,
      },
      conversationId: streamState.newConversationId,
    };
  }

  return {
    agentId,
    response: {
      id: streamState.lastMessageId ?? createMessageId(),
      content: fallbackContent,
      model: streamState.lastModel,
      usage: streamState.usageData,
    },
    conversationId: streamState.newConversationId,
  };
};

const notifyAgentStreamMetadataEvent = ({
  activeRequestId,
  agentId,
  eventType,
  notifyAgentStreamEvent,
  parsed,
}) => {
  notifyAgentStreamEvent?.({
    agentId,
    requestId: activeRequestId,
    event: {
      ...parsed,
      eventType,
    },
  });
};

const handleParsedAgentStreamEvent = ({
  activeRequestId,
  agentId,
  notifyAgentStreamEvent,
  parsed,
  streamState,
}) => {
  const eventType = parsed.event_type;
  if (applyAgentStreamMetadata({ parsed, streamState })) {
    return null;
  }

  if (AGENT_STREAM_EVENT_TYPES.has(eventType)) {
    notifyAgentStreamMetadataEvent({
      activeRequestId,
      agentId,
      eventType,
      notifyAgentStreamEvent,
      parsed,
    });
    return null;
  }

  const chunkContent = getAgentStreamContent(parsed);
  if (chunkContent) {
    streamState.fullResponse += chunkContent;
  }

  if (
    eventType === 'agent_response_complete' ||
    eventType === 'final_response' ||
    parsed.done === true
  ) {
    return buildAgentStreamResult({
      agentId,
      content: streamState.fullResponse,
      fallbackContent:
        streamState.fullResponse ||
        chunkContent ||
        parsed.content ||
        parsed.message ||
        EMPTY_RESPONSE_FALLBACK,
      streamState,
    });
  }

  if (eventType === 'error' || parsed.error) {
    throw new Error(parsed.error || parsed.content || 'Agent streaming failed');
  }

  return null;
};

const processAgentStreamLine = ({
  activeRequestId,
  agentId,
  line,
  notifyAgentStreamEvent,
  streamState,
}) => {
  const parsedLine = parseAgentStreamLine(line);
  if (parsedLine.skip || parsedLine.stopChunk) {
    return parsedLine;
  }

  try {
    const parsed = JSON.parse(parsedLine.data);
    return {
      result: handleParsedAgentStreamEvent({
        activeRequestId,
        agentId,
        notifyAgentStreamEvent,
        parsed,
        streamState,
      }),
    };
  } catch (parseError) {
    console.error('Failed to parse agent stream data:', parseError, parsedLine.data);
    return {};
  }
};

const shouldShowFlowNotification = (parsed) => {
  const priority = parsed.event?.priority || parsed.priority || '';
  return (
    priority === 'high' ||
    priority === 'medium' ||
    parsed.message?.show_in_conversation === true ||
    parsed.event?.show_in_conversation === true
  );
};

const buildFlowExecutionResult = ({ agentId, response, conversationId }) => ({
  agentId,
  response,
  conversationId,
});

const parseFlowStreamLine = (line) => {
  if (!line.trim() || line.startsWith(':') || line.startsWith('event:')) {
    return { skip: true };
  }
  if (!line.startsWith('data:')) {
    return { skip: true };
  }

  const data = line.substring(5).trim();
  return data === '[DONE]' ? { stopChunk: true } : { data };
};

const handleParsedFlowStreamEvent = ({
  agentId,
  conversationId,
  notifyFlowNotification,
  parsed,
  flowStateRef,
}) => {
  const flowEventType = resolveFlowEventType(parsed);
  const flowEventState = extractFlowEventState(parsed, flowEventType);
  if (flowStateRef) {
    if (flowEventState.flowStatus) {
      flowStateRef.flowStatus = flowEventState.flowStatus;
    }
    if (flowEventState.errorMessage) {
      flowStateRef.errorMessage = flowEventState.errorMessage;
    }
  }

  if (parsed.event?.type === 'resume_json_preview') {
    notifyFlowNotification?.({ agentId, notification: parsed });
    return null;
  }
  if (parsed.type === 'notification') {
    if (shouldShowFlowNotification(parsed)) {
      notifyFlowNotification?.({ agentId, notification: parsed });
    }
    return null;
  }
  if (
    flowEventType === 'flow_failed' ||
    flowEventType === 'flow_error' ||
    parsed.status?.flow_status === 'failed'
  ) {
    return buildFlowExecutionResult({
      agentId,
      response: buildFlowCompletionResponse({
        flowStatus: 'failed',
        errorMessage: flowStateRef?.errorMessage,
        data: parsed,
      }),
      conversationId,
    });
  }
  if (parsed.type === 'complete' || parsed.status === 'completed') {
    return buildFlowExecutionResult({
      agentId,
      response: buildFlowCompletionResponse({
        flowStatus: flowStateRef?.flowStatus || 'completed',
        data: parsed,
      }),
      conversationId,
    });
  }
  if (parsed.type === 'error') {
    throw new Error(parsed.error || 'Flow execution failed');
  }

  return null;
};

const processFlowStreamLine = ({ agentId, conversationId, line, notifyFlowNotification, flowStateRef }) => {
  const parsedLine = parseFlowStreamLine(line);
  if (parsedLine.skip || parsedLine.stopChunk) {
    return parsedLine;
  }

  try {
    const parsed = JSON.parse(parsedLine.data);
    const result = handleParsedFlowStreamEvent({
      agentId,
      conversationId,
      notifyFlowNotification,
      parsed,
      flowStateRef,
    });
    return { hasReceivedData: true, result };
  } catch (parseError) {
    console.error('Failed to parse SSE data:', parseError, parsedLine.data);
    return {};
  }
};

export async function executeSendAgentMessage(
  {
    agentId,
    message,
    orchestration_mode = 'buffer',
    agent,
    files = null,
    fileAttachments: _fileAttachments = null,
    onUploadProgress = null,
    vaultKeys = null,
  },
  { getState, signal },
  { notifyFlowNotification, notifyAgentStreamEvent } = {}
) {
  // Convert display format (/VARIABLE) to API format ({{VARIABLE}})
  // Only converts valid vault mentions, not URLs or file paths
  const apiMessage = convertVaultMentions(message, vaultKeys);

  const baseUrl = import.meta.env.VITE_BACKEND_BASE_URL || 'http://localhost:8080';
  const state = getState();
  const existingConversationId = state.chat?.agentChats?.[agentId]?.conversationId ?? null;
  const activeRequestId = state.chat?.agentChats?.[agentId]?.activeRequestId ?? null;
  const isFlowAgent = agent?.isFlow === true;
  const firstFile = files && files.length > 0 ? files[0] : null;

  // Handle file uploads through flow execution API
  if (isFlowAgent && files && files.length > 0) {
    let documentData = null;

    // Call the flow execution API to get document data
    try {
      const token = await getValidAccessToken();

      // Prepare FormData with the required parameters
      const apiFormData = new FormData();
      apiFormData.append('embedding_provider', 'openai');
      apiFormData.append('embedding_model', 'text-embedding-3-large');
      apiFormData.append('user_request', apiMessage || '');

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
        const abortUpload = () => {
          xhr.abort();
        };
        const cleanupAbortListener = () => {
          signal?.removeEventListener('abort', abortUpload);
        };

        // Listen to abort signal from thunk
        if (signal) {
          if (signal.aborted) {
            reject(new Error('Upload aborted'));
            return;
          }
          signal.addEventListener('abort', abortUpload, { once: true });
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
          cleanupAbortListener();
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve({ body: streamedData || xhr.responseText, status: xhr.status });
          } else {
            reject(new Error(`Upload failed with status ${xhr.status}`));
          }
        });

        xhr.addEventListener('error', () => {
          cleanupAbortListener();
          reject(new Error('Network error during upload'));
        });
        xhr.addEventListener('abort', () => {
          cleanupAbortListener();
          reject(new Error('Upload aborted'));
        });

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
                notifyFlowNotification?.({ agentId, notification: parsed });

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
                const showInConversation =
                  parsed.message?.show_in_conversation === true ||
                  parsed.event?.show_in_conversation === true;
                if (priority === 'high' || priority === 'medium' || showInConversation) {
                  notifyFlowNotification?.({ agentId, notification: parsed });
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

      return {
        agentId,
        response: {
          content: `⚠️ Document Processing Failed\n\n${errorMessage}\n${helpText}`,
          model: 'document-processor-error',
        },
        conversationId: existingConversationId,
      };
    }
    const previewPayload = buildDocumentPreviewPayload({
      documentData,
      metadata: documentData?.metadata || {},
      fileName,
      fileType,
      fileSize,
    });

    return {
      agentId,
      response: {
        content: JSON.stringify(previewPayload),
        model: 'document-processor',
      },
      conversationId: existingConversationId,
    };
  }

  // Flow agent without file upload
  if (isFlowAgent) {
    // Execute flow with SSE streaming using fetch
    const response = await authFetch(`${baseUrl}/api/v1/flows/${agentId}/execute/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ variables: { user_prompt: apiMessage } }),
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
      const flowStateRef = { flowStatus: null, errorMessage: null };

      try {
        while (true) {
          const { done, value } = await reader.read();

          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || ''; // Keep incomplete line in buffer

          for (const line of lines) {
            const {
              hasReceivedData: lineReceivedData,
              result,
              stopChunk,
            } = processFlowStreamLine({
              agentId,
              conversationId: existingConversationId,
              line,
              notifyFlowNotification,
              flowStateRef,
            });
            hasReceivedData = hasReceivedData || Boolean(lineReceivedData);
            if (result) {
              return result;
            }
            if (stopChunk) {
              break;
            }
          }
        }

        return buildFlowExecutionResult({
          agentId,
          response: buildFlowCompletionResponse({
            flowStatus: flowStateRef.flowStatus,
            hasReceivedData,
            errorMessage: flowStateRef.errorMessage,
          }),
          conversationId: existingConversationId,
        });
      } catch (error) {
        console.error('Stream processing error:', error);
        if (!hasReceivedData) {
          throw error;
        }
        return buildFlowExecutionResult({
          agentId,
          response: {
            ...buildFlowCompletionResponse({ flowStatus: 'error' }),
            content: FLOW_COMPLETION_MESSAGES.withErrors,
            metadata: { flowStatus: 'error' },
          },
          conversationId: existingConversationId,
        });
      }
    };

    return await processStream();
  }

  // Regular agent message
  const baseStreamUrl = `${baseUrl}/api/v1/agents/${agentId}/stream`;

  const streamEndpoint = existingConversationId
    ? `${baseStreamUrl}/${existingConversationId}`
    : baseStreamUrl;

  const hasFileUpload = Boolean(files && files.length > 0);
  let requestBody;
  const headers = {};

  if (hasFileUpload) {
    const formData = new FormData();
    if (apiMessage) {
      formData.append('message', apiMessage);
    }
    formData.append('orchestration_mode', orchestration_mode);

    // Loop through each file and append individually
    files.forEach((fileItem) => {
      formData.append('files', fileItem, sanitizeFileName(fileItem.name));
    });

    requestBody = formData;
    headers.Authorization = `Bearer ${await getValidAccessToken()}`;
  } else {
    headers['Content-Type'] = 'application/json';
    requestBody = JSON.stringify({
      message: apiMessage,
      orchestration_mode,
    });
  }

  // Streamed responses for text-only requests, regular POST (stream endpoint) for file uploads
  if (!hasFileUpload) {
    const response = await authFetch(streamEndpoint, {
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
    const streamState = {
      fullResponse: '',
      lastMessageId: null,
      lastModel: null,
      newConversationId: existingConversationId,
      usageData: null,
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
            const { result, stopChunk } = processAgentStreamLine({
              activeRequestId,
              agentId,
              line,
              notifyAgentStreamEvent,
              streamState,
            });
            if (result) {
              return result;
            }
            if (stopChunk) {
              break;
            }
          }
        }

        return buildAgentStreamResult({
          agentId,
          content: streamState.fullResponse,
          fallbackContent: streamState.fullResponse || EMPTY_RESPONSE_FALLBACK,
          streamState,
        });
      } catch (error) {
        console.error('Agent stream processing error:', error);
        throw error;
      }
    };

    return await processAgentStream();
  }

  // File upload using XHR (to support progress tracking if callback provided)
  const { rawBody, status, statusText } = await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abortUpload = () => {
      xhr.abort();
    };
    const cleanupAbortListener = () => {
      signal?.removeEventListener('abort', abortUpload);
    };

    if (signal) {
      if (signal.aborted) {
        reject(new Error('Upload aborted'));
        return;
      }
      signal.addEventListener('abort', abortUpload, { once: true });
    }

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
      cleanupAbortListener();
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

    xhr.addEventListener('error', () => {
      cleanupAbortListener();
      reject(new Error('Network error during upload'));
    });
    xhr.addEventListener('abort', () => {
      cleanupAbortListener();
      reject(new Error('Upload aborted'));
    });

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
    const uploadedFile = files && files.length > 0 ? files[0] : null;
    const fileName = metadata?.title || uploadedFile?.name || 'document.pdf';
    const fileSize = metadata?.size || 0;
    const fileType =
      metadata?.type === 'resume' ? 'application/pdf' : uploadedFile?.type || 'application/pdf';
    const previewPayload = buildDocumentPreviewPayload({
      documentData,
      metadata,
      fileName,
      fileSize,
      fileType,
    });

    return {
      agentId,
      response: {
        id: parsedBody?.id ?? createMessageId(),
        content: JSON.stringify(previewPayload),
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
      id: parsedBody?.id ?? createMessageId(),
      content: content || EMPTY_RESPONSE_FALLBACK,
      model,
      usage,
    },
    conversationId: newConversationId,
  };
}
