import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Check,
  Cpu,
  Flag,
  FolderGit2,
  GitMerge,
  Hash,
  Inbox,
  LayoutDashboard,
  Lock,
  MessageSquare,
  PieChart,
  Radio,
  RefreshCcw,
  Reply,
  Route as RouteIcon,
  Search,
  Settings2,
  ShieldCheck,
  Timer,
  TrendingUp,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import SidebarCollapseToggle from '@/components/SidebarCollapseToggle';
import { Skeleton } from '@/components/ui/skeleton';
import { useHeaderActions } from '@/components/app-layout';
import { cn } from '@/lib/utils';
import { LiveDot } from '@/components/pulse/atoms';
import PulseCommandPalette from '@/components/pulse/PulseCommandPalette';
import { relativeTime } from '@/lib/pulse/format';
import { pulseApi } from '@/services/pulseApiService';
import TraceabilityGatePanel from '@/components/pulse/prreview/TraceabilityGatePanel';
import ShiftLeftJourneyPanel from '@/components/pulse/prreview/ShiftLeftJourneyPanel';
import {
  DonutChart,
  HBarRow,
  MiniBarSpark,
  RadialRing,
  ThroughputChart,
} from '@/components/pulse/prreview/workspaceCharts';
import {
  EMPTY_OVERVIEW,
  EMPTY_TRACEABILITY,
  fmtCompact,
  formatMinutes,
  RANGE_META,
  usePrReviewOverview,
  usePrReviewTraceability,
  useWorkspaceRefresh,
  WORKSPACE_RANGES,
} from '@/pages/Pulse/hooks/usePulsePrReviewWorkspace';

// ──────────────────────────────────────────────────────────────────────────────
// PR Review workspace (/pulse/pr-review)
//
// Three views over the autonomous PR review pipeline:
//   dashboard — server-computed review metrics for the selected range
//   trace     — the traceability merge-gate console (PR↔Jira guardrail)
//   shift     — the shift-left journey: the same rule surfaced upstream
// ──────────────────────────────────────────────────────────────────────────────

const RANGE_STORAGE_KEY = 'aziron-pulse-pr-review-range';
const TABS = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'trace', label: 'Traceability gate', icon: ShieldCheck },
  { id: 'shift', label: 'Shift-left journey', icon: RouteIcon },
];
const VERDICT_CHIP = {
  approved: { tone: 'bg-success/12 text-success', icon: Check },
  changes: { tone: 'bg-warning/12 text-warning', icon: Reply },
  comment: { tone: 'bg-info/12 text-info', icon: MessageSquare },
};
const MODE_META = {
  enforced: { label: 'Enforced', icon: Lock, tone: 'bg-primary/12 text-primary' },
  advisory: { label: 'Advisory', icon: AlertTriangle, tone: 'bg-warning/12 text-warning' },
  off: { label: 'Off', icon: Unlock, tone: 'bg-muted text-muted-foreground' },
};
const DORA_TONES = {
  complete: 'bg-success/10 text-success',
  degraded: 'bg-warning/10 text-warning',
  at_risk: 'bg-destructive/10 text-destructive',
};

function readStoredRange() {
  try {
    const stored = window.localStorage.getItem(RANGE_STORAGE_KEY);
    return WORKSPACE_RANGES.some((r) => r.id === stored) ? stored : '7d';
  } catch {
    return '7d';
  }
}

function compactAgo(iso) {
  const t = iso ? new Date(iso).getTime() : NaN;
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

// KPI delta line: "+12% vs prev 7d" tinted by whether the move helps.
function kpiDelta(kpi, kind) {
  if (!kpi) return null;
  if (kind === 'median') {
    const d = kpi.delta_minutes;
    if (d == null) return null;
    return { text: `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d).toFixed(1)}m`, good: d <= 0 };
  }
  if (kind === 'pct') {
    const d = kpi.delta_pct;
    if (d == null) return null;
    return { text: `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}%`, good: d >= 0 };
  }
  const d = kpi.delta;
  if (d == null) return null;
  const good = kind === 'inverse' ? d <= 0 : d >= 0;
  return { text: d > 0 ? `+${d}` : String(d), good };
}

function KpiCard({ label, value, delta, deltaSuffix, spark, toneClass }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3.5">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="mt-1 flex items-end justify-between gap-2">
        <div>
          <div className="font-mono text-2xl font-bold leading-none">{value}</div>
          <div
            className={cn(
              'mt-1.5 text-[10.5px] font-medium',
              delta ? (delta.good ? 'text-success' : 'text-warning') : 'text-muted-foreground'
            )}
          >
            {delta ? delta.text : '—'}{' '}
            <span className="font-normal text-muted-foreground">{deltaSuffix}</span>
          </div>
        </div>
        <MiniBarSpark data={spark} toneClass={toneClass} />
      </div>
    </div>
  );
}

