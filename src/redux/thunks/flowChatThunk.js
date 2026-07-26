import { createAsyncThunk } from '@reduxjs/toolkit';

import { convertVaultMentions } from '@/utils/vault-mentions';
import { extractErrorMessage, isAbortError } from '@/utils/chat-error-utils';
import { buildVoiceModeRequestMessage } from '@/lib/live-voice-config';
import {
  addAgentMessage,
  addExecutionConversationMessage,
  addFlowNotification,
  addUserMessage,
  completeExecutionConversationStream,
  setActiveAgent,
  setActiveStream,
} from '../slices/chatSlice';
import {
  recordFlowExecutionEvent,
  recordFlowGenerationEvent,
  applyExecutionConversationMessageState,
} from '../slices/flowExecutionSlice';
import {
  buildFlowExecuteStreamUrl,
  buildGenerateFlowDynamicUrl,
  getFlowGenerationErrorDetails,
} from '@/utils/flow-util';
import {
  getStreamController,
  registerStreamController,
  unregisterStreamController,
} from '@/lib/activeStreamRegistry';
import { joinBackendUrl } from '@/lib/backendUrl';
import { sanitizeFileName } from '@/utils';
import { buildDocumentPreviewPayload } from '@/redux/slices/chat/preview-utils';
import { generateId } from '@/components/flow-builder/utils';
import { prepareFlowStream } from '@/utils/flow-stream-request';

const FLOW_GENERATION_PAYLOAD_TEMPLATE = {
  createOnly: true,
  execution_input: {
    agent_id: '6aad74db-11fa-4413-ad48-8d5eb89058ac',
  },
  variables: {
    agent_id: '6aad74db-11fa-4413-ad48-8d5eb89058ac',
  },
};

const extractCreatedFlowFromPayload = (payload) => {
  if (!payload || typeof payload !== 'object') {
    return { flowId: null, flowName: null };
  }

  const rootFlowId =
    payload.flow_id ?? payload.flowId ?? payload.created_flow_id ?? payload.createdFlowId ?? null;
  const rootFlowName = payload.name ?? payload.flow_name ?? payload.flowName ?? null;

  const details =
    payload?.event && typeof payload.event === 'object' ? payload.event.details || {} : {};
  const eventFlowId = details?.flow_id ?? details?.flowId ?? null;
  const eventFlowName = details?.name ?? details?.flow_name ?? details?.flowName ?? null;

  const dataBlock = payload?.data && typeof payload.data === 'object' ? payload.data : {};
  const dataFlowId = dataBlock?.id ?? dataBlock?.flow_id ?? dataBlock?.flowId ?? null;
  const dataFlowName = dataBlock?.name ?? dataBlock?.flow_name ?? dataBlock?.flowName ?? null;

  return {
    flowId: eventFlowId ?? rootFlowId ?? dataFlowId ?? null,
    flowName: eventFlowName ?? rootFlowName ?? dataFlowName ?? null,
  };
};

const safeParseJson = (value) => {
  if (typeof value !== 'string' || !value.trim()) {
    return null;
  }

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const toEpoch = (value) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
};

// Skip re-applying an execution conversation message whose approval gate the user
// has already resolved (reads the flowExecution slice). Moved out of chatSlice so
// the chat slice no longer needs flow-execution state.
const shouldIgnoreExecutionConversationMessage = (flowExecution, executionMessage) => {
  if (!flowExecution || !executionMessage) return false;

  const resolvedApproval = flowExecution.resolvedApproval;
  if (!resolvedApproval) return false;

  const messageNodeId = String(executionMessage?.node_id || executionMessage?.nodeId || '').trim();
  const messageExecutionId = String(
    executionMessage?.execution_id || executionMessage?.executionId || ''
  ).trim();

  if (
    messageNodeId !== String(resolvedApproval.nodeId || '').trim() ||
    messageExecutionId !== String(resolvedApproval.executionId || '').trim()
  ) {
    return false;
  }

  if (
    String(executionMessage?.event_type || executionMessage?.eventType || '').trim() !==
    'input_required'
  ) {
    return false;
  }

  return (
    toEpoch(executionMessage?.created_at || executionMessage?.createdAt) <=
    toEpoch(resolvedApproval.resolvedAt)
  );
};

