import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  FlaskConical,
  Activity,
  ListChecks,
  GaugeCircle,
  ShieldCheck,
  CheckCircle2,
  Gauge,
  Wrench,
  FlaskRound,
  DollarSign,
  Scale,
  FolderGit2,
  ServerCog,
  BookOpen,
  Microscope,
} from 'lucide-react';

import apiClient from '@/lib/apiClient';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { LineChart, StackedBar, ClusterGraph } from '@/components/pulse/dashboard/DraftCharts';
import FilterRow, {
  readFilterFromUrl,
  writeFilterToUrl,
  rangeToWindow,
} from '@/components/pulse/dashboard/FilterRow';

/**
 * Pulse Overview [draft] — the draft-first consolidated Pulse dashboard
 * (implementation-plan.md · Phase 3). All 9 tabs are hash-routed on one page so
 * each is deep-linkable (#<tab>) and independently E2E-verifiable. Panels are fed
 * by REAL tenant-scoped pulse endpoints; the dashboard does no client-side metric
 * math. Metrics whose telemetry isn't emitted yet return null and render a
 * "pending" state — never a fabricated number. Every metric carries a
 * data-metric="<key>" hook matching e2e/metrics.registry.js.
 */

const TABS = [
  { id: 'overview-draft', label: 'Overview', icon: Activity },
  { id: 'review-performance', label: 'Review Performance', icon: Gauge },
  { id: 'fixes', label: 'Fixes', icon: Wrench },
  { id: 'test-health', label: 'Test Health', icon: FlaskRound },
  { id: 'cost', label: 'Cost', icon: DollarSign },
  { id: 'governance', label: 'Governance', icon: Scale },
  { id: 'repositories', label: 'Repositories', icon: FolderGit2 },
  { id: 'operations', label: 'Operations', icon: ServerCog },
  { id: 'metric-catalog', label: 'Metric Catalog', icon: BookOpen },
];
const TAB_IDS = new Set(TABS.map((t) => t.id));

const get = (path) => apiClient.get(path).then((r) => r.data);
function useMetric(key, path) {
  return useQuery({
    queryKey: ['pulse-overview-draft', key, path],
    queryFn: () => get(path),
    staleTime: 15_000,
    placeholderData: (prev) => prev,
  });
}

const fmt = (v, suffix = '') => (v === null || v === undefined ? null : `${v}${suffix}`);

