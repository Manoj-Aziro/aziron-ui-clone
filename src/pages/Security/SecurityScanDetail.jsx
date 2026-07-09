import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  Loader2,
  Play,
  RefreshCcw,
  ShieldAlert,
  Wrench,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Segmented, StatusPill } from '@/components/pulse/atoms';
import { securityScanEventsUrl } from '@/services/pulseApiService';
import { useSSE } from '@/hooks/useSSE';
import { cn } from '@/lib/utils';
import {
  useCancelSecurityScan,
  useFixSecurityFindings,
  useSecurityFindings,
  useSecurityScan,
  useUpdateSecurityFinding,
} from '@/pages/Security/hooks/useSecurity';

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

function count(map, key) {
  const value = map?.[key];
  return Number.isFinite(Number(value)) ? Number(value) : 0;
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

function parseEvent(event) {
  if (!event?.data) return null;
  try {
    return JSON.parse(event.data);
  } catch {
    return { title: event.data };
  }
}

function FindingDrawer({ finding, onClose, onTriage, onFix, busy }) {
  if (!finding) return null;
  const isSecret = finding.source === 'gitleaks';
  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-xl flex-col border-l bg-background shadow-xl">
      <div className="flex items-start gap-3 border-b px-5 py-4">
        <ShieldAlert className="mt-0.5 h-5 w-5 text-primary" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <SecuritySeverity value={finding.severity} />
            <span className="rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">
              {finding.source}
            </span>
          </div>
          <h2 className="mt-2 text-lg font-semibold leading-6">{finding.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {finding.file_path || 'No file'} {finding.start_line ? `:${finding.start_line}` : ''}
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

export default function SecurityScanDetail() {
  const { scanId } = useParams();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('new');
  const [selectedFinding, setSelectedFinding] = useState(null);
  const [eventsUrl, setEventsUrl] = useState('');
  const scanQuery = useSecurityScan(scanId);
  const params = useMemo(() => {
    if (filter === 'new') return { baseline_status: 'new', limit: 250 };
    if (filter === 'dismissed') return { triage_state: 'dismissed', limit: 250 };
    if (filter === 'fixed') return { baseline_status: 'fixed', limit: 250 };
    return { limit: 250 };
  }, [filter]);
  const findingsQuery = useSecurityFindings(scanId, params);
  const cancelScan = useCancelSecurityScan();
  const updateFinding = useUpdateSecurityFinding();
  const fixFindings = useFixSecurityFindings();
  const scan = scanQuery.data;
  const findings = Array.isArray(findingsQuery.data) ? findingsQuery.data : [];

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

  const sse = useSSE(eventsUrl);
  const latestEvent = parseEvent(sse.data);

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
      if (session?.id) navigate(`/pulse/sessions/${session.id}`);
    } catch (error) {
      toast.error(error.message || 'Failed to start fix');
    }
  };

  const downloadSarif = () => {
    if (!scan?.sarif) return;
    const blob = new Blob([JSON.stringify(scan.sarif, null, 2)], {
      type: 'application/sarif+json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${scan.repo_full_name || 'security-scan'}-${scan.id}.sarif.json`;
    link.click();
    URL.revokeObjectURL(url);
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
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {scan.scan_mode} · {scan.ref} · {scan.commit_sha || 'commit unresolved'}
          </p>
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
          {['queued', 'pending', 'running'].includes(scan.status) ? (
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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {['critical', 'high', 'medium', 'low', 'info'].map((severity) => (
          <div key={severity} className="rounded-lg border bg-card px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {severity}
            </div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">
              {count(counts, severity)}
            </div>
          </div>
        ))}
      </div>

      <section className="rounded-lg border bg-card">
        <div className="border-b px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold">AI summary</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                {scan.summary || 'Summary will appear when the scan finishes.'}
              </p>
            </div>
            {latestEvent ? (
              <span className="rounded-full border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground">
                {latestEvent.title || latestEvent.event_type || 'Live event'}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <Segmented options={FILTERS} value={filter} onChange={setFilter} />
          <span className="text-xs text-muted-foreground">{findings.length} findings shown</span>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="border-y bg-muted/30 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-2">Severity</th>
                <th className="px-4 py-2">Finding</th>
                <th className="px-4 py-2">State</th>
                <th className="px-4 py-2">AI</th>
                <th className="px-4 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {findings.length ? (
                findings.map((finding) => (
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
                    <td className="min-w-[320px] px-4 py-3">
                      <div className="font-medium">{finding.title}</div>
                      <div className="mt-1 truncate text-xs text-muted-foreground">
                        {finding.file_path || finding.package_name || finding.source}
                        {finding.start_line ? `:${finding.start_line}` : ''}
                        {finding.source === 'gitleaks' ? ' · value redacted' : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill value={finding.baseline_status || finding.triage_state} />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {finding.llm_verdict || 'needs_review'}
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
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                    No findings for this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <FindingDrawer
        finding={selectedFinding}
        onClose={() => setSelectedFinding(null)}
        onTriage={triage}
        onFix={fix}
        busy={busy}
      />
    </section>
  );
}
