import { useMemo } from 'react';

import { filterInbox, groupByRepo, sortInbox } from '@/lib/pulse/format';

import {
  buildActivityFilterChips,
  buildActivityRows,
  buildAttentionItems,
  buildFleetStats,
  buildRepoOptions,
  buildRepoSummary,
  buildSessionByItemId,
  buildTestRunStats,
  createRepoStatusByName,
  formatRuntimeStatus,
  mapRepoFilterOptions,
  sortRepoGroups,
} from './pulseDashboardData';

export function usePulseDashboardData({
  dashboard,
  inbox,
  sessions,
  connections,
  repoIntelligence,
  flowRuns,
  testRuns,
  fleet,
  filters,
  activityFilter,
  isCalibrating,
  onCalibrate,
  onOpenDrilldown,
  onStartFromInbox,
}) {
  const repoSummary = useMemo(
    () => buildRepoSummary({ dashboard, repoIntelligence, connections }),
    [dashboard, repoIntelligence, connections]
  );

  const testRunStats = useMemo(
    () => buildTestRunStats({ dashboard, testRuns }),
    [dashboard, testRuns]
  );

  const runtimeStatus = useMemo(() => formatRuntimeStatus(fleet), [fleet]);

  const fleetStats = useMemo(
    () =>
      buildFleetStats({
        dashboard,
        testRunStats,
        runtimeStatus,
        onOpenDrilldown,
      }),
    [dashboard, onOpenDrilldown, runtimeStatus, testRunStats]
  );

  const repoStatusByName = useMemo(
    () => createRepoStatusByName(repoIntelligence),
    [repoIntelligence]
  );

  const repoOptions = useMemo(() => buildRepoOptions({ connections, inbox }), [connections, inbox]);

  const repoFilterOptions = useMemo(
    () => mapRepoFilterOptions({ repoOptions, repoStatusByName }),
    [repoOptions, repoStatusByName]
  );

  const filteredInbox = useMemo(() => filterInbox(inbox, filters), [inbox, filters]);

  const boardRepoNames = useMemo(() => {
    if (!filters.repos.size) return repoOptions;
    return repoOptions.filter((repo) => filters.repos.has(repo));
  }, [filters.repos, repoOptions]);

  const boardConnections = useMemo(() => {
    if (!filters.repos.size) return connections;
    const selectedRepos = new Set([...filters.repos].map((repo) => String(repo).toLowerCase()));
    return connections.filter((connection) =>
      selectedRepos.has(String(connection?.repo_full_name || '').toLowerCase())
    );
  }, [connections, filters.repos]);

  const groups = useMemo(
    () => sortRepoGroups(groupByRepo(filteredInbox, boardConnections, boardRepoNames)),
    [boardConnections, boardRepoNames, filteredInbox]
  );

  const sortedFiltered = useMemo(() => sortInbox(filteredInbox), [filteredInbox]);

  const sessionByItemId = useMemo(() => buildSessionByItemId(sessions), [sessions]);

  const openBacklog = dashboard.inbox_open ?? inbox.length;
  const unassignedBacklog =
    dashboard.inbox_unassigned ?? inbox.filter((item) => !sessionByItemId.has(item.id)).length;
  const syncedCount = dashboard.inbox_synced ?? inbox.length;
  const firstReviewCandidate = inbox.find(
    (item) => item.item_type === 'pull_request' && !sessionByItemId.has(item.id)
  );

  const activityRows = useMemo(
    () => buildActivityRows({ flowRuns, sessions }),
    [flowRuns, sessions]
  );

  const activityFilterChips = useMemo(() => buildActivityFilterChips(activityRows), [activityRows]);

  const visibleActivityRows = useMemo(
    () =>
      activityRows
        .filter((row) => activityFilter === 'all' || row.bucket === activityFilter)
        .slice(0, 20),
    [activityFilter, activityRows]
  );

  const attentionItems = useMemo(
    () =>
      buildAttentionItems({
        connections,
        repoSummary,
        testRunStats,
        dashboard,
        isCalibrating,
        onCalibrate,
        onOpenDrilldown,
        firstReviewCandidate,
        onStartFromInbox,
        unassignedBacklog,
        syncedCount,
        runtimeStatus,
      }),
    [
      connections,
      dashboard,
      firstReviewCandidate,
      isCalibrating,
      onCalibrate,
      onOpenDrilldown,
      onStartFromInbox,
      repoSummary,
      runtimeStatus,
      syncedCount,
      testRunStats,
      unassignedBacklog,
    ]
  );

  const hasRunningSessions = sessions.some(
    (session) => session.status === 'running' || session.status === 'queued'
  );

  return {
    activityFilterChips,
    activityRows,
    attentionItems,
    boardConnections,
    boardRepoNames,
    filteredInbox,
    fleetStats,
    groups,
    hasRunningSessions,
    openBacklog,
    repoFilterOptions,
    repoStatusByName,
    repoSummary,
    runtimeStatus,
    sessionByItemId,
    sortedFiltered,
    syncedCount,
    testRunStats,
    unassignedBacklog,
    visibleActivityRows,
  };
}
