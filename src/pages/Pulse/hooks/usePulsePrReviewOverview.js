import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { relativeTime } from '@/lib/pulse/format';
import { pulseApi } from '@/services/pulseApiService';

export const RANGES = [
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
];

const EMPTY_COUNTS = { approve: 0, comment: 0, request_changes: 0 };
const EMPTY_FINDINGS = { critical: 0, error: 0, warning: 0, info: 0, note: 0 };
const EMPTY_LIST = [];
const EMPTY_OBJECT = {};
const MODEL_TONES = ['bg-chart-4', 'bg-chart-3', 'bg-chart-2', 'bg-info', 'bg-success'];
const RANGE_MS = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};
const PR_REVIEW_OVERVIEW_QUERY_KEY = ['pulse', 'pr-review-overview'];
const LIVE_QUERY_OPTIONS = {
  staleTime: 30 * 1000,
  refetchInterval: 60 * 1000,
  refetchIntervalInBackground: false,
  refetchOnMount: false,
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

export function rangeLabel(range) {
  if (range === '24h') return '24h';
  if (range === '7d') return '7d';
  return '30d';
}

function numberOrZero(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function parseTime(value) {
  const n = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(n) ? n : 0;
}

function normalizeVerdict(value) {
  const v = String(value || '').toLowerCase();
  if (['approved', 'approve', 'pass'].includes(v)) return 'approve';
  if (['request_changes', 'changes_requested', 'request changes', 'changes'].includes(v)) {
    return 'request_changes';
  }
  if (['comment', 'commented', 'neutral'].includes(v)) return 'comment';
  return '';
}

function sessionUsage(session) {
  return session?.metadata?.llm_usage || session?.llm_usage || {};
}

function usageTokens(usage) {
  const total = numberOrZero(usage.total_tokens);
  if (total > 0) return total;
  return (
    numberOrZero(usage.input_tokens) +
    numberOrZero(usage.output_tokens) +
    numberOrZero(usage.cache_read_tokens) +
    numberOrZero(usage.cache_write_tokens)
  );
}

function sessionModel(session) {
  const metadata = session?.metadata || {};
  const usage = sessionUsage(session);
  return (
    usage.model ||
    metadata.llm_model ||
    metadata.model ||
    metadata.workspace?.llm_model ||
    session?.llm_model ||
    session?.model ||
    ''
  );
}

function sessionRepo(session, output) {
  return (
    output?.repo_full_name ||
    session?.repo_full_name ||
    session?.metadata?.repo_full_name ||
    session?.metadata?.repo ||
    ''
  );
}

function sessionPrLabel(session, output) {
  const repo = sessionRepo(session, output).split('/').at(-1) || 'PR';
  const number = output?.pr_number || session?.pr_number || session?.metadata?.pr_number;
  return number ? `${repo} #${number}` : repo;
}

function sessionTitle(session, output) {
  return (
    output?.summary?.title ||
    output?.title ||
    session?.title ||
    session?.metadata?.title ||
    session?.metadata?.pull_request_title ||
    'PR review'
  );
}

function sessionDurationMinutes(session, now) {
  const start = parseTime(session?.started_at) || parseTime(session?.created_at);
  const end = parseTime(session?.completed_at) || now;
  if (!start || end < start) return null;
  return (end - start) / 60000;
}

function percentile(values, p) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index];
}

