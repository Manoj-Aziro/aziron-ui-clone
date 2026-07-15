import { useEffect, useMemo } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';

import { pulseApi } from '@/services/pulseApiService';

const EMPTY_LIST = [];

// First page renders fast; callers that need a larger aggregate (dashboard metrics)
// opt into background-filling additional pages via `backgroundCap`.
export const SESSIONS_PAGE_SIZE = 20;

export function sessionsPageQueryFn(params, pageSize) {
  return ({ pageParam = 0 }) =>
    pulseApi.sessions({ ...params, limit: pageSize, offset: pageParam });
}

export function sessionsNextPageParam(pageSize) {
  return (lastPage, allPages) => {
    const loaded = lastPage?.sessions?.length || 0;
    if (loaded < pageSize) return undefined;
    return allPages.length * pageSize;
  };
}

// Wraps a paginated pulseApi.sessions() feed as an infinite query. Pass `backgroundCap` to
// keep fetching subsequent pages in the background (up to that many sessions) once the first
// page has rendered — used by dashboards that aggregate metrics across the whole loaded set.
export function usePaginatedSessions({
  queryKey,
  params = {},
  enabled = true,
  pageSize = SESSIONS_PAGE_SIZE,
  backgroundCap = null,
  queryOptions = {},
}) {
  const query = useInfiniteQuery({
    queryKey: [...queryKey, 'paginated', pageSize],
    queryFn: sessionsPageQueryFn(params, pageSize),
    initialPageParam: 0,
    getNextPageParam: sessionsNextPageParam(pageSize),
    enabled,
    ...queryOptions,
  });

  const { fetchNextPage, hasNextPage, isFetchingNextPage, isFetching } = query;

  const sessions = useMemo(
    () => query.data?.pages.flatMap((page) => page?.sessions || []) || EMPTY_LIST,
    [query.data]
  );

  const shouldBackgroundFill =
    backgroundCap != null &&
    enabled &&
    hasNextPage &&
    !isFetchingNextPage &&
    !isFetching &&
    sessions.length < backgroundCap;

  // Deliberately depends on `sessions.length` (not just the derived `shouldBackgroundFill`
  // boolean): consecutive background pages can each resolve with shouldBackgroundFill staying
  // `true` the whole time (isFetching's transient flip to true and back can land in the same
  // commit as the resulting data update), which would leave this effect's dependency unchanged
  // and skip re-firing for the next page. `sessions.length` strictly changes on every page
  // that arrives, so it reliably retriggers the effect until the cap (or hasNextPage) stops it.
  useEffect(() => {
    if (shouldBackgroundFill) fetchNextPage();
  }, [shouldBackgroundFill, sessions.length, fetchNextPage]);

  return {
    sessions,
    data: query.data,
    error: query.error,
    isPending: query.isPending,
    isFetching,
    isSuccess: query.isSuccess,
    dataUpdatedAt: query.dataUpdatedAt,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  };
}
