import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Gauge,
  History,
  Loader2,
  Play,
  RefreshCcw,
  ShieldAlert,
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

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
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
                      className="flex w-full min-w-0 items-center gap-3 px-4 py-3 text-left hover:bg-muted/40"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground">
                        <ShieldAlert className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {repo.repo_full_name}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(repo.last_scanned_at).toLocaleString()}
                        </span>
                      </span>
                      <span className="hidden items-center gap-2 text-xs tabular-nums text-muted-foreground md:flex">
                        <span className="rounded-full border bg-background px-2 py-0.5 font-semibold">
                          Score {getSecurityScore(repo.severity_counts).score}
                        </span>
                        {SECURITY_SEVERITIES.map((sev) => (
                          <span key={sev}>{countSecuritySeverity(repo.severity_counts, sev)}</span>
                        ))}
                      </span>
                      <StatusPill value={repo.last_scan_status} />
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
              </div>
              <div className="divide-y">
                {scans.length ? (
                  scans.map((scan) => (
                    <button
                      key={scan.id}
                      type="button"
                      onClick={() => navigate(`/security/scans/${scan.id}`)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40"
                    >
                      <AlertTriangle className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {scan.repo_full_name}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {scan.scan_mode} · {scan.ref} · Score{' '}
                          {getSecurityScore(scan.severity_counts).score}
                        </span>
                      </span>
                      <StatusPill value={scan.status} />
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
