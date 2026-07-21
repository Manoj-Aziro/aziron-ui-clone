import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import {
  addAgentMessage,
  addErrorMessage,
  addFlowNotification,
  addFlowNodeResult,
  addStreamBlock,
  appendNodePanel,
  clearActiveStream,
  setAgentConversationId,
  setStreamingStatus,
  setVoiceSummary,
  upsertFlowProgressEvent,
} from '@/redux/slices/chatSlice';
import { recordFlowExecutionEvent } from '@/redux/slices/flowExecutionSlice';
import { getStreamController, unregisterStreamController } from '@/lib/activeStreamRegistry';
import {
  buildAgentStreamBlock,
  classifyStreamEvent,
  parseSseDataLine,
  parseStreamEvent,
  splitSseLines,
} from '@/utils/chat-stream-parsing';
import { extractErrorMessage, isAbortError } from '@/utils/chat-error-utils';
import { EMPTY_RESPONSE_FALLBACK } from '@/constants/agents-constants';
import { normalizeFlowStreamDisplayEvent } from '@/utils/flow-stream-display';
import { buildFlowCompletionResponse } from '@/utils/flow-completion';
import { parseNodeOutputPayload } from '@/utils/chat-stream-parsing';
import { generateId } from '@/components/flow-builder/utils';

/**
 * Invisible component that owns the active SSE connection.
 *
 * It reads the active stream descriptor from the store, fetches the matching
 * AbortController from the module-level registry, and dispatches stream events
 * back into the unified chat slice.
 *
 * AbortController instances are intentionally kept out of this component and
 * out of Redux state; they live in activeStreamRegistry keyed by requestId.
 */
export function ChatStreamer() {
  const dispatch = useDispatch();
  const activeStream = useSelector((state) => state.chat?.chat?.activeStream);
  const token = useSelector((state) => state.auth?.token);
  const activeRequestIdRef = useRef(null);

  useEffect(() => {
    if (!activeStream) {
      return undefined;
    }

    const { requestId, streamType = 'agent', descriptor = {} } = activeStream;
    if (!requestId || activeRequestIdRef.current === requestId) {
      return undefined;
    }

    activeRequestIdRef.current = requestId;

    const controller = getStreamController(requestId);
    if (!controller) {
      console.warn('ChatStreamer: no AbortController registered for', requestId);
      dispatch(clearActiveStream());
      return undefined;
    }

    dispatch(setStreamingStatus('loading'));

    const runStream = async () => {
      let response;
      try {
        response = await fetch(descriptor.endpoint, {
          method: descriptor.method || 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            ...(descriptor.headers || {}),
          },
          body: descriptor.body,
          signal: controller.signal,
        });
      } catch (error) {
        if (isAbortError(error)) {
          dispatch(setStreamingStatus('idle'));
          return;
        }
        throw error;
      }

      if (!response.ok) {
        throw new Error(`Streaming failed: ${response.statusText}`);
      }

      if (!response.body) {
        throw new Error('Streaming response has no body');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullResponse = '';
      let lastMessageId = null;
      let lastModel = null;
      let usageData = null;
      let generatedImage = null;
      let sources = null;
      let lastFlowStatus = null;
      let lastFlowError = null;
      let lastConversationId = null;
      let hasReceivedData = false;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          hasReceivedData = true;
          const { lines, buffer: nextBuffer } = splitSseLines(value, decoder, buffer);
          buffer = nextBuffer;

          for (const line of lines) {
            const data = parseSseDataLine(line);
            if (!data) continue;

            const event = parseStreamEvent(data);
            if (event?.parseError) {
              console.error('Failed to parse SSE data:', event.parseError, data);
              continue;
            }
            if (!event) continue;

            if (event.messageId) lastMessageId = event.messageId;
            if (event.model) lastModel = event.model;
            if (event.usage) usageData = event.usage;
            // Capture the backend conversation id so the next message reuses the
            // same conversation instead of creating a new one each send.
            if (event.conversationId && event.conversationId !== lastConversationId) {
              lastConversationId = event.conversationId;
              dispatch(setAgentConversationId(event.conversationId));
            }
            if (event.generatedImage) generatedImage = event.generatedImage;
            // Retrieval sources may arrive on a mid-stream event (e.g.
            // vector_search_complete) or on the final response; keep the last
            // non-empty set so it rides on the persisted assistant message.
            if (Array.isArray(event.sources) && event.sources.length > 0) {
              sources = event.sources;
            }
            if (event.status?.flow_status) lastFlowStatus = event.status.flow_status;
            if (event.status?.error_message) lastFlowError = event.status.error_message;

            const category = classifyStreamEvent(event);

            switch (category) {
              case 'voice_summary':
                dispatch(setVoiceSummary(event.content));
                break;

              case 'agent_stream_event':
                dispatch(addStreamBlock({ block: buildAgentStreamBlock(event, requestId) }));
                break;

              case 'agent_chunk':
                fullResponse = `${fullResponse}${event.content || ''}`;
                break;

              case 'agent_final':
                fullResponse = `${fullResponse}${event.content || ''}`;
                break;

              case 'flow_execution_event':
                dispatch(recordFlowExecutionEvent({ event: event.raw }));
                handleFlowEvent(dispatch, event, {
                  setLastFlowStatus: (status) => {
                    lastFlowStatus = status;
                  },
                });
                break;

              case 'flow_notification':
                dispatch(addFlowNotification({ notification: event.raw }));
                break;

              case 'conversation_meta':
                // Lifecycle metadata only (create_conversation / stream_complete);
                // the id was captured above. Nothing to render.
                break;

              case 'error':
                throw new Error(event.raw?.error || event.content || 'Streaming failed');

              default:
                // Unknown events with content are treated as agent text chunks.
                if (event.content) {
                  fullResponse = `${fullResponse}${event.content}`;
                }
                break;
            }

            const isFlowFailed =
              event.flowEventType === 'flow_failed' ||
              event.flowEventType === 'flow_error' ||
              event.status?.flow_status === 'failed';

            if (isFlowFailed) {
              await reader.cancel();
              dispatch(
                addAgentMessage({
                  response: buildFlowCompletionResponse({
                    flowStatus: 'failed',
                    errorMessage: lastFlowError,
                    data: event.raw,
                  }),
                })
              );
              dispatch(setStreamingStatus('failed'));
              dispatch(clearActiveStream());
              return;
            }

            const isFlowCompleted =
              event.flowEventType === 'flow_completed' || event.status?.flow_status === 'completed';

            if (streamType === 'flow' && isFlowCompleted) {
              await reader.cancel();
              dispatch(
                addAgentMessage({
                  response: buildFlowCompletionResponse({
                    flowStatus: 'completed',
                    data: event.raw,
                  }),
                })
              );
              dispatch(setStreamingStatus('succeeded'));
              dispatch(clearActiveStream());
              return;
            }
          }
        }

        // Stream finished naturally.
        if (streamType === 'agent') {
          const finalContent = fullResponse
            .replace(/<FINAL_RESPONSE>[\s\S]*?<\/FINAL_RESPONSE>/gi, '')
            .trim();
          const finalMetadata = {};
          if (generatedImage) finalMetadata.generated_image = generatedImage;
          if (sources && sources.length > 0) finalMetadata.sources = sources;
          dispatch(
            addAgentMessage({
              response: {
                id: lastMessageId ?? generateId(),
                content: finalContent || EMPTY_RESPONSE_FALLBACK,
                model: lastModel,
                usage: usageData,
                ...(Object.keys(finalMetadata).length > 0 && { metadata: finalMetadata }),
              },
            })
          );
          dispatch(setStreamingStatus('succeeded'));
        } else if (streamType === 'flow' && !lastFlowStatus) {
          dispatch(
            addAgentMessage({
              response: buildFlowCompletionResponse({
                flowStatus: lastFlowStatus,
                hasReceivedData,
                errorMessage: lastFlowError,
              }),
            })
          );
          dispatch(setStreamingStatus('succeeded'));
        }
      } catch (error) {
        if (isAbortError(error)) {
          dispatch(setStreamingStatus('idle'));
          return;
        }
        throw error;
      } finally {
        dispatch(clearActiveStream());
        unregisterStreamController(requestId);
        activeRequestIdRef.current = null;
      }
    };

    runStream().catch((error) => {
      console.error('ChatStreamer error:', error);
      dispatch(
        addErrorMessage({
          error: extractErrorMessage(error, 'Something went wrong. Please try again.'),
        })
      );
      dispatch(setStreamingStatus('failed'));
      dispatch(clearActiveStream());
      unregisterStreamController(requestId);
      activeRequestIdRef.current = null;
    });

    return () => {
      // Abort the in-flight fetch so the network request stops and runStream's
      // catch/finally blocks handle the remaining Redux cleanup.  Without the
      // abort the controller is removed from the registry while the fetch keeps
      // running, leaving the Stop button with nothing to cancel.
      if (activeRequestIdRef.current === requestId) {
        controller.abort();
        activeRequestIdRef.current = null;
      }
    };
  }, [activeStream, token, dispatch]);

  return null;
}