// Percent change vs the previous window. Null (hidden pill) when either side is
// missing or the previous value is zero — a "+∞%" delta is noise, not signal.
function pctDelta(current, previous) {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function reviewComments(output) {
  const comments = output?.findings?.comments;
  return Array.isArray(comments) ? comments : [];
}

function findingCounts(output) {
  return reviewComments(output).reduce(
    (acc, finding) => {
      const severity = String(finding?.severity || 'note').toLowerCase();
      acc[severity in acc ? severity : 'note'] += 1;
      return acc;
    },
    { ...EMPTY_FINDINGS }
  );
}

function buildSeries(rows, range, now) {
  const bucketCount = range === '24h' ? 6 : range === '7d' ? 7 : 4;
  const span = RANGE_MS[range];
  const bucketMs = span / bucketCount;
  const buckets = Array.from({ length: bucketCount }, (_, index) => ({
    t:
      range === '24h'
        ? `${Math.max(0, 24 - (bucketCount - index) * 4)}h`
        : range === '7d'
          ? new Date(now - (bucketCount - index - 1) * bucketMs).toLocaleDateString(undefined, {
              weekday: 'short',
            })
          : `W${index + 1}`,
    approve: 0,
    comment: 0,
    changes: 0,
    completed: 0,
    findings: 0,
    durations: [],
  }));

  rows.forEach((row) => {
    const time = parseTime(row.session.created_at || row.session.completed_at);
    if (!time) return;
    const index = Math.min(
      bucketCount - 1,
      Math.max(0, Math.floor((time - (now - span)) / bucketMs))
    );
    const key = row.verdict === 'request_changes' ? 'changes' : row.verdict || 'comment';
    if (key in buckets[index]) buckets[index][key] += 1;
    if (row.session.status === 'completed') buckets[index].completed += 1;
    buckets[index].findings += row.findingTotal || 0;
    if (Number.isFinite(row.duration) && row.session.status === 'completed') {
      buckets[index].durations.push(row.duration);
    }
  });

  return buckets;
}

function sparkBarsFromSeries(series, getValue) {
  const values = series.map((item) => Math.max(0, numberOrZero(getValue(item))));
  const max = Math.max(...values, 0);
  if (!max) return values.map(() => 8);
  return values.map((value) => (value > 0 ? Math.round(18 + (value / max) * 82) : 8));
}

function latestRow(rows, predicate) {
  return rows
    .filter(predicate)
    .sort(
      (a, b) =>
        parseTime(b.session.created_at || b.session.completed_at) -
        parseTime(a.session.created_at || a.session.completed_at)
    )[0];
}

function buildAttention({ d, inbox }) {
  const openPrs = inbox.filter(
    (item) => item.item_type === 'pull_request' && item.status !== 'completed'
  );
  const critical = d.findings.critical + d.findings.error;
  const criticalRow = latestRow(d.rows, (row) => row.findings.critical + row.findings.error > 0);
  const changesRow = latestRow(d.rows, (row) => row.verdict === 'request_changes');
  const attention = [];

  if (critical > 0) {
    attention.push({
      key: 'blocking',
      badge: 'findings',
      title: `${critical} critical/error findings in hydrated PR reviews`,
      detail: `${d.findings.critical} critical · ${d.findings.error} error · ${d.findings.warning} warning`,
      action: 'Review',
      to: criticalRow ? `/pulse/sessions/${criticalRow.session.id}` : '/pulse/runs',
    });
  }

  if (d.verdicts.request_changes > 0) {
    attention.push({
      key: 'changes',
      badge: 'changes',
      title: `${d.verdicts.request_changes} reviews requested changes`,
      detail: 'Derived from live pr-review verdict payloads',
      action: 'Triage',
      to: changesRow ? `/pulse/sessions/${changesRow.session.id}` : '/pulse/runs',
    });
  }

  if (openPrs.length > 0) {
    attention.push({
      key: 'open-prs',
      badge: 'inbox',
      title: `${openPrs.length} open PR${openPrs.length === 1 ? '' : 's'} waiting in the review inbox`,
      detail: 'Trigger reviews from the Pulse inbox',
      action: 'Open inbox',
      to: '/pulse',
    });
  }

  return attention.slice(0, 3);
}

function emptyDerived() {
  return {
    rows: [],
    reviews: 0,
    loadedReviews: 0,
    completed: 0,
    failed: 0,
    running: 0,
    hydratedCount: 0,
    totalTokens: 0,
    totalCost: 0,
    tokensPerReview: 0,
    medianMins: null,
    p90Mins: null,
    approvalRate: null,
    deltas: { reviews: null, completed: null, medianMins: null, approvalRate: null },
    findings: { ...EMPTY_FINDINGS },
    findingTotal: 0,
    verdicts: { ...EMPTY_COUNTS },
    verdictTotal: 0,
    models: [],
    repos: [],
    prSeries: buildSeries([], '7d', Date.now()),
    sparkBars: {
      reviews: [],
      approvals: [],
      completed: [],
      reviewTime: [],
      findings: [],
    },
  };
}

export function usePulsePrReviewOverviewData({
  range = '7d',
  dashboardEnabled = true,
  sessionsEnabled = false,
  inboxEnabled = false,
  connectionsEnabled = false,
  reviewDetailsEnabled = false,
} = {}) {
  const queryClient = useQueryClient();
  const [mountedAt] = useState(() => Date.now());
  const sessionDataEnabled = sessionsEnabled || reviewDetailsEnabled;

  const dashboardQuery = useQuery({
    queryKey: [...PR_REVIEW_OVERVIEW_QUERY_KEY, 'dashboard'],
    queryFn: () => pulseApi.dashboard(),
    enabled: dashboardEnabled,
    ...LIVE_QUERY_OPTIONS,
  });
  const inboxQuery = useQuery({
    queryKey: [...PR_REVIEW_OVERVIEW_QUERY_KEY, 'inbox'],
    queryFn: () => pulseApi.inbox({ status: 'all', limit: 200 }),
    enabled: inboxEnabled,
    ...LIVE_QUERY_OPTIONS,
  });
  const sessionsQuery = useQuery({
    queryKey: [...PR_REVIEW_OVERVIEW_QUERY_KEY, 'sessions'],
    queryFn: () => pulseApi.sessions({ metric: 'pr_reviews', limit: 200 }),
    enabled: sessionDataEnabled,
    ...LIVE_QUERY_OPTIONS,
  });
  const connectionsQuery = useQuery({
    queryKey: [...PR_REVIEW_OVERVIEW_QUERY_KEY, 'connections'],
    queryFn: () => pulseApi.gitConnections(),
    enabled: connectionsEnabled,
    ...LIVE_QUERY_OPTIONS,
  });

  const dashboard = useMemo(() => dashboardQuery.data || EMPTY_OBJECT, [dashboardQuery.data]);
  const inbox = useMemo(() => inboxQuery.data?.items || EMPTY_LIST, [inboxQuery.data]);
  const sessions = useMemo(() => sessionsQuery.data?.sessions || EMPTY_LIST, [sessionsQuery.data]);
  const connections = useMemo(
    () => connectionsQuery.data?.connections || EMPTY_LIST,
    [connectionsQuery.data]
  );
  const reviewOutputs = useMemo(() => {
    // The sessions endpoint already embeds each session's pr_review payload, so the overview
    // can reuse the batch response instead of fanning out per-session hydration requests.
    const outputs = {};
    sessions.forEach((session) => {
      if (session?.pr_review) {
        outputs[session.id] = session.pr_review;
      }
    });
    return outputs;
  }, [sessions]);

  const activeQueries = [
    ...(dashboardEnabled ? [dashboardQuery] : EMPTY_LIST),
    ...(inboxEnabled ? [inboxQuery] : EMPTY_LIST),
    ...(sessionDataEnabled ? [sessionsQuery] : EMPTY_LIST),
    ...(connectionsEnabled ? [connectionsQuery] : EMPTY_LIST),
  ];

  const loadError =
    (dashboardEnabled ? dashboardQuery.error : null) ||
    (inboxEnabled ? inboxQuery.error : null) ||
    (sessionDataEnabled ? sessionsQuery.error : null) ||
    (connectionsEnabled ? connectionsQuery.error : null);
  const refreshing = activeQueries.some((query) => query.isFetching);
  const initialLoading =
    activeQueries.length > 0 &&
    !activeQueries.some((query) => query.dataUpdatedAt) &&
    activeQueries.some((query) => query.isPending);

  const coreQueriesSettled = activeQueries.every((query) => !query.isPending && query.isSuccess);
  const lastUpdatedAt =
    coreQueriesSettled && !refreshing
      ? Math.max(0, ...activeQueries.map((query) => query.dataUpdatedAt || 0))
      : 0;
  const lastUpdated = lastUpdatedAt ? new Date(lastUpdatedAt) : null;
  const asOf = lastUpdatedAt || mountedAt;

  const derived = useMemo(() => {
    const cutoff = asOf - RANGE_MS[range];
    const mapped = sessions.map((session) => {
      const output = reviewOutputs[session.id];
      const usage = sessionUsage(session);
      const tokens = usageTokens(usage);
      const findings = findingCounts(output);
      return {
        session,
        output,
        usage,
        tokens,
        cost: numberOrZero(usage.cost_usd),
        model: sessionModel(session),
        repo: sessionRepo(session, output),
        verdict: normalizeVerdict(output?.verdict || session?.verdict),
        findings,
        findingTotal: Object.values(findings).reduce((sum, n) => sum + n, 0),
        duration: sessionDurationMinutes(session, asOf),
      };
    });
    const rows = mapped.filter((row) => {
      const time = parseTime(row.session.created_at || row.session.completed_at);
      return !time || time >= cutoff;
    });
    // Same-width window immediately before the current one, for trend deltas.
    const prevRows = mapped.filter((row) => {
      const time = parseTime(row.session.created_at || row.session.completed_at);
      return time && time >= cutoff - RANGE_MS[range] && time < cutoff;
    });

    const verdicts = { ...EMPTY_COUNTS };
    const findings = { ...EMPTY_FINDINGS };
    const durations = [];
    const modelMap = new Map();
    const repoMap = new Map();

    rows.forEach((row) => {
      if (row.verdict) verdicts[row.verdict] += 1;
      Object.keys(findings).forEach((key) => {
        findings[key] += row.findings[key] || 0;
      });
      if (Number.isFinite(row.duration) && row.session.status === 'completed') {
        durations.push(row.duration);
      }
      if (row.model) {
        const current = modelMap.get(row.model) || { name: row.model, tokens: 0, reviews: 0 };
        current.tokens += row.tokens;
        current.reviews += 1;
        modelMap.set(row.model, current);
      }
      if (row.repo) {
        const current = repoMap.get(row.repo) || {
          repo: row.repo,
          reviews: 0,
          tokens: 0,
          findings: 0,
          verdicts: { ...EMPTY_COUNTS },
        };
        current.reviews += 1;
        current.tokens += row.tokens;
        current.findings += row.findingTotal;
        if (row.verdict) current.verdicts[row.verdict] += 1;
        repoMap.set(row.repo, current);
      }
    });

    const totalTokens = rows.reduce((sum, row) => sum + row.tokens, 0);
    const totalCost = rows.reduce((sum, row) => sum + row.cost, 0);
    const findingTotal = Object.values(findings).reduce((sum, n) => sum + n, 0);
    const hydratedCount = rows.filter((row) => row.output).length;
    const verdictTotal = Object.values(verdicts).reduce((sum, n) => sum + n, 0);
    const completed = rows.filter((row) => row.session.status === 'completed').length;
    const medianMins = percentile(durations, 50);
    const approvalRate = verdictTotal ? verdicts.approve / verdictTotal : null;

    const prevCompleted = prevRows.filter((row) => row.session.status === 'completed').length;
    const prevDurations = prevRows
      .filter((row) => Number.isFinite(row.duration) && row.session.status === 'completed')
      .map((row) => row.duration);
    const prevVerdictRows = prevRows.filter((row) => row.verdict);
    const prevApprovalRate = prevVerdictRows.length
      ? prevVerdictRows.filter((row) => row.verdict === 'approve').length / prevVerdictRows.length
      : null;
    const deltas = {
      reviews: pctDelta(rows.length, prevRows.length),
      completed: pctDelta(completed, prevCompleted),
      medianMins: pctDelta(medianMins, percentile(prevDurations, 50)),
      approvalRate: pctDelta(approvalRate, prevApprovalRate),
    };
    const models = [...modelMap.values()]
      .sort((a, b) => b.tokens - a.tokens)
      .slice(0, 5)
      .map((model, index) => ({
        ...model,
        share: totalTokens ? model.tokens / totalTokens : 0,
        tone: MODEL_TONES[index % MODEL_TONES.length],
      }));
    const repos = [...repoMap.values()]
      .sort((a, b) => b.reviews - a.reviews)
      .slice(0, 5)
      .map((repo) => {
        const topVerdict = Object.entries(repo.verdicts).sort((a, b) => b[1] - a[1])[0]?.[0];
        return { ...repo, verdict: repo.verdicts[topVerdict] ? topVerdict : '' };
      });
    const prSeries = buildSeries(rows, range, asOf);
    const sparkBars = {
      reviews: sparkBarsFromSeries(
        prSeries,
        (bucket) => bucket.approve + bucket.comment + bucket.changes
      ),
      approvals: sparkBarsFromSeries(prSeries, (bucket) => bucket.approve),
      completed: sparkBarsFromSeries(prSeries, (bucket) => bucket.completed),
      reviewTime: sparkBarsFromSeries(prSeries, (bucket) =>
        bucket.durations.length
          ? bucket.durations.reduce((sum, duration) => sum + duration, 0) / bucket.durations.length
          : 0
      ),
      findings: sparkBarsFromSeries(prSeries, (bucket) => {
        const reviews = bucket.approve + bucket.comment + bucket.changes;
        return reviews ? bucket.findings / reviews : 0;
      }),
    };

    return {
      rows,
      reviews: dashboard.pr_reviews ?? rows.length,
      loadedReviews: rows.length,
      completed,
      failed: rows.filter((row) => row.session.status === 'failed').length,
      running: rows.filter((row) => ['pending', 'running'].includes(row.session.status)).length,
      hydratedCount,
      totalTokens,
      totalCost,
      tokensPerReview: rows.length ? totalTokens / rows.length : 0,
      medianMins,
      p90Mins: percentile(durations, 90),
      approvalRate,
      deltas,
      findings,
      findingTotal,
      verdicts,
      verdictTotal,
      models,
      repos,
      prSeries,
      sparkBars,
    };
  }, [asOf, dashboard.pr_reviews, range, reviewOutputs, sessions]);

  const safeDerived = derived || emptyDerived();
  const attention = useMemo(
    () => (inboxEnabled ? buildAttention({ d: safeDerived, inbox }) : EMPTY_LIST),
    [safeDerived, inbox, inboxEnabled]
  );
  const stream = useMemo(
    () =>
      safeDerived.rows
        .slice()
        .sort(
          (a, b) =>
            parseTime(b.session.created_at || b.session.completed_at) -
            parseTime(a.session.created_at || a.session.completed_at)
        )
        .slice(0, 12)
        .map((row) => ({
          id: row.session.id,
          pr: sessionPrLabel(row.session, row.output),
          title: sessionTitle(row.session, row.output),
          verdict: row.verdict,
          status: row.session.status,
          findings: row.findingTotal,
          tokens: row.tokens ? fmtCompact(row.tokens) : 'n/a',
          mins: formatMinutes(row.duration),
          model: row.model || 'n/a',
          ago: relativeTime(row.session.created_at || row.session.completed_at) || 'recently',
          live: ['pending', 'running'].includes(row.session.status),
        })),
    [safeDerived.rows]
  );

  const refresh = () => {
    queryClient.invalidateQueries({
      queryKey: PR_REVIEW_OVERVIEW_QUERY_KEY,
      refetchType: 'active',
    });
  };

  return {
    attention,
    connections,
    dashboard,
    derived: safeDerived,
    inbox,
    initialLoading,
    lastUpdated,
    loadError,
    refreshing,
    refresh,
    sessions,
    stream,
  };
}
