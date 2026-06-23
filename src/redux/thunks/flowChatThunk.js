import { createAsyncThunk } from '@reduxjs/toolkit';

import { convertVaultMentions } from '@/utils/vault-mentions';
import { extractErrorMessage, isAbortError } from '@/utils/chat-error-utils';
import { buildVoiceModeRequestMessage } from '@/lib/live-voice-config';
import {
  resolveAgentStreamContent,
  resolveAgentStreamEventType,
  resolveAgentStreamPayload,
} from '@/utils/agent-util';
import {
  buildAwaitingApprovalState,
  buildFlowExecuteStreamUrl,
  buildGenerateFlowDynamicUrl,
  getFlowGenerationErrorDetails,
  resolveFlowEventType,
} from '@/utils/flow-util';
import {
  addAgentMessage,
  addFlowNotification,
  addFlowNodeResult,
  appendNodePanel,
  recordFlowExecutionEvent,
  recordFlowGenerationEvent,
  setVoiceSummary,
  upsertFlowProgressEvent,
} from '../slices/flowChatSlice';
import { sanitizeFileName } from '@/utils';
import { buildDocumentPreviewPayload, normalizePreviewContent } from '../slices/chat/preview-utils';
import { generateId } from '@/components/flow-builder/utils';
import { joinBackendUrl } from '@/lib/backendUrl';
import mergeStreamText from '@/utils/mergeStreamText';
import { EMPTY_RESPONSE_FALLBACK } from '@/constants/agents-constants';
import { normalizeFlowStreamDisplayEvent } from '@/utils/flow-stream-display';
import {
  buildFlowCompletionResponse,
  extractFlowEventState,
  FLOW_COMPLETION_MESSAGES,
} from '@/utils/flow-completion';

const FLOW_GENERATION_PAYLOAD_TEMPLATE = {
  createOnly: true,
  execution_input: {
    agent_id: '6aad74db-11fa-4413-ad48-8d5eb89058ac',
  },
  variables: {
    agent_id: '6aad74db-11fa-4413-ad48-8d5eb89058ac',
  },
};

const parseNodeOutputPayload = (value) => {
  if (!value) return null;
  if (typeof value === 'object') return value;
  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!(trimmed.startsWith('{') || trimmed.startsWith('['))) return null;

  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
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

const buildFlowExecutionVariables = (variables) => {
  if (!Array.isArray(variables)) return {};

  return variables.reduce((acc, variable) => {
    const name = String(variable?.name || '').trim();
    if (!name) return acc;
    acc[name] = variable?.value ?? variable?.default_value ?? variable?.defaultValue ?? '';
    return acc;
  }, {});
};

const resolveVectorDbCollections = async ({ token, databaseIds, vectordbCollections, signal }) => {
  if (Array.isArray(vectordbCollections) && vectordbCollections.length > 0) {
    return vectordbCollections;
  }
  if (!Array.isArray(databaseIds) || databaseIds.length === 0) {
    return vectordbCollections;
  }

  const collectionIds = new Set();

  await Promise.all(
    databaseIds.map(async (databaseId) => {
      const response = await fetch(joinBackendUrl(`/api/v1/vectordb/${databaseId}/collections`), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        signal,
      });
      if (!response.ok) {
        throw new Error(`Failed to load collections for vector DB ${databaseId}`);
      }

      const payload = await response.json();
      const collections = Array.isArray(payload?.data?.collections) ? payload.data.collections : [];
      collections.forEach((collection) => {
        if (collection?.id) {
          collectionIds.add(collection.id);
        }
      });
    })
  );

  return Array.from(collectionIds);
};

const stripFinalResponseControlMarkers = (content) =>
  typeof content === 'string'
    ? content.replace(/<FINAL_RESPONSE>[\s\S]*?<\/FINAL_RESPONSE>/gi, '').trim()
    : '';