function handleFlowEvent(dispatch, event, ctx) {
  const flowEventType = event.flowEventType;
  const raw = event.raw || {};

  if (
    flowEventType === 'flow_progress' ||
    flowEventType === 'node_started' ||
    flowEventType === 'node_completed'
  ) {
    const displayEvent = normalizeFlowStreamDisplayEvent(raw);
    if (displayEvent) {
      dispatch(
        upsertFlowProgressEvent({
          displayEvent,
          executionId: raw.execution_id || null,
          flowStatus: raw.status?.flow_status || null,
          progress: raw.status?.progress || null,
        })
      );
    }
  }

  if (flowEventType === 'node_progress' && raw.event?.panel) {
    dispatch(
      appendNodePanel({
        nodeId: raw.event?.node_id || '',
        nodeName: raw.event?.node_name || '',
        nodeType: raw.event?.node_type || '',
        panel: raw.event.panel,
        executionId: raw.execution_id || null,
      })
    );
  }

  if (flowEventType === 'node_completed') {
    const nodeOutput = parseNodeOutputPayload(raw.event?.node_output);
    const effectiveOutput =
      nodeOutput?.output && typeof nodeOutput.output === 'object' ? nodeOutput.output : nodeOutput;

    const hasRichOutput =
      effectiveOutput &&
      (effectiveOutput.inference_metrics ||
        effectiveOutput.metrics ||
        effectiveOutput.artifact_path ||
        effectiveOutput.artifact_url ||
        effectiveOutput.training_metrics ||
        effectiveOutput.result ||
        effectiveOutput.media_type ||
        (Array.isArray(effectiveOutput.panels) && effectiveOutput.panels.length));

    if (hasRichOutput) {
      dispatch(
        addFlowNodeResult({
          nodeId: raw.event?.node_id || '',
          nodeName: raw.event?.node_name || '',
          nodeType: raw.event?.node_type || '',
          nodeOutput: effectiveOutput,
          executionId: raw.execution_id || null,
        })
      );
    }
  }

  if (raw.status?.flow_status) {
    ctx.setLastFlowStatus(raw.status.flow_status);
  }
}

export default ChatStreamer;
