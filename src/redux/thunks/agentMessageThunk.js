import { createAsyncThunk } from '@reduxjs/toolkit';

import { buildVoiceModeRequestMessage } from '@/lib/live-voice-config';
import { convertVaultMentions } from '@/utils/vault-mentions';
import { extractErrorMessage, isAbortError } from '@/utils/chat-error-utils';
import { addAgentStreamEvent, setVoiceSummary } from '../slices/agentChatActions';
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

const getAgentStreamEndpoint = ({ agentId, isKHub, existingConversationId }) => {
  const baseStreamPath = `/api/v1/agents/${agentId}/stream`;
  if (isKHub) {
    return joinBackendUrl(`/api/v1/vectordb/${agentId}/chat`);
  }

  return existingConversationId
    ? joinBackendUrl(`${baseStreamPath}/${existingConversationId}`)
    : joinBackendUrl(baseStreamPath);
};

const buildKHubStreamRequestBody = ({ apiMessage, existingConversationId, agent }) =>
  JSON.stringify({
    message: apiMessage,
    ...(existingConversationId && { conversation_id: existingConversationId }),
    ...(agent?.collectionId && { collection_id: agent.collectionId }),
    ...(agent?.fileId && { file_ids: [agent.fileId] }),
  });

const buildDefaultAgentStreamRequestBody = ({
  apiMessage,
  hasFileMetadata,
  fileMetadataIds,
  voiceMode,
  webSearchEnabled,
  databaseIds,
  resolvedVectorDbCollections,
}) =>
  JSON.stringify({
    message: apiMessage,
    ...(hasFileMetadata && { file_metadata_ids: fileMetadataIds }),
    stream: true,
    ...(voiceMode && { voice_mode: true }),
    ...(typeof webSearchEnabled === 'boolean' && {
      web_search_enabled: webSearchEnabled,
    }),
    ...(Array.isArray(databaseIds) && databaseIds.length > 0 && { database_ids: databaseIds }),
    ...(Array.isArray(resolvedVectorDbCollections) &&
      resolvedVectorDbCollections.length > 0 && {
        vectordb_collections: resolvedVectorDbCollections,
      }),
  });

const buildAgentStreamRequestBody = ({
  isKHub,
  apiMessage,
  existingConversationId,
  agent,
  hasFileMetadata,
  fileMetadataIds,
  voiceMode,
  webSearchEnabled,
  databaseIds,
  resolvedVectorDbCollections,
}) => {
  if (isKHub) {
    return buildKHubStreamRequestBody({ apiMessage, existingConversationId, agent });
  }

  return buildDefaultAgentStreamRequestBody({
    apiMessage,
    hasFileMetadata,
    fileMetadataIds,
    voiceMode,
    webSearchEnabled,
    databaseIds,
    resolvedVectorDbCollections,
  });
};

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

const getAgentStreamLineData = (line) => {
  if (!line.trim() || line.startsWith(':')) {
    return { shouldSkip: true, shouldBreak: false, data: '' };
  }

  const trimmedLine = line.trim();
  if (line.startsWith('data:')) {
    return { shouldSkip: false, shouldBreak: false, data: line.substring(5).trim() };
  }

  if (trimmedLine === '[DONE]') {
    return { shouldSkip: true, shouldBreak: true, data: '' };
  }

  if (!trimmedLine.startsWith('{')) {
    console.warn('Skipping non-JSON line in agent stream:', trimmedLine);
    return { shouldSkip: true, shouldBreak: false, data: '' };
  }

  return { shouldSkip: false, shouldBreak: false, data: trimmedLine };
};

const updateAgentStreamState = ({ streamState, parsed, chunkPayload }) => {
  const streamConversationId =
    chunkPayload?.conversation_id ||
    parsed?.conversation_id ||
    parsed?.metadata?.conversation_id ||
    null;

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

  const chunkGeneratedImage =
    parsed?.metadata?.generated_image || chunkPayload?.metadata?.generated_image;
  if (chunkGeneratedImage) {
    streamState.generatedImage = chunkGeneratedImage;
  }

  return streamConversationId;
};

const createAgentPreviewResponse = ({ agentId, documentData, streamState }) => {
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
};

const createAgentStreamResponse = ({ agentId, streamState, content }) => ({
  agentId,
  response: {
    id: streamState.lastMessageId ?? generateId(),
    content,
    model: streamState.lastModel,
    usage: streamState.usageData,
    ...(streamState.generatedImage && {
      metadata: { generated_image: streamState.generatedImage },
    }),
  },
  conversationId: streamState.newConversationId,
});

const createAgentFinalStreamResponse = ({ agentId, streamState, fallbackContent }) => {
  streamState.fullResponse = streamState.fullResponse
    .replace(/<FINAL_RESPONSE>[\s\S]*?<\/FINAL_RESPONSE>/gi, '')
    .trim();
  const { documentData } = normalizePreviewContent(streamState.fullResponse);

  if (documentData?.metadata?.viewType === 'preview') {
    return createAgentPreviewResponse({ agentId, documentData, streamState });
  }

  return createAgentStreamResponse({
    agentId,
    streamState,
    content: streamState.fullResponse || fallbackContent || EMPTY_RESPONSE_FALLBACK,
  });
};

const dispatchAgentStreamEvent = ({ dispatch, agentId, activeRequestId, parsed, eventType }) => {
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
};

const shouldIgnoreAgentStreamEvent = ({ eventType, streamConversationId }) =>
  (eventType === 'create_conversation' || eventType === 'stream_complete') &&
  Boolean(streamConversationId);

