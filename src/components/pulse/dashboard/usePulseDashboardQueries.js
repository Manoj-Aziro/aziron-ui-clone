import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import {
  EMPTY_LIST,
  EMPTY_OBJECT,
  LIVE_QUERY_OPTIONS,
  PULSE_QUERY_KEYS,
} from './pulseDashboardData';
import { usePaginatedSessions } from '@/lib/pulse/usePaginatedSessions';
import { pulseApi } from '@/services/pulseApiService';

const SESSIONS_OVERVIEW_BACKGROUND_CAP = 50;

function getSectionLoading(queries, isActive) {
  if (!isActive) return true;
  return !queries.some((query) => query.dataUpdatedAt) && queries.some((query) => query.isPending);
}

function getSectionError(queries) {
  return queries.find((query) => query.error)?.error || null;
}

export function usePulseDashboardQueries({
  inboxFilters,
  isAttentionActive,
  isFleetActive,
  isInboxActive,
  isLiveActive,
}) {
  const attentionGroupActive = isAttentionActive || isInboxActive;
  const inboxRepoFilter = useMemo(
    () =>
      inboxFilters?.repos?.size
        ? [...inboxFilters.repos].map(String).filter(Boolean).sort()
        : EMPTY_LIST,
    [inboxFilters?.repos]
  );
  const inboxParams = useMemo(
    () => ({
      status: 'all',
      limit: 200,
      ...(inboxRepoFilter.length ? { repo_full_name: inboxRepoFilter.join(',') } : {}),
    }),
    [inboxRepoFilter]
  );

  const dashboardQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.dashboard,
    queryFn: () => pulseApi.dashboard(),
    ...LIVE_QUERY_OPTIONS,
  });

  const autonomyQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.autonomy,
    queryFn: async () => {
      try {
        return await pulseApi.autonomy();
      } catch {
        return null;
      }
    },
    ...LIVE_QUERY_OPTIONS,
  });

  const inboxQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.inboxScoped(inboxRepoFilter),
    queryFn: () => pulseApi.inbox(inboxParams),
    enabled: attentionGroupActive,
    ...LIVE_QUERY_OPTIONS,
  });

  const connectionsQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.gitConnections,
    queryFn: () => pulseApi.gitConnections(),
    enabled: attentionGroupActive,
    ...LIVE_QUERY_OPTIONS,
  });

  const repoIntelligenceQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.repoIntelligence,
    queryFn: () => pulseApi.repoIntelligence(),
    enabled: attentionGroupActive,
    ...LIVE_QUERY_OPTIONS,
  });

  const testRunsQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.testRuns,
    queryFn: async () => {
      try {
        return await pulseApi.testRuns({ limit: 100 });
      } catch {
        return null;
      }
    },
    enabled: isFleetActive,
    ...LIVE_QUERY_OPTIONS,
  });

  const fleetQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.fleet,
    queryFn: async () => {
      try {
        return await pulseApi.fleet();
      } catch {
        return null;
      }
    },
    enabled: isFleetActive,
    ...LIVE_QUERY_OPTIONS,
  });

  const testControlSettingsQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.testControlSettings,
    queryFn: async () => {
      try {
        return await pulseApi.testControlSettings();
      } catch {
        return null;
      }
    },
    enabled: isFleetActive,
    ...LIVE_QUERY_OPTIONS,
  });

  const sessionsQuery = usePaginatedSessions({
    queryKey: PULSE_QUERY_KEYS.sessionsOverview,
    enabled: isLiveActive,
    backgroundCap: SESSIONS_OVERVIEW_BACKGROUND_CAP,
    queryOptions: LIVE_QUERY_OPTIONS,
  });

  const flowRunsQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.recentFlowRuns,
    queryFn: async () => {
      try {
        return await pulseApi.recentFlowRuns(20);
      } catch {
        return null;
      }
    },
    enabled: isLiveActive,
    ...LIVE_QUERY_OPTIONS,
  });

  const dashboard = useMemo(() => dashboardQuery.data || EMPTY_OBJECT, [dashboardQuery.data]);
  const inbox = useMemo(() => inboxQuery.data?.items || EMPTY_LIST, [inboxQuery.data]);
  const sessions = sessionsQuery.sessions;
  const connections = useMemo(
    () => connectionsQuery.data?.connections || EMPTY_LIST,
    [connectionsQuery.data]
  );
  const repoIntelligence = useMemo(
    () => repoIntelligenceQuery.data?.repositories || EMPTY_LIST,
    [repoIntelligenceQuery.data]
  );
  const autonomy = autonomyQuery.data ?? null;
  const flowRuns = useMemo(() => flowRunsQuery.data?.runs || EMPTY_LIST, [flowRunsQuery.data]);
  const testRuns = useMemo(() => testRunsQuery.data?.runs || EMPTY_LIST, [testRunsQuery.data]);
  const fleet = fleetQuery.data ?? null;
  const testControlSettings = useMemo(
    () => testControlSettingsQuery.data?.settings || EMPTY_OBJECT,
    [testControlSettingsQuery.data]
  );

  const fleetQueries = [testRunsQuery, fleetQuery, testControlSettingsQuery];
  const attentionQueries = [inboxQuery, connectionsQuery, repoIntelligenceQuery];
  const liveQueries = [sessionsQuery, flowRunsQuery];
  const activeQueries = [
    dashboardQuery,
    autonomyQuery,
    ...(isFleetActive ? fleetQueries : EMPTY_LIST),
    ...(attentionGroupActive ? attentionQueries : EMPTY_LIST),
    ...(isLiveActive ? liveQueries : EMPTY_LIST),
  ];

  const isRefreshing = activeQueries.some((query) => query.isFetching);
  const lastUpdatedAt = activeQueries.reduce(
    (latest, query) => Math.max(latest, query.dataUpdatedAt || 0),
    0
  );
  const lastUpdated = lastUpdatedAt ? new Date(lastUpdatedAt) : null;

  return {
    attentionGroupActive,
    autonomy,
    autonomyQuery,
    connections,
    dashboard,
    dashboardQuery,
    fleet,
    flowRuns,
    inbox,
    isInitialLoading: !dashboardQuery.dataUpdatedAt && dashboardQuery.isPending,
    isRefreshing,
    lastUpdated,
    repoIntelligence,
    sectionStates: {
      attention: {
        error: getSectionError(attentionQueries),
        loading: getSectionLoading(attentionQueries, attentionGroupActive),
      },
      fleet: {
        error: getSectionError(fleetQueries),
        loading: getSectionLoading(fleetQueries, isFleetActive),
      },
      inbox: {
        error: getSectionError(attentionQueries),
        loading: getSectionLoading(attentionQueries, attentionGroupActive),
      },
      live: {
        error: getSectionError(liveQueries),
        loading: getSectionLoading(liveQueries, isLiveActive),
      },
    },
    sessions,
    testControlSettings,
    testRuns,
  };
}
