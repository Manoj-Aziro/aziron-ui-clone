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
import mergeStreamText from '@/utils/mergeStreamText';
import { EMPTY_RESPONSE_FALLBACK } from '@/constants/agents-constants';
import { normalizeFlowStreamDisplayEvent } from '@/utils/flow-stream-display';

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

const buildFlowExecutionVariables = (variables) => {
  if (!Array.isArray(variables)) return {};

  return variables.reduce((acc, variable) => {
    const name = String(variable?.name || '').trim();
    if (!name) return acc;
    acc[name] = variable?.value ?? variable?.default_value ?? variable?.defaultValue ?? '';
    return acc;
  }, {});
};

const stripFinalResponseControlMarkers = (content) =>
  typeof content === 'string'
    ? content.replace(/<FINAL_RESPONSE>[\s\S]*?<\/FINAL_RESPONSE>/gi, '').trim()
    : '';

const isConversationMetadataEvent = (eventType) =>
  eventType === 'stream_complete' || eventType === 'create_conversation';

const isFinalAgentResponseEvent = ({ eventType, parsed, chunkContent }) =>
  eventType === 'agent_response_complete' ||
  eventType === 'final_response' ||
  (parsed.done === true && Boolean(chunkContent));

const isImmediateFlowCompletionEvent = (parsed) =>
  parsed.event?.event_type === 'flow_completed' ||
  parsed.event?.type === 'flow_completed' ||
  parsed.status?.flow_status === 'completed';

const shouldShowFlowNotification = (parsed) => {
  const priority = parsed.event?.priority || parsed.priority || '';
  return (
    priority === 'high' ||
    priority === 'medium' ||
    parsed.message?.show_in_conversation === true ||
    parsed.event?.show_in_conversation === true
  );
};

const extractStreamConversationId = ({ parsed, chunkPayload }) =>
  chunkPayload?.conversation_id ||
  parsed?.conversation_id ||
  parsed?.metadata?.conversation_id ||
  null;

const applyStreamMetadata = ({ streamState, parsed, chunkPayload, streamConversationId }) => {
  if (streamConversationId) {
    streamState.newConversationId = streamConversationId;
  }
  if (chunkPayload?.id || parsed?.id) {
    streamState.lastMessageId = chunkPayload?.id || parsed.id;
  }
  if (chunkPayload?.model || parsed?.model) {
    streamState.lastModel = chunkPayload?.model || parsed.model;
  }
  if (chunkPayload?.usage || parsed?.usage) {
    streamState.usageData = chunkPayload?.usage || parsed.usage;
  }
};

const dispatchFlowProgressEvent = ({ dispatch, agentId, parsed }) => {
  const flowProgressEvent = normalizeFlowStreamDisplayEvent(parsed);
  if (!flowProgressEvent) {
    return;
  }

  dispatch(
    upsertFlowProgressEvent({
      agentId,
      displayEvent: flowProgressEvent,
      executionId: parsed.execution_id || null,
      flowStatus: parsed.status?.flow_status || null,
      progress: parsed.status?.progress || null,
    })
  );
};

const buildFlowCompletionResult = ({ agentId, parsed, conversationId }) => ({
  agentId,
  response: {
    content: '✅ Flow execution completed',
    model: 'flow',
    data: parsed,
  },
  conversationId,
});

const buildAwaitingApprovalResult = ({ agentId, awaitingApprovalState, conversationId }) => ({
  agentId,
  response: {
    content: null,
    awaitingApproval: awaitingApprovalState,
    model: 'flow-pending',
  },
  conversationId,
});

const buildFlowStreamFallbackResult = ({
  agentId,
  finalContent,
  hasReceivedData,
  conversationId,
}) => ({
  agentId,
  response: {
    content: finalContent
      ? finalContent
      : hasReceivedData
        ? '✅ Flow execution completed'
        : '⚠️ Flow execution completed without notifications',
    model: 'flow',
  },
  conversationId,
});

const buildFlowStreamErrorResult = ({ agentId, conversationId }) => ({
  agentId,
  response: { content: '⚠️ Flow execution completed with errors', model: 'flow' },
  conversationId,
});

const buildCompletedFlowStreamResult = ({ agentId, streamState }) => {
  if (streamState.awaitingApprovalState) {
    return buildAwaitingApprovalResult({
      agentId,
      awaitingApprovalState: streamState.awaitingApprovalState,
      conversationId: streamState.newConversationId,
    });
  }

  return buildFlowStreamFallbackResult({
    agentId,
    finalContent: stripFinalResponseControlMarkers(streamState.fullResponse),
    hasReceivedData: streamState.hasReceivedData,
    conversationId: streamState.newConversationId,
  });
};

const buildAgentFinalResponseResult = ({ agentId, fullResponse, chunkContent, streamState }) => {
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
        id: streamState.lastMessageId ?? generateId(),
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
      id: streamState.lastMessageId ?? generateId(),
      content: fullResponse || chunkContent || EMPTY_RESPONSE_FALLBACK,
      model: streamState.lastModel,
      usage: streamState.usageData,
    },
    conversationId: streamState.newConversationId,
  };
};

