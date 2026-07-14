import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Eye,
  GitBranch,
  History,
  Loader2,
  Play,
  Radar,
  RefreshCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, IconChip, LiveDot, StatusPill } from '@/components/pulse/atoms';
import { relativeTime } from '@/lib/pulse/format';
import { pulseApi } from '@/services/pulseApiService';
import { cn } from '@/lib/utils';
import {
  EMPTY_SECURITY_OVERVIEW,
  useSecurityOverview,
  useSecurityScans,
  useStartSecurityScan,
} from '@/pages/Security/hooks/useSecurity';
import {
  countSecuritySeverity,
  getSecurityScore,
  SECURITY_SEVERITIES,
} from '@/pages/Security/securityMetrics';
import {
  ACTIVE_SCAN_STATUSES,
  formatElapsedClock,
  scanElapsedMs,
} from '@/pages/Security/securityTimeline';
import { useQuery } from '@tanstack/react-query';

const SEVERITY_SUMMARY_TONES = {
  critical:
    'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300',
  high: 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-300',
  medium:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
  low: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-300',
  info: 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-300',
};

function totalSeverity(counts = {}, severities = SECURITY_SEVERITIES) {
  return severities.reduce((sum, severity) => sum + countSecuritySeverity(counts, severity), 0);
}

function criticalHighTotal(counts = {}) {
  return totalSeverity(counts, ['critical', 'high']);
}

function statusKey(value) {
  return String(value || '').toLowerCase();
}

