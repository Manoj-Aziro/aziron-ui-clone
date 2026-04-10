import { createAsyncThunk } from '@reduxjs/toolkit';

import { buildVoiceModeRequestMessage } from '@/lib/live-voice-config';
import { convertVaultMentions } from '@/utils/vault-mentions';
// Pure utility helpers (no state, safe to import from chatSlice)
import {
  buildAwaitingApprovalState,
  buildFlowExecuteStreamUrl,
  buildGenerateFlowDynamicUrl,
  getFlowGenerationErrorDetails,
} from '../../utils/flow-util';
// Agent-exclusive actions
import { addAgentStreamEvent, setVoiceSummary } from '../slices/agentChatSlice';
// Flow-exclusive actions
import {
  addAgentMessage,
  addFlowNotification,
  recordFlowExecutionEvent,
  recordFlowGenerationEvent,
} from '../slices/flowChatSlice';
import { sanitizeFileName } from '@/utils';
import {
  resolveAgentStreamContent,
  resolveAgentStreamEventType,
  resolveAgentStreamPayload,
} from '@/utils/agent-util';
import { buildDocumentPreviewPayload, normalizePreviewContent } from '../slices/chat/preview-utils';
import { generateId } from '@/components/flow-builder/utils';
import { joinBackendUrl } from '@/lib/backendUrl';
import mergeStreamText from '@/utils/mergeStreamText';
import { EMPTY_RESPONSE_FALLBACK } from '@/constants/agents-constants';
const FLOW_GENERATION_PAYLOAD_TEMPLATE = {
  createOnly: true,
  execution_input: {
    agent_id: '6aad74db-11fa-4413-ad48-8d5eb89058ac',
  },
  variables: {
    agent_id: '6aad74db-11fa-4413-ad48-8d5eb89058ac',
  },
};

export const sendAgentMessage = createAsyncThunk(
  'chat/sendAgentMessage',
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
    },
    { rejectWithValue, dispatch, getState, signal }
  ) => {
    try {
      void fileAttachments;
      const rawApiMessage = convertVaultMentions(message, vaultKeys);
      const apiMessage = voiceMode ? buildVoiceModeRequestMessage(rawApiMessage) : rawApiMessage;
      const state = getState();
      const token = state.auth.token;
      const isFlowAgent = agent?.isFlow === true;
      const chatRoot = isFlowAgent
        ? state.flowChat?.chats?.[agentId]
        : state.agentChat?.chats?.[agentId];
      const existingConversationId = chatRoot?.conversationId ?? null;
      const activeRequestId = chatRoot?.activeRequestId ?? null;
      const isCreateFlowAgent = isFlowAgent && agent?.flowChatMode === 'create';
      const flowVersion = agent?.flowVersion ?? null;
      const flowExecuteStreamUrl = buildFlowExecuteStreamUrl(agentId, flowVersion);
      const firstFile = files && files.length > 0 ? files[0] : null;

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

        // Build request payload with file_metadata_ids if provided
        const hasFileMetadata = Boolean(fileMetadataIds && fileMetadataIds.length > 0);

        const headers = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        };

        const requestBody = JSON.stringify({
          message: apiMessage,
          ...(hasFileMetadata && { file_metadata_ids: fileMetadataIds }),
          stream: true,
          ...(voiceMode && { voice_mode: true }),
        });

        // Use fetch for streaming responses (supports SSE)
        {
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
                    const chunkPayload = resolveAgentStreamPayload(parsed);
                    const eventType = resolveAgentStreamEventType(parsed, chunkPayload);

                    // Capture conversation_id from metadata events (create_conversation, stream_complete)
                    const streamConversationId =
                      chunkPayload?.conversation_id ||
                      parsed?.conversation_id ||
                      parsed?.metadata?.conversation_id ||
                      null;

                    if (streamConversationId) {
                      newConversationId = streamConversationId;
                    }

                    if (eventType === 'create_conversation' && streamConversationId) {
                      continue; // Skip displaying metadata events
                    }
                    if (eventType === 'stream_complete' && streamConversationId) {
                      continue; // Skip displaying metadata events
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

                    // Capture voice summary and store in agent state
                    const chunkContent = resolveAgentStreamContent(parsed, chunkPayload);

                    if (eventType === 'voice_summary' && chunkContent) {
                      dispatch(setVoiceSummary({ agentId, summary: chunkContent }));
                      continue;
                    }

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

                    fullResponse = mergeStreamText(fullResponse, chunkContent);

                    if (
                      eventType === 'agent_response_complete' ||
                      eventType === 'final_response' ||
                      parsed.done === true
                    ) {
                      fullResponse = fullResponse
                        .replace(/<FINAL_RESPONSE>[\s\S]*?<\/FINAL_RESPONSE>/gi, '')
                        .trim();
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
                            resolveAgentStreamContent(parsed, chunkPayload) ||
                            EMPTY_RESPONSE_FALLBACK,
                          model: lastModel,
                          usage: usageData,
                        },
                        conversationId: newConversationId,
                      };
                    }

                    if (eventType === 'error' || parsed.error) {
                      throw new Error(parsed.error || chunkContent || 'Agent streaming failed');
                    }
                  } catch (parseError) {
                    console.error('Failed to parse agent stream data:', parseError, data);
                  }
                }
              }

              // Stream ended normally
              fullResponse = fullResponse
                .replace(/<FINAL_RESPONSE>[\s\S]*?<\/FINAL_RESPONSE>/gi, '')
                .trim();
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