function PanelCard({ icon: Icon, title, right, className, children, bodyClass }) {
  return (
    <div className={cn('rounded-xl border border-border bg-card p-4', className)}>
      <div className="mb-3 flex items-center gap-2">
        <Icon className="h-4 w-4 text-primary" />
        <h3 className="text-[13px] font-semibold">{title}</h3>
        {right}
      </div>
      <div className={bodyClass}>{children}</div>
    </div>
  );
}

function AttentionRow({ chip, chipTone, icon: Icon, children, action, onAction, to }) {
  const ActionEl = to ? Link : 'button';
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span
        className={cn(
          'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-bold',
          chipTone
        )}
      >
        <Icon className="h-3 w-3" />
        {chip}
      </span>
      <span className="flex-1 text-[12.5px]">{children}</span>
      <ActionEl
        {...(to ? { to } : { type: 'button', onClick: onAction })}
        className="inline-flex shrink-0 items-center gap-1 rounded text-[12px] font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {action}
        <ArrowRight className="h-3.5 w-3.5" />
      </ActionEl>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading PR review metrics">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-border bg-card p-3.5">
            <Skeleton className="h-3 w-20" />
            <div className="mt-2 flex items-end justify-between gap-2">
              <div className="space-y-2">
                <Skeleton className="h-7 w-16" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-8 w-20" />
            </div>
          </div>
        ))}
      </div>
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="rounded-xl border border-border bg-card p-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-4 h-40 w-full" />
        </div>
      ))}
    </div>
  );
}

