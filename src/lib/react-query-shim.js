import { useState, useEffect, useCallback } from 'react';

const queryCache = new Map();
const listeners = new Map();

export const queryClient = {
  invalidateQueries: ({ queryKey }) => {
    const keyStr = JSON.stringify(queryKey);
    if (listeners.has(keyStr)) {
      listeners.get(keyStr).forEach((fn) => fn());
    }
  },
  setQueryData: (queryKey, updater) => {
    const keyStr = JSON.stringify(queryKey);
    const old = queryCache.get(keyStr);
    const newData = typeof updater === 'function' ? updater(old) : updater;
    queryCache.set(keyStr, newData);
    if (listeners.has(keyStr)) {
      listeners.get(keyStr).forEach((fn) => fn());
    }
  },
  getQueryData: (queryKey) => {
    return queryCache.get(JSON.stringify(queryKey));
  },
  cancelQueries: () => Promise.resolve(),
};

export function useQueryClient() {
  return queryClient;
}

export function useQuery({ queryKey, queryFn, enabled = true }) {
  const keyStr = JSON.stringify(queryKey);
  const [data, setData] = useState(queryCache.get(keyStr));
  const [isPending, setIsPending] = useState(!queryCache.has(keyStr));
  const [isError, setIsError] = useState(false);
  const [error, setError] = useState(null);

  const fetch = useCallback(async () => {
    setIsPending(true);
    setIsError(false);
    try {
      const result = await queryFn({ signal: new AbortController().signal });
      queryCache.set(keyStr, result);
      setData(result);
    } catch (e) {
      setIsError(true);
      setError(e);
    } finally {
      setIsPending(false);
    }
  }, [keyStr, queryFn]);

  useEffect(() => {
    if (!listeners.has(keyStr)) {
      listeners.set(keyStr, new Set());
    }
    listeners.get(keyStr).add(fetch);

    if (enabled && !queryCache.has(keyStr)) {
      fetch();
    } else if (enabled && queryCache.has(keyStr)) {
      setData(queryCache.get(keyStr));
    }

    return () => {
      if (listeners.has(keyStr)) {
        listeners.get(keyStr).delete(fetch);
      }
    };
  }, [enabled, fetch, keyStr]);

  return { data, isPending, isLoading: isPending, isError, error, refetch: fetch };
}

const activePromises = new Map();

export function useSuspenseQuery(options) {
  const { queryKey, queryFn } = options;
  const keyStr = JSON.stringify(queryKey);

  if (!queryCache.has(keyStr)) {
    if (!activePromises.has(keyStr)) {
      const promise = queryFn({ signal: new AbortController().signal })
        .then((data) => {
          queryCache.set(keyStr, data);
          activePromises.delete(keyStr);
          return data;
        })
        .catch((err) => {
          activePromises.delete(keyStr);
          throw err;
        });
      activePromises.set(keyStr, promise);
    }
    throw activePromises.get(keyStr);
  }

  const result = useQuery({ ...options, enabled: true });
  return { ...result, data: result.data || [] };
}

export function useMutation({ mutationFn, onMutate, onSuccess, onError, onSettled }) {
  const [isPending, setIsPending] = useState(false);

  const mutateAsync = async (variables) => {
    setIsPending(true);
    let context;
    let data;
    let error;
    try {
      if (onMutate) {
        context = await onMutate(variables);
      }
      data = await mutationFn(variables);
      if (onSuccess) await onSuccess(data, variables, context);
      return data;
    } catch (e) {
      error = e;
      if (onError) await onError(e, variables, context);
      throw e;
    } finally {
      setIsPending(false);
      if (onSettled) await onSettled(data, error, variables, context);
    }
  };

  const mutate = (variables) => {
    mutateAsync(variables).catch(() => {});
  };

  return { mutate, mutateAsync, isPending };
}

export const QueryClient = function () {
  return queryClient;
};

export const QueryClientProvider = ({ children }) => children;
