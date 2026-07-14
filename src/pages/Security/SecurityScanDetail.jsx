import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bug,
  Download,
  Gauge,
  GitBranch,
  GitCommitHorizontal,
  Loader2,
  Play,
  Radar,
  RefreshCcw,
  ShieldAlert,
  Wrench,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Chip, LiveDot, Segmented, StatusPill } from '@/components/pulse/atoms';
import { pulseApi, securityScanEventsUrl } from '@/services/pulseApiService';
import { useSSE } from '@/hooks/useSSE';
import { cn } from '@/lib/utils';
import { mergeTimelineEvents } from '@/lib/pulseTimeline';
import SecurityFixDrawer from '@/pages/Security/components/SecurityFixDrawer';
import SecurityScanTimeline from '@/pages/Security/components/SecurityScanTimeline';
import {
  useCancelSecurityScan,
  useFixSecurityFindings,
  useSecurityFindings,
  useSecurityScan,
  useUpdateSecurityFinding,
} from '@/pages/Security/hooks/useSecurity';
import {
  classifySecurityFinding,
  countSecuritySeverity,
  formatSecurityLocation,
  getBugTypeRollups,
  getSecurityScore,
  SECURITY_SEVERITIES,
} from '@/pages/Security/securityMetrics';
import {
  ACTIVE_SCAN_STATUSES,
  eventsFromSseFrame,
  formatElapsedClock,
  scanElapsedMs,
  securityHeroState,
} from '@/pages/Security/securityTimeline';

const SEVERITY_TONE = {
  critical:
    'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300',
  high: 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-300',
  medium:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
  low: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-300',
  info: 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-300',
};

const FILTERS = [
  { value: 'new', label: 'New' },
  { value: 'all', label: 'All' },
  { value: 'dismissed', label: 'Dismissed' },
  { value: 'fixed', label: 'Fixed' },
];

function useLiveNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

function scanDownloadName(scan, suffix) {
  const repo = String(scan?.repo_full_name || 'security-scan').replace(/[^\w.-]+/g, '-');
  return `${repo}-${scan?.id || 'scan'}.${suffix}`;
}

function downloadJSON(payload, filename, type = 'application/json') {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function shortCommit(value) {
  const commit = String(value || '').trim();
  return commit ? commit.slice(0, 12) : '';
}

function SecuritySeverity({ value }) {
  const severity = String(value || 'info').toLowerCase();
  return (
    <span
      className={cn(
        'rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        SEVERITY_TONE[severity] || SEVERITY_TONE.info
      )}
    >
      {severity}
    </span>
  );
}

function SecurityScoreCard({ counts }) {
  const score = getSecurityScore(counts);
  return (
    <div className="rounded-lg border bg-card px-4 py-3">
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <Gauge className="h-3.5 w-3.5" />
        Security score
      </div>
      <div className={cn('mt-2 text-4xl font-semibold tabular-nums', score.valueClass)}>
        {score.score}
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

function BugTypePill({ type }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        type.tone
      )}
    >
      {type.shortLabel}
    </span>
  );
}