function StreamRail({ stream, loading }) {
  return (
    <aside className="hidden min-w-0 xl:block" aria-label="Live review stream">
      <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card xl:sticky xl:top-0 xl:h-[calc(100vh-8rem)]">
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
          <LiveDot size="h-2 w-2" />
          <h3 className="text-[13px] font-semibold">Live review stream</h3>
          <button
            type="button"
            aria-label="Stream settings"
            className="ml-auto text-muted-foreground transition-colors hover:text-foreground"
          >
            <Settings2 className="h-4 w-4" />
          </button>
        </div>
        <ul className="flex-1 space-y-0.5 overflow-y-auto p-2">
          {loading ? (
            Array.from({ length: 8 }).map((_, i) => (
              <li key={i} className="flex items-start gap-2.5 px-2 py-2">
                <Skeleton className="mt-0.5 h-6 w-6 rounded-md" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </li>
            ))
          ) : stream.length ? (
            stream.map((row) => {
              const chip = VERDICT_CHIP[row.verdict];
              const failed = row.status === 'failed';
              const live = row.status === 'running' || row.status === 'pending';
              const Icon = chip?.icon || (failed ? X : live ? Radio : MessageSquare);
              const tone =
                chip?.tone ||
                (failed ? 'bg-destructive/12 text-destructive' : 'bg-info/12 text-info');
              const label = chip ? row.verdict : failed ? 'failed' : live ? 'live' : 'review';
              return (
                <li key={row.session_id}>
                  <Link
                    to={`/pulse/sessions/${row.session_id}`}
                    className="flex items-start gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span
                      className={cn(
                        'mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md',
                        tone
                      )}
                    >
                      <Icon className="h-3 w-3" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-[11px] text-muted-foreground">
                        {row.repo_full_name || 'unknown repo'}
                      </span>
                      <span className="block text-[12px] leading-snug [display:-webkit-box] [WebkitBoxOrient:vertical] [WebkitLineClamp:2] overflow-hidden">
                        {row.title || 'PR review'}
                      </span>
                      <span className="mt-1 flex items-center gap-2">
                        <span
                          className={cn(
                            'inline-flex items-center rounded px-1.5 py-px text-[9.5px] font-semibold uppercase',
                            tone
                          )}
                        >
                          {label}
                        </span>
                        <span className="text-[10.5px] text-muted-foreground">
                          {compactAgo(row.created_at)}
                        </span>
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })
          ) : (
            <li className="px-3 py-8 text-center text-[12px] text-muted-foreground">
              No review sessions in this range yet — new reviews stream in here automatically.
            </li>
          )}
        </ul>
        <div className="shrink-0 border-t border-border p-2.5">
          <Link
            to="/pulse/runs"
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-border text-[12px] font-medium transition-colors hover:bg-accent"
          >
            View all reviews
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </aside>
  );
}

function DashboardPanel({ range, onRangeChange, overview, loading, onOpenTab }) {
  const meta = RANGE_META[range] || RANGE_META['7d'];
  const kpis = overview.kpis || EMPTY_OVERVIEW.kpis;
  const attention = overview.attention || EMPTY_OVERVIEW.attention;
  const trace = overview.traceability || EMPTY_OVERVIEW.traceability;
  const thru = overview.throughput || EMPTY_OVERVIEW.throughput;
  const substats = overview.substats || EMPTY_OVERVIEW.substats;
  const severity = overview.severity || EMPTY_OVERVIEW.severity;
  const verdicts = overview.verdicts || EMPTY_OVERVIEW.verdicts;
  const models = overview.models || [];
  const repos = overview.repos || [];
  const verdictTotal = verdicts.approve + verdicts.comment_only + verdicts.request_changes;
  const severityMax = Math.max(severity.critical, severity.high, severity.info, severity.note, 1);
  const severityTotal = severity.critical + severity.high + severity.info + severity.note;
  const attentionEmpty = !attention.failed && !attention.inbox_open && !attention.gate_blocked;
  const modeMeta = MODE_META[trace.mode] || MODE_META.enforced;
  const ModeIcon = modeMeta.icon;

  const verdictSegments = [
    {
      key: 'approve',
      label: 'Approve',
      value: verdicts.approve,
      toneClass: 'text-success',
      dot: 'bg-success',
    },
    {
      key: 'comment_only',
      label: 'Comment only',
      value: verdicts.comment_only,
      toneClass: 'text-info',
      dot: 'bg-info',
    },
    {
      key: 'request_changes',
      label: 'Request changes',
      value: verdicts.request_changes,
      toneClass: 'text-warning',
      dot: 'bg-warning',
    },
  ];
  const thruStats = [
    { label: 'Approve', value: thru.stats.approve, tone: 'text-success' },
    { label: 'Changes requested', value: thru.stats.changes_requested, tone: 'text-warning' },
    { label: 'Comment only', value: thru.stats.comment_only, tone: 'text-info' },
    { label: 'Median time to review', value: formatMinutes(thru.stats.median_minutes) },
    { label: 'Avg findings / PR', value: (thru.stats.avg_findings_per_pr ?? 0).toFixed(1) },
    { label: 'LLM cost', value: `$${(thru.stats.llm_cost_usd ?? 0).toFixed(2)}` },
  ];
  const substatCards = [
    { label: 'Completion reviews', value: String(substats.completed_reviews ?? 0), icon: GitMerge },
    { label: 'Inline comments', value: String(substats.inline_comments ?? 0), icon: MessageSquare },
    { label: 'Model minutes', value: formatMinutes(substats.model_minutes), icon: Timer },
    { label: 'Tokens / note', value: fmtCompact(substats.tokens_per_note ?? 0), icon: Hash },
  ];

  return (
    <div className="mx-auto grid w-full max-w-[1500px] grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <div className="flex items-center gap-3">
          <span className="text-[11.5px] text-muted-foreground">Review metrics · {meta.label}</span>
          <div className="ml-auto flex items-center gap-1 rounded-lg bg-muted p-0.5 text-[12px]">
            {WORKSPACE_RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={range === r.id}
                onClick={() => onRangeChange(r.id)}
                className={cn(
                  'h-7 rounded-md px-2.5 font-medium transition-colors',
                  range === r.id
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <DashboardSkeleton />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-label="Review KPIs">
              <KpiCard
                label="PRs reviewed"
                value={(kpis.reviews?.value ?? 0).toLocaleString()}
                delta={kpiDelta(kpis.reviews, 'pct')}
                deltaSuffix={meta.deltaSuffix}
                spark={kpis.reviews?.spark || []}
                toneClass="text-primary"
              />
              <KpiCard
                label="Completed"
                value={(kpis.completed?.value ?? 0).toLocaleString()}
                delta={kpiDelta(kpis.completed, 'pct')}
                deltaSuffix={meta.deltaSuffix}
                spark={kpis.completed?.spark || []}
                toneClass="text-success"
              />
              <KpiCard
                label="Median review"
                value={formatMinutes(kpis.median_review_minutes?.value)}
                delta={kpiDelta(kpis.median_review_minutes, 'median')}
                deltaSuffix={meta.deltaSuffix}
                spark={kpis.median_review_minutes?.spark || []}
                toneClass="text-info"
              />
              <KpiCard
                label="Blocked"
                value={(kpis.blocked?.value ?? 0).toLocaleString()}
                delta={kpiDelta(kpis.blocked, 'inverse')}
                deltaSuffix={meta.deltaSuffix}
                spark={kpis.blocked?.spark || []}
                toneClass="text-muted-foreground"
              />
              <KpiCard
                label="Open queue"
                value={(kpis.open_queue?.value ?? 0).toLocaleString()}
                delta={kpiDelta(kpis.open_queue, 'inverse')}
                deltaSuffix={meta.deltaSuffix}
                spark={kpis.open_queue?.spark || []}
                toneClass="text-warning"
              />
            </div>

            <div className="rounded-xl border border-border bg-card">
              <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
                <AlertTriangle className="h-4 w-4 text-warning" />
                <h3 className="text-[13px] font-semibold">Needs attention</h3>
              </div>
              <div className="divide-y divide-border">
                {attention.failed > 0 ? (
                  <AttentionRow
                    chip="FAILED"
                    chipTone="bg-destructive/12 text-destructive"
                    icon={XCircle}
                    action="Open runs"
                    to="/pulse/runs"
                  >
                    <b>{attention.failed}</b> review session{attention.failed === 1 ? '' : 's'}{' '}
                    failed and need{attention.failed === 1 ? 's' : ''} triage.
                  </AttentionRow>
                ) : null}
                {attention.inbox_open > 0 ? (
                  <AttentionRow
                    chip="INBOX"
                    chipTone="bg-info/12 text-info"
                    icon={Inbox}
                    action="Open inbox"
                    to="/pulse"
                  >
                    <b>{attention.inbox_open}</b> open PR inbox item
                    {attention.inbox_open === 1 ? '' : 's'} can be reviewed.
                  </AttentionRow>
                ) : null}
                {attention.gate_blocked > 0 ? (
                  <AttentionRow
                    chip="BLOCKED"
                    chipTone="bg-destructive/12 text-destructive"
                    icon={Ban}
                    action="Open guardrail"
                    onAction={() => onOpenTab('trace')}
                  >
                    <b>{attention.gate_blocked}</b> PR{attention.gate_blocked === 1 ? '' : 's'}{' '}
                    blocked at the merge gate — no Jira issue linked.
                  </AttentionRow>
                ) : null}
                {attentionEmpty ? (
                  <div className="flex items-center gap-3 px-4 py-4 text-[12.5px] text-muted-foreground">
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-success/12 text-success">
                      <Check className="h-4 w-4" />
                    </span>
                    All clear — no failed runs, waiting PRs, or gate blocks right now.
                  </div>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="rounded-xl border border-border bg-card p-4 lg:col-span-2">
                <div className="mb-3 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  <h3 className="text-[13px] font-semibold">Traceability guardrail</h3>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold',
                      modeMeta.tone
                    )}
                  >
                    <ModeIcon className="h-3 w-3" />
                    {modeMeta.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenTab('trace')}
                    className="ml-auto inline-flex items-center gap-1 rounded text-[12px] font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Open console
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-5">
                  <RadialRing
                    pct={trace.linked_pct}
                    size={96}
                    label={`${trace.linked_pct}% of gate PRs linked`}
                  />
                  <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <div className="font-mono text-lg font-bold leading-none">{trace.total}</div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">Open at gate</div>
                    </div>
                    <div>
                      <div className="font-mono text-lg font-bold leading-none text-success">
                        {trace.linked}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">Linked</div>
                    </div>
                    <div>
                      <div className="font-mono text-lg font-bold leading-none text-destructive">
                        {trace.blocked}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">Blocked</div>
                    </div>
                    <div>
                      <div className="leading-none">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wide',
                            DORA_TONES[trace.dora_status] || DORA_TONES.degraded
                          )}
                        >
                          {String(trace.dora_status || 'degraded').replace('_', ' ')}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">DORA data</div>
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenTab('shift')}
                className="group flex flex-col rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="mb-2 flex items-center gap-2">
                  <RouteIcon className="h-4 w-4 text-primary" />
                  <h3 className="text-[13px] font-semibold">Shift-left linkage</h3>
                </div>
                <p className="flex-1 text-[12px] leading-relaxed text-muted-foreground">
                  Enforced at the gate, resolved upstream — the linkage nudge appears at branch,
                  commit, IDE and PR-open, where fixing it is nearly free.
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-primary">
                  See the developer journey
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                <h3 className="text-[13px] font-semibold">Review throughput</h3>
                <span className="text-[11px] text-muted-foreground">
                  reviews over time · {meta.label}
                </span>
                <div className="ml-auto flex items-center gap-3 text-[11px]">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-primary" />
                    Reviews
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-success" />
                    Auto-cleared
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-4 lg:flex-row">
                <div className="min-w-0 flex-1">
                  <ThroughputChart
                    categories={thru.categories}
                    reviews={thru.reviews}
                    cleared={thru.cleared}
                  />
                </div>
                <div className="shrink-0 space-y-2.5 self-center border-border lg:w-40 lg:border-l lg:pl-4">
                  {thruStats.map((s) => (
                    <div
                      key={s.label}
                      className="flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="truncate text-muted-foreground">{s.label}</span>
                      <span className={cn('font-mono font-semibold', s.tone)}>{s.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Review substats">
              {substatCards.map((s) => (
                <div
                  key={s.label}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                    <s.icon className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="font-mono text-lg font-bold leading-none">{s.value}</div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">{s.label}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <PanelCard
                icon={Flag}
                title="Findings by severity"
                right={
                  <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                    {severityTotal} total
                  </span>
                }
                bodyClass="space-y-3"
              >
                <HBarRow
                  label="Critical"
                  value={severity.critical}
                  pctOfMax={(severity.critical / severityMax) * 100}
                  toneClass="text-destructive"
                />
                <HBarRow
                  label="High"
                  value={severity.high}
                  pctOfMax={(severity.high / severityMax) * 100}
                  toneClass="text-warning"
                />
                <HBarRow
                  label="Info"
                  value={severity.info}
                  pctOfMax={(severity.info / severityMax) * 100}
                  toneClass="text-info"
                />
                <HBarRow
                  label="Note"
                  value={severity.note}
                  pctOfMax={(severity.note / severityMax) * 100}
                  toneClass="text-muted-foreground"
                />
              </PanelCard>

              <PanelCard
                icon={PieChart}
                title="Verdict mix"
                right={
                  <span className="ml-auto text-[11px] text-muted-foreground">{meta.label}</span>
                }
              >
                <div className="flex items-center gap-5">
                  <DonutChart segments={verdictSegments} total={verdictTotal} />
                  <div className="flex-1 space-y-2.5">
                    {verdictSegments.map((v) => (
                      <div key={v.key} className="flex items-center gap-2 text-[12px]">
                        <span className={cn('h-2.5 w-2.5 rounded-sm', v.dot)} />
                        <span className="flex-1 whitespace-nowrap">{v.label}</span>
                        <span className="font-mono font-semibold">{v.value}</span>
                        <span className="w-9 text-right text-muted-foreground">
                          {verdictTotal ? Math.round((v.value / verdictTotal) * 100) : 0}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </PanelCard>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <PanelCard
                icon={Cpu}
                title="Model usage"
                right={
                  <span className="ml-auto text-[11px] text-muted-foreground">
                    this billing cycle
                  </span>
                }
                bodyClass="space-y-3.5"
              >
                {models.length ? (
                  models.map((m, i) => (
                    <HBarRow
                      key={m.name}
                      label={m.name}
                      value={m.share_pct}
                      display={`${m.share_pct}%`}
                      pctOfMax={m.share_pct}
                      toneClass={
                        [
                          'text-primary',
                          'text-info',
                          'text-muted-foreground',
                          'text-success',
                          'text-warning',
                        ][i % 5]
                      }
                    />
                  ))
                ) : (
                  <div className="rounded-lg border border-dashed border-border px-3 py-4 text-[12px] text-muted-foreground">
                    No model usage recorded for reviews in this range yet.
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-border pt-3 text-[12px]">
                  <span className="text-muted-foreground">Total spend</span>
                  <span className="font-mono font-semibold">
                    ${(overview.total_spend_usd ?? 0).toFixed(2)}
                  </span>
                </div>
              </PanelCard>

              <PanelCard
                icon={FolderGit2}
                title="Top repositories"
                right={
                  <span className="ml-auto text-[11px] text-muted-foreground">
                    by reviews / {range}
                  </span>
                }
                bodyClass="space-y-1"
              >
                {repos.length ? (
                  repos.map((r) => {
                    const chip = VERDICT_CHIP[r.verdict];
                    return (
                      <div
                        key={r.repo_full_name}
                        className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted/50"
                      >
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                          <FolderGit2 className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12.5px] font-medium">
                            {r.repo_full_name}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {r.reviews} reviews / {range}
                          </div>
                        </div>
                        {chip ? (
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase',
                              chip.tone
                            )}
                          >
                            {r.verdict}
                          </span>
                        ) : null}
                      </div>
                    );
                  })
                ) : (
                  <div className="rounded-lg border border-dashed border-border px-3 py-4 text-[12px] text-muted-foreground">
                    No repository activity in this range yet.
                  </div>
                )}
              </PanelCard>
            </div>
          </>
        )}
      </div>

      <StreamRail stream={overview.stream || []} loading={loading} />
    </div>
  );
}

export default function PulsePrReviewOverview() {
  const navigate = useNavigate();
  const { setHideAppHeader } = useHeaderActions();
  const [searchParams, setSearchParams] = useSearchParams();
  const loadErrorRef = useRef(new Set());
  const [range, setRange] = useState(readStoredRange);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [debouncedPaletteQuery, setDebouncedPaletteQuery] = useState('');

  const tab = ['overview', 'trace', 'shift'].includes(searchParams.get('view'))
    ? searchParams.get('view')
    : 'overview';
  const setTab = (next) => {
    setSearchParams(
      (params) => {
        const p = new URLSearchParams(params);
        if (next === 'overview') p.delete('view');
        else p.set('view', next);
        return p;
      },
      { replace: true }
    );
  };

  const changeRange = (id) => {
    setRange(id);
    try {
      window.localStorage.setItem(RANGE_STORAGE_KEY, id);
    } catch {
      // best-effort persistence
    }
  };

  const overviewQuery = usePrReviewOverview(range);
  const traceQuery = usePrReviewTraceability({ enabled: tab === 'trace' });
  const refreshWorkspace = useWorkspaceRefresh();

  const paletteQueries = {
    inbox: useQuery({
      queryKey: ['pulse', 'pr-review-workspace', 'palette-inbox'],
      queryFn: () => pulseApi.inbox({ status: 'all', limit: 200 }),
      enabled: cmdOpen,
    }),
    sessions: useQuery({
      queryKey: ['pulse', 'pr-review-workspace', 'palette-sessions'],
      queryFn: () => pulseApi.sessions({ metric: 'pr_reviews', limit: 200 }),
      enabled: cmdOpen,
    }),
    connections: useQuery({
      queryKey: ['pulse', 'pr-review-workspace', 'palette-connections'],
      queryFn: () => pulseApi.gitConnections(),
      enabled: cmdOpen,
    }),
    search: useQuery({
      queryKey: ['pulse', 'pr-review-workspace', 'palette-search', debouncedPaletteQuery],
      queryFn: () => pulseApi.search({ q: debouncedPaletteQuery }),
      enabled: cmdOpen && Boolean(debouncedPaletteQuery),
    }),
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedPaletteQuery(paletteQuery.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [paletteQuery]);

  const paletteSearchResults = paletteQueries.search.data?.results || [];
  const paletteInbox = debouncedPaletteQuery
    ? paletteSearchResults.map((result) => result.inbox_item).filter(Boolean)
    : paletteQueries.inbox.data?.items || [];
  const paletteSessions = debouncedPaletteQuery
    ? paletteSearchResults.flatMap((result) => result.sessions || [])
    : paletteQueries.sessions.data?.sessions || [];

  const overview = useMemo(
    () => ({ ...EMPTY_OVERVIEW, ...(overviewQuery.data || {}) }),
    [overviewQuery.data]
  );
  const traceability = useMemo(
    () => ({ ...EMPTY_TRACEABILITY, ...(traceQuery.data || {}) }),
    [traceQuery.data]
  );

  useEffect(() => {
    setHideAppHeader(true);
    return () => setHideAppHeader(false);
  }, [setHideAppHeader]);

  useEffect(() => {
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && (event.key === 'k' || event.key === 'K')) {
        event.preventDefault();
        setCmdOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    [overviewQuery.error, traceQuery.error].filter(Boolean).forEach((error) => {
      const message = error?.message || 'Failed to load the PR review workspace';
      if (loadErrorRef.current.has(message)) return;
      loadErrorRef.current.add(message);
      toast.error(message);
    });
  }, [overviewQuery.error, traceQuery.error]);

  const updatedAt = overviewQuery.dataUpdatedAt ? new Date(overviewQuery.dataUpdatedAt) : null;
  const refreshing = overviewQuery.isFetching || traceQuery.isFetching;

  return (
    <div className="pulse-root flex min-h-full flex-col bg-muted/40 text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background">
        <div className="flex h-14 items-center gap-3 px-5">
          <SidebarCollapseToggle />
          <div className="flex items-center gap-1.5 text-[13px]">
            <span className="hidden text-muted-foreground sm:inline">Pulse</span>
            <span className="hidden text-muted-foreground sm:inline">›</span>
            <span className="font-semibold">PR Review</span>
          </div>
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            aria-label="Search reviews, repos, findings"
            className="ml-2 flex h-9 max-w-[420px] flex-1 items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 text-[12.5px] text-muted-foreground transition-colors hover:border-ring/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden truncate sm:inline">Search reviews, repos, findings…</span>
            <kbd className="ml-auto hidden shrink-0 rounded border border-border bg-background px-1 font-mono text-[10px] lg:inline">
              ⌘K
            </kbd>
          </button>
          <div className="ml-auto flex items-center gap-1.5">
            <span className="mr-1 hidden text-[11.5px] text-muted-foreground lg:inline">
              {updatedAt ? `updated ${relativeTime(updatedAt)}` : 'loading…'}
            </span>
            <button
              type="button"
              aria-label="Refresh data"
              onClick={refreshWorkspace}
              disabled={refreshing}
              className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent disabled:opacity-60"
            >
              <RefreshCcw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            </button>
          </div>
        </div>
        <div className="flex h-11 items-center gap-1 overflow-x-auto border-t border-border bg-background px-4">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors',
                tab === t.id
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex-1">
        {tab === 'overview' ? (
          <div className="p-5">
            <DashboardPanel
              range={range}
              onRangeChange={changeRange}
              overview={overview}
              loading={overviewQuery.isPending}
              onOpenTab={setTab}
            />
          </div>
        ) : null}
        {tab === 'trace' ? (
          <div className="h-[calc(100vh-6.25rem)] min-h-[480px]">
            <TraceabilityGatePanel traceability={traceability} loading={traceQuery.isPending} />
          </div>
        ) : null}
        {tab === 'shift' ? (
          <div className="h-[calc(100vh-6.25rem)] min-h-[480px]">
            <ShiftLeftJourneyPanel onOpenGate={() => setTab('trace')} />
          </div>
        ) : null}
      </div>

      {cmdOpen ? (
        <PulseCommandPalette
          open
          onOpenChange={(nextOpen) => {
            setCmdOpen(nextOpen);
            if (!nextOpen) {
              setPaletteQuery('');
              setDebouncedPaletteQuery('');
            }
          }}
          inbox={paletteInbox}
          sessions={paletteSessions}
          connections={paletteQueries.connections.data?.connections || []}
          onQueryChange={setPaletteQuery}
          searching={
            Boolean(paletteQuery.trim()) &&
            (paletteQuery.trim() !== debouncedPaletteQuery || paletteQueries.search.isFetching)
          }
          onOpenItem={(item) => {
            if (item.html_url) window.open(item.html_url, '_blank', 'noopener');
          }}
          onOpenSession={(session) => navigate(`/pulse/sessions/${session.id}`)}
          onFilterRepo={() => navigate('/pulse')}
        />
      ) : null}
    </div>
  );
}
