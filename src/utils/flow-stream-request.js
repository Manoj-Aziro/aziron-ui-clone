import { joinBackendUrl } from '@/lib/backendUrl';
import { buildFlowExecuteStreamUrl } from './flow-util';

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

const buildFlowExecutionVariables = (variables) => {
  if (!Array.isArray(variables)) return {};

  return variables.reduce((acc, variable) => {
    const name = String(variable?.name || '').trim();
    if (!name) return acc;
    acc[name] = variable?.value ?? variable?.default_value ?? variable?.defaultValue ?? '';
    return acc;
  }, {});
};

export const prepareFlowStream = async ({
  agentId,
  agent,
  message,
  fileMetadataIds,
  selectedNode,
  flowVariables,
  webSearchEnabled,
  databaseIds,
  vectordbCollections,
  token,
  signal,
}) => {
  const isCreateFlowAgent = agent?.flowChatMode === 'create';

  if (isCreateFlowAgent) {
    return { streamType: 'flow-create' };
  }

  const flowVersion = agent?.flowVersion ?? null;
  const flowExecuteStreamUrl = buildFlowExecuteStreamUrl(agentId, flowVersion);

  const normalizedFileMetadataIds = Array.isArray(fileMetadataIds)
    ? fileMetadataIds.filter(Boolean)
    : [];

  const resolvedVectorDbCollections = await resolveVectorDbCollections({
    token,
    databaseIds,
    vectordbCollections,
    signal,
  });

  return {
    endpoint: flowExecuteStreamUrl,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      variables: {
        ...buildFlowExecutionVariables(flowVariables),
        user_prompt: message,
        node: selectedNode?.data || null,
        ...(typeof webSearchEnabled === 'boolean' && {
          web_search_enabled: webSearchEnabled,
        }),
        ...(Array.isArray(databaseIds) &&
          databaseIds.length > 0 && { database_ids: databaseIds }),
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
    streamType: 'flow',
  };
};
