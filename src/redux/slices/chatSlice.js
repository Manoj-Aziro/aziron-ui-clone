import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { joinBackendUrl } from '@/lib/backendUrl';
import { sanitizeFileName } from '@/utils';
import { convertVaultMentions } from '@/utils/vault-mentions';

const generateId = () =>
  typeof globalThis !== 'undefined' &&
  globalThis.crypto &&
  typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;

const PREVIEW_VIEW_TYPE = 'preview';
const DEFAULT_DOCUMENT_TYPE = 'application/pdf';
const DEFAULT_DOCUMENT_NAME = 'document.pdf';

const initialState = {
  agentChats: {}, // { [agentId]: { messages: [], currentQuery: '', status: 'idle', error: null, conversationId: null } }
};

const createInitialFlowExecutionState = () => ({
  executionId: null,
  flowStatus: 'idle',
  currentNode: '',
  progress: null,
  nodeStatuses: {},
  nodeDetails: {},
  events: [],
  lastEventType: null,
  updatedAt: null,
  awaitingApproval: null,
});

const ensureAgentState = (state, agentId) => {
  if (!state.agentChats[agentId]) {
    state.agentChats[agentId] = {
      messages: [],
      currentQuery: '',
      status: 'idle',
      error: null,
      conversationId: null,
      currentUploadMessageId: null,
      activeRequestId: null, // Track active request to prevent stale responses
      flowExecution: createInitialFlowExecutionState(),
    };
  }
  if (!state.agentChats[agentId].flowExecution) {
    state.agentChats[agentId].flowExecution = createInitialFlowExecutionState();
  }
  return state.agentChats[agentId];
};

const mapFlowNodeStatusFromEventType = (eventType, existingStatus) => {
  switch (eventType) {
    case 'node_started':
      return 'Executing';
    case 'node_completed':
      return 'Completed';
    case 'node_failed':
    case 'node_error':
      return 'Failed';
    default:
      return existingStatus || 'Idle';
  }
};