export const sendFlowMessage = createAsyncThunk(
  'chat/sendFlowMessage',
  async (
    {
      agentId,
      message,
      agent,
      files = null,
      fileAttachments = null,
      fileMetadataIds = null,
      vaultKeys = null,
      voiceMode = false,
      selectedNode = null,
      flowVariables = null,
      webSearchEnabled,
      databaseIds,
      vectordbCollections,
      conversationId: requestedConversationId,
    },
    { rejectWithValue, dispatch, getState, signal }
  ) => {
    dispatch(setActiveAgent({ agent }));

    const rawApiMessage = convertVaultMentions(message, vaultKeys);
    const apiMessage = voiceMode ? buildVoiceModeRequestMessage(rawApiMessage) : rawApiMessage;
    const state = getState();
    const token = state.auth.token;
    const existingConversationId = state.chat?.chat?.conversationId ?? null;
    const conversationId = requestedConversationId ?? existingConversationId;
    const isCreateFlowAgent = agent?.flowChatMode === 'create';
    const flowExecuteStreamUrl = buildFlowExecuteStreamUrl(agentId, agent?.flowVersion ?? null);
    const firstFile = files && files.length > 0 ? files[0] : null;

    // ── Branch 1: Flow generation (create mode) ──────────────────────────────
    if (isCreateFlowAgent) {
      const genResponse = await fetch(buildGenerateFlowDynamicUrl(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...FLOW_GENERATION_PAYLOAD_TEMPLATE,
          prompt: apiMessage,
        }),
        signal,
      });

      const genReader = genResponse.body?.getReader?.();
      const genDecoder = new TextDecoder();
      let genBuffer = '';
      let createdFlowId = null;
      let createdFlowName = null;
      let flowGenerationError = null;
      let genRawResponse = '';

      if (!genReader) {
        return rejectWithValue({
          agentId,
          error: `Flow generation failed: ${genResponse.statusText || 'Unable to read response'}`,
        });
      }

      while (true) {
        const { done, value } = await genReader.read();
        if (done) break;
        const decodedChunk = genDecoder.decode(value, { stream: true });
        genRawResponse += decodedChunk;
        genBuffer += decodedChunk;
        const lines = genBuffer.split('\n');
        genBuffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const raw = line.slice(5).trim();
          try {
            const parsed = JSON.parse(raw);
            dispatch(recordFlowGenerationEvent({ event: parsed }));
            const parsedError = getFlowGenerationErrorDetails(parsed);
            if (parsedError && !flowGenerationError) {
              flowGenerationError = parsedError;
            }
            const extractedFlow = extractCreatedFlowFromPayload(parsed);
            if (extractedFlow.flowId && !createdFlowId) {
              createdFlowId = extractedFlow.flowId;
            }
            if (extractedFlow.flowName && !createdFlowName) {
              createdFlowName = extractedFlow.flowName;
            }
          } catch {
            // skip malformed lines
          }
        }
      }

      if (!createdFlowId || !createdFlowName) {
        const parsedBody = safeParseJson(genRawResponse);
        const extractedFlow = extractCreatedFlowFromPayload(parsedBody);
        if (extractedFlow.flowId && !createdFlowId) {
          createdFlowId = extractedFlow.flowId;
        }
        if (extractedFlow.flowName && !createdFlowName) {
          createdFlowName = extractedFlow.flowName;
        }
      }

      if (flowGenerationError) {
        return rejectWithValue({
          error: flowGenerationError.message,
          code: flowGenerationError.code,
          retryable: flowGenerationError.retryable,
          isFlowGenerationError: true,
        });
      }

      if (!genResponse.ok) {
        let fallbackMessage = genResponse.statusText || 'Request failed';
        try {
          const parsedBody = JSON.parse(genRawResponse);
          fallbackMessage = parsedBody?.message || parsedBody?.error?.message || fallbackMessage;
        } catch {
          // Ignore JSON parse failures and keep the HTTP status text fallback.
        }

        return rejectWithValue({
          agentId,
          error: `Flow generation failed: ${fallbackMessage}`,
        });
      }

      return {
        agentId,
        response: {
          content: null,
          model: 'flow-generation-done',
          flowId: createdFlowId,
          flowName: createdFlowName,
        },
        conversationId,
      };
    }

    // ── Branch 2: File upload via XHR multipart ──────────────────────────────
    if (files && files.length > 0) {
      let documentData = null;

      try {
        const apiFormData = new FormData();
        apiFormData.append('embedding_provider', 'openai');
        apiFormData.append('embedding_model', 'text-embedding-3-large');
        apiFormData.append('user_request', apiMessage || '');

        const inputsBlob = new Blob(['{}'], { type: 'application/json' });
        apiFormData.append('inputs', inputsBlob, '');

        files.forEach((fileItem) => {
          apiFormData.append('files', fileItem, sanitizeFileName(fileItem.name));
        });

        const xhrResponse = await new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          let streamedData = '';

          if (signal) {
            signal.addEventListener('abort', () => xhr.abort(), { once: true });
          }

          xhr.addEventListener('progress', () => {
            streamedData = xhr.responseText;
          });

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

        if (xhrResponse.status >= 200 && xhrResponse.status < 300) {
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
                dispatch(recordFlowExecutionEvent({ event: parsed }));

                if (parsed.event?.type === 'resume_json_preview') {
                  dispatch(addFlowNotification({ notification: parsed }));

                  if (parsed.message?.content) {
                    try {
                      documentData = JSON.parse(parsed.message.content);
                    } catch (contentParseError) {
                      console.error('Failed to parse message content:', contentParseError);
                    }
                  }
                } else if (parsed.type === 'notification') {
                  const priority = parsed.event?.priority || parsed.priority || '';
                  const showInConversation =
                    parsed.message?.show_in_conversation === true ||
                    parsed.event?.show_in_conversation === true;
                  if (priority === 'high' || priority === 'medium' || showInConversation) {
                    dispatch(addFlowNotification({ notification: parsed }));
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
          documentData = { error: errorMessage, statusCode: xhrResponse.status };
        }
      } catch (error) {
        const errorMessage = `Error calling flow execution API: ${error.message}`;
        console.error(errorMessage, error);
        documentData = { error: errorMessage, isNetworkError: true };
      }

      const rawFileName = firstFile?.name || 'document.pdf';
      const fileType = firstFile?.type || 'application/pdf';
      const fileSize = firstFile?.size || 0;
      const fileName = sanitizeFileName(rawFileName);

      if (!documentData || documentData.error) {
        const errorDetails = documentData?.error || 'No document data received from API';
        const isNetworkError = documentData?.isNetworkError || false;
        console.error('Document processing failed:', errorDetails);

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
          conversationId,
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
        conversationId,
      };
    }

    // ── Branch 3: Regular flow SSE execution ─────────────────────────────────
    try {
      if (message?.trim() || fileAttachments) {
        dispatch(addUserMessage({ message, fileAttachments }));
      }

      const descriptor = await prepareFlowStream({
        agentId,
        agent,
        message: apiMessage,
        fileMetadataIds,
        selectedNode,
        flowVariables,
        webSearchEnabled,
        databaseIds,
        vectordbCollections,
        token,
        signal,
      });

      const requestId = generateId();
      const controller = new AbortController();
      if (signal) {
        signal.addEventListener('abort', () => controller.abort(), { once: true });
      }
      registerStreamController(requestId, controller);

      dispatch(
        setActiveStream({
          requestId,
          streamType: 'flow',
          descriptor,
        })
      );

      return { requestId, conversationId };
    } catch (error) {
      if (isAbortError(error)) {
        return rejectWithValue({ aborted: true });
      }
      return rejectWithValue({
        agentId,
        error: extractErrorMessage(error, 'Failed to submit response.'),
      });
    }
  }
);

