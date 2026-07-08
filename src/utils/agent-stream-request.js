import { joinBackendUrl } from '@/lib/backendUrl';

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

export const buildUserMessageAttachments = ({ uploadedFiles, fileAttachments, fileMetadataIds }) => {
  if (fileAttachments) {
    return fileAttachments;
  }

  if (!fileMetadataIds || fileMetadataIds.length === 0) {
    return undefined;
  }

  return uploadedFiles
    .filter((f) => fileMetadataIds.includes(f.fileMetadataId))
    .map((f) => ({
      name: f.name,
      size: f.size,
      type: f.type,
      fileMetadataId: f.fileMetadataId,
      uploadStatus: 'completed',
      uploadProgress: 100,
      fileRefId: f.fileRefId,
      preview: f.preview,
    }));
};

export const prepareAgentStream = async ({
  agentId,
  agent,
  message,
  fileMetadataIds,
  voiceMode,
  webSearchEnabled,
  databaseIds,
  vectordbCollections,
  conversationId,
  token,
  signal,
}) => {
  const isKHub = Boolean(agent?.isKnowledgeHub);
  const baseStreamPath = `/api/v1/agents/${agentId}/stream`;
  const streamEndpoint = isKHub
    ? joinBackendUrl(`/api/v1/vectordb/${agentId}/chat`)
    : conversationId
      ? joinBackendUrl(`${baseStreamPath}/${conversationId}`)
      : joinBackendUrl(baseStreamPath);

  const hasFileMetadata = Boolean(fileMetadataIds && fileMetadataIds.length > 0);
  const resolvedVectorDbCollections = isKHub
    ? vectordbCollections
    : await resolveVectorDbCollections({
        token,
        databaseIds,
        vectordbCollections,
        signal,
      });

  const body = isKHub
    ? JSON.stringify({
        message,
        ...(conversationId && { conversation_id: conversationId }),
        ...(agent?.collectionId && { collection_id: agent.collectionId }),
        ...(agent?.fileId && { file_ids: [agent.fileId] }),
      })
    : JSON.stringify({
        message,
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

  return {
    endpoint: streamEndpoint,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body,
    streamType: 'agent',
  };
};