export const sendFlowMessage = createAsyncThunk(
  'flowChat/sendFlowMessage',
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
    },
    { rejectWithValue, dispatch, getState, signal }
  ) => {
    try {
      void fileAttachments;
      const rawApiMessage = convertVaultMentions(message, vaultKeys);
      const apiMessage = voiceMode ? buildVoiceModeRequestMessage(rawApiMessage) : rawApiMessage;
      const state = getState();
      const token = state.auth.token;
      const chatRoot = state.flowChat?.chats?.[agentId];
      const existingConversationId = chatRoot?.conversationId ?? null;
      const activeRequestId = chatRoot?.activeRequestId ?? null;
      const isCreateFlowAgent = agent?.flowChatMode === 'create';
      const flowVersion = agent?.flowVersion ?? null;
      const flowExecuteStreamUrl = buildFlowExecuteStreamUrl(agentId, flowVersion);
      const firstFile = files && files.length > 0 ? files[0] : null;

      // ── Branch 1: Flow generation (create mode) ──────────────────────────────
      if (isCreateFlowAgent) {
        void activeRequestId;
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
              dispatch(recordFlowGenerationEvent({ agentId, event: parsed }));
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
          conversationId: existingConversationId,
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
                  dispatch(recordFlowExecutionEvent({ agentId, event: parsed }));

                  if (parsed.event?.type === 'resume_json_preview') {
                    dispatch(addFlowNotification({ agentId, notification: parsed }));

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

      // ── Branch 3: Regular flow SSE execution ─────────────────────────────────
      const normalizedFileMetadataIds = Array.isArray(fileMetadataIds)
        ? fileMetadataIds.filter(Boolean)
        : [];
      const resolvedVectorDbCollections = await resolveVectorDbCollections({
        token,
        databaseIds,
        vectordbCollections,
        signal,
      });

      const response = await fetch(flowExecuteStreamUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          variables: {
            ...buildFlowExecutionVariables(flowVariables),
            user_prompt: apiMessage,
            node: selectedNode?.data || null,
            ...(typeof webSearchEnabled === 'boolean' && {
              web_search_enabled: webSearchEnabled,
            }),
            ...(Array.isArray(databaseIds) &&
              databaseIds.length > 0 && {
                database_ids: databaseIds,
              }),
            ...(Array.isArray(resolvedVectorDbCollections) &&
              resolvedVectorDbCollections.length > 0 && {
                vectordb_collections: resolvedVectorDbCollections,
              }),
            ...(normalizedFileMetadataIds.length > 0 && {
              uploaded_file_ids: normalizedFileMetadataIds,
              file_metadata_ids: normalizedFileMetadataIds,
              file_count: normalizedFileMetadataIds.length,
              has_attachments: true,
              attachment_count: normalizedFileMetadataIds.length,
            }),
          },
        }),
        signal,
      });

      if (!response.ok) {
        throw new Error(`Flow execution failed: ${response.statusText}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let hasReceivedData = false;
      let buffer = '';
      let fullResponse = '';
      let lastMessageId = null;
      let lastModel = null;
      let usageData = null;
      let newConversationId = existingConversationId;

      const processStream = async () => {
        try {
          let awaitingApprovalState = null;
          let pendingInputNodeConfig = null;
          let lastFlowStatus = null;
          let lastFlowError = null;
          // Map nodeId -> node_input captured from node_started events
          const pendingNodeInputs = {};
          while (true) {
            const { done, value } = await reader.read();

            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              if (!line.trim() || line.startsWith(':')) continue;

              if (line.startsWith('event:')) {
                continue;
              }

              if (line.startsWith('data:')) {
                const data = line.substring(5).trim();

                if (data === '[DONE]') {
                  break;
                }

                try {
                  const parsed = JSON.parse(data);
                  const chunkPayload = resolveAgentStreamPayload(parsed);
                  const eventType = resolveAgentStreamEventType(parsed, chunkPayload);
                  const flowEventType = resolveFlowEventType(parsed);
                  const chunkContent = resolveAgentStreamContent(parsed, chunkPayload);
                  const streamConversationId =
                    chunkPayload?.conversation_id ||
                    parsed?.conversation_id ||
                    parsed?.metadata?.conversation_id ||
                    null;

                  hasReceivedData = true;

                  if (streamConversationId) {
                    newConversationId = streamConversationId;
                  }

                  if (chunkPayload?.id || parsed?.id) {
                    lastMessageId = chunkPayload?.id || parsed.id;
                  }
                  if (chunkPayload?.model || parsed?.model) {
                    lastModel = chunkPayload?.model || parsed.model;
                  }
                  if (chunkPayload?.usage || parsed?.usage) {
                    usageData = chunkPayload?.usage || parsed.usage;
                  }

                  dispatch(recordFlowExecutionEvent({ agentId, event: parsed }));
                  const flowEventState = extractFlowEventState(parsed, flowEventType);
                  if (flowEventState.flowStatus) {
                    lastFlowStatus = flowEventState.flowStatus;
                  }
                  if (flowEventState.errorMessage) {
                    lastFlowError = flowEventState.errorMessage;
                  }
                  const flowProgressEvent = normalizeFlowStreamDisplayEvent(parsed);
                  if (flowProgressEvent) {
                    dispatch(
                      upsertFlowProgressEvent({
                        agentId,
                        displayEvent: flowProgressEvent,
                        executionId: parsed.execution_id || null,
                        flowStatus: parsed.status?.flow_status || null,
                        progress: parsed.status?.progress || null,
                      })
                    );
                  }

                  if (eventType === 'stream_complete' || eventType === 'create_conversation') {
                    continue;
                  }

                  // Agent-backed flow executions can emit a regular assistant final response
                  // as a top-level SSE event, e.g. event_type: "agent_response_complete".
                  if (
                    eventType === 'agent_response_complete' ||
                    eventType === 'final_response' ||
                    (parsed.done === true && chunkContent)
                  ) {
                    fullResponse = stripFinalResponseControlMarkers(
                      mergeStreamText(fullResponse, chunkContent)
                    );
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
                        content: fullResponse || chunkContent || EMPTY_RESPONSE_FALLBACK,
                        model: lastModel,
                        usage: usageData,
                      },
                      conversationId: newConversationId,
                    };
                  }

                  if (chunkContent) {
                    fullResponse = mergeStreamText(fullResponse, chunkContent);
                  }

                  const isFlowFailed =
                    flowEventType === 'flow_failed' ||
                    flowEventType === 'flow_error' ||
                    parsed.status?.flow_status === 'failed';
                  if (isFlowFailed) {
                    try {
                      await reader.cancel();
                    } catch {
                      /* ignore */
                    }
                    return {
                      agentId,
                      response: buildFlowCompletionResponse({
                        flowStatus: 'failed',
                        errorMessage: lastFlowError,
                        data: parsed,
                      }),
                      conversationId: newConversationId,
                    };
                  }

                  // ── Detect flow_completed immediately — return without waiting for [DONE]
                  const isFlowCompleted =
                    (parsed.event?.event_type === 'flow_completed' ||
                      parsed.event?.type === 'flow_completed' ||
                      parsed.status?.flow_status === 'completed') &&
                    parsed.status?.flow_status !== 'failed';
                  if (isFlowCompleted) {
                    try {
                      await reader.cancel();
                    } catch {
                      /* ignore */
                    }
                    return {
                      agentId,
                      response: buildFlowCompletionResponse({
                        flowStatus: 'completed',
                        data: parsed,
                      }),
                      conversationId: newConversationId,
                    };
                  }

                  // Handle voice_summary events for voice mode
                  if (parsed.type === 'voice_summary' && parsed.content) {
                    dispatch(setVoiceSummary({ agentId, summary: parsed.content }));
                    continue;
                  }

                  if (flowEventType === 'resume_json_preview') {
                    dispatch(addFlowNotification({ agentId, notification: parsed }));
                  } else if (parsed.type === 'notification') {
                    const priority = parsed.event?.priority || parsed.priority || '';
                    const showInConversation =
                      parsed.message?.show_in_conversation === true ||
                      parsed.event?.show_in_conversation === true;
                    if (priority === 'high' || priority === 'medium' || showInConversation) {
                      dispatch(addFlowNotification({ agentId, notification: parsed }));
                    }
                    if (flowEventType === 'node_started') {
                      const startedNodeId = parsed.event.node_id;
                      if (startedNodeId && parsed.event.node_input) {
                        pendingNodeInputs[startedNodeId] = parsed.event.node_input;
                      }
                      if (parsed.event.node_type === 'input') {
                        pendingInputNodeConfig = {
                          nodeId: startedNodeId,
                          config: parsed.event.node_input?.node_config,
                        };
                      }
                    }

                    if (flowEventType === 'node_progress' && parsed.event?.panel) {
                      // Live panel emission from ml_notebook_stream_run.
                      // Append to (or create) the flow-node-result card for this nodeId.
                      dispatch(
                        appendNodePanel({
                          agentId,
                          nodeId: parsed.event?.node_id || '',
                          nodeName: parsed.event?.node_name || '',
                          nodeType: parsed.event?.node_type || '',
                          panel: parsed.event.panel,
                          executionId: parsed.execution_id || null,
                        })
                      );
                    }
                    if (flowEventType === 'node_completed') {
                      const nodeOutput = parseNodeOutputPayload(parsed.event?.node_output);
                      // code_block nodes wrap their return value inside .output
                      const effectiveOutput =
                        nodeOutput?.output && typeof nodeOutput.output === 'object'
                          ? nodeOutput.output
                          : nodeOutput;
                      // extract adaptive card: prefer stored node_input from node_started,
                      // fall back to node_input embedded in node_completed if present
                      const resolvedNodeInput =
                        pendingNodeInputs[parsed.event?.node_id] ||
                        parsed.event?.node_input ||
                        null;
                      const inputAttachments = resolvedNodeInput?.node_config?.body?.attachments;
                      const adaptiveCard =
                        Array.isArray(inputAttachments) && inputAttachments.length > 0
                          ? (inputAttachments.find(
                              (a) =>
                                a?.content?.type === 'AdaptiveCard' ||
                                a?.contentType === 'application/vnd.microsoft.card.adaptive'
                            )?.content ?? null)
                          : null;
                      const enrichedOutput = adaptiveCard
                        ? { ...effectiveOutput, adaptive_card: adaptiveCard }
                        : effectiveOutput;
                      const hasRichOutput =
                        enrichedOutput &&
                        (enrichedOutput.inference_metrics ||
                          enrichedOutput.metrics ||
                          enrichedOutput.artifact_path ||
                          enrichedOutput.artifact_url ||
                          enrichedOutput.training_metrics ||
                          enrichedOutput.result ||
                          enrichedOutput.media_type ||
                          enrichedOutput.adaptive_card ||
                          (Array.isArray(enrichedOutput.panels) && enrichedOutput.panels.length));
                      if (hasRichOutput) {
                        dispatch(
                          addFlowNodeResult({
                            agentId,
                            nodeId: parsed.event?.node_id || '',
                            nodeName: parsed.event?.node_name || '',
                            nodeType: parsed.event?.node_type || '',
                            nodeOutput: enrichedOutput,
                            executionId: parsed.execution_id || null,
                          })
                        );
                      }
                    }
                    if (flowEventType === 'input_required') {
                      const nodeId = parsed.event.node_id;
                      const inputReqFromEvent = parsed.event?.input_request;
                      const nodeConfig =
                        inputReqFromEvent ||
                        (pendingInputNodeConfig?.nodeId === nodeId
                          ? pendingInputNodeConfig.config
                          : null);
                      awaitingApprovalState = buildAwaitingApprovalState({
                        parsedEvent: parsed.event,
                        executionId: parsed.execution_id,
                        fallbackNodeId: nodeId,
                        inputRequest: nodeConfig,
                      });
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
                  } else if (parsed.type === 'event') {
                    if (flowEventType === 'node_started') {
                      const startedNodeId = parsed.event.node_id;
                      if (startedNodeId && parsed.event.node_input) {
                        pendingNodeInputs[startedNodeId] = parsed.event.node_input;
                      }
                    }
                    if (flowEventType === 'node_progress' && parsed.event?.panel) {
                      dispatch(
                        appendNodePanel({
                          agentId,
                          nodeId: parsed.event?.node_id || '',
                          nodeName: parsed.event?.node_name || '',
                          nodeType: parsed.event?.node_type || '',
                          panel: parsed.event.panel,
                          executionId: parsed.execution_id || null,
                        })
                      );
                    }
                    if (flowEventType === 'node_completed') {
                      const nodeOutput = parseNodeOutputPayload(parsed.event?.node_output);
                      // code_block nodes wrap their return value inside .output
                      const effectiveOutput =
                        nodeOutput?.output && typeof nodeOutput.output === 'object'
                          ? nodeOutput.output
                          : nodeOutput;
                      // extract adaptive card: prefer stored node_input from node_started,
                      // fall back to node_input embedded in node_completed if present
                      const resolvedNodeInput =
                        pendingNodeInputs[parsed.event?.node_id] ||
                        parsed.event?.node_input ||
                        null;
                      const inputAttachments = resolvedNodeInput?.node_config?.body?.attachments;
                      const adaptiveCard =
                        Array.isArray(inputAttachments) && inputAttachments.length > 0
                          ? (inputAttachments.find(
                              (a) =>
                                a?.content?.type === 'AdaptiveCard' ||
                                a?.contentType === 'application/vnd.microsoft.card.adaptive'
                            )?.content ?? null)
                          : null;
                      const enrichedOutput = adaptiveCard
                        ? { ...effectiveOutput, adaptive_card: adaptiveCard }
                        : effectiveOutput;
                      const hasRichOutput =
                        enrichedOutput &&
                        (enrichedOutput.inference_metrics ||
                          enrichedOutput.metrics ||
                          enrichedOutput.artifact_path ||
                          enrichedOutput.artifact_url ||
                          enrichedOutput.training_metrics ||
                          enrichedOutput.result ||
                          enrichedOutput.media_type ||
                          enrichedOutput.adaptive_card ||
                          (Array.isArray(enrichedOutput.panels) && enrichedOutput.panels.length));
                      if (hasRichOutput) {
                        dispatch(
                          addFlowNodeResult({
                            agentId,
                            nodeId: parsed.event?.node_id || '',
                            nodeName: parsed.event?.node_name || '',
                            nodeType: parsed.event?.node_type || '',
                            nodeOutput: enrichedOutput,
                            executionId: parsed.execution_id || null,
                          })
                        );
                      }
                    }
                    if (flowEventType === 'input_required') {
                      const nodeId = parsed.event.node_id;
                      const inputReqFromEvent = parsed.event?.input_request;
                      const nodeConfig =
                        inputReqFromEvent ||
                        (pendingInputNodeConfig?.nodeId === nodeId
                          ? pendingInputNodeConfig.config
                          : null);
                      awaitingApprovalState = buildAwaitingApprovalState({
                        parsedEvent: parsed.event,
                        executionId: parsed.execution_id,
                        fallbackNodeId: nodeId,
                        inputRequest: nodeConfig,
                      });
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
                    return {
                      agentId,
                      response: buildFlowCompletionResponse({
                        flowStatus: lastFlowStatus || 'completed',
                        data: parsed,
                      }),
                      conversationId: newConversationId,
                    };
                  } else if (parsed.type === 'error') {
                    throw new Error(parsed.error || 'Flow execution failed');
                  }
                } catch (parseError) {
                  console.error('Failed to parse SSE data:', parseError, data);
                }
              }
            }
          }

          if (awaitingApprovalState) {
            return {
              agentId,
              response: {
                content: null,
                awaitingApproval: awaitingApprovalState,
                model: 'flow-pending',
              },
              conversationId: newConversationId,
            };
          }
          const finalContent = stripFinalResponseControlMarkers(fullResponse);
          if (finalContent) {
            return {
              agentId,
              response: {
                content: finalContent,
                model: 'flow',
              },
              conversationId: newConversationId,
            };
          }

          return {
            agentId,
            response: buildFlowCompletionResponse({
              flowStatus: lastFlowStatus,
              hasReceivedData,
              errorMessage: lastFlowError,
            }),
            conversationId: newConversationId,
          };
        } catch (error) {
          console.error('Stream processing error:', error);
          if (!hasReceivedData) {
            throw error;
          }
          return {
            agentId,
            response: {
              ...buildFlowCompletionResponse({ flowStatus: 'error' }),
              content: FLOW_COMPLETION_MESSAGES.withErrors,
              metadata: { flowStatus: 'error' },
            },
            conversationId: newConversationId,
          };
        }
      };

      return await processStream();
    } catch (error) {
      if (isAbortError(error)) {
        return rejectWithValue({ agentId, error: null });
      }
      const messageText = extractErrorMessage(error, 'Unable to send message. Please try again.');
      return rejectWithValue({ agentId, error: messageText });
    }
  }
);
