import { useQuery } from '@tanstack/react-query';
import { getVectorDatabases } from '@/services/apiService';
import { KHUB_RESOURCES } from '@/constants';

async function fetchKnowledgeHubData() {
  const response = await getVectorDatabases();
  const payload = response?.data;

  return Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(payload)
      ? payload
      : [];
}

export function useKnowledgeHub() {
  const {
    data,
    isLoading,
    error,
  } = useQuery({
    queryKey: [KHUB_RESOURCES],
    queryFn: fetchKnowledgeHubData,
    staleTime: 0,
    gcTime: 0,
  });

  return {
    knowledgeHub: data ?? [],
    isLoading,
    error, // Raw Error object
    errorMessage: error?.message || 'Unable to load knowledge hub',
  };
}