function formatShortDateTime(value) {
  const timestamp = Date.parse(value || '');
  if (Number.isNaN(timestamp)) return 'Not recorded';
  return new Date(timestamp).toLocaleString([], {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(startedAt, finishedAt) {
  const started = Date.parse(startedAt || '');
  const finished = Date.parse(finishedAt || '');
  if (Number.isNaN(started) || Number.isNaN(finished) || finished < started) return 'In progress';

  const totalSeconds = Math.max(1, Math.round((finished - started) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes <= 0) return `${seconds}s`;
  return `${minutes}m ${seconds}s`;
}

function shortCommit(value) {
  const commit = String(value || '').trim();
  if (!commit) return 'commit pending';
  return commit.slice(0, 12);
}

function scoreSortValue(counts = {}) {
  return getSecurityScore(counts).score;
}

// Icon + tint per scan outcome so the recent-scans feed reads by color before anyone reads a
// word: green shields finished clean runs, amber flags partial ones, red marks failures.
const SCAN_STATUS_VISUAL = {
  completed: {
    icon: ShieldCheck,
    chip: 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
  },
  partial: {
    icon: AlertTriangle,
    chip: 'border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300',
  },
  failed: {
    icon: ShieldX,
    chip: 'border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-300',
  },
  cancelled: {
    icon: ShieldX,
    chip: 'border border-slate-400/40 bg-slate-500/10 text-slate-500 dark:text-slate-300',
  },
  running: {
    icon: Radar,
    chip: 'border border-sky-400/50 bg-sky-500/10 text-sky-600 dark:text-sky-300',
  },
};

function scanStatusVisual(status) {
  const key = statusKey(status);
  return (
    SCAN_STATUS_VISUAL[key] ||
    SCAN_STATUS_VISUAL[ACTIVE_SCAN_STATUSES.has(key) ? 'running' : 'completed']
  );
}

// Shared severity swatches: the distribution bar, its legend, and the delta panel all draw
// from one map so a severity is always the same color everywhere on the page.
const SEVERITY_BAR_CLASSES = {
  critical: 'bg-red-500',
  high: 'bg-orange-500',
  medium: 'bg-amber-500',
  low: 'bg-slate-400',
  info: 'bg-slate-300 dark:bg-slate-600',
};

// Donut gauge for the fleet-wide security score. stroke="currentColor" picks the color up from
// getSecurityScore's valueClass, so the ring, number, and label always agree on the risk tier.
function ScoreRing({ score }) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const filled = (Math.max(0, Math.min(100, score.score)) / 100) * circumference;
  return (
    <div className="relative h-28 w-28 shrink-0">
      <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
        <circle cx="56" cy="56" r={radius} fill="none" strokeWidth="10" className="stroke-muted" />
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          stroke="currentColor"
          strokeDasharray={`${filled} ${circumference}`}
          className={cn('transition-[stroke-dasharray] duration-700', score.valueClass)}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <span className={cn('text-3xl font-semibold tabular-nums', score.valueClass)}>
          {score.score}
        </span>
      </div>
    </div>
  );
}

function StatBlock({ label, value, helper, tone = 'text-foreground' }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className={cn('mt-1 text-2xl font-semibold tabular-nums', tone)}>{value}</div>
      <p className="mt-0.5 truncate text-xs text-muted-foreground">{helper}</p>
    </div>
  );
}

// Single stacked bar showing how open findings split across severities (GitHub language-bar
// style) with a count legend — proportion at a glance instead of five disconnected tiles.
function SeverityDistribution({ counts }) {
  const total = totalSeverity(counts);
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Open findings by severity
        </span>
        <span className="rounded-full border bg-background px-2 py-0.5 text-xs font-semibold tabular-nums">
          {total} open
        </span>
      </div>
      {total > 0 ? (
        <>
          <div className="mt-2.5 flex h-2.5 gap-px overflow-hidden rounded-full bg-muted">
            {SECURITY_SEVERITIES.map((severity) => {
              const value = countSecuritySeverity(counts, severity);
              if (!value) return null;
              return (
                <div
                  key={severity}
                  title={`${severity}: ${value}`}
                  className={SEVERITY_BAR_CLASSES[severity]}
                  style={{ width: `${Math.max(2, (value / total) * 100)}%` }}
                />
              );
            })}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
            {SECURITY_SEVERITIES.map((severity) => (
              <span key={severity} className="inline-flex items-center gap-1.5 text-xs">
                <span className={cn('h-2 w-2 rounded-full', SEVERITY_BAR_CLASSES[severity])} />
                <span className="capitalize text-muted-foreground">{severity}</span>
                <span className="font-semibold tabular-nums">
                  {countSecuritySeverity(counts, severity)}
                </span>
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-2.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          No open findings across scanned repositories.
        </p>
      )}
    </div>
  );
}

// The posture hero: score ring on the left; key numbers and the severity distribution on the
// right. Replaces the old six-tile band + four metric cards, which repeated the same counts.
function PostureBand({ overview, scans }) {
  const counts = overview.severity_counts;
  const score = getSecurityScore(counts);
  const openTotal = totalSeverity(counts);
  const newTotal = totalSeverity(overview.new_counts);
  const newCriticalHigh = criticalHighTotal(overview.new_counts);
  const repoCount = (overview.repositories || []).length;
  const latestScan = scans[0];

  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="grid grid-cols-1 divide-y lg:grid-cols-[320px_minmax(0,1fr)] lg:divide-x lg:divide-y-0">
        <div className="flex items-center gap-5 px-6 py-5">
          <ScoreRing score={score} />
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Security score
            </div>
            <div className="mt-1 text-lg font-semibold">{score.label}</div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{score.helper}</p>
          </div>
        </div>
        <div className="px-6 py-5">
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
            <StatBlock
              label="Open defects"
              value={openTotal}
              helper={`${criticalHighTotal(counts)} critical/high`}
              tone={openTotal ? 'text-red-600 dark:text-red-300' : 'text-emerald-600'}
            />
            <StatBlock
              label="New defects"
              value={newTotal}
              helper={newCriticalHigh ? `${newCriticalHigh} critical/high` : 'none critical/high'}
              tone={newCriticalHigh ? 'text-orange-600 dark:text-orange-300' : 'text-foreground'}
            />
            <StatBlock
              label="Repositories"
              value={repoCount}
              helper={`${overview.scans || 0} scans recorded`}
            />
            <StatBlock
              label="Last scan"
              value={
                latestScan ? (
                  <span className="text-base leading-8">
                    {relativeTime(
                      latestScan.finished_at || latestScan.started_at || latestScan.created_at
                    ) || '—'}
                  </span>
                ) : (
                  '—'
                )
              }
              helper={latestScan ? latestScan.repo_full_name : 'no scans yet'}
            />
          </div>
          <div className="mt-5 border-t pt-4">
            <SeverityDistribution counts={counts} />
          </div>
        </div>
      </div>
    </section>
  );
}

function SeverityCountStrip({ counts, includeZero = true }) {
  const entries = SECURITY_SEVERITIES.map((severity) => ({
    severity,
    value: countSecuritySeverity(counts, severity),
  })).filter((entry) => includeZero || entry.value > 0);

  if (!entries.length) {
    return <span className="text-xs text-muted-foreground">No findings</span>;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {entries.map(({ severity, value }) => (
        <span
          key={severity}
          className={cn(
            'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tabular-nums',
            SEVERITY_SUMMARY_TONES[severity]
          )}
        >
          {severity[0]}
          <span>{value}</span>
        </span>
      ))}
    </div>
  );
}

// Newly introduced risk: findings present in each repository's LATEST scan that were absent
// from its previous baseline scan, aggregated by severity across the fleet. This answers "what
// did recent changes introduce?" — as opposed to the posture band's total open backlog. The
// callout is the action cue: amber when new critical/high findings need a first pass, green
// when the latest scans introduced nothing serious.
function NewFindingsPanel({ counts }) {
  const total = totalSeverity(counts);
  const criticalHigh = criticalHighTotal(counts);

  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex items-center gap-2.5 border-b px-4 py-3">
        <IconChip icon={TrendingUp} size="h-7 w-7" className="bg-primary/10 text-primary" />
        <h2 className="min-w-0 flex-1 text-sm font-semibold">New finding delta</h2>
      </div>
      <div className="space-y-4 p-4">
        <div className="flex items-baseline gap-2">
          <span
            className={cn(
              'text-4xl font-semibold tabular-nums',
              total === 0
                ? 'text-emerald-600 dark:text-emerald-300'
                : criticalHigh
                  ? 'text-orange-600 dark:text-orange-300'
                  : 'text-foreground'
            )}
          >
            {total}
          </span>
          <span className="text-sm text-muted-foreground">
            {total === 1 ? 'finding' : 'findings'} not present in the previous baseline
          </span>
        </div>

        {total > 0 ? (
          <>
            <div className="flex h-2.5 gap-px overflow-hidden rounded-full bg-muted">
              {SECURITY_SEVERITIES.map((severity) => {
                const value = countSecuritySeverity(counts, severity);
                if (!value) return null;
                return (
                  <div
                    key={severity}
                    title={`${severity}: ${value}`}
                    className={SEVERITY_BAR_CLASSES[severity]}
                    style={{ width: `${Math.max(2, (value / total) * 100)}%` }}
                  />
                );
              })}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {SECURITY_SEVERITIES.map((severity) => {
                const value = countSecuritySeverity(counts, severity);
                return (
                  <span
                    key={severity}
                    className={cn(
                      'inline-flex items-center gap-1.5 text-xs',
                      !value && 'opacity-50'
                    )}
                  >
                    <span className={cn('h-2 w-2 rounded-full', SEVERITY_BAR_CLASSES[severity])} />
                    <span className="capitalize text-muted-foreground">{severity}</span>
                    <span className="font-semibold tabular-nums">{value}</span>
                  </span>
                );
              })}
            </div>
          </>
        ) : null}

        <div
          className={cn(
            'flex items-start gap-2 rounded-md border px-3 py-2 text-xs leading-5',
            criticalHigh
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          )}
        >
          {criticalHigh ? (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          {criticalHigh
            ? `${criticalHigh} new critical/high ${criticalHigh === 1 ? 'finding needs' : 'findings need'} first-pass review.`
            : 'The latest scans introduced no new critical/high findings.'}
        </div>

        <p className="text-[11px] leading-4 text-muted-foreground">
          A finding is “new” when it appears in a repository’s latest scan but was not in that
          repository’s previous baseline — it tracks recently introduced risk, not the total
          backlog.
        </p>
      </div>
    </section>
  );
}

// The single repository list: ranked worst-first, so "top risk drivers" and "repository
// posture" are one board instead of two near-duplicate sections. Each row opens the repo's
// latest scan.
function RepositoryRiskBoard({ repositories, onOpen }) {
  const ranked = [...(repositories || [])].sort((a, b) => {
    const scoreDelta = scoreSortValue(a.severity_counts) - scoreSortValue(b.severity_counts);
    if (scoreDelta !== 0) return scoreDelta;
    const criticalDelta =
      countSecuritySeverity(b.severity_counts, 'critical') -
      countSecuritySeverity(a.severity_counts, 'critical');
    if (criticalDelta !== 0) return criticalDelta;
    return criticalHighTotal(b.severity_counts) - criticalHighTotal(a.severity_counts);
  });

  return (
    <section className="self-start overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex items-center gap-2.5 border-b px-4 py-3">
        <IconChip icon={ShieldAlert} size="h-7 w-7" className="bg-primary/10 text-primary" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Repository risk</h2>
          <p className="text-xs text-muted-foreground">
            Ranked worst-first · click a repository to open its latest scan
          </p>
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">
          {ranked.length} {ranked.length === 1 ? 'repository' : 'repositories'}
        </span>
      </div>
      <div className="divide-y">
        {ranked.length ? (
          ranked.map((repo, index) => {
            const score = getSecurityScore(repo.severity_counts);
            const openTotal = totalSeverity(repo.severity_counts);
            const newTotal = totalSeverity(repo.new_counts);
            return (
              <button
                key={repo.last_scan_id}
                type="button"
                onClick={() => onOpen(repo.last_scan_id)}
                className="group flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-muted/40"
              >
                <span className="w-7 shrink-0 text-center font-mono text-xs text-muted-foreground/70">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 truncate text-sm font-semibold">
                      {repo.repo_full_name}
                    </span>
                    {newTotal > 0 ? (
                      <span className="shrink-0 rounded-full border border-orange-500/40 bg-orange-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-orange-600 dark:text-orange-300">
                        {newTotal} new
                      </span>
                    ) : null}
                    <StatusPill value={repo.last_scan_status} className="ml-auto shrink-0" />
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {openTotal} open · last scanned {formatShortDateTime(repo.last_scanned_at)}
                  </span>
                  <span className="mt-2 block">
                    <SeverityCountStrip counts={repo.severity_counts} includeZero={false} />
                  </span>
                </span>
                <span className="hidden w-28 shrink-0 sm:block">
                  <span className="flex items-baseline justify-between">
                    <span className={cn('text-xl font-semibold tabular-nums', score.valueClass)}>
                      {score.score}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{score.label}</span>
                  </span>
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted">
                    <span
                      className={cn('block h-full rounded-full', score.barClass)}
                      style={{ width: `${score.score}%` }}
                    />
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60 transition group-hover:translate-x-0.5 group-hover:text-foreground" />
              </button>
            );
          })
        ) : (
          <EmptyState icon={ShieldCheck} title="No repositories scanned yet" className="py-10">
            Pick a repository above and run your first scan — its risk posture will rank here.
          </EmptyState>
        )}
      </div>
    </section>
  );
}

function repoLabel(repo) {
  return repo.repo_full_name || repo.full_name || repo.name;
}

function RepoSelector({ value, onChange }) {
  const { data, isLoading } = useQuery({
    queryKey: ['pulse', 'git-connections', 'security-picker'],
    queryFn: () => pulseApi.gitConnections(),
    staleTime: 60 * 1000,
  });
  const repos = Array.isArray(data) ? data : data?.connections || [];
  const selected = repos.find((repo) => repo.id === value);
  return (
    <Select value={value} onValueChange={onChange} disabled={isLoading || repos.length === 0}>
      <SelectTrigger className="h-9 w-[320px] gap-2" showChevron>
        <span className="flex min-w-0 items-center gap-2">
          <GitBranch className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <SelectValue
            placeholder={
              isLoading
                ? 'Loading repositories…'
                : repos.length
                  ? 'Select repository'
                  : 'No repositories linked'
            }
          >
            {selected ? repoLabel(selected) : ''}
          </SelectValue>
        </span>
      </SelectTrigger>
      <SelectContent>
        {repos.map((repo) => (
          <SelectItem key={repo.id} value={repo.id}>
            {repoLabel(repo)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function useLiveNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

// Running scans surface at the very top with a ticking elapsed clock and a one-click jump into
// the live timeline. The section is a collapsible accordion; the body scrolls past ~4 rows so a
// busy fleet never pushes the posture content off screen. The 1s clock ticker only runs while
// the section is expanded — collapsed, it costs nothing.
function LiveOperationsStrip({ scans, onOpen }) {
  const [open, setOpen] = useState(true);
  const now = useLiveNow(open && scans.length > 0);
  if (!scans.length) return null;
  return (
    <section className="overflow-hidden rounded-xl border border-sky-400/30 bg-gradient-to-r from-sky-500/10 via-sky-500/5 to-transparent">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left transition hover:bg-sky-500/5"
      >
        <span className="relative grid h-6 w-6 place-items-center rounded-lg border border-sky-400/40 bg-sky-500/10 text-sky-600 dark:text-sky-300">
          <Radar className="h-3.5 w-3.5" />
        </span>
        <h2 className="text-sm font-semibold">Scans in progress</h2>
        <LiveDot size="h-1.5 w-1.5" />
        <span className="ml-auto text-xs text-muted-foreground">
          {scans.length} {scans.length === 1 ? 'scan' : 'scans'} running
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-180'
          )}
        />
      </button>
      {open ? (
        <div className="max-h-60 divide-y divide-sky-400/10 overflow-y-auto overflow-x-hidden border-t border-sky-400/20 [scrollbar-gutter:stable]">
          {scans.map((scan) => {
            const elapsed = scanElapsedMs(scan, now);
            return (
              <div key={scan.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {scan.repo_full_name}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {scan.scan_mode || 'auto'} scan · {scan.ref || 'default ref'}
                  </span>
                </span>
                <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                  {elapsed != null ? formatElapsedClock(elapsed) : '0:00'}
                </span>
                <StatusPill value={scan.status} />
                <button
                  type="button"
                  onClick={() => onOpen(scan.id)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/50 bg-background/70 px-2.5 py-1 text-xs font-semibold text-sky-600 transition hover:bg-sky-500/10 dark:text-sky-300"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Watch live
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-44 rounded-xl" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Skeleton className="h-72 rounded-xl" />
        <div className="space-y-4">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export default function SecurityOverview() {
  const navigate = useNavigate();
  const [selectedRepo, setSelectedRepo] = useState('');
  const overviewQuery = useSecurityOverview();
  const scansQuery = useSecurityScans(
    { limit: 12 },
    {
      // Poll fast while any scan is running so the live strip and posture stay current.
      refetchInterval: (query) => {
        const rows = Array.isArray(query.state.data) ? query.state.data : [];
        return rows.some((scan) => ACTIVE_SCAN_STATUSES.has(statusKey(scan.status)))
          ? 5 * 1000
          : 30 * 1000;
      },
    }
  );
  const startScan = useStartSecurityScan();
  const overview = overviewQuery.data || EMPTY_SECURITY_OVERVIEW;
  const scans = Array.isArray(scansQuery.data) ? scansQuery.data : [];

  const activeScans = scans.filter((scan) => ACTIVE_SCAN_STATUSES.has(statusKey(scan.status)));

  const runScan = async () => {
    if (!selectedRepo) {
      toast.error('Select a repository first');
      return;
    }
    try {
      const session = await startScan.mutateAsync({
        git_connection_id: selectedRepo,
        mode: 'auto',
      });
      const scanId = session?.metadata?.security_scan_id;
      toast.success('Security scan started');
      if (scanId) {
        navigate(`/security/scans/${scanId}`);
      }
    } catch (error) {
      toast.error(error.message || 'Failed to start security scan');
    }
  };

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Security</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Repository vulnerability posture, new risk deltas, and fix follow-through.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RepoSelector value={selectedRepo} onChange={setSelectedRepo} />
          <Button onClick={runScan} disabled={startScan.isPending} className="h-9 gap-1.5">
            {startScan.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            Run scan
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9"
            onClick={() => overviewQuery.refetch()}
          >
            <RefreshCcw className="h-4 w-4" />
            <span className="sr-only">Refresh</span>
          </Button>
        </div>
      </div>

      <LiveOperationsStrip
        scans={activeScans}
        onOpen={(scanId) => navigate(`/security/scans/${scanId}`)}
      />

      {overviewQuery.isLoading ? (
        <OverviewSkeleton />
      ) : (
        <>
          <PostureBand overview={overview} scans={scans} />

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
            <RepositoryRiskBoard
              repositories={overview.repositories}
              onOpen={(scanId) => navigate(`/security/scans/${scanId}`)}
            />

            <aside className="min-w-0 space-y-4">
              <NewFindingsPanel counts={overview.new_counts} />

              <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
                <div className="flex items-center gap-2.5 border-b px-4 py-3">
                  <IconChip icon={History} size="h-7 w-7" className="bg-primary/10 text-primary" />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-sm font-semibold">Recent scans</h2>
                    <p className="text-xs text-muted-foreground">
                      latest runs across every repository
                    </p>
                  </div>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {scans.length > 10 ? `10 of ${scans.length}` : `${scans.length} listed`}
                  </span>
                </div>
                <div className="max-h-[420px] divide-y overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable]">
                  {scans.length ? (
                    scans.slice(0, 10).map((scan) => {
                      const visual = scanStatusVisual(scan.status);
                      const score = getSecurityScore(scan.severity_counts);
                      const newTotal = totalSeverity(scan.new_counts);
                      return (
                        <button
                          key={scan.id}
                          type="button"
                          onClick={() => navigate(`/security/scans/${scan.id}`)}
                          className="group flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-muted/40"
                        >
                          <IconChip
                            icon={visual.icon}
                            size="h-7 w-7"
                            className={cn('mt-0.5', visual.chip)}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                                {scan.repo_full_name}
                              </span>
                              <StatusPill value={scan.status} className="shrink-0" />
                            </span>
                            <span className="mt-1 block truncate text-xs text-muted-foreground">
                              {scan.scan_mode || 'scan'} scan · {scan.ref || 'default ref'} ·{' '}
                              <span className="font-mono">{shortCommit(scan.commit_sha)}</span>
                            </span>
                            <span className="mt-0.5 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                              <span>
                                {formatShortDateTime(
                                  scan.finished_at || scan.started_at || scan.created_at
                                )}
                              </span>
                              <span className="font-mono tabular-nums">
                                {formatDuration(scan.started_at, scan.finished_at)}
                              </span>
                            </span>
                            <span className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                              <SeverityCountStrip
                                counts={scan.severity_counts}
                                includeZero={false}
                              />
                              <span className="shrink-0 text-xs text-muted-foreground">
                                Score{' '}
                                <span
                                  className={cn('font-semibold tabular-nums', score.valueClass)}
                                >
                                  {score.score}
                                </span>
                                {newTotal > 0 ? (
                                  <>
                                    {' · '}
                                    <span className="font-semibold tabular-nums text-orange-600 dark:text-orange-300">
                                      {newTotal} new
                                    </span>
                                  </>
                                ) : null}
                              </span>
                            </span>
                          </span>
                          <ChevronRight className="mt-1.5 h-4 w-4 shrink-0 text-muted-foreground/60 transition group-hover:translate-x-0.5 group-hover:text-foreground" />
                        </button>
                      );
                    })
                  ) : (
                    <EmptyState icon={History} title="No scan history" className="py-8">
                      Finished scans land here with their score, defect counts, and duration.
                    </EmptyState>
                  )}
                </div>
              </section>
            </aside>
          </div>
        </>
      )}
    </section>
  );
}
