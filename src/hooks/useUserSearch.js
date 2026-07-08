import { useQuery } from '@tanstack/react-query';
import { searchUsers } from '@/services/userService';

const DEFAULT_LIMIT = 30;

/**
 * TanStack Query hook for the user search / mention list.
 *
 * Caches the initial empty-query fetch (`searchUsers('', limit, 0)`) so that
 * switching between agents does not re-fetch the same user list.
 *
 * For debounced typed searches and pagination, continue using the raw
 * `searchUsers` API directly — those are dynamic and user-driven.
 */
export function useUserSearch({ limit = DEFAULT_LIMIT, enabled = true } = {}) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['userSearch', { search: '', limit, offset: 0 }],
    queryFn: () => searchUsers('', limit, 0),
    staleTime: 5 * 60 * 1000,
    enabled,
  });

  return {
    users: data ?? [],
    isLoading,
    error,
  };
}

export default useUserSearch;
