import {
  clearDismissalState,
  getDismissalState,
  setDismissedAt,
  setPermanentlyDismissed,
  handleError,
} from '@/lib/pwa-idb';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

const QUERY_KEY = ['pwa', 'dismissal'];

/**
 * Default dismissal state.
 * Used when IndexedDB is unavailable or data doesn't exist.
 */
const DEFAULT_STATE = {
  dismissedAt: 0,
  permanentlyDismissed: false,
};

/**
 * Hook to manage PWA install prompt dismissal state using TanStack Query and IndexedDB.
 *
 * Features:
 * - Persists dismissal state across sessions (unlike localStorage which clears on logout)
 * - Optimistic updates for snappy UI
 * - Graceful fallback if IndexedDB is unavailable
 * - No background refetching needed (data only changes via user actions)
 *
 * @returns {{
 *   dismissedAt: number,
 *   permanentlyDismissed: boolean,
 *   isLoading: boolean,
 *   isError: boolean,
 *   dismissTemporarily: () => Promise<void>,
 *   dismissPermanently: () => Promise<void>,
 *   clearDismissal: () => Promise<void>,
 * }}
 */
export function usePwaDismissal() {
  const queryClient = useQueryClient();

  const { data, isPending, isError } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: getDismissalState,
    initialData: DEFAULT_STATE,
  });

  /**
   * Mutation to temporarily dismiss the prompt (30-day cooldown on mobile).
   * On desktop, this behaves the same as dismissPermanently.
   */
  const dismissTemporarilyMutation = useMutation({
    mutationFn: async () => {
      const timestamp = Date.now();
      await setDismissedAt(timestamp);
      return timestamp;
    },
    onMutate: async () => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });

      // Snapshot previous value
      const previousState = queryClient.getQueryData(QUERY_KEY);

      // Optimistically update
      queryClient.setQueryData(QUERY_KEY, (old) => ({
        ...old,
        dismissedAt: Date.now(),
      }));

      return { previousState };
    },
    onError: (_err, _var, context) => handleError(context, queryClient),
  });

  /**
   * Mutation to permanently dismiss the prompt.
   */
  const dismissPermanentlyMutation = useMutation({
    mutationFn: async () => {
      await setPermanentlyDismissed(true);
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      const previousState = queryClient.getQueryData(QUERY_KEY);

      queryClient.setQueryData(QUERY_KEY, (old) => ({
        ...old,
        permanentlyDismissed: true,
        dismissedAt: Date.now(),
      }));

      return { previousState };
    },
    onError: (_err, _var, context) => handleError(context, queryClient),
  });

  /**
   * Mutation to clear dismissal state (called when app is installed).
   */
  const clearDismissalMutation = useMutation({
    mutationFn: clearDismissalState,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      const previousState = queryClient.getQueryData(QUERY_KEY);

      queryClient.setQueryData(QUERY_KEY, DEFAULT_STATE);

      return { previousState };
    },
    onError: (_err, _var, context) => handleError(context, queryClient),
  });

  return {
    dismissedAt: data?.dismissedAt ?? DEFAULT_STATE.dismissedAt,
    permanentlyDismissed: data?.permanentlyDismissed ?? DEFAULT_STATE.permanentlyDismissed,
    isPending,
    isError,
    dismissTemporarily: dismissTemporarilyMutation.mutateAsync,
    dismissPermanently: dismissPermanentlyMutation.mutateAsync,
    clearDismissal: clearDismissalMutation.mutateAsync,
  };
}
