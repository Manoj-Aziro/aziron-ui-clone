import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import {
  EMPTY_LIST,
  LIVE_QUERY_OPTIONS,
  PULSE_QUERY_KEYS,
} from '@/components/pulse/dashboard/pulseDashboardData';
import {
  buildRunCounts,
  buildRunKpis,
  filterRuns,
  latestLiveRun,
  mapApiRun,
} from '@/components/pulse/runs/pulseRunsData';
import { pulseApi } from '@/services/pulseApiService';

const RUNS_LIMIT = 200;

export function usePulseRunsData() {
  const queryClient = useQueryClient();
  const loadErrorRef = useRef(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [expanded, setExpanded] = useState(() => new Set());
  const [startRunOpen, setStartRunOpen] = useState(false);

  const runsQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.testRunsList(RUNS_LIMIT),
    queryFn: () => pulseApi.testRuns({ limit: RUNS_LIMIT }),
    ...LIVE_QUERY_OPTIONS,
  });

  useEffect(() => {
    if (!runsQuery.error || loadErrorRef.current === runsQuery.error) return;
    loadErrorRef.current = runsQuery.error;
    toast.error(runsQuery.error.message || 'Failed to load Pulse runs');
  }, [runsQuery.error]);

  const apiRuns = useMemo(() => runsQuery.data?.runs || EMPTY_LIST, [runsQuery.data]);
  const rows = useMemo(() => apiRuns.map(mapApiRun), [apiRuns]);
  const filteredRows = useMemo(() => filterRuns(rows, { filter, query }), [filter, query, rows]);
  const counts = useMemo(() => buildRunCounts(rows), [rows]);
  const kpis = useMemo(() => buildRunKpis(rows), [rows]);
  const latestRun = useMemo(() => latestLiveRun(rows), [rows]);
  const isEmpty = !runsQuery.isPending && rows.length === 0;

  const toggleExpanded = useCallback((key) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const clearFilters = useCallback(() => {
    setQuery('');
    setFilter('all');
    setExpanded(new Set());
  }, []);

  const refresh = useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: PULSE_QUERY_KEYS.testRunsList(RUNS_LIMIT),
      refetchType: 'active',
    });
  }, [queryClient]);

  const handleRunCreated = useCallback(() => {
    setStartRunOpen(false);
    refresh();
  }, [refresh]);

  return {
    clearFilters,
    counts,
    expanded,
    filter,
    filteredRows,
    isEmpty,
    kpis,
    latestRun,
    loading: runsQuery.isPending,
    query,
    refresh,
    rows,
    setFilter,
    setQuery,
    setStartRunOpen,
    startRunOpen,
    toggleExpanded,
    onRunCreated: handleRunCreated,
    refreshing: runsQuery.isFetching,
  };
}
