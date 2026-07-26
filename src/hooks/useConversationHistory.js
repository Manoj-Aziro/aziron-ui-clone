import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getConversationHistory } from '@/services/apiService';
import { CONV_HISTORY } from '@/constants';

function buildHistoryParams(agentId, { page, pageSize, sortBy, sortDir }) {
  const params = { page, pageSize };
  if (agentId) params.agentId = agentId;
  if (sortBy) params.sortBy = sortBy;
  if (sortDir) params.sortDir = sortDir;
  return params;
}

function normalizeHistoryResponse(response) {
  const payload = response?.data ?? response;
  const conversationsData = Array.isArray(payload?.conversations)
    ? payload.conversations
    : Array.isArray(payload)
      ? payload
      : [];

  const items = conversationsData.map((c) => ({
    id: c.id,
    agent_id: c.agent_id,
    text: c.title || 'New Chat',
  }));

  return {
    items,
    page: payload?.page ?? 1,
    totalPages: payload?.total_pages ?? 1,
    pageSize: payload?.page_size ?? 10,
  };
}

/**
 * TanStack Query hook for paginated conversation history.
 * Shares cache with the sidebar's `conv-history` query via CONV_HISTORY key.
 */
export function useConversationHistory(
  agentId,
  { page = 1, pageSize = 10, sortBy = 'updated_at', sortDir = 'desc' } = {}
) {
  const [historyPage, setHistoryPage] = useState(page);

  const queryKey = useMemo(
    () => [CONV_HISTORY, { agentId, page: historyPage, pageSize, sortBy, sortDir }],
    [agentId, historyPage, pageSize, sortBy, sortDir]
  );

  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: async () => {
      const params = buildHistoryParams(agentId, {
        page: historyPage,
        pageSize,
        sortBy,
        sortDir,
      });
      const response = await getConversationHistory(params.agentId, {
        page: params.page,
        pageSize: params.pageSize,
        sortBy: params.sortBy,
        sortDir: params.sortDir,
      });
      return normalizeHistoryResponse(response);
    },
    staleTime: 30 * 1000,
  });

  return {
    items: data?.items ?? [],
    page: data?.page ?? historyPage,
    totalPages: data?.totalPages ?? 1,
    pageSize: data?.pageSize ?? pageSize,
    isLoading,
    error: error?.message ?? null,
    refetch,
    setHistoryPage,
  };
}