export const resumeFlowExecution = createAsyncThunk(
  'chat/resumeFlowExecution',
  async (
    { agentId, executionId, nodeId, inputValue },
    { rejectWithValue, dispatch, getState, signal }
  ) => {
    try {
      const state = getState();
      const token = state.auth.token;
      const baseUrl = import.meta.env.VITE_API_BASE_URL || '';
      const endpoint = `${baseUrl}/api/v1/executions/${executionId}/resume/${nodeId}/stream`;

      const descriptor = {
        endpoint,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          input_value: inputValue,
        }),
        streamType: 'flow',
      };

      const requestId = generateId();
      const controller = new AbortController();
      if (signal) {
        signal.addEventListener('abort', () => controller.abort(), { once: true });
      }
      registerStreamController(requestId, controller);

      dispatch(
        setActiveStream({
          requestId,
          streamType: 'flow',
          descriptor,
        })
      );

      return { requestId, executionId, nodeId };
    } catch (error) {
      if (isAbortError(error)) {
        return rejectWithValue({ aborted: true });
      }
      return rejectWithValue({ error: extractErrorMessage(error, 'Failed to submit response.') });
    }
  }
);

export const watchExecutionConversationStream = createAsyncThunk(
  'chat/watchExecutionConversationStream',
  async ({ agentId, executionId }, { dispatch, getState, rejectWithValue, signal }) => {
    const normalizedAgentId = String(agentId || '').trim();
    const normalizedExecutionId = String(executionId || '').trim();

    if (!normalizedAgentId || !normalizedExecutionId) {
      return rejectWithValue({
        agentId: normalizedAgentId,
        executionId: normalizedExecutionId,
        error: 'Execution stream requires agentId and executionId',
      });
    }

    const streamKey = `${normalizedAgentId}:${normalizedExecutionId}`;
    if (getStreamController(streamKey)) {
      return { agentId: normalizedAgentId, executionId: normalizedExecutionId, reused: true };
    }

    const state = getState();
    const token = state.auth?.token;

    const controller = new AbortController();
    registerStreamController(streamKey, controller);

    if (signal) {
      signal.addEventListener('abort', () => {
        controller.abort();
      });
    }

    try {
      const streamUrl = joinBackendUrl(`/api/v1/executions/${normalizedExecutionId}/stream`);
      const response = await fetch(streamUrl, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Failed to watch execution: ${response.statusText}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEventType = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.trim()) {
            currentEventType = '';
            continue;
          }

          if (line.startsWith('event:')) {
            currentEventType = line.slice(6).trim();
            continue;
          }

          if (!line.startsWith('data:')) {
            continue;
          }

          const rawData = line.slice(5).trim();
          if (!rawData) {
            continue;
          }

          try {
            const parsed = JSON.parse(rawData);

            if (currentEventType === 'message') {
              const msgEventType = String(parsed?.event_type || parsed?.eventType || '').trim();
              if (msgEventType === 'agent_input') {
                // raw LLM prompt — never useful in chat UI
              } else if (msgEventType === 'notification') {
                dispatch(
                  addFlowNotification({
                    notification: {
                      id: parsed?.id,
                      event_id: parsed?.id,
                      type: 'notification',
                      message: { content: parsed?.message },
                      event: {
                        type: 'notification',
                        node_id: parsed?.node_id,
                        node_name: parsed?.node_name,
                        message: parsed?.message,
                      },
                      execution_id: parsed?.execution_id,
                      flow_id: parsed?.flow_id,
                      timestamp: parsed?.created_at,
                    },
                  })
                );
              } else {
                const flowExecution = getState()?.flowExecution;
                if (!shouldIgnoreExecutionConversationMessage(flowExecution, parsed)) {
                  // chat slice pushes the message; flowExecution slice updates the
                  // execution graph (awaitingApproval/node status on input_required).
                  dispatch(addExecutionConversationMessage({ message: parsed }));
                  dispatch(applyExecutionConversationMessageState({ message: parsed }));
                }
              }
            }

            if (currentEventType === 'done') {
              const flowExecution = getState()?.flowExecution;
              const executionMatches =
                !normalizedExecutionId ||
                String(flowExecution?.executionId || '').trim() ===
                  String(normalizedExecutionId || '').trim();
              dispatch(
                completeExecutionConversationStream({
                  executionId: normalizedExecutionId,
                  status: parsed?.status || 'completed',
                  awaitingApproval: flowExecution?.awaitingApproval ?? null,
                  executionMatches,
                })
              );
            }
          } catch (parseError) {
            console.error('Failed to parse execution conversation event:', parseError, rawData);
          }
        }
      }

      return { agentId: normalizedAgentId, executionId: normalizedExecutionId, reused: false };
    } catch (error) {
      if (controller.signal.aborted || error?.name === 'AbortError') {
        return { agentId: normalizedAgentId, executionId: normalizedExecutionId, aborted: true };
      }

      console.error('Execution conversation stream error:', error);
      const flowExecution = getState()?.flowExecution;
      const executionMatches =
        !normalizedExecutionId ||
        String(flowExecution?.executionId || '').trim() ===
          String(normalizedExecutionId || '').trim();
      dispatch(
        completeExecutionConversationStream({
          executionId: normalizedExecutionId,
          status: 'failed',
          awaitingApproval: flowExecution?.awaitingApproval ?? null,
          executionMatches,
        })
      );
      return rejectWithValue({
        agentId: normalizedAgentId,
        executionId: normalizedExecutionId,
        error: error?.message || 'Execution conversation stream failed',
      });
    } finally {
      unregisterStreamController(streamKey);
    }
  }
);
