import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { pulseApi } from '@/services/pulseApiService';

// Data layer for the PR Review workspace (/pulse/pr-review): the dashboard
// overview is computed server-side (one payload per range) and the
// traceability guardrail console has its own endpoint plus mutations for the
// enforcement mode and PR↔issue links.

export const WORKSPACE_RANGES = [
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
];

export const RANGE_META = {
  '24h': { label: 'last 24 hours', deltaSuffix: 'vs prev 24h' },
  '7d': { label: 'last 7 days', deltaSuffix: 'vs prev 7d' },
  '30d': { label: 'last 30 days', deltaSuffix: 'vs prev 30d' },
};

export const TRACE_MODES = [
  { id: 'enforced', label: 'Enforced', icon: 'lock' },
  { id: 'advisory', label: 'Advisory', icon: 'alert-triangle' },
  { id: 'off', label: 'Off', icon: 'unlock' },
];

const WORKSPACE_KEY = ['pulse', 'pr-review-workspace'];
const LIVE_QUERY_OPTIONS = {
  staleTime: 30 * 1000,
  refetchInterval: 60 * 1000,
  refetchIntervalInBackground: false,
  refetchOnMount: false,
};

const EMPTY_KPI = { value: 0, spark: [] };

export const EMPTY_OVERVIEW = {
  range: '7d',
  kpis: {
    reviews: { ...EMPTY_KPI },
    completed: { ...EMPTY_KPI },
    median_review_minutes: { value: null, spark: [] },
    blocked: { ...EMPTY_KPI },
    open_queue: { ...EMPTY_KPI },
  },
  attention: { failed: 0, inbox_open: 0, gate_blocked: 0 },
  traceability: {
    mode: 'enforced',
    total: 0,
    linked: 0,
    blocked: 0,
    linked_pct: 100,
    dora_status: 'complete',
  },
  throughput: {
    categories: [],
    reviews: [],
    cleared: [],
    stats: {
      approve: 0,
      changes_requested: 0,
      comment_only: 0,
      median_minutes: null,
      avg_findings_per_pr: 0,
      llm_cost_usd: 0,
    },
  },
  substats: { completed_reviews: 0, inline_comments: 0, model_minutes: 0, tokens_per_note: 0 },
  severity: { critical: 0, high: 0, info: 0, note: 0 },
  verdicts: { approve: 0, comment_only: 0, request_changes: 0 },
  models: [],
  total_spend_usd: 0,
  repos: [],
  stream: [],
};

export const EMPTY_TRACEABILITY = {
  settings: { mode: 'enforced' },
  stats: { total: 0, linked: 0, blocked: 0, linked_pct: 100, dora_status: 'complete' },
  prs: [],
};

export function fmtCompact(n) {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return String(n);
}

export function formatMinutes(value) {
  if (!Number.isFinite(value)) return 'n/a';
  if (value < 1) return `${Math.max(Math.round(value * 60), 1)}s`;
  return `${value.toFixed(value >= 10 ? 0 : 1)}m`;
}

// "pass" | "blocked" | "warned" | "allowed" for a gate PR under the active mode.
export function gateStatus(pr, mode) {
  if (pr?.link?.issue_key) return 'pass';
  if (mode === 'enforced') return 'blocked';
  if (mode === 'advisory') return 'warned';
  return 'allowed';
}

export const JIRA_KEY_RE = /^[A-Z][A-Z0-9]*-\d+$/;

export function usePrReviewOverview(range, { enabled = true } = {}) {
  return useQuery({
    queryKey: [...WORKSPACE_KEY, 'overview', range],
    queryFn: () => pulseApi.prReviewOverview(range),
    enabled,
    ...LIVE_QUERY_OPTIONS,
  });
}

export function usePrReviewTraceability({ enabled = true } = {}) {
  return useQuery({
    queryKey: [...WORKSPACE_KEY, 'traceability'],
    queryFn: () => pulseApi.prReviewTraceability(),
    enabled,
    ...LIVE_QUERY_OPTIONS,
  });
}

export function useWorkspaceRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: WORKSPACE_KEY, refetchType: 'active' });
}

export function useTraceabilityModeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (mode) => pulseApi.updateTraceabilityMode(mode),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: WORKSPACE_KEY }),
  });
}

export function useTraceabilityLinkMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => pulseApi.createTraceabilityLink(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: WORKSPACE_KEY }),
  });
}