function BugTypeBreakdown({ rollups, value, onChange }) {
  const total = rollups.reduce((sum, type) => sum + type.count, 0);
  return (
    <section className="rounded-lg border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
        <Bug className="h-4 w-4 text-primary" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Bug-wise breakdown</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Defects are grouped by what needs to be fixed, not by scanner.
          </p>
        </div>
        <Button
          type="button"
          variant={value === 'all' ? 'default' : 'outline'}
          size="sm"
          onClick={() => onChange('all')}
        >
          All {total}
        </Button>
      </div>
      <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-5">
        {rollups.map((type) => (
          <button
            key={type.key}
            type="button"
            onClick={() => onChange(type.key)}
            className={cn(
              'rounded-lg border bg-background p-3 text-left transition hover:bg-muted/40',
              value === type.key && 'border-primary ring-2 ring-primary/20'
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-semibold">{type.label}</div>
                <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                  {type.description}
                </p>
              </div>
              <span className="text-2xl font-semibold tabular-nums">{type.count}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] text-muted-foreground">
              {SECURITY_SEVERITIES.slice(0, 4).map((severity) => (
                <span key={severity} className="rounded border bg-muted/30 px-1.5 py-0.5">
                  {severity[0].toUpperCase()}
                  {type.severityCounts[severity]}
                </span>
              ))}
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

function FindingDrawer({ finding, onClose, onTriage, onFix, busy }) {
  if (!finding) return null;
  const bugType = classifySecurityFinding(finding);
  const isSecret = bugType.key === 'secret_exposure';
  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-xl flex-col border-l bg-background shadow-xl">
      <div className="flex items-start gap-3 border-b px-5 py-4">
        <ShieldAlert className="mt-0.5 h-5 w-5 text-primary" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <SecuritySeverity value={finding.severity} />
            <BugTypePill type={bugType} />
          </div>
          <h2 className="mt-2 text-lg font-semibold leading-6">{finding.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatSecurityLocation(finding, 'No file')}
          </p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <XCircle className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </Button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {finding.description ? (
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Description
            </h3>
            <p className="mt-2 text-sm leading-6">{finding.description}</p>
          </section>
        ) : null}
        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Evidence
          </h3>
          {isSecret ? (
            <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
              Secret value redacted before persistence.
            </div>
          ) : finding.snippet ? (
            <pre className="mt-2 max-h-72 overflow-auto rounded-lg border bg-muted/40 p-3 text-xs">
              {finding.snippet}
            </pre>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">No snippet available.</p>
          )}
        </section>
        <section className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg border bg-card p-3">
            <div className="text-xs text-muted-foreground">CWE</div>
            <div className="mt-1 font-medium">{finding.cwe || 'Unmapped'}</div>
          </div>
          <div className="rounded-lg border bg-card p-3">
            <div className="text-xs text-muted-foreground">CVE</div>
            <div className="mt-1 font-medium">{finding.cve || 'n/a'}</div>
          </div>
        </section>
        {finding.llm_rationale || finding.fix_suggestion ? (
          <section className="rounded-lg border bg-card p-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              AI triage
            </h3>
            <p className="mt-2 text-sm leading-6">{finding.llm_rationale || 'No rationale yet.'}</p>
            {finding.fix_suggestion ? (
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {finding.fix_suggestion}
              </p>
            ) : null}
          </section>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2 border-t px-5 py-4">
        <Button onClick={() => onFix(finding)} disabled={busy} className="gap-1.5">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wrench className="h-4 w-4" />}
          Fix
        </Button>
        <Button
          variant="outline"
          onClick={() => onTriage(finding, 'accepted_risk')}
          disabled={busy}
        >
          Accept risk
        </Button>
        <Button variant="outline" onClick={() => onTriage(finding, 'dismissed')} disabled={busy}>
          Dismiss
        </Button>
        <Button variant="ghost" onClick={() => onTriage(finding, 'open')} disabled={busy}>
          Reopen
        </Button>
      </div>
    </aside>
  );
}

// Full-width live band under the header while a scan runs: animated radar tile, the current
// phase headline (from the event feed), the latest event line, and a ticking elapsed clock.
function LiveHeroBand({ hero, elapsedMs }) {
  return (
    <section className="relative overflow-hidden rounded-xl border border-sky-400/30 bg-gradient-to-r from-sky-500/10 via-sky-500/5 to-transparent px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-sky-400/40 bg-sky-500/10 text-sky-600 dark:text-sky-300">
          <span className="absolute inset-0 animate-ping rounded-xl bg-sky-400/20" />
          <Radar className="relative h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
              {hero.title}
            </span>
            <LiveDot size="h-1.5 w-1.5" />
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {hero.subline || 'Streaming scan events…'}
          </p>
        </div>
        <span className="shrink-0 font-mono text-2xl font-semibold tabular-nums text-foreground">
          {elapsedMs != null ? formatElapsedClock(elapsedMs) : '0:00'}
        </span>
      </div>
    </section>
  );
}

// Right rail while a scan runs: score plus severity counters that tick up as scanners report.
function LiveFindingsRail({ counts }) {
  const total = SECURITY_SEVERITIES.reduce(
    (sum, severity) => sum + countSecuritySeverity(counts, severity),
    0
  );
  return (
    <div className="rounded-lg border bg-card">
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <ShieldAlert className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold">Findings so far</h2>
        <span className="ml-auto rounded-full border bg-background px-2 py-0.5 text-xs font-semibold tabular-nums">
          {total}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 p-4">
        {SECURITY_SEVERITIES.map((severity) => (
          <div
            key={severity}
            className={cn(
              'rounded-md border px-2.5 py-2',
              SEVERITY_TONE[severity] || SEVERITY_TONE.info
            )}
          >
            <div className="text-[10px] font-bold uppercase tracking-wide">{severity}</div>
            <div className="mt-0.5 text-xl font-semibold tabular-nums">
              {countSecuritySeverity(counts, severity)}
            </div>
          </div>
        ))}
      </div>
      <p className="border-t px-4 py-2.5 text-xs leading-5 text-muted-foreground">
        Counters update live as scanner output is normalized into defects.
      </p>
    </div>
  );
}

export default function SecurityScanDetail() {
  const { scanId } = useParams();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('new');
  const [bugTypeFilter, setBugTypeFilter] = useState('all');
  const [selectedFinding, setSelectedFinding] = useState(null);
  const [fixRun, setFixRun] = useState(null);
  const [eventsUrl, setEventsUrl] = useState('');
  const [liveEvents, setLiveEvents] = useState([]);

  const scanQuery = useSecurityScan(scanId, {
    // Tighten polling while the scan runs so status flips (running → completed) land fast.
    refetchInterval: (query) =>
      ACTIVE_SCAN_STATUSES.has(String(query.state.data?.status || '').toLowerCase())
        ? 5 * 1000
        : 30 * 1000,
  });
  const scan = scanQuery.data;
  const activeScan = ACTIVE_SCAN_STATUSES.has(String(scan?.status || '').toLowerCase());
  const now = useLiveNow(activeScan);

  const params = useMemo(() => {
    if (filter === 'new') return { baseline_status: 'new', limit: 250 };
    if (filter === 'dismissed') return { triage_state: 'dismissed', limit: 250 };
    if (filter === 'fixed') return { baseline_status: 'fixed', limit: 250 };
    return { limit: 250 };
  }, [filter]);
  const cancelScan = useCancelSecurityScan();
  const updateFinding = useUpdateSecurityFinding();
  const fixFindings = useFixSecurityFindings();
  const findingsQuery = useSecurityFindings(scan ? scanId : '', params, {
    staleTime: activeScan ? 2 * 1000 : 15 * 1000,
    refetchInterval: activeScan ? 5 * 1000 : 30 * 1000,
  });
  const findings = useMemo(
    () => (Array.isArray(findingsQuery.data) ? findingsQuery.data : []),
    [findingsQuery.data]
  );
  const bugTypeRollups = useMemo(() => getBugTypeRollups(findings), [findings]);
  const visibleFindings = useMemo(
    () =>
      bugTypeFilter === 'all'
        ? findings
        : findings.filter((finding) => classifySecurityFinding(finding).key === bugTypeFilter),
    [bugTypeFilter, findings]
  );
  // Reset accumulated live events when the scan's session changes — adjusted during render
  // (React's recommended pattern) instead of in an effect.
  const [prevSessionId, setPrevSessionId] = useState(scan?.session_id);
  if (scan?.session_id !== prevSessionId) {
    setPrevSessionId(scan?.session_id);
    setLiveEvents([]);
    setEventsUrl('');
  }

  useEffect(() => {
    let mounted = true;
    if (!scan?.session_id) {
      return undefined;
    }
    securityScanEventsUrl(scan.session_id).then((url) => {
      if (mounted) setEventsUrl(url);
    });
    return () => {
      mounted = false;
    };
  }, [scan?.session_id]);

  const sse = useSSE(eventsUrl, { transport: 'fetch' });

  // Persisted event history. The SSE stream is the live channel; this REST fetch is the
  // catch-up/fallback, so it only polls fast (5s) while the scan is active AND the stream is
  // down — with a healthy stream it just heartbeats at 30s as a safety net.
  const { data: sessionEventsData, isLoading: sessionEventsLoading } = useQuery({
    queryKey: ['pulse', 'security', 'scan-events', scan?.session_id],
    queryFn: () => pulseApi.sessionEvents(scan.session_id),
    enabled: Boolean(scan?.session_id),
    staleTime: 15 * 1000,
    refetchInterval: !activeScan ? false : sse.isConnected ? 30 * 1000 : 5 * 1000,
  });

  // Accumulate every SSE frame (a frame may batch several events) and union it with the
  // persisted history by event id — the timeline keeps the full run, not the latest window.
  // Processed during render via the previous-value pattern so the merge lands in the same pass.
  const [prevFrame, setPrevFrame] = useState(null);
  if (sse.data !== prevFrame) {
    setPrevFrame(sse.data);
    const incoming = eventsFromSseFrame(sse.data);
    if (incoming.length) {
      setLiveEvents((prev) => mergeTimelineEvents(prev, incoming));
    }
  }

  const progressEvents = useMemo(
    () => mergeTimelineEvents(sessionEventsData?.events || [], liveEvents),
    [sessionEventsData?.events, liveEvents]
  );
  const liveState = !scan?.session_id
    ? 'Session activity unavailable'
    : !activeScan
      ? 'Persisted session activity'
      : eventsUrl
        ? sse.isConnected
          ? 'Live stream connected'
          : sse.error
            ? 'Live stream reconnecting; showing persisted history'
            : 'Opening live stream'
        : 'Preparing live stream';

  const hero = useMemo(() => securityHeroState(progressEvents, scan || {}), [progressEvents, scan]);
  const elapsedMs = scan ? scanElapsedMs(scan, now) : null;

  const triage = async (finding, state) => {
    try {
      const next = await updateFinding.mutateAsync({
        id: finding.id,
        state,
        reason: state === 'open' ? '' : 'Updated from Security scan detail',
      });
      toast.success(`Finding ${state.replace('_', ' ')}`);
      setSelectedFinding(next);
    } catch (error) {
      toast.error(error.message || 'Failed to update finding');
    }
  };

  const fix = async (finding) => {
    try {
      const session = await fixFindings.mutateAsync({
        finding_ids: [finding.id],
        provision_pod: true,
      });
      toast.success('Fix session started');
      if (session?.id) {
        // Stay on the scan page: the drawer streams the fix run's timeline in place.
        setSelectedFinding(null);
        setFixRun({ sessionId: session.id, findings: [finding] });
      }
    } catch (error) {
      toast.error(error.message || 'Failed to start fix');
    }
  };

  const downloadSarif = () => {
    if (!scan?.sarif) return;
    downloadJSON(scan.sarif, scanDownloadName(scan, 'sarif.json'), 'application/sarif+json');
  };

  const downloadDefectDojo = async () => {
    try {
      const payload = await pulseApi.securityDefectDojoExport(scan.id);
      downloadJSON(payload, scanDownloadName(scan, 'defectdojo.json'));
    } catch (error) {
      toast.error(error.message || 'Failed to export DefectDojo report');
    }
  };

  if (scanQuery.isLoading) {
    return (
      <section className="space-y-4 px-4 py-6 lg:px-8">
        <Skeleton className="h-24 rounded-lg" />
        <Skeleton className="h-96 rounded-lg" />
      </section>
    );
  }

  if (!scan) {
    return (
      <section className="px-4 py-10 lg:px-8">
        <Button variant="ghost" onClick={() => navigate('/security')} className="gap-1.5">
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <div className="mt-6 rounded-lg border px-4 py-8 text-sm text-muted-foreground">
          Security scan not found.
        </div>
      </section>
    );
  }

  const counts = scan.severity_counts || {};
  const busy = updateFinding.isPending || fixFindings.isPending;

  const timelineSection = (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      {sessionEventsLoading && !progressEvents.length ? (
        <div className="space-y-2 p-4">
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} className="h-10 rounded-md" />
          ))}
        </div>
      ) : (
        <SecurityScanTimeline
          events={progressEvents}
          scan={scan}
          active={activeScan}
          liveState={liveState}
        />
      )}
    </section>
  );

  return (
    <section className="space-y-5 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/security')}
            className="gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" />
            Security
          </Button>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <h1 className="truncate text-2xl font-semibold text-foreground">
              {scan.repo_full_name}
            </h1>
            <StatusPill value={scan.status} />
            {activeScan ? <LiveDot size="h-2 w-2" /> : null}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Chip icon={Radar}>{scan.scan_mode || 'auto'} scan</Chip>
            <Chip icon={GitBranch}>{scan.ref || 'default ref'}</Chip>
            {shortCommit(scan.commit_sha) ? (
              <Chip icon={GitCommitHorizontal}>
                <span className="font-mono">{shortCommit(scan.commit_sha)}</span>
              </Chip>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => scanQuery.refetch()} className="gap-1.5">
            <RefreshCcw className="h-4 w-4" />
            Refresh
          </Button>
          <Button variant="outline" onClick={downloadSarif} className="gap-1.5">
            <Download className="h-4 w-4" />
            SARIF
          </Button>
          <Button variant="outline" onClick={downloadDefectDojo} className="gap-1.5">
            <Download className="h-4 w-4" />
            DefectDojo
          </Button>
          {activeScan ? (
            <Button
              variant="destructive"
              onClick={() => cancelScan.mutate(scan.id)}
              disabled={cancelScan.isPending}
            >
              Cancel
            </Button>
          ) : null}
        </div>
      </div>

      {activeScan ? (
        <>
          <LiveHeroBand hero={hero} elapsedMs={elapsedMs} />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
            {timelineSection}
            <aside className="space-y-4">
              <SecurityScoreCard counts={counts} />
              <LiveFindingsRail counts={counts} />
            </aside>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <div className="col-span-2 lg:col-span-1">
            <SecurityScoreCard counts={counts} />
          </div>
          {SECURITY_SEVERITIES.map((severity) => (
            <div key={severity} className="rounded-lg border bg-card px-4 py-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {severity}
              </div>
              <div className="mt-2 text-2xl font-semibold tabular-nums">
                {countSecuritySeverity(counts, severity)}
              </div>
            </div>
          ))}
        </div>
      )}

      <BugTypeBreakdown
        rollups={bugTypeRollups}
        value={bugTypeFilter}
        onChange={setBugTypeFilter}
      />

      <section className="rounded-lg border bg-card">
        <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold">Defects</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Findings appear here as soon as scanner output is normalized.
            </p>
          </div>
          <span className="text-xs text-muted-foreground">
            {visibleFindings.length} of {findings.length} shown
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <Segmented options={FILTERS} value={filter} onChange={setFilter} />
          {findingsQuery.isFetching ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Refreshing defects
            </span>
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="border-y bg-muted/30 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-2">Severity</th>
                <th className="px-4 py-2">Bug type</th>
                <th className="px-4 py-2">Defect</th>
                <th className="px-4 py-2">State</th>
                <th className="px-4 py-2">Review</th>
                <th className="px-4 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visibleFindings.length ? (
                visibleFindings.map((finding) => {
                  const bugType = classifySecurityFinding(finding);
                  return (
                    <tr
                      key={finding.id}
                      className={cn(
                        'cursor-pointer hover:bg-muted/30',
                        finding.llm_verdict === 'likely_fp' && 'opacity-70'
                      )}
                      onClick={() => setSelectedFinding(finding)}
                    >
                      <td className="whitespace-nowrap px-4 py-3">
                        <SecuritySeverity value={finding.severity} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <BugTypePill type={bugType} />
                      </td>
                      <td className="min-w-[320px] px-4 py-3">
                        <div className="font-medium">{finding.title}</div>
                        <div className="mt-1 truncate text-xs text-muted-foreground">
                          {formatSecurityLocation(finding)}
                          {bugType.key === 'secret_exposure' ? ' · sensitive value redacted' : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill value={finding.baseline_status || finding.triage_state} />
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {finding.llm_verdict || (activeScan ? 'pending' : 'needs_review')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5"
                          onClick={(event) => {
                            event.stopPropagation();
                            fix(finding);
                          }}
                        >
                          <Play className="h-3.5 w-3.5" />
                          Fix
                        </Button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    {findingsQuery.isLoading
                      ? 'Loading defects...'
                      : activeScan
                        ? 'Defects will appear here as soon as scanner output is normalized.'
                        : 'No defects for this filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {!activeScan ? timelineSection : null}

      <section className="rounded-lg border bg-card">
        <div className="border-b px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold">AI summary</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                {scan.summary || 'Summary will appear when the scan finishes.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      <FindingDrawer
        finding={selectedFinding}
        onClose={() => setSelectedFinding(null)}
        onTriage={triage}
        onFix={fix}
        busy={busy}
      />

      <SecurityFixDrawer
        open={Boolean(fixRun)}
        sessionId={fixRun?.sessionId}
        findings={fixRun?.findings || []}
        onClose={() => setFixRun(null)}
      />
    </section>
  );
}
