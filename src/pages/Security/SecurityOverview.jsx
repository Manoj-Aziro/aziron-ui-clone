import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Clock,
  Gauge,
  GitBranch,
  History,
  Loader2,
  Play,
  RefreshCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusPill } from '@/components/pulse/atoms';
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
import { useQuery } from '@tanstack/react-query';

const ACTIVE_SCAN_STATUSES = new Set(['queued', 'pending', 'running']);
const SUCCESSFUL_SCAN_STATUSES = new Set(['completed', 'partial']);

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

function formatDateTime(value) {
  const timestamp = Date.parse(value || '');
  if (Number.isNaN(timestamp)) return 'Not recorded';
  return new Date(timestamp).toLocaleString();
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

function SeverityCard({ label, value, tone }) {
  return (
    <div className="rounded-lg border bg-card px-4 py-3">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className={cn('mt-2 text-3xl font-semibold tabular-nums', tone)}>{value}</div>
    </div>
  );
}

function SecurityScoreCard({ counts }) {
  const score = getSecurityScore(counts);
  return (
    <div className="col-span-2 rounded-lg border bg-card px-4 py-3 lg:col-span-1">
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <Gauge className="h-3.5 w-3.5" />
        Security score
      </div>
      <div className={cn('mt-2 flex items-baseline gap-1 tabular-nums', score.valueClass)}>
        <span className="text-4xl font-semibold">{score.score}</span>
        <span className="text-base font-medium text-muted-foreground">/100</span>
      </div>
      <div className="mt-1 text-sm font-medium">Risk level: {score.label}</div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn('h-full rounded-full', score.barClass)}
          style={{ width: `${score.score}%` }}
        />
      </div>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{score.helper}</p>
    </div>
  );
}

function OverviewMetricCard({ icon: Icon, label, value, helper, tone = 'text-foreground' }) {
  return (
    <div className="rounded-lg border bg-card px-4 py-3">
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className={cn('mt-2 text-3xl font-semibold tabular-nums', tone)}>{value}</div>
      <p className="mt-1 truncate text-xs text-muted-foreground">{helper}</p>
    </div>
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

function NewFindingsPanel({ counts }) {
  const total = totalSeverity(counts);
  const criticalHigh = criticalHighTotal(counts);

  return (
    <section className="rounded-lg border bg-card">
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <Activity className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold">New finding delta</h2>
        <span className="ml-auto rounded-full border bg-background px-2 py-0.5 text-xs font-semibold tabular-nums">
          {total} new
        </span>
      </div>
      <div className="space-y-3 p-4">
        {SECURITY_SEVERITIES.map((severity) => {
          const value = countSecuritySeverity(counts, severity);
          const width = total > 0 ? Math.max(4, Math.round((value / total) * 100)) : 0;
          return (
            <div key={severity} className="space-y-1.5">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="font-medium capitalize">{severity}</span>
                <span className="tabular-nums text-muted-foreground">{value}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    'h-full rounded-full',
                    severity === 'critical'
                      ? 'bg-red-500'
                      : severity === 'high'
                        ? 'bg-orange-500'
                        : severity === 'medium'
                          ? 'bg-amber-500'
                          : 'bg-slate-400'
                  )}
                  style={{ width: `${width}%` }}
                />
              </div>
            </div>
          );
        })}
        <div className="rounded-md border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
          {criticalHigh
            ? `${criticalHigh} new critical/high findings need first-pass review.`
            : 'No new critical/high findings in the latest repository snapshots.'}
        </div>
      </div>
    </section>
  );
}

function TopRiskDrivers({ repositories, onOpen }) {
  const ranked = [...(repositories || [])]
    .sort((a, b) => {
      const scoreDelta = scoreSortValue(a.severity_counts) - scoreSortValue(b.severity_counts);
      if (scoreDelta !== 0) return scoreDelta;
      const criticalDelta =
        countSecuritySeverity(b.severity_counts, 'critical') -
        countSecuritySeverity(a.severity_counts, 'critical');
      if (criticalDelta !== 0) return criticalDelta;
      return criticalHighTotal(b.severity_counts) - criticalHighTotal(a.severity_counts);
    })
    .slice(0, 4);

  return (
    <section className="overflow-hidden rounded-lg border bg-card">
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <ShieldCheck className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold">Top risk drivers</h2>
        <span className="ml-auto text-xs text-muted-foreground">ranked by health score</span>
      </div>
      <div className="divide-y">
        {ranked.length ? (
          ranked.map((repo) => {
            const score = getSecurityScore(repo.severity_counts);
            const openTotal = totalSeverity(repo.severity_counts);
            const newTotal = totalSeverity(repo.new_counts);
            return (
              <button
                key={repo.last_scan_id}
                type="button"
                onClick={() => onOpen(repo.last_scan_id)}
                className="grid w-full grid-cols-1 gap-3 px-4 py-3 text-left hover:bg-muted/40 lg:grid-cols-[minmax(0,1fr)_180px_140px]"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">
                    {repo.repo_full_name}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {openTotal} open · {newTotal} new · last scan{' '}
                    {formatShortDateTime(repo.last_scanned_at)}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <span className={cn('text-2xl font-semibold tabular-nums', score.valueClass)}>
                    {score.score}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block h-1.5 overflow-hidden rounded-full bg-muted">
                      <span
                        className={cn('block h-full rounded-full', score.barClass)}
                        style={{ width: `${score.score}%` }}
                      />
                    </span>
                    <span className="mt-1 block truncate text-[11px] text-muted-foreground">
                      {score.label}
                    </span>
                  </span>
                </span>
                <span className="flex items-center justify-between gap-2 lg:justify-end">
                  <SeverityCountStrip counts={repo.severity_counts} includeZero={false} />
                  <StatusPill value={repo.last_scan_status} />
                </span>
              </button>
            );
          })
        ) : (
          <div className="px-4 py-8 text-sm text-muted-foreground">
            No scanned repositories yet.
          </div>
        )}
      </div>
    </section>
  );
}