const appendFlowNodePanel = ({ dispatch, agentId, parsed }) => {
  if (!parsed.event?.panel) {
    return;
  }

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
};

const getAdaptiveCardFromNodeInput = (nodeInput) => {
  const attachments = nodeInput?.node_config?.body?.attachments;
  if (!Array.isArray(attachments) || attachments.length === 0) {
    return null;
  }

  return (
    attachments.find(
      (attachment) =>
        attachment?.content?.type === 'AdaptiveCard' ||
        attachment?.contentType === 'application/vnd.microsoft.card.adaptive'
    )?.content ?? null
  );
};

const hasRichNodeOutput = (output) =>
  Boolean(
    output &&
    (output.inference_metrics ||
      output.metrics ||
      output.artifact_path ||
      output.artifact_url ||
      output.training_metrics ||
      output.result ||
      output.media_type ||
      output.adaptive_card ||
      (Array.isArray(output.panels) && output.panels.length))
  );

const buildEnrichedNodeOutput = ({ parsed, pendingNodeInputs }) => {
  const nodeOutput = parseNodeOutputPayload(parsed.event?.node_output);
  const effectiveOutput =
    nodeOutput?.output && typeof nodeOutput.output === 'object' ? nodeOutput.output : nodeOutput;
  const resolvedNodeInput =
    pendingNodeInputs[parsed.event?.node_id] || parsed.event?.node_input || null;
  const adaptiveCard = getAdaptiveCardFromNodeInput(resolvedNodeInput);

  return adaptiveCard ? { ...effectiveOutput, adaptive_card: adaptiveCard } : effectiveOutput;
};

const dispatchFlowNodeResult = ({ dispatch, agentId, parsed, pendingNodeInputs }) => {
  const enrichedOutput = buildEnrichedNodeOutput({ parsed, pendingNodeInputs });
  if (!hasRichNodeOutput(enrichedOutput)) {
    return;
  }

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
};

const recordStartedNodeInput = ({ parsed, streamState, captureInputConfig }) => {
  const startedNodeId = parsed.event?.node_id;
  if (startedNodeId && parsed.event?.node_input) {
    streamState.pendingNodeInputs[startedNodeId] = parsed.event.node_input;
  }
  if (captureInputConfig && parsed.event?.node_type === 'input') {
    streamState.pendingInputNodeConfig = {
      nodeId: startedNodeId,
      config: parsed.event?.node_input?.node_config,
    };
  }
};

