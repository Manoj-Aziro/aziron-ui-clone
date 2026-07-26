import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Gauge,
  Wrench,
  FlaskRound,
  DollarSign,
  Scale,
  FolderGit2,
  ServerCog,
  BookOpen,
} from 'lucide-react';

import apiClient from '@/lib/apiClient';
import { rangeToWindow } from '@/components/pulse/dashboard/filterRowUtils';

/**
 * Non-component helpers shared by PulseOverviewDraft's orchestrator and tab components.
 * Kept separate from shared.jsx (which exports only components) so this file's
 * hooks/constants don't defeat React Fast Refresh.
 */

export const TABS = [
  { id: 'overview-draft', label: 'Overview', icon: Activity },
  { id: 'review-performance', label: 'Review Performance', icon: Gauge },
  { id: 'fixes', label: 'Fixes', icon: Wrench },
  { id: 'test-health', label: 'Test Health', icon: FlaskRound },
  { id: 'cost', label: 'Cost', icon: DollarSign },
  { id: 'governance', label: 'Governance', icon: Scale },
  { id: 'repositories', label: 'Repositories', icon: FolderGit2 },
  { id: 'operations', label: 'Operations', icon: ServerCog },
];
export const TAB_IDS = new Set(TABS.map((t) => t.id));

const get = (path) => apiClient.get(path).then((r) => r.data);
export function useMetric(key, path) {
  return useQuery({
    queryKey: ['pulse-overview-draft', key, path],
    queryFn: () => get(path),
    staleTime: 15_000,
    placeholderData: (prev) => prev,
  });
}

export const fmt = (v, suffix = '') => (v === null || v === undefined ? null : `${v}${suffix}`);

export const SEV = {
  critical: {
    label: 'Critical',
    cls: 'bg-red-500/12 text-red-600 border-red-500/30 dark:text-red-400',
  },
  serious: {
    label: 'Serious',
    cls: 'bg-orange-500/12 text-orange-600 border-orange-500/30 dark:text-orange-400',
  },
  warning: {
    label: 'Warning',
    cls: 'bg-amber-500/12 text-amber-600 border-amber-500/30 dark:text-amber-400',
  },
  info: {
    label: 'Info',
    cls: 'bg-sky-500/12 text-sky-600 border-sky-500/30 dark:text-sky-400',
  },
};

export function fmtAge(s) {
  if (s == null) return '—';
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
}

// Rollup-fed panels obey the range/repo filter. Build the query-string once (from/to
// RFC3339 + optional repo) and append it to every ROLLUP path — the metric KEY / data-metric
// hook stays identical, only the path gains params, so React Query refetches on filter
// change (path is already in the queryKey).
//
// CRITICAL: memoize on range+repo only. rangeToWindow() calls new Date(), so an unmemoized
// from/to would change every render → new queryKey → refetch → render → infinite loop. The
// `to` bound is snapped to the current minute inside the memo so the string is stable across
// renders within a minute.
// quality-trends takes a day count (1..90).
export function useScopedPath(filter) {
  const rangeDays = filter.range === '7d' ? 7 : filter.range === '14d' ? 14 : 30;
  const scopeQS = useMemo(() => {
    const w = rangeToWindow(filter.range);
    const params = new URLSearchParams();
    if (w.from) params.set('from', w.from);
    if (w.to) params.set('to', w.to);
    if (filter.repo) params.set('repo', filter.repo);
    return params.toString();
  }, [filter.range, filter.repo]);
  const scoped = useCallback((path) => (scopeQS ? `${path}?${scopeQS}` : path), [scopeQS]);
  return { scoped, rangeDays };
}

// quality-trends takes a day count + optional repo, not the from/to shape scoped() builds —
// centralized so the two sections that both need it (Quality, Findings breakdown) build the
// identical path/queryKey rather than each hand-rolling the query string.
export function qualityTrendsPath(rangeDays, repo) {
  return `/api/v1/pulse/metrics/quality-trends?range=${rangeDays}${repo ? `&repo=${encodeURIComponent(repo)}` : ''}`;
}
