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
import { createAgent } from '@/services/apiService';
import { queryClient } from '@/lib/queryUtils';
import { joinBackendUrl } from '@/lib/backendUrl';
import mergeStreamText from '@/utils/mergeStreamText';
import { AGNTS_KEY, EMPTY_RESPONSE_FALLBACK } from '@/constants/agents-constants';
import { buildGeneratedAgentPayloadFromText } from '@/utils/generatedAgentPayload';

const CREATE_SKILL_AGENT_NAME = 'create skill agent';

const normalizeAgentIdentity = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const isCreateSkillAgent = (agent) => {
  const values = [
    agent?.name,
    agent?.title,
    agent?.label,
    agent?.slug,
    agent?.metadata?.name,
    agent?.metadata?.slug,
    agent?.metadata?.agent_type,
    agent?.metadata?.agentType,
  ];

  return values.some((value) => normalizeAgentIdentity(value) === CREATE_SKILL_AGENT_NAME);
};

const extractCreatedAgent = (response) =>
  response?.data?.data ?? response?.data ?? response ?? null;

const maybeCreateGeneratedSkillAgent = async ({
  agent,
  content,
  databaseIds,
  vectordbCollections,
}) => {
  if (!isCreateSkillAgent(agent)) {
    return null;
  }

  const payload = buildGeneratedAgentPayloadFromText(content, {
    databaseIds,
    vectordbCollections,
  });

  if (!payload) {
    return null;
  }

  const created = extractCreatedAgent(await createAgent(payload));
  queryClient.invalidateQueries({ queryKey: [AGNTS_KEY], refetchType: 'all' });

  return {
    id: created?.id ?? created?._id ?? null,
    name: created?.name ?? payload.name,
  };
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

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullResponse = '';
      let lastMessageId = null;
      let lastModel = null;
      let usageData = null;
      let generatedImage = null;
      let newConversationId = existingConversationId;

      const processAgentStream = async () => {
        try {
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

                  const responseContent =
                    fullResponse ||
                    chunkContent ||
                    resolveAgentStreamContent(parsed, chunkPayload) ||
                    EMPTY_RESPONSE_FALLBACK;
                  const createdSkillAgent = await maybeCreateGeneratedSkillAgent({
                    agent,
                    content: responseContent,
                    databaseIds,
                    vectordbCollections: resolvedVectorDbCollections,
                  });

                  return {
                    agentId,
                    response: {
                      id: lastMessageId ?? generateId(),
                      content: responseContent,
                      model: lastModel,
                      usage: usageData,
                      ...((generatedImage || createdSkillAgent) && {
                        metadata: {
                          ...(generatedImage && { generated_image: generatedImage }),
                          ...(createdSkillAgent && {
                            generated_skill_agent: createdSkillAgent,
                          }),
                        },
                      }),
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

          const responseContent = fullResponse || EMPTY_RESPONSE_FALLBACK;
          const createdSkillAgent = await maybeCreateGeneratedSkillAgent({
            agent,
            content: responseContent,
            databaseIds,
            vectordbCollections: resolvedVectorDbCollections,
          });

          return {
            agentId,
            response: {
              id: lastMessageId ?? generateId(),
              content: responseContent,
              model: lastModel,
              usage: usageData,
              ...((generatedImage || createdSkillAgent) && {
                metadata: {
                  ...(generatedImage && { generated_image: generatedImage }),
                  ...(createdSkillAgent && { generated_skill_agent: createdSkillAgent }),
                },
              }),
            },
            conversationId: newConversationId,
          };
        } catch (error) {
          console.error('Agent stream processing error:', error);
          throw error;
        }
      };

      return await processAgentStream();
    } catch (error) {
      if (isAbortError(error)) {
        return rejectWithValue({ agentId, error: null });
      }
      const messageText = extractErrorMessage(error, 'Unable to send message. Please try again.');
      return rejectWithValue({ agentId, error: messageText });
    }
  }
);