const handleInputRequiredEvent = ({ dispatch, agentId, parsed, streamState }) => {
  const nodeId = parsed.event?.node_id;
  const nodeConfig =
    parsed.event?.input_request ||
    (streamState.pendingInputNodeConfig?.nodeId === nodeId
      ? streamState.pendingInputNodeConfig.config
      : null);

  streamState.awaitingApprovalState = buildAwaitingApprovalState({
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
};

const handleNodeLifecycleEvent = ({
  dispatch,
  agentId,
  parsed,
  flowEventType,
  streamState,
  captureInputConfig,
}) => {
  if (flowEventType === 'node_started') {
    recordStartedNodeInput({ parsed, streamState, captureInputConfig });
  }
  if (flowEventType === 'node_progress') {
    appendFlowNodePanel({ dispatch, agentId, parsed });
  }
  if (flowEventType === 'node_completed') {
    dispatchFlowNodeResult({
      dispatch,
      agentId,
      parsed,
      pendingNodeInputs: streamState.pendingNodeInputs,
    });
  }
  if (flowEventType === 'input_required') {
    handleInputRequiredEvent({ dispatch, agentId, parsed, streamState });
  }
};

const handleFlowControlEvent = ({ dispatch, agentId, parsed, flowEventType, streamState }) => {
  if (flowEventType === 'resume_json_preview') {
    dispatch(addFlowNotification({ agentId, notification: parsed }));
    return;
  }

  if (parsed.type === 'notification') {
    if (shouldShowFlowNotification(parsed)) {
      dispatch(addFlowNotification({ agentId, notification: parsed }));
    }
    handleNodeLifecycleEvent({
      dispatch,
      agentId,
      parsed,
      flowEventType,
      streamState,
      captureInputConfig: true,
    });
    return;
  }

  if (parsed.type === 'event') {
    handleNodeLifecycleEvent({
      dispatch,
      agentId,
      parsed,
      flowEventType,
      streamState,
      captureInputConfig: false,
    });
    return;
  }

  if (parsed.type === 'error') {
    throw new Error(parsed.error || 'Flow execution failed');
  }
};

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

const cancelReaderSafely = async (reader) => {
  try {
    await reader.cancel?.();
  } catch {
    /* ignore */
  }
};

const handleParsedFlowStreamEvent = async ({ dispatch, agentId, parsed, reader, streamState }) => {
  const chunkPayload = resolveAgentStreamPayload(parsed);
  const eventType = resolveAgentStreamEventType(parsed, chunkPayload);
  const flowEventType = resolveFlowEventType(parsed);
  const chunkContent = resolveAgentStreamContent(parsed, chunkPayload);
  const streamConversationId = extractStreamConversationId({ parsed, chunkPayload });

  streamState.hasReceivedData = true;
  applyStreamMetadata({ streamState, parsed, chunkPayload, streamConversationId });
  dispatch(recordFlowExecutionEvent({ agentId, event: parsed }));
  dispatchFlowProgressEvent({ dispatch, agentId, parsed });

  if (isConversationMetadataEvent(eventType)) {
    return null;
  }

  if (isFinalAgentResponseEvent({ eventType, parsed, chunkContent })) {
    streamState.fullResponse = stripFinalResponseControlMarkers(
      mergeStreamText(streamState.fullResponse, chunkContent)
    );
    return buildAgentFinalResponseResult({
      agentId,
      fullResponse: streamState.fullResponse,
      chunkContent,
      streamState,
    });
  }

  if (chunkContent) {
    streamState.fullResponse = mergeStreamText(streamState.fullResponse, chunkContent);
  }

  if (isImmediateFlowCompletionEvent(parsed)) {
    await cancelReaderSafely(reader);
    return buildFlowCompletionResult({
      agentId,
      parsed,
      conversationId: streamState.newConversationId,
    });
  }

  if (parsed.type === 'voice_summary' && parsed.content) {
    dispatch(setVoiceSummary({ agentId, summary: parsed.content }));
    return null;
  }

  if (parsed.type === 'complete' || parsed.status === 'completed') {
    return buildFlowCompletionResult({
      agentId,
      parsed,
      conversationId: streamState.newConversationId,
    });
  }

  handleFlowControlEvent({ dispatch, agentId, parsed, flowEventType, streamState });
  return null;
};

const processFlowStreamLine = async ({ dispatch, agentId, line, reader, streamState }) => {
  const parsedLine = parseFlowStreamLine(line);
  if (parsedLine.skip || parsedLine.stopChunk) {
    return parsedLine;
  }

  try {
    const parsed = JSON.parse(parsedLine.data);
    const result = await handleParsedFlowStreamEvent({
      dispatch,
      agentId,
      parsed,
      reader,
      streamState,
    });
    return { result };
  } catch (parseError) {
    console.error('Failed to parse SSE data:', parseError, parsedLine.data);
    return {};
  }
};

export const sendFlowMessage = createAsyncThunk(
  'flowChat/sendFlowMessage',
  async (
    {
      agentId,
      message,
      agent,
      files = null,
      fileAttachments: _fileAttachments = null,
      fileMetadataIds: _fileMetadataIds = null,
      vaultKeys = null,
      voiceMode = false,
      selectedNode = null,
      flowVariables = null,
    },
    { rejectWithValue, dispatch, getState, signal }
  ) => {
    try {
      const rawApiMessage = convertVaultMentions(message, vaultKeys);
      const apiMessage = voiceMode ? buildVoiceModeRequestMessage(rawApiMessage) : rawApiMessage;
      const state = getState();
      const token = state.auth.token;
      const chatRoot = state.flowChat?.chats?.[agentId];
      const existingConversationId = chatRoot?.conversationId ?? null;
      const isCreateFlowAgent = agent?.flowChatMode === 'create';
      const flowVersion = agent?.flowVersion ?? null;
      const flowExecuteStreamUrl = buildFlowExecuteStreamUrl(agentId, flowVersion);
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
              dispatch(recordFlowGenerationEvent({ agentId, event: parsed }));
              const parsedError = getFlowGenerationErrorDetails(parsed);
              if (parsedError && !flowGenerationError) {
                flowGenerationError = parsedError;
              }
              if (parsed.event?.action === 'create_flow_completed') {
                createdFlowId = parsed.event?.details?.flow_id ?? null;
                createdFlowName = parsed.event?.details?.name ?? null;
              }
            } catch {
              // skip malformed lines
            }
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
          },
        }),
        signal,
      });

      if (!response.ok) {
        throw new Error(`Flow execution failed: ${response.statusText}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      const streamState = {
        awaitingApprovalState: null,
        fullResponse: '',
        hasReceivedData: false,
        lastMessageId: null,
        lastModel: null,
        newConversationId: existingConversationId,
        pendingInputNodeConfig: null,
        pendingNodeInputs: {},
        usageData: null,
      };

      const processStream = async () => {
        try {
          while (true) {
            const { done, value } = await reader.read();

            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              const { result, stopChunk } = await processFlowStreamLine({
                dispatch,
                agentId,
                line,
                reader,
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

          return buildCompletedFlowStreamResult({ agentId, streamState });
        } catch (error) {
          console.error('Stream processing error:', error);
          if (!streamState.hasReceivedData) {
            throw error;
          }
          return buildFlowStreamErrorResult({
            agentId,
            conversationId: streamState.newConversationId,
          });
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