const SEV = {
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

function fmtAge(s) {
  if (s == null) return '—';
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
}

function Tile({ metric, label, value, hint, loading }) {
  const pending = value === null || value === undefined;
  return (
    <div
      data-metric={metric}
      className={cn(
        'rounded-lg border p-3',
        pending ? 'border-dashed bg-muted/20' : 'bg-card',
        loading && 'opacity-60'
      )}
    >
      <div className="text-xs text-muted-foreground">{label}</div>
      <div
        className={cn(
          'value mt-1 text-2xl font-semibold tabular-nums',
          pending && 'text-muted-foreground/50'
        )}
      >
        {pending ? '—' : value}
      </div>
      <div className="mt-0.5 text-[11px] text-muted-foreground/70">
        {pending ? hint || 'awaiting telemetry' : hint}
      </div>
    </div>
  );
}

function SectionCard({ id, title, icon: Icon, blurb, children }) {
  return (
    <Card data-section={id}>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <CardTitle className="text-base">{title}</CardTitle>
        </div>
        {blurb && <CardDescription>{blurb}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

const TileGrid = ({ children }) => (
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{children}</div>
);

export default function PulseOverviewDraft() {
  const [tab, setTab] = useState('overview-draft');
  const [filter, setFilter] = useState(readFilterFromUrl);
  const [moduleLevel, setModuleLevel] = useState('repo');
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.replace('#', '').split('?')[0];
      setTab(TAB_IDS.has(h) ? h : 'overview-draft');
      setFilter(readFilterFromUrl());
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  const applyFilter = (next) => {
    setFilter(next);
    writeFilterToUrl(next);
  };

  // Rollup-fed panels obey the range/repo filter. Build the query-string once
  // (from/to RFC3339 + optional repo) and append it to every ROLLUP path — the
  // metric KEY / data-metric hook stays identical, only the path gains params, so
  // React Query refetches on filter change (path is already in the queryKey).
  //
  // CRITICAL: memoize on range+repo only. rangeToWindow() calls new Date(), so an
  // unmemoized from/to would change every render → new queryKey → refetch → render
  // → infinite loop. The `to` bound is snapped to the current minute inside the memo
  // so the string is stable across renders within a minute.
  // quality-trends takes a day count (1..90). 'all' has no fixed window, so use a
  // wide 90-day span to surface the full recent severity trend.
  const rangeDays =
    filter.range === '7d' ? 7 : filter.range === '14d' ? 14 : filter.range === '30d' ? 30 : 90;
  const scopeQS = useMemo(() => {
    const w = rangeToWindow(filter.range);
    const params = new URLSearchParams();
    if (w.from) params.set('from', w.from);
    if (w.to) params.set('to', w.to);
    if (filter.repo) params.set('repo', filter.repo);
    // 'all' + no repo → empty string → path stays unparameterized (byte-identical
    // to the pre-filter baseline, so the 20 green metrics keep their real values).
    return params.toString();
  }, [filter.range, filter.repo]);
  const scoped = (path) => (scopeQS ? `${path}?${scopeQS}` : path);

  // Fetch every tab's endpoints up-front so each metric's API is observable
  // regardless of the active tab (the live E2E asserts API + rendered DOM).
  const activity = useMetric('activity', '/api/v1/pulse/activity/summary');
  const inbox = useMetric('inbox', '/api/v1/pulse/inbox/summary');
  const summary = useMetric('summary', scoped('/api/v1/pulse/metrics/summary'));
  const quality = useMetric('quality', scoped('/api/v1/pulse/metrics/quality'));
  const speed = useMetric('speed', scoped('/api/v1/pulse/metrics/speed'));
  const remediation = useMetric('remediation', scoped('/api/v1/pulse/metrics/remediation'));
  const testHealth = useMetric('test-health', '/api/v1/pulse/metrics/test-health');
  const modules = useMetric(
    'modules',
    `/api/v1/pulse/metrics/test-health/modules?level=${moduleLevel}`
  );
  const cost = useMetric('cost', '/api/v1/pulse/metrics/cost');
  const traceability = useMetric('traceability', scoped('/api/v1/pulse/metrics/traceability'));
  const operations = useMetric('operations', scoped('/api/v1/pulse/metrics/operations'));
  const rca = useMetric('rca', scoped('/api/v1/pulse/metrics/rca'));

  // Trend series (rollup-fed → obeys the filter). trends reuses the scoped window;
  // quality-trends takes a day count. Both drop to the unparameterized baseline for
  // 'all' + no repo (scopeQS === '').
  const trends = useMetric('trends', scoped('/api/v1/pulse/metrics/trends'));
  const qtrends = useMetric(
    'quality-trends',
    `/api/v1/pulse/metrics/quality-trends?range=${rangeDays}${filter.repo ? `&repo=${encodeURIComponent(filter.repo)}` : ''}`
  );

  // Attention queue + live-stream + per-repo tables (realtime / filter-exempt).
  const attention = useMetric('attention', '/api/v1/pulse/attention');
  const stream = useMetric('stream', '/api/v1/pulse/activity/stream-recent');
  const repositories = useMetric('repositories', '/api/v1/pulse/metrics/repositories');
  const testHealthRepos = useMetric('test-health-repos', '/api/v1/pulse/metrics/test-health/repos');
  const dashboard = useMetric('dashboard', '/api/v1/pulse/dashboard'); // risk_recall (shadow tile)

  const a = activity.data || {};
  const inb = inbox.data || {};
  const s = summary.data || {};
  const q = quality.data || {};
  const sp = speed.data || {};
  const rem = remediation.data || {};
  const th = testHealth.data || {};
  const co = cost.data || {};
  const tr = traceability.data || {};
  const op = operations.data || {};
  const rc = rca.data || {};
  const verdicts = s.verdicts || q.verdicts || {};
  const severities = Array.isArray(q.by_severity) ? q.by_severity : [];
  const maxSev = severities.reduce((m, x) => Math.max(m, x.count || 0), 0) || 1;
  const categories = Array.isArray(q.by_category) ? q.by_category : [];
  const priorities = Array.isArray(q.by_priority) ? q.by_priority : [];
  const maxCat = categories.reduce((m, x) => Math.max(m, x.count || 0), 0) || 1;
  const maxPri = priorities.reduce((m, x) => Math.max(m, x.count || 0), 0) || 1;

  // Trend series + new panels.
  const ts = trends.data?.series ?? {};
  const tB = trends.data?.buckets ?? [];
  const qt = qtrends.data || {};
  const at = attention.data || {};
  const atRows = Array.isArray(at.rows) ? at.rows : [];
  const atCounts = at.counts || {};
  const ev = stream.data?.events || [];
  const repoRows = repositories.data?.repos || [];
  const trepoRows = testHealthRepos.data?.repos || [];
  const riskRecall = dashboard.data?.risk_recall ?? null; // null => shadow mode

  return (
    <div data-page="pulse-overview-draft" className="pulse-root flex flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Pulse Overview</h1>
        <Badge
          variant="outline"
          className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
        >
          <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
          Draft
        </Badge>
      </div>

      <Alert className="border-amber-500/30 bg-amber-500/5">
        <FlaskConical className="h-4 w-4" aria-hidden="true" />
        <AlertTitle>Overview [draft] — live tenant data</AlertTitle>
        <AlertDescription>
          Draft-first consolidated Pulse dashboard, fed by real pulse metrics endpoints. It runs
          alongside and does not change the production Overview (<code>/pulse</code>). Metrics whose
          telemetry isn&apos;t emitted yet show a “pending” state — never a fabricated number.
        </AlertDescription>
      </Alert>

      {/* Tab strip — hash-routed, deep-linkable */}
      <div
        className="flex flex-wrap items-center gap-1 border-b pb-2"
        role="tablist"
        aria-label="Pulse dashboard tabs"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === tab}
            data-tab={t.id}
            onClick={() => {
              window.location.hash = t.id;
              setTab(t.id);
            }}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              t.id === tab ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <FilterRow filter={filter} onChange={applyFilter} />

      {tab === 'overview-draft' && (
        <>
          <SectionCard
            id="live-operations"
            title="Live operations — now"
            icon={Activity}
            blurb="Real-time run state (activity/summary) — ignores the range/repo filter."
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Tile
                metric="runs_today"
                label="Runs today"
                value={fmt(a.runs_today)}
                loading={activity.isFetching}
                hint="sessions created today"
              />
              <Tile
                metric="running"
                label="Running"
                value={fmt(a.running)}
                loading={activity.isFetching}
                hint="in progress"
              />
              <Tile
                metric="queued"
                label="Queued"
                value={fmt(a.queued)}
                loading={activity.isFetching}
                hint="pending pickup"
              />
              <Tile
                metric="standing_red"
                label="Standing red"
                value={fmt(a.standing_red)}
                loading={activity.isFetching}
                hint="repos failing latest run"
              />
              <Tile
                metric="flake_quarantine"
                label="Flake quarantine"
                value={fmt(a.flake_quarantine)}
                loading={activity.isFetching}
                hint="quarantined tests"
              />
              <Tile
                metric="inbox_unassigned"
                label="Inbox backlog"
                value={fmt(inb.unassigned)}
                loading={inbox.isFetching}
                hint={`${inb.total ?? 0} synced`}
              />
            </div>
          </SectionCard>

          <SectionCard
            id="needs-attention"
            title="Needs attention"
            icon={ListChecks}
            blurb="Severity-sorted triage — actionable now. Live; ignores the range/repo filter."
          >
            {/* per-severity header counts */}
            <div className="mb-3 flex flex-wrap gap-2 text-[11px]">
              {['critical', 'serious', 'warning', 'info'].map((k) =>
                (atCounts[k] ?? 0) > 0 ? (
                  <span
                    key={k}
                    data-metric={`attention_count_${k}`}
                    className={cn('rounded-full border px-2 py-0.5 font-medium', SEV[k].cls)}
                  >
                    {SEV[k].label} {atCounts[k]}
                  </span>
                ) : null
              )}
              {(atCounts.total ?? 0) === 0 && !attention.isFetching && (
                <span className="text-muted-foreground">0 open</span>
              )}
            </div>

            {atRows.length > 0 ? (
              <div className="overflow-x-auto">
                <table data-table="attention-queue" className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Severity</th>
                      <th className="py-2 pr-3 font-medium">Item</th>
                      <th className="py-2 pr-3 font-medium">Repo</th>
                      <th className="py-2 pr-3 font-medium">Age</th>
                      <th className="py-2 pr-3 font-medium">Why</th>
                      <th className="py-2 font-medium" />
                    </tr>
                  </thead>
                  <tbody>
                    {atRows.map((row, i) => (
                      <tr
                        key={i}
                        data-row-type={row.type}
                        className="border-b align-top last:border-0"
                      >
                        <td className="py-2 pr-3">
                          <span
                            className={cn(
                              'rounded-full border px-2 py-0.5 text-[11px] font-medium',
                              SEV[row.severity]?.cls || ''
                            )}
                          >
                            {SEV[row.severity]?.label || row.severity}
                          </span>
                        </td>
                        <td className="py-2 pr-3 font-medium">{row.item}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{row.repo || '—'}</td>
                        <td className="py-2 pr-3 tabular-nums text-muted-foreground">
                          {fmtAge(row.age_seconds)}
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground">{row.why}</td>
                        <td className="whitespace-nowrap py-2">
                          <a className="text-primary hover:underline" href={row.href}>
                            {row.action} →
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {(atCounts.total ?? 0) > atRows.length && (
                  <div className="mt-2 text-[11px] text-muted-foreground">
                    Showing top {atRows.length} of {atCounts.total}.{' '}
                    <a className="text-primary hover:underline" href="/pulse/runs">
                      See all →
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <div
                data-empty="attention-queue"
                className="flex items-center gap-2 rounded-md border border-dashed bg-muted/20 px-4 py-6 text-sm text-muted-foreground"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                All clear — nothing needs attention right now.
              </div>
            )}
          </SectionCard>

          <SectionCard
            id="review-metrics"
            title="Review metrics"
            icon={GaugeCircle}
            blurb="Review KPIs (metrics/summary). Coverage/TTFR/fix/Jira/cost land with their telemetry."
          >
            <TileGrid>
              <Tile
                metric="prs_reviewed"
                label="PRs reviewed"
                value={fmt(s.prs_reviewed)}
                loading={summary.isFetching}
                hint={`${s.repos_reviewed ?? 0} repo(s)`}
              />
              <Tile
                metric="findings_per_pr"
                label="Findings / reviewed PR"
                value={fmt(s.findings_per_pr)}
                loading={summary.isFetching}
                hint="avg comments per review"
              />
              <Tile
                metric="review_success_pct"
                label="Review success"
                value={fmt(s.review_success_pct, '%')}
                loading={summary.isFetching}
                hint="completed ÷ attempts"
              />
              <Tile
                metric="review_coverage_pct"
                label="Review coverage"
                value={fmt(s.review_coverage_pct, '%')}
                loading={summary.isFetching}
                hint="reviewed PRs ÷ opened PRs"
              />
              <Tile
                metric="ttfr_p50_minutes"
                label="Median TTFR"
                value={fmt(s.ttfr_p50_minutes)}
                hint="— until reviews run in-window"
              />
              <Tile
                metric="fix_rate_pct"
                label="Fix rate"
                value={fmt(s.fix_rate_pct, '%')}
                hint="pending: fix sessions"
              />
              <Tile
                metric="jira_linked_pct"
                label="Jira-linked"
                value={fmt(s.jira_linked_pct, '%')}
                loading={summary.isFetching}
                hint="pr_issue_links ÷ reviewed PRs"
              />
              <Tile
                metric="cost_per_review_usd"
                label="Cost / review"
                value={s.cost_per_review_usd != null ? `$${s.cost_per_review_usd}` : null}
                hint="avg over priced reviews"
              />
              <Tile
                metric="gate_blocks"
                label="Gate blocks"
                value={fmt(s.gate_blocks)}
                loading={summary.isFetching}
                hint="request-changes verdict (proxy)"
              />
              <Tile
                metric="exemptions"
                label="Exemptions"
                value={fmt(s.exemptions)}
                loading={summary.isFetching}
                hint="gate overrides"
              />
            </TileGrid>

            {/* Trend line charts — rollup-fed, obey the range/repo filter. */}
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div data-graph="review_coverage_trend">
                <LineChart
                  title="Review coverage trend"
                  sub={`daily · reviewed ÷ opened · ${filter.range}`}
                  labels={tB}
                  series={[
                    {
                      name: 'Coverage',
                      color: 'var(--s1,#2a78d6)',
                      data: ts.review_coverage_pct ?? [],
                    },
                  ]}
                  unit="%"
                  dp={1}
                />
              </div>
              <div data-graph="prs_opened_vs_reviewed_trend">
                <LineChart
                  title="PRs opened vs reviewed"
                  sub={`daily · ${filter.range}`}
                  labels={tB}
                  series={[
                    { name: 'Opened', color: 'var(--s1,#2a78d6)', data: ts.prs_opened ?? [] },
                    {
                      name: 'Reviewed',
                      color: 'var(--s2,#1baf7a)',
                      data: ts.prs_reviewed ?? [],
                    },
                  ]}
                />
              </div>
              <div data-graph="findings_total_trend">
                <LineChart
                  title="Findings raised trend"
                  sub={`daily · ${filter.range}`}
                  labels={tB}
                  series={[
                    {
                      name: 'Findings',
                      color: 'var(--s3,#eda100)',
                      data: ts.findings_total ?? [],
                    },
                  ]}
                />
              </div>
              <div data-graph="spend_trend">
                <LineChart
                  title="Spend trend"
                  sub={`daily · USD · ${filter.range}`}
                  labels={tB}
                  series={[{ name: 'Spend', color: 'var(--s4,#8b5cf6)', data: ts.spend_usd ?? [] }]}
                  unit="$"
                  dp={2}
                />
              </div>
            </div>
          </SectionCard>

          <SectionCard
            id="quality"
            title="Quality"
            icon={ShieldCheck}
            blurb="Are reviews catching real issues (metrics/quality)."
          >
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="grid grid-cols-3 gap-3">
                <Tile
                  metric="findings_per_pr_q"
                  label="Findings / PR"
                  value={fmt(q.findings_per_pr)}
                  loading={quality.isFetching}
                  hint={`${q.total_findings ?? 0} findings across ${q.reviews_with_findings ?? 0}/${q.reviews ?? 0} PRs`}
                />
                <Tile
                  metric="false_positive_pct"
                  label="False-positive rate"
                  value={fmt(q.false_positive_pct, '%')}
                  hint="pending: dismissal reasons"
                />
                <Tile
                  metric="acceptance_pct"
                  label="Acceptance rate"
                  value={fmt(q.acceptance_pct, '%')}
                  hint="pending: dismissal reasons"
                />
              </div>
              <div className="space-y-3">
                <div>
                  <div className="mb-1 text-xs text-muted-foreground">Verdicts</div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <Badge variant="outline" className="border-emerald-500/40 text-emerald-600">
                      approve {verdicts.approve ?? 0}
                    </Badge>
                    <Badge variant="outline" className="border-sky-500/40 text-sky-600">
                      comment {verdicts.comment ?? 0}
                    </Badge>
                    <Badge variant="outline" className="border-amber-500/40 text-amber-600">
                      request changes {verdicts.request_changes ?? 0}
                    </Badge>
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-xs text-muted-foreground">Severity over time</div>
                  <StackedBar buckets={qt.buckets || []} seriesKeys={qt.severity_keys} />
                </div>
                <div
                  className="mt-2 flex items-center justify-between rounded-lg border bg-card p-3"
                  data-metric="recurring_findings"
                >
                  <div>
                    <div className="text-xs text-muted-foreground">Recurring findings</div>
                    <div className="value mt-1 text-2xl font-semibold tabular-nums">
                      {qt.recurring ?? '—'}
                    </div>
                    <div className="text-[11px] text-muted-foreground/70">
                      categories seen across ≥2 PRs
                    </div>
                  </div>
                </div>
                <div data-graph="severity-mix">
                  <div className="mb-1 text-xs text-muted-foreground">Findings by severity</div>
                  {severities.length === 0 ? (
                    <div className="text-xs text-muted-foreground/60">No findings yet.</div>
                  ) : (
                    <div className="space-y-1">
                      {severities.map((row) => (
                        <div key={row.severity} className="flex items-center gap-2 text-xs">
                          <span className="w-20 capitalize text-muted-foreground">
                            {row.severity}
                          </span>
                          <div className="h-2 flex-1 rounded bg-muted">
                            <div
                              className="h-2 rounded bg-amber-500/70"
                              style={{ width: `${Math.round(((row.count || 0) / maxSev) * 100)}%` }}
                            />
                          </div>
                          <span className="w-6 text-right tabular-nums">{row.count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div data-graph="category-mix">
                  <div className="mb-1 text-xs text-muted-foreground">Findings by category</div>
                  {categories.length === 0 ? (
                    <div className="text-xs text-muted-foreground/60">No findings yet.</div>
                  ) : (
                    <div className="space-y-1">
                      {categories.map((row) => (
                        <div key={row.category} className="flex items-center gap-2 text-xs">
                          <span className="w-20 capitalize text-muted-foreground">
                            {row.category}
                          </span>
                          <div className="h-2 flex-1 rounded bg-muted">
                            <div
                              className="h-2 rounded bg-sky-500/70"
                              style={{ width: `${Math.round(((row.count || 0) / maxCat) * 100)}%` }}
                            />
                          </div>
                          <span className="w-6 text-right tabular-nums">{row.count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div data-graph="priority-mix">
                  <div className="mb-1 text-xs text-muted-foreground">Findings by priority</div>
                  {priorities.length === 0 ? (
                    <div className="text-xs text-muted-foreground/60">No findings yet.</div>
                  ) : (
                    <div className="space-y-1">
                      {priorities.map((row) => (
                        <div key={row.priority} className="flex items-center gap-2 text-xs">
                          <span className="w-20 uppercase text-muted-foreground">
                            {row.priority}
                          </span>
                          <div className="h-2 flex-1 rounded bg-muted">
                            <div
                              className="h-2 rounded bg-violet-500/70"
                              style={{ width: `${Math.round(((row.count || 0) / maxPri) * 100)}%` }}
                            />
                          </div>
                          <span className="w-6 text-right tabular-nums">{row.count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            id="root-cause-analysis"
            title="Root-cause analysis"
            icon={Microscope}
            blurb="Incident RCA throughput (metrics/rca) — completed RCAs, success, triaged issues, evidence depth."
          >
            <TileGrid>
              <Tile
                metric="rcas_completed"
                label="RCAs completed"
                value={fmt(rc.rcas_completed)}
                loading={rca.isFetching}
                hint={`${rc.approval?.pending ?? 0} pending approval`}
              />
              <Tile
                metric="rca_success_rate"
                label="RCA success rate"
                value={fmt(rc.rca_success_rate, '%')}
                loading={rca.isFetching}
                hint="completed ÷ attempts"
              />
              <Tile
                metric="issues_triaged"
                label="Issues triaged"
                value={fmt(rc.issues_triaged)}
                loading={rca.isFetching}
                hint="inbox issues synced"
              />
              <Tile
                metric="evidence_per_rca"
                label="Evidence / RCA"
                value={fmt(rc.evidence_per_rca)}
                loading={rca.isFetching}
                hint="avg evidence items per RCA"
              />
            </TileGrid>
          </SectionCard>

          <SectionCard
            id="live-stream"
            title="Live stream"
            icon={Activity}
            blurb="Recent session events (realtime) + estate risk-model recall. Ignores the range/repo filter."
          >
            {/* Risk-model tile — shadow state until a repo is calibrated. */}
            <div
              data-metric="risk_recall"
              className="mb-4 rounded-lg border border-dashed bg-muted/20 p-3"
            >
              <div className="text-xs text-muted-foreground">Risk model · faulty-change recall</div>
              <div
                className={cn(
                  'value mt-1 text-2xl font-semibold tabular-nums',
                  riskRecall == null && 'text-muted-foreground/50'
                )}
              >
                {riskRecall == null ? 'Shadow' : `${(riskRecall * 100).toFixed(0)}%`}
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground/70">
                {riskRecall == null
                  ? 'no repo calibrated yet — running in shadow mode'
                  : 'estate recall, weighted by faulty changes'}
              </div>
            </div>

            <div data-table="live-stream" className="rounded-lg border">
              <div className="flex items-center justify-between border-b px-4 py-2">
                <div className="text-sm font-medium">Recent activity</div>
                <span className="text-[11px] text-muted-foreground/70">
                  realtime · last {ev.length}
                </span>
              </div>
              {ev.length === 0 ? (
                <div className="px-4 py-6 text-center text-sm text-muted-foreground">
                  No recent session activity.
                </div>
              ) : (
                <ul className="divide-y">
                  {ev.map((e, i) => (
                    <li key={i} className="flex items-center gap-3 px-4 py-2 text-sm">
                      <span
                        title={e.status}
                        className={cn(
                          'inline-block h-2 w-2 shrink-0 rounded-full',
                          e.status === 'error'
                            ? 'bg-red-500'
                            : e.status === 'warning'
                              ? 'bg-amber-500'
                              : e.status === 'success'
                                ? 'bg-emerald-500'
                                : 'bg-sky-500'
                        )}
                      />
                      <span className="truncate">{e.label}</span>
                      {e.repo && (
                        <span className="truncate text-xs text-muted-foreground">{e.repo}</span>
                      )}
                      <span className="ml-auto shrink-0 tabular-nums text-xs text-muted-foreground/70">
                        {fmtAge(e.age_seconds)} ago
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </SectionCard>
        </>
      )}

      {tab === 'review-performance' && (
        <SectionCard
          id="review-performance"
          title="Review Performance"
          icon={Gauge}
          blurb="Are PRs getting reviewed, and fast enough? (metrics/speed)"
        >
          <TileGrid>
            <Tile
              metric="prs_reviewed"
              label="PRs reviewed"
              value={fmt(sp.prs_reviewed)}
              loading={speed.isFetching}
              hint="reviews in window"
            />
            <Tile
              metric="ttfr_p90_minutes"
              label="TTFR p90"
              value={fmt(sp.ttfr_p90_minutes)}
              hint="— until reviews run in-window"
            />
            <Tile
              metric="re_review_cycles"
              label="Re-review cycles / PR"
              value={fmt(sp.re_review_cycles)}
              loading={speed.isFetching}
              hint="avg completed reviews per PR"
            />
          </TileGrid>
          <div data-graph="ttfr_p50_trend" className="mt-4">
            <LineChart
              title="Time to first review (p50) trend"
              sub={`daily · minutes · ${filter.range}`}
              labels={tB}
              series={[
                {
                  name: 'TTFR p50',
                  color: 'var(--s3,#eda100)',
                  data: ts.ttfr_p50_minutes ?? [],
                },
              ]}
              unit="m"
            />
          </div>
        </SectionCard>
      )}

      {tab === 'fixes' && (
        <SectionCard
          id="fixes"
          title="Fixes"
          icon={Wrench}
          blurb="Are findings actually getting fixed? (metrics/remediation)"
        >
          <TileGrid>
            <Tile
              metric="fix_rate_pct"
              label="Finding fix rate"
              value={fmt(rem.fix_rate_pct, '%')}
              loading={remediation.isFetching}
              hint="attempt-based (landed/attempts)"
            />
            <Tile
              metric="time_to_fix_p50_hours"
              label="Median time to fix"
              value={fmt(rem.time_to_fix_p50_hours)}
              hint="pending: fix sessions"
            />
            <Tile
              metric="ai_fix_success_pct"
              label="AI fix success rate"
              value={fmt(rem.ai_fix_success_pct, '%')}
              hint="pending: fix_session tests"
            />
          </TileGrid>
        </SectionCard>
      )}

      {tab === 'test-health' && (
        <SectionCard
          id="test-health"
          title="Test Health"
          icon={FlaskRound}
          blurb="Are the suites trustworthy and efficient? (metrics/test-health)"
        >
          <TileGrid>
            <Tile
              metric="quality_index"
              label="Quality Index"
              value={fmt(th.quality_index)}
              hint="pending: test_run.completed"
            />
            <Tile
              metric="flaky_rate_pct"
              label="Flaky test rate"
              value={fmt(th.flaky_rate_pct, '%')}
              hint="no retry data (runner must report retries)"
            />
            <Tile
              metric="optimization_score"
              label="Run optimization"
              value={fmt(th.optimization_score)}
              hint="pending: test_run.completed"
            />
            <Tile
              metric="ut_duration_p50_minutes"
              label="UT duration p50"
              value={fmt(th.ut_duration_p50_minutes, ' min')}
              loading={testHealth.isFetching}
              hint={`p50 of ${th.test_runs ?? 0} recorded run(s)`}
            />
            <Tile
              metric="e2e_duration_p50_minutes"
              label="E2E duration p50"
              value={fmt(th.e2e_duration_p50_minutes, ' min')}
              hint="pending: e2e test_run.completed"
            />
            <Tile
              metric="ut_pass_rate_pct"
              label="UT pass rate"
              value={fmt(th.ut_pass_rate_pct, '%')}
              loading={testHealth.isFetching}
              hint="passed ÷ total (recorded runs)"
            />
            <Tile
              metric="test_runs"
              label="Test runs"
              value={fmt(th.test_runs)}
              loading={testHealth.isFetching}
              hint="completed UT/E2E runs"
            />
            <Tile
              metric="job_success_rate_pct"
              label="Job success"
              value={fmt(th.job_success_rate_pct, '%')}
              loading={testHealth.isFetching}
              hint="completed ÷ attempts"
            />
          </TileGrid>
          <div data-graph="module-map" className="mt-4">
            <div className="mb-2 inline-flex overflow-hidden rounded-md border text-xs">
              {['repo', 'package'].map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setModuleLevel(lv)}
                  aria-pressed={moduleLevel === lv}
                  className={cn(
                    'px-3 py-1',
                    moduleLevel === lv ? 'bg-muted font-semibold' : 'text-muted-foreground'
                  )}
                >
                  {lv === 'repo' ? 'Repositories' : 'Packages'}
                </button>
              ))}
            </div>
            <ClusterGraph data={modules.data} />
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2">Repository</th>
                  <th className="py-2 text-right">Runs</th>
                  <th className="py-2 text-right">Tests</th>
                  <th className="py-2 text-right">Pass rate</th>
                  <th className="py-2 text-right">Latest</th>
                </tr>
              </thead>
              <tbody data-table="test-health-repos">
                {trepoRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-sm text-muted-foreground">
                      No test runs recorded yet.
                    </td>
                  </tr>
                ) : (
                  trepoRows.map((r) => (
                    <tr key={r.repo} className="border-b">
                      <td className="py-2 font-medium">{r.repo}</td>
                      <td className="py-2 text-right tabular-nums">{r.runs}</td>
                      <td className="py-2 text-right tabular-nums">{r.tests_total}</td>
                      <td className="py-2 text-right tabular-nums">
                        {r.pass_rate_pct != null ? `${r.pass_rate_pct}%` : '—'}
                      </td>
                      <td className="py-2 text-right">
                        {r.latest_verdict ? (
                          <Badge
                            variant="outline"
                            className={
                              r.latest_verdict === 'pass'
                                ? 'border-emerald-500/40 text-emerald-600'
                                : r.latest_verdict.startsWith('fail')
                                  ? 'border-red-500/40 text-red-600'
                                  : 'border-muted-foreground/30 text-muted-foreground'
                            }
                          >
                            {r.latest_verdict}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground/60">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {tab === 'cost' && (
        <SectionCard
          id="cost"
          title="Cost"
          icon={DollarSign}
          blurb="What is this costing, and is it efficient? (metrics/cost)"
        >
          <TileGrid>
            <Tile
              metric="total_spend_usd"
              label="Total spend"
              value={co.total_spend_usd != null ? `$${co.total_spend_usd}` : null}
              hint="LLM spend this period"
            />
            <Tile
              metric="cost_per_review_usd"
              label="Cost / review"
              value={co.cost_per_review_usd != null ? `$${co.cost_per_review_usd}` : null}
              hint="total spend ÷ priced reviews"
            />
          </TileGrid>
          <p className="mt-3 text-xs text-muted-foreground/70">
            Reviews currently run via the Codex CLI transport (subscription auth), which carries no
            per-call cost — spend lights up when metered <code>llm.call</code> providers are used.
          </p>
        </SectionCard>
      )}

      {tab === 'governance' && (
        <SectionCard
          id="governance"
          title="Governance"
          icon={Scale}
          blurb="Is the process governed and auditable? (metrics/traceability)"
        >
          <TileGrid>
            <Tile
              metric="jira_linked_pct"
              label="Issue-linked PRs"
              value={fmt(tr.jira_linked_pct, '%')}
              loading={traceability.isFetching}
              hint="pr_issue_links ÷ reviewed PRs (0/0 → —)"
            />
            <Tile
              metric="gate_blocks"
              label="Gate blocks"
              value={fmt(tr.gate_blocks)}
              loading={traceability.isFetching}
              hint="request-changes verdict (proxy)"
            />
            <Tile
              metric="exemptions"
              label="Exemptions"
              value={fmt(tr.exemptions)}
              loading={traceability.isFetching}
              hint="no exemption ledger yet"
            />
            <Tile
              metric="block_clearance_ratio"
              label="Block clearance ratio"
              value={fmt(tr.block_clearance_ratio)}
              loading={traceability.isFetching}
              hint="cleared ÷ (cleared+blocked); — until a PR is blocked"
            />
          </TileGrid>
          <div
            data-table="exemption-ledger"
            className="mt-4 rounded-lg border border-dashed bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground"
          >
            Exemption ledger (append-only, tenant-scoped) — 0 exemptions. CSV export lands with the
            gate.
          </div>
        </SectionCard>
      )}

      {tab === 'repositories' && (
        <SectionCard
          id="repositories"
          title="Repositories"
          icon={FolderGit2}
          blurb="Where do the org-level numbers come from? (per-repo review activity)"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2">Repository</th>
                  <th className="py-2 text-right">Reviews</th>
                  <th className="py-2 text-right">PRs reviewed</th>
                  <th className="py-2 text-right">Findings / PR</th>
                  <th className="py-2 text-right">Blocks</th>
                </tr>
              </thead>
              <tbody data-table="repositories">
                {repoRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-sm text-muted-foreground">
                      No repositories reviewed yet.
                    </td>
                  </tr>
                ) : (
                  repoRows.map((r) => (
                    <tr key={r.repo} className="border-b">
                      <td className="py-2 font-medium">{r.repo}</td>
                      <td className="py-2 text-right tabular-nums">{r.reviews}</td>
                      <td className="py-2 text-right tabular-nums">{r.prs_reviewed}</td>
                      <td className="py-2 text-right tabular-nums">{r.findings_per_pr ?? '—'}</td>
                      <td className="py-2 text-right tabular-nums">{r.blocks}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-muted-foreground/70">
              Per-repo review activity across the estate. <code>reviews</code> is the honest signal;{' '}
              <code>prs_reviewed</code> is 0 for local-only repos.
            </p>
          </div>
        </SectionCard>
      )}

      {tab === 'operations' && (
        <SectionCard
          id="operations"
          title="Operations"
          icon={ServerCog}
          blurb="Is the review pipeline itself healthy? (metrics/operations, hourly)"
        >
          <TileGrid>
            <Tile
              metric="job_success_rate_pct"
              label="Job success rate"
              value={fmt(op.job_success_rate_pct, '%')}
              loading={operations.isFetching}
              hint="completed ÷ attempts"
            />
            <Tile
              metric="queue_wait_p50_minutes"
              label="Queue wait p50"
              value={op.queue_wait_p50_minutes != null ? `${op.queue_wait_p50_minutes}m` : null}
              hint="created → first work-event"
            />
            <Tile
              metric="llm_latency_p95_ms"
              label="Model latency p95"
              value={
                op.llm_latency_p95_ms != null
                  ? `${(op.llm_latency_p95_ms / 1000).toFixed(1)}s`
                  : null
              }
              hint="llm.started → llm.completed"
            />
            <Tile
              metric="webhook_delivery_pct"
              label="Webhook delivery"
              value={fmt(op.webhook_delivery_pct, '%')}
              hint="pending: webhook telemetry"
            />
          </TileGrid>
        </SectionCard>
      )}

      {tab === 'metric-catalog' && (
        <SectionCard
          id="metric-catalog"
          title="Metric Catalog"
          icon={BookOpen}
          blurb="The glossary that keeps every tab honest — definition, source, tier."
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2">Metric</th>
                  <th className="py-2">Source</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody data-table="metric-catalog">
                {[
                  ['Review coverage %', 'pr.opened + review.completed', 'pending'],
                  ['Findings per reviewed PR', 'pr_review_sessions.findings', 'live'],
                  ['Review success', 'sessions (completed ÷ attempts)', 'live'],
                  ['Runs today / standing red', 'sessions · test_runs', 'live'],
                  ['Quality Index', 'test_run.completed', 'pending'],
                  ['Cost per review', 'sessions.llm_usage.cost_usd', 'live'],
                  ['Exemption ledger', 'gate.exemption_granted', 'pending'],
                ].map(([name, src, status]) => (
                  <tr key={name} className="border-b">
                    <td className="py-2 font-medium">{name}</td>
                    <td className="py-2 text-muted-foreground">{src}</td>
                    <td className="py-2">
                      <Badge
                        variant="outline"
                        className={
                          status === 'live'
                            ? 'border-emerald-500/40 text-emerald-600'
                            : 'border-muted-foreground/30 text-muted-foreground'
                        }
                      >
                        {status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