const tryParseJson = (value) => {
  if (typeof value !== 'string') return null;
  try {
    return JSON.parse(value);
  } catch {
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

const buildDocumentPreviewPayload = ({
  documentData,
  metadata = {},
  fileName,
  fileType,
  fileSize,
}) => {
  const resolvedName = sanitizeFileName(
    fileName || documentData?.name || metadata?.title || DEFAULT_DOCUMENT_NAME
  );
  const resolvedType = fileType || documentData?.type || DEFAULT_DOCUMENT_TYPE;
  const resolvedSize =
    Number.isFinite(fileSize) && fileSize > 0
      ? fileSize
      : Number.isFinite(documentData?.size) && documentData.size > 0
        ? documentData.size
        : Number.isFinite(metadata?.size) && metadata.size > 0
          ? metadata.size
          : 0;

  const resolvedMetadata = {
    ...metadata,
    ...(documentData?.metadata || {}),
    viewType: PREVIEW_VIEW_TYPE,
    title: metadata?.title || documentData?.metadata?.title || resolvedName,
    size: metadata?.size || documentData?.metadata?.size || resolvedSize,
    type: metadata?.type || documentData?.metadata?.type || 'resume',
  };

  return {
    ...(documentData && typeof documentData === 'object' ? documentData : {}),
    name: resolvedName,
    type: resolvedType,
    size: resolvedSize,
    data: documentData?.data ?? documentData,
    metadata: resolvedMetadata,
  };
};

export const buildFlowExecuteStreamUrl = (flowId, flowVersion) => {
  const versionValue =
    flowVersion === null || flowVersion === undefined ? '' : String(flowVersion).trim();
  const query = versionValue ? `?version=${encodeURIComponent(versionValue)}` : '';
  return joinBackendUrl(`/api/v1/flows/${flowId}/execute/stream${query}`);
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

export const resumeFlowExecution = createAsyncThunk(
  'chat/resumeFlowExecution',
  async ({ agentId, executionId, nodeId, inputValue }, { getState, dispatch, signal }) => {
    const state = getState();
    const token = state.auth.token;

    // Open the continuation-stream connection BEFORE calling resume so we don't miss events
    const streamUrl = joinBackendUrl(`/api/v1/executions/${executionId}/stream`);
    const streamFetch = fetch(streamUrl, {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });

    // Call the resume endpoint to submit user input and kick off flow continuation
    const resumeResp = await fetch(joinBackendUrl(`/api/v1/executions/${executionId}/resume`), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ node_id: nodeId, input_value: inputValue }),
      signal,
    });

    if (!resumeResp.ok) {
      throw new Error(`Failed to resume execution: ${resumeResp.statusText}`);
    }

    // Read continuation messages from the execution stream
    try {
      const streamResp = await streamFetch;
      let awaitingApproval = null;
      if (streamResp.ok) {
        const reader = streamResp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let currentEvent = '';

        outerLoop: while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (!line.trim()) continue;
            if (line.startsWith('event:')) {
              currentEvent = line.substring(6).trim();
            } else if (line.startsWith('data:')) {
              const data = line.substring(5).trim();
              if (!data || data === '{}') {
                currentEvent = '';
                continue;
              }
              try {
                const parsed = JSON.parse(data);
                if (currentEvent === 'message') {
                  // Skip pre-gate replayed messages (continuation stream replays all past messages on connect)
                  const capturedAt =
                    getState().chat?.agentChats?.[agentId]?.flowExecution?.awaitingApproval
                      ?.capturedAt;
                  if (
                    capturedAt &&
                    parsed.created_at &&
                    Date.parse(parsed.created_at) < capturedAt
                  ) {
                    currentEvent = '';
                    continue;
                  }
                  const eventType = parsed.event_type || 'node_completed';
                  if (eventType === 'input_required') {
                    const parsedCapturedAt = Date.parse(parsed.created_at);
                    awaitingApproval = {
                      executionId: parsed.execution_id || executionId,
                      nodeId: parsed.node_id || nodeId,
                      inputRequest: {
                        ...(parsed.metadata?.input_request || {}),
                        prompt: parsed.message || parsed.metadata?.input_request?.prompt || '',
                      },
                      capturedAt: Number.isFinite(parsedCapturedAt) ? parsedCapturedAt : Date.now(),
                    };
                  }
                  // Map ExecutionMessage → addFlowNotification format
                  dispatch(
                    addFlowNotification({
                      agentId,
                      notification: {
                        execution_id: parsed.execution_id,
                        flow_id: parsed.flow_id,
                        type: 'notification',
                        event: {
                          type: eventType,
                          node_id: parsed.node_id,
                          node_name: parsed.node_name,
                          priority: parsed.priority,
                        },
                        message: {
                          content: parsed.message,
                          show_in_conversation: true,
                          role: 'assistant',
                        },
                        timestamp: parsed.created_at,
                        event_id: parsed.id || parsed.execution_id,
                      },
                    })
                  );
                  // Update flow diagram: a notification with node_id means that node has completed
                  if (parsed.node_id) {
                    dispatch(
                      recordFlowExecutionEvent({
                        agentId,
                        event: {
                          type: eventType,
                          node_id: parsed.node_id,
                          node_name: parsed.node_name || '',
                          execution_id: parsed.execution_id,
                        },
                      })
                    );
                  }
                } else if (currentEvent === 'done') {
                  reader.cancel();
                  break outerLoop;
                }
              } catch {
                // ignore parse errors
              }
              currentEvent = '';
            }
          }
        }
      }
      return { agentId, awaitingApproval };
    } catch (streamError) {
      if (signal.aborted || streamError?.name === 'AbortError') {
        throw streamError;
      }
      console.error('Continuation stream error:', streamError);
      // Non-fatal — flow was successfully resumed even if we can't stream the result
      return { agentId };
    }
  }
);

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
      vaultKeys = null,
    },
    { rejectWithValue, dispatch, getState, signal }
  ) => {
    try {
      void fileAttachments;
      const apiMessage = convertVaultMentions(message, vaultKeys);
      const state = getState();
      const token = state.auth.token;
      const existingConversationId = state.chat?.agentChats?.[agentId]?.conversationId ?? null;
      const activeRequestId = state.chat?.agentChats?.[agentId]?.activeRequestId ?? null;
      const isFlowAgent = agent?.isFlow === true;
      const flowVersion = agent?.flowVersion ?? null;
      const flowExecuteStreamUrl = buildFlowExecuteStreamUrl(agentId, flowVersion);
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

            xhr.open('POST', flowExecuteStreamUrl);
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
                  dispatch(recordFlowExecutionEvent({ agentId, event: parsed }));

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
                    const showInConversation =
                      parsed.message?.show_in_conversation === true ||
                      parsed.event?.show_in_conversation === true;
                    if (priority === 'high' || priority === 'medium' || showInConversation) {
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
        const response = await fetch(flowExecuteStreamUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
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
          try {
            let awaitingApprovalState = null;
            let pendingInputNodeConfig = null; // saved from node_started when node_type === 'input'
            while (true) {
              const { done, value } = await reader.read();

              if (done) break;

              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() || ''; // Keep incomplete line in buffer

              for (const line of lines) {
                if (!line.trim() || line.startsWith(':')) continue;

                if (line.startsWith('event:')) {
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
                    dispatch(recordFlowExecutionEvent({ agentId, event: parsed }));

                    // Handle resume_json_preview event specifically
                    if (parsed.event?.type === 'resume_json_preview') {
                      dispatch(addFlowNotification({ agentId, notification: parsed }));
                    }
                    // Only show notifications with type === 'notification' and priority 'high' or 'medium'
                    else if (parsed.type === 'notification') {
                      const priority = parsed.event?.priority || parsed.priority || '';
                      const showInConversation =
                        parsed.message?.show_in_conversation === true ||
                        parsed.event?.show_in_conversation === true;
                      if (priority === 'high' || priority === 'medium' || showInConversation) {
                        dispatch(addFlowNotification({ agentId, notification: parsed }));
                      }
                      // Save input node config when an input node starts (prompt arrives here)
                      if (
                        parsed.event?.type === 'node_started' &&
                        parsed.event?.node_type === 'input'
                      ) {
                        pendingInputNodeConfig = {
                          nodeId: parsed.event.node_id,
                          config: parsed.event.node_input?.node_config,
                        };
                      }
                    } else if (parsed.type === 'event') {
                      // Detect input_required — the flow is now paused waiting for user input
                      if (parsed.event?.type === 'input_required') {
                        const nodeId = parsed.event.node_id;
                        // Prefer rendered input_request from SSE event payload (backend already rendered templates)
                        // Fall back to node_started config only if missing
                        const inputReqFromEvent = parsed.event?.input_request;
                        const nodeConfig =
                          inputReqFromEvent ||
                          (pendingInputNodeConfig?.nodeId === nodeId
                            ? pendingInputNodeConfig.config
                            : null);
                        awaitingApprovalState = {
                          executionId: parsed.execution_id,
                          nodeId,
                          inputRequest: nodeConfig
                            ? {
                                prompt: nodeConfig.prompt,
                                input_type: nodeConfig.input_type,
                                custom_fields: nodeConfig.custom_fields,
                                default_value: nodeConfig.default_value,
                              }
                            : null,
                          capturedAt: Date.now(),
                        };
                        if (nodeConfig?.prompt) {
                          dispatch(
                            addAgentMessage({
                              agentId,
                              response: {
                                id: generateId(),
                                content: nodeConfig.prompt,
                                model: 'flow',
                              },
                            })
                          );
                        }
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
            if (awaitingApprovalState) {
              return {
                agentId,
                response: {
                  content: null,
                  awaitingApproval: awaitingApprovalState,
                  model: 'flow-pending',
                },
                conversationId: existingConversationId,
              };
            }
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

        const baseStreamPath = `/api/v1/agents/${agentId}/stream`;
        const streamEndpoint = existingConversationId
          ? joinBackendUrl(`${baseStreamPath}/${existingConversationId}`)
          : joinBackendUrl(baseStreamPath);

        const hasFileUpload = Boolean(files && files.length > 0);
        let requestBody;
        const headers = {
          Authorization: `Bearer ${token}`,
        };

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
        } else {
          headers['Content-Type'] = 'application/json';
          requestBody = JSON.stringify({
            message: apiMessage,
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

                  // Handle both SSE format (data: {...}) and raw JSON format ({...})
                  let data = line.trim();
                  if (line.startsWith('data:')) {
                    data = line.substring(5).trim();
                  } else if (data === '[DONE]') {
                    break;
                  } else if (!data.startsWith('{')) {
                    // Not a JSON line - skip (could be a comment or malformed line)
                    console.warn('Skipping non-JSON line in agent stream:', data);
                    continue;
                  }

                  try {
                    const parsed = JSON.parse(data);

                    const eventType = parsed.event_type;

                    // Capture conversation_id from metadata events (create_conversation, stream_complete)
                    if (eventType === 'create_conversation' && parsed.conversation_id) {
                      newConversationId = parsed.conversation_id;
                      continue; // Skip displaying metadata events
                    }
                    if (eventType === 'stream_complete' && parsed.conversation_id) {
                      if (!newConversationId) newConversationId = parsed.conversation_id;
                      continue; // Skip displaying metadata events
                    }

                    if (parsed.id) lastMessageId = parsed.id;
                    if (parsed.model) lastModel = parsed.model;
                    if (parsed.usage) usageData = parsed.usage;

                    // Handle thinking and tool events by dispatching to reducer
                    if (
                      eventType === 'thinking' ||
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
                          requestId: activeRequestId,
                          event: {
                            ...parsed,
                            eventType,
                          },
                        })
                      );
                      // Don't add these events to fullResponse - they're handled by the reducer
                      continue;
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

                    // Update the last message in the chat with streaming content for agent_response_chunk events
                    // if (eventType === 'agent_response_chunk' && parsed.content) {
                    //   dispatch(
                    //     updateAgentStreamingMessage({
                    //       agentId,
                    //       requestId: activeRequestId,
                    //       content: fullResponse,
                    //       id: lastMessageId,
                    //       model: lastModel,
                    //     })
                    //   );
                    // }

                    if (
                      eventType === 'agent_response_complete' ||
                      eventType === 'final_response' ||
                      parsed.done === true
                    ) {
                      const { documentData } = normalizePreviewContent(fullResponse);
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
                            id: lastMessageId ?? generateId(),
                            content: JSON.stringify(previewPayload),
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

              // Stream ended normally
              const { documentData } = normalizePreviewContent(fullResponse);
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
                    id: lastMessageId ?? generateId(),
                    content: JSON.stringify(previewPayload),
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
          const fileName = metadata?.title || firstFile?.name || 'document.pdf';
          const fileSize = metadata?.size || 0;
          const fileType =
            metadata?.type === 'resume' ? 'application/pdf' : firstFile?.type || 'application/pdf';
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
              id: parsedBody?.id ?? generateId(),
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
    recordFlowExecutionEvent(state, action) {
      const { agentId, event } = action.payload ?? {};
      if (!agentId || !event || typeof event !== 'object') {
        return;
      }

      const agentState = ensureAgentState(state, agentId);
      const flowExecution = agentState.flowExecution || createInitialFlowExecutionState();

      const eventType = event?.event?.type || event?.type || '';
      const executionId = event?.execution_id || null;
      const timestamp = event?.timestamp || new Date().toISOString();
      const status = event?.status || {};
      const flowStatus = status?.flow_status || flowExecution.flowStatus || 'idle';
      const nodeId = event?.event?.node_id || event?.node_id || '';
      const nodeName = event?.event?.node_name || event?.node_name || '';
      const nodeType = event?.event?.node_type || event?.node_type || '';
      const priority = event?.event?.priority || event?.priority || 'low';
      const streamEventPayload = event?.event && typeof event.event === 'object' ? event.event : {};
      const hasNodeInput =
        Object.prototype.hasOwnProperty.call(streamEventPayload, 'node_input') ||
        Object.prototype.hasOwnProperty.call(event, 'node_input');
      const hasNodeOutput =
        Object.prototype.hasOwnProperty.call(streamEventPayload, 'node_output') ||
        Object.prototype.hasOwnProperty.call(event, 'node_output');
      const nodeInput = hasNodeInput
        ? (streamEventPayload?.node_input ?? event?.node_input)
        : undefined;
      const nodeOutput = hasNodeOutput
        ? (streamEventPayload?.node_output ?? event?.node_output)
        : undefined;

      // New execution stream: reset node statuses and timeline
      if (executionId && flowExecution.executionId && flowExecution.executionId !== executionId) {
        flowExecution.nodeStatuses = {};
        flowExecution.nodeDetails = {};
        flowExecution.events = [];
      }

      flowExecution.executionId = executionId || flowExecution.executionId;
      flowExecution.flowStatus = flowStatus;
      flowExecution.currentNode =
        status?.current_node || status?.currentNode || nodeId || flowExecution.currentNode || '';
      flowExecution.progress = status?.progress || flowExecution.progress;
      flowExecution.lastEventType = eventType;
      flowExecution.updatedAt = timestamp;

      if (nodeId) {
        flowExecution.nodeStatuses[nodeId] = mapFlowNodeStatusFromEventType(
          eventType,
          flowExecution.nodeStatuses[nodeId]
        );
      }

      const eventId =
        event?.event_id || event?.id || `${timestamp}-${eventType}-${nodeId || 'flow'}`;
      flowExecution.events.push({
        id: eventId,
        executionId: executionId || flowExecution.executionId || null,
        eventType,
        nodeId,
        nodeName,
        nodeType,
        priority,
        flowStatus,
        timestamp,
        nodeInput,
        nodeOutput,
      });

      if (flowExecution.events.length > 150) {
        flowExecution.events = flowExecution.events.slice(-150);
      }

      if (nodeId) {
        const existingNodeDetails = flowExecution.nodeDetails?.[nodeId] || {};
        const nextNodeDetails = {
          ...existingNodeDetails,
          eventId,
          executionId: executionId || flowExecution.executionId || null,
          eventType,
          nodeId,
          nodeName: nodeName || existingNodeDetails.nodeName || '',
          nodeType: nodeType || existingNodeDetails.nodeType || '',
          priority,
          flowStatus,
          timestamp,
        };

        if (hasNodeInput) {
          nextNodeDetails.nodeInput = nodeInput;
        }

        if (hasNodeOutput) {
          nextNodeDetails.nodeOutput = nodeOutput;
        }

        flowExecution.nodeDetails[nodeId] = nextNodeDetails;
      }

      agentState.flowExecution = flowExecution;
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
      agentState.conversationId = conversationId;
    },
    setFlowExecutionSnapshot(state, action) {
      const {
        agentId,
        executionId = null,
        flowStatus = 'idle',
        events = [],
      } = action.payload ?? {};
      if (!agentId) {
        return;
      }

      const agentState = ensureAgentState(state, agentId);
      const nowIso = new Date().toISOString();
      const safeEvents = Array.isArray(events) ? events : [];
      const nodeStatuses = {};
      const nodeDetails = {};
      let currentNode = '';
      let lastEventType = null;
      let updatedAt = nowIso;

      const normalizedEvents = safeEvents.map((event, index) => {
        const eventType = event?.eventType || event?.event_type || '';
        const nodeId = event?.nodeId || event?.node_id || '';
        const nodeName = event?.nodeName || event?.node_name || '';
        const nodeType = event?.nodeType || event?.node_type || '';
        const priority = event?.priority || 'low';
        const timestamp = event?.timestamp || nowIso;
        const eventId = event?.id || `${timestamp}-${eventType || 'event'}-${nodeId || index}`;
        const nodeInput = event?.nodeInput;
        const nodeOutput = event?.nodeOutput;
        const nodeStatus =
          event?.nodeStatus || mapFlowNodeStatusFromEventType(eventType, nodeStatuses[nodeId]);

        if (nodeId && nodeStatus) {
          nodeStatuses[nodeId] = nodeStatus;
          nodeDetails[nodeId] = {
            ...nodeDetails[nodeId],
            eventId,
            executionId: executionId || null,
            eventType,
            nodeId,
            nodeName,
            nodeType,
            priority,
            flowStatus,
            timestamp,
            ...(nodeInput !== undefined ? { nodeInput } : {}),
            ...(nodeOutput !== undefined ? { nodeOutput } : {}),
          };
          currentNode = nodeId;
        }

        lastEventType = eventType || lastEventType;
        updatedAt = timestamp || updatedAt;

        return {
          id: eventId,
          executionId: executionId || null,
          eventType,
          nodeId,
          nodeName,
          nodeType,
          priority,
          flowStatus,
          timestamp,
          ...(nodeInput !== undefined ? { nodeInput } : {}),
          ...(nodeOutput !== undefined ? { nodeOutput } : {}),
        };
      });

      agentState.flowExecution = {
        executionId,
        flowStatus,
        currentNode,
        progress: null,
        nodeStatuses,
        nodeDetails,
        events: normalizedEvents.slice(-150),
        lastEventType,
        updatedAt,
      };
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
        activeRequestId: null, // Clear active request to reject pending responses
        flowExecution: createInitialFlowExecutionState(),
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
        const { agentId, message, fileAttachments, agent } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);
        const isFlowAgent = agent?.isFlow === true;
        // Set active request ID to track this specific request
        agentState.activeRequestId = action.meta.requestId;

        if (isFlowAgent) {
          agentState.flowExecution = createInitialFlowExecutionState();
        }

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

        if (response?.awaitingApproval) {
          // Flow is paused awaiting human approval — activate input without pushing a message
          agentState.flowExecution = agentState.flowExecution || createInitialFlowExecutionState();
          agentState.flowExecution.awaitingApproval = response.awaitingApproval;
          agentState.status = 'idle';
          agentState.error = null;
        } else {
          agentState.messages.push({
            id: response?.id ?? generateId(),
            sender: 'agent',
            data: response?.content ?? '',
            model: response?.model ?? undefined,
            error: false,
          });
          agentState.status = 'succeeded';
          agentState.error = null;
        }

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
          id: generateId(),
          sender: 'agent',
          data: errorMessage,
          model: undefined,
          error: true,
        });
        agentState.status = 'failed';
        agentState.error = errorMessage;
      })
      .addCase(resumeFlowExecution.pending, (state, action) => {
        const { agentId, inputValue } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);
        agentState.messages.push({
          id: generateId(),
          sender: 'user',
          data: inputValue || '',
          model: null,
          error: false,
        });
        agentState.status = 'loading';
        agentState.error = null;
      })
      .addCase(resumeFlowExecution.fulfilled, (state, action) => {
        const { agentId, awaitingApproval = null } = action.payload;
        const { nodeId } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);
        if (agentState.flowExecution) {
          agentState.flowExecution.awaitingApproval = awaitingApproval;
          if (nodeId) {
            agentState.flowExecution.nodeStatuses[nodeId] = 'Completed';
            agentState.flowExecution.flowStatus = 'running';
          }
        }
        agentState.status = awaitingApproval ? 'idle' : 'succeeded';
      })
      .addCase(resumeFlowExecution.rejected, (state, action) => {
        const { agentId } = action.meta.arg;
        const { aborted } = action.meta;
        const agentState = ensureAgentState(state, agentId);
        if (aborted) {
          agentState.status = 'idle';
          return;
        }
        agentState.status = 'failed';
        agentState.messages.push({
          id: generateId(),
          sender: 'agent',
          data: '⚠️ Failed to submit response. Please try again.',
          model: 'flow',
          error: true,
        });
      });
  },
});

export const {
  addUserMessage,
  addAgentMessage,
  recordFlowExecutionEvent,
  addFlowNotification,
  addAgentStreamEvent,
  updateAgentStreamingMessage,
  updateFileUploadProgress,
  addErrorMessage,
  setCurrentQuery,
  setAgentConversationHistory,
  setFlowExecutionSnapshot,
  resetChat,
  stopMessage,
  setAgentConversationId,
} = chatSlice.actions;

export default chatSlice.reducer;