function RepoSelector({ value, onChange }) {
  const { data, isLoading } = useQuery({
    queryKey: ['pulse', 'git-connections', 'security-picker'],
    queryFn: () => pulseApi.gitConnections(),
    staleTime: 60 * 1000,
  });
  const repos = Array.isArray(data) ? data : data?.connections || [];
  return (
    <select
      className="h-9 min-w-[240px] rounded-md border bg-background px-3 text-sm"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={isLoading || repos.length === 0}
    >
      <option value="">
        {isLoading
          ? 'Loading repositories...'
          : repos.length
            ? 'Select repository'
            : 'No repositories linked'}
      </option>
      {repos.map((repo) => (
        <option key={repo.id} value={repo.id}>
          {repo.repo_full_name || repo.full_name || repo.name}
        </option>
      ))}
    </select>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-28 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-lg" />
    </div>
  );
}

export default function SecurityOverview() {
  const navigate = useNavigate();
  const [selectedRepo, setSelectedRepo] = useState('');
  const overviewQuery = useSecurityOverview();
  const scansQuery = useSecurityScans({ limit: 12 });
  const startScan = useStartSecurityScan();
  const overview = overviewQuery.data || EMPTY_SECURITY_OVERVIEW;
  const scans = Array.isArray(scansQuery.data) ? scansQuery.data : [];

  const totals = useMemo(
    () => ({
      critical: countSecuritySeverity(overview.severity_counts, 'critical'),
      high: countSecuritySeverity(overview.severity_counts, 'high'),
      medium: countSecuritySeverity(overview.severity_counts, 'medium'),
      low: countSecuritySeverity(overview.severity_counts, 'low'),
      info: countSecuritySeverity(overview.severity_counts, 'info'),
    }),
    [overview]
  );
  const newFindingTotal = totalSeverity(overview.new_counts);
  const newCriticalHighTotal = criticalHighTotal(overview.new_counts);
  const activeScans = scans.filter((scan) => ACTIVE_SCAN_STATUSES.has(statusKey(scan.status)));
  const reviewedScanCount = scans.filter((scan) =>
    SUCCESSFUL_SCAN_STATUSES.has(statusKey(scan.status))
  ).length;
  const latestScan = scans[0];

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
          <Button onClick={runScan} disabled={startScan.isPending} className="gap-1.5">
            {startScan.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            Run scan
          </Button>
          <Button variant="outline" size="icon" onClick={() => overviewQuery.refetch()}>
            <RefreshCcw className="h-4 w-4" />
            <span className="sr-only">Refresh</span>
          </Button>
        </div>
      </div>

      {overviewQuery.isLoading ? (
        <OverviewSkeleton />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <SecurityScoreCard counts={overview.severity_counts} />
            <SeverityCard label="Critical" value={totals.critical} tone="text-red-600" />
            <SeverityCard label="High" value={totals.high} tone="text-orange-600" />
            <SeverityCard label="Medium" value={totals.medium} tone="text-amber-600" />
            <SeverityCard label="Low" value={totals.low} tone="text-slate-600" />
            <SeverityCard label="Info" value={totals.info} tone="text-slate-500" />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <OverviewMetricCard
              icon={ShieldAlert}
              label="Open defects"
              value={overview.open_findings || 0}
              helper={`${criticalHighTotal(overview.severity_counts)} critical/high open`}
              tone="text-red-600 dark:text-red-300"
            />
            <OverviewMetricCard
              icon={Activity}
              label="New defects"
              value={newFindingTotal}
              helper={`${newCriticalHighTotal} critical/high since baseline`}
              tone={
                newCriticalHighTotal ? 'text-orange-600 dark:text-orange-300' : 'text-emerald-600'
              }
            />
            <OverviewMetricCard
              icon={GitBranch}
              label="Repositories"
              value={(overview.repositories || []).length}
              helper={`${overview.scans || 0} scans recorded`}
            />
            <OverviewMetricCard
              icon={Clock}
              label="Active scans"
              value={activeScans.length}
              helper={
                latestScan
                  ? `${reviewedScanCount} recent scans have results`
                  : 'No scan activity recorded yet'
              }
              tone={activeScans.length ? 'text-sky-600 dark:text-sky-300' : 'text-foreground'}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
            <TopRiskDrivers
              repositories={overview.repositories}
              onOpen={(scanId) => navigate(`/security/scans/${scanId}`)}
            />
            <NewFindingsPanel counts={overview.new_counts} />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
            <section className="overflow-hidden rounded-lg border bg-card">
              <div className="flex items-center gap-2 border-b px-4 py-3">
                <ShieldAlert className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">Repository posture</h2>
                <span className="ml-auto text-xs text-muted-foreground">
                  {overview.open_findings || 0} open findings
                </span>
              </div>
              <div className="divide-y">
                {(overview.repositories || []).length ? (
                  overview.repositories.map((repo) => (
                    <button
                      key={repo.last_scan_id}
                      type="button"
                      onClick={() => navigate(`/security/scans/${repo.last_scan_id}`)}
                      className="grid w-full min-w-0 grid-cols-1 gap-3 px-4 py-3 text-left hover:bg-muted/40 lg:grid-cols-[minmax(0,1fr)_180px_150px]"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">
                          {repo.repo_full_name}
                        </span>
                        <span className="mt-1 block text-xs text-muted-foreground">
                          Last scanned {formatDateTime(repo.last_scanned_at)}
                        </span>
                      </span>
                      <span className="space-y-2">
                        <span className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span className="rounded-full border bg-background px-2 py-0.5 font-semibold tabular-nums text-foreground">
                            Score {getSecurityScore(repo.severity_counts).score}/100
                          </span>
                          <span className="tabular-nums">
                            {totalSeverity(repo.severity_counts)} open
                          </span>
                        </span>
                        <SeverityCountStrip counts={repo.severity_counts} includeZero={false} />
                      </span>
                      <span className="flex items-center justify-between gap-2 lg:justify-end">
                        <span className="text-xs text-muted-foreground">
                          <span className="font-medium tabular-nums text-foreground">
                            {totalSeverity(repo.new_counts)}
                          </span>{' '}
                          new
                        </span>
                        <StatusPill value={repo.last_scan_status} />
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="px-4 py-10 text-center text-sm text-muted-foreground">
                    No security scans yet.
                  </div>
                )}
              </div>
            </section>

            <section className="overflow-hidden rounded-lg border bg-card">
              <div className="flex items-center gap-2 border-b px-4 py-3">
                <History className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">Recent scans</h2>
                <span className="ml-auto text-xs text-muted-foreground">{scans.length} listed</span>
              </div>
              <div className="divide-y">
                {scans.length ? (
                  scans.map((scan) => (
                    <button
                      key={scan.id}
                      type="button"
                      onClick={() => navigate(`/security/scans/${scan.id}`)}
                      className="w-full px-4 py-3 text-left hover:bg-muted/40"
                    >
                      <span className="flex items-start gap-3">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {scan.repo_full_name}
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span>{scan.scan_mode || 'scan'} scan</span>
                            <span>{scan.ref || 'default ref'}</span>
                            <span>{shortCommit(scan.commit_sha)}</span>
                            <span>
                              {formatShortDateTime(
                                scan.finished_at || scan.started_at || scan.created_at
                              )}
                            </span>
                          </span>
                        </span>
                        <StatusPill value={scan.status} />
                      </span>
                      <span className="mt-3 grid grid-cols-3 gap-2 text-xs">
                        <span className="rounded-md border bg-background px-2 py-1">
                          <span className="block text-muted-foreground">Score</span>
                          <span className="font-semibold tabular-nums">
                            {getSecurityScore(scan.severity_counts).score}/100
                          </span>
                        </span>
                        <span className="rounded-md border bg-background px-2 py-1">
                          <span className="block text-muted-foreground">Defects</span>
                          <span className="font-semibold tabular-nums">
                            {totalSeverity(scan.severity_counts)}
                          </span>
                        </span>
                        <span className="rounded-md border bg-background px-2 py-1">
                          <span className="block text-muted-foreground">Duration</span>
                          <span className="font-semibold tabular-nums">
                            {formatDuration(scan.started_at, scan.finished_at)}
                          </span>
                        </span>
                      </span>
                      <span className="mt-2 flex items-center justify-between gap-2">
                        <SeverityCountStrip counts={scan.severity_counts} includeZero={false} />
                        <span className="text-xs text-muted-foreground">
                          <span className="font-medium tabular-nums text-foreground">
                            {totalSeverity(scan.new_counts)}
                          </span>{' '}
                          new
                        </span>
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="px-4 py-8 text-sm text-muted-foreground">No scan history.</div>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </section>
  );
}