const handleSpecialAgentStreamEvent = ({
  dispatch,
  agentId,
  activeRequestId,
  parsed,
  eventType,
  chunkContent,
}) => {
  if (eventType === 'voice_summary' && chunkContent) {
    dispatch(setVoiceSummary({ agentId, summary: chunkContent }));
    return true;
  }

  if (AGENT_STREAM_EVENT_TYPES.has(eventType)) {
    dispatchAgentStreamEvent({ dispatch, agentId, activeRequestId, parsed, eventType });
    return true;
  }

  return false;
};

const isFinalAgentStreamEvent = ({ eventType, parsed }) =>
  eventType === 'agent_response_complete' || eventType === 'final_response' || parsed.done === true;

const throwAgentStreamErrorIfNeeded = ({ eventType, parsed, chunkContent }) => {
  if (eventType === 'error' || parsed.error) {
    throw new Error(parsed.error || chunkContent || 'Agent streaming failed');
  }
};

const handleAgentStreamData = ({ data, dispatch, agentId, activeRequestId, streamState }) => {
  try {
    const parsed = JSON.parse(data);
    const chunkPayload = resolveAgentStreamPayload(parsed);
    const eventType = resolveAgentStreamEventType(parsed, chunkPayload);
    const streamConversationId = updateAgentStreamState({ streamState, parsed, chunkPayload });

    if (shouldIgnoreAgentStreamEvent({ eventType, streamConversationId })) {
      return null;
    }

    const chunkContent = resolveAgentStreamContent(parsed, chunkPayload);

    if (
      handleSpecialAgentStreamEvent({
        dispatch,
        agentId,
        activeRequestId,
        parsed,
        eventType,
        chunkContent,
      })
    ) {
      return null;
    }

    streamState.fullResponse = mergeStreamText(streamState.fullResponse, chunkContent);

    if (isFinalAgentStreamEvent({ eventType, parsed })) {
      return createAgentFinalStreamResponse({
        agentId,
        streamState,
        fallbackContent: chunkContent || resolveAgentStreamContent(parsed, chunkPayload),
      });
    }

    throwAgentStreamErrorIfNeeded({ eventType, parsed, chunkContent });
  } catch (parseError) {
    console.error('Failed to parse agent stream data:', parseError, data);
  }

  return null;
};

const processAgentStream = async ({ reader, dispatch, agentId, activeRequestId, streamState }) => {
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const { shouldSkip, shouldBreak, data } = getAgentStreamLineData(line);
        if (shouldBreak) {
          break;
        }
        if (shouldSkip) {
          continue;
        }

        const response = handleAgentStreamData({
          data,
          dispatch,
          agentId,
          activeRequestId,
          streamState,
        });
        if (response) {
          return response;
        }
      }
    }

    return createAgentFinalStreamResponse({ agentId, streamState, fallbackContent: null });
  } catch (error) {
    console.error('Agent stream processing error:', error);
    throw error;
  }
};

export const sendAgentMessage = createAsyncThunk(
  'chat/sendAgentMessage',
  async (
    {
      agentId,
      message,
      agent,
      files: _files = null,
      fileAttachments: _fileAttachments = null,
      fileMetadataIds = null,
      vaultKeys = null,
      voiceMode = false,
      webSearchEnabled,
      databaseIds,
      vectordbCollections,
    },
    { rejectWithValue, dispatch, getState, signal }
  ) => {
    try {
      const rawApiMessage = convertVaultMentions(message, vaultKeys);
      const apiMessage = voiceMode ? buildVoiceModeRequestMessage(rawApiMessage) : rawApiMessage;
      const state = getState();
      const token = state.auth.token;
      const chatRoot = state.agentChat?.chats?.[agentId];
      const existingConversationId = chatRoot?.conversationId ?? null;
      const activeRequestId = chatRoot?.activeRequestId ?? null;

      const isKHub = Boolean(agent?.isKnowledgeHub);
      const streamEndpoint = getAgentStreamEndpoint({ agentId, isKHub, existingConversationId });

      const hasFileMetadata = Boolean(fileMetadataIds && fileMetadataIds.length > 0);

      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };
      const resolvedVectorDbCollections = isKHub
        ? vectordbCollections
        : await resolveVectorDbCollections({
            token,
            databaseIds,
            vectordbCollections,
            signal,
          });

      const requestBody = buildAgentStreamRequestBody({
        isKHub,
        apiMessage,
        existingConversationId,
        agent,
        hasFileMetadata,
        fileMetadataIds,
        voiceMode,
        webSearchEnabled,
        databaseIds,
        resolvedVectorDbCollections,
      });

      const response = await fetch(streamEndpoint, {
        method: 'POST',
        headers,
        body: requestBody,
        signal,
      });

      if (!response.ok) {
        throw new Error(`Agent streaming failed: ${response.statusText}`);
      }

      return await processAgentStream({
        reader: response.body.getReader(),
        dispatch,
        agentId,
        activeRequestId,
        streamState: {
          fullResponse: '',
          lastMessageId: null,
          lastModel: null,
          usageData: null,
          generatedImage: null,
          newConversationId: existingConversationId,
        },
      });
    } catch (error) {
      if (isAbortError(error)) {
        return rejectWithValue({ agentId, error: null });
      }
      const messageText = extractErrorMessage(error, 'Unable to send message. Please try again.');
      return rejectWithValue({ agentId, error: messageText });
    }
  }
);
