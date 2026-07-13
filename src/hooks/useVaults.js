import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getVaults } from '@/services/apiService';

/**
 * Fetch vault/environment variables using TanStack Query.
 * Results are cached for 5 minutes (vaults rarely change) so switching between
 * agents does not re-fetch the same data.
 */
export function useVaults() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['vaults'],
    queryFn: async () => {
      const response = await getVaults();
      return response?.data?.data?.env_variables || [];
    },
    staleTime: 5 * 60 * 1000,
    select: (raw) => (Array.isArray(raw) ? raw : []),
  });

  const vaults = useMemo(() => data ?? [], [data]);

  return { vaults, isLoading, error, refetch };
}
