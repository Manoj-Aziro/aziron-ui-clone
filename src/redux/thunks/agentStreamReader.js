import {
  resolveAgentStreamContent,
  resolveAgentStreamEventType,
  resolveAgentStreamPayload,
} from '@/utils/agent-util';
import { addAgentStreamEvent, setVoiceSummary } from '../slices/agentChatActions';
import { buildDocumentPreviewPayload, normalizePreviewContent } from '../slices/chat/preview-utils';
import { generateId } from '@/components/flow-builder/utils';
import mergeStreamText from '@/utils/mergeStreamText';
import { EMPTY_RESPONSE_FALLBACK } from '@/constants/agents-constants';

/**
 * Consume an agent SSE stream, dispatching incremental events and returning the
 * final thunk payload. Shared by sendAgentMessage and resumeAgentHumanInput so
 * both paths parse the stream identically.
 *
 * Returns `{ agentId, response, conversationId, awaitingHumanInput? }`.
 * When the run pauses on an ask_human question, `response` is null and
 * `awaitingHumanInput` is true (the interactive card is dispatched separately).
 *
 * @param {{ response: Response, dispatch: Function, agentId: string,
 *   activeRequestId: (string|null), existingConversationId: (string|null) }} params
 */
export const consumeAgentStream = async ({
  response,
  dispatch,
  agentId,
  activeRequestId,
  existingConversationId,
}) => {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullResponse = '';
  let lastMessageId = null;
  let lastModel = null;
  let usageData = null;
  let generatedImage = null;
  let newConversationId = existingConversationId;

  const buildFinalResult = () => {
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
        ...(generatedImage && { metadata: { generated_image: generatedImage } }),
      },
      conversationId: newConversationId,
    };
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (!line.trim() || line.startsWith(':')) continue;

      let data = line.trim();
      if (line.startsWith('data:')) {
        data = line.substring(5).trim();
      } else if (data === '[DONE]') {
        break;
      } else if (!data.startsWith('{')) {
        console.warn('Skipping non-JSON line in agent stream:', data);
        continue;
      }

      try {
        const parsed = JSON.parse(data);
        const chunkPayload = resolveAgentStreamPayload(parsed);
        const eventType = resolveAgentStreamEventType(parsed, chunkPayload);

        const streamConversationId =
          chunkPayload?.conversation_id ||
          parsed?.conversation_id ||
          parsed?.metadata?.conversation_id ||
          null;

        if (streamConversationId) {
          newConversationId = streamConversationId;
        }

        if (eventType === 'create_conversation' && streamConversationId) {
          continue;
        }
        if (eventType === 'stream_complete' && streamConversationId) {
          continue;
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
        const chunkGeneratedImage =
          parsed?.metadata?.generated_image || chunkPayload?.metadata?.generated_image;
        if (chunkGeneratedImage) {
          generatedImage = chunkGeneratedImage;
        }

        const chunkContent = resolveAgentStreamContent(parsed, chunkPayload);

        // Human-in-the-loop: the run paused to ask the user a multiple-choice
        // question. Render the interactive card and end the stream cleanly
        // without producing a normal assistant message. Must be handled before
        // the done/final-response checks because the pause event carries done:true.
        if (eventType === 'ask_human') {
          const payload = parsed?.metadata || chunkPayload?.metadata || {};
          dispatch(
            addAgentStreamEvent({
              agentId,
              requestId: activeRequestId,
              event: { ...parsed, eventType: 'ask_human', payload },
            })
          );
          return {
            agentId,
            response: null,
            conversationId: newConversationId,
            awaitingHumanInput: true,
          };
        }

        if (eventType === 'voice_summary' && chunkContent) {
          dispatch(setVoiceSummary({ agentId, summary: chunkContent }));
          continue;
        }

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
          continue;
        }

        fullResponse = mergeStreamText(fullResponse, chunkContent);

        if (
          eventType === 'agent_response_complete' ||
          eventType === 'final_response' ||
          parsed.done === true
        ) {
          return buildFinalResult();
        }

        if (eventType === 'error' || parsed.error) {
          throw new Error(parsed.error || chunkContent || 'Agent streaming failed');
        }
      } catch (parseError) {
        console.error('Failed to parse agent stream data:', parseError, data);
      }
    }
  }

  return buildFinalResult();
};
