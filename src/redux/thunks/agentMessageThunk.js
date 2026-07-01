import { createAsyncThunk } from '@reduxjs/toolkit';

import { buildVoiceModeRequestMessage } from '@/lib/live-voice-config';
import { convertVaultMentions } from '@/utils/vault-mentions';
import { extractErrorMessage, isAbortError } from '@/utils/chat-error-utils';
import { joinBackendUrl } from '@/lib/backendUrl';
import { consumeAgentStream } from './agentStreamReader';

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
      const baseStreamPath = `/api/v1/agents/${agentId}/stream`;
      const streamEndpoint = isKHub
        ? joinBackendUrl(`/api/v1/vectordb/${agentId}/chat`)
        : existingConversationId
          ? joinBackendUrl(`${baseStreamPath}/${existingConversationId}`)
          : joinBackendUrl(baseStreamPath);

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

      const requestBody = isKHub
        ? JSON.stringify({
            message: apiMessage,
            ...(existingConversationId && { conversation_id: existingConversationId }),
            ...(agent?.collectionId && { collection_id: agent.collectionId }),
            ...(agent?.fileId && { file_ids: [agent.fileId] }),
          })
        : JSON.stringify({
            message: apiMessage,
            ...(hasFileMetadata && { file_metadata_ids: fileMetadataIds }),
            stream: true,
            ...(voiceMode && { voice_mode: true }),
            ...(typeof webSearchEnabled === 'boolean' && {
              web_search_enabled: webSearchEnabled,
            }),
            ...(Array.isArray(databaseIds) &&
              databaseIds.length > 0 && { database_ids: databaseIds }),
            ...(Array.isArray(resolvedVectorDbCollections) &&
              resolvedVectorDbCollections.length > 0 && {
                vectordb_collections: resolvedVectorDbCollections,
              }),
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

      return await consumeAgentStream({
        response,
        dispatch,
        agentId,
        activeRequestId,
        existingConversationId,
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
