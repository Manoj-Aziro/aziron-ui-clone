import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { findingTone, relativeTime } from '@/lib/pulse/format';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  ExternalLink,
  GitCommit,
  GitPullRequest,
  Layers,
  Loader2,
  RotateCcw,
  SearchCheck,
  Square,
  ShieldCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { IconChip } from '@/components/pulse/atoms';
import { PulseIDE } from '@/components/pulse/PulseIDE';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import { pulseApi, pulseEventsUrl } from '@/services/pulseApiService';

const typeIcon = {
  pr_review: GitPullRequest,
  rca: ShieldCheck,
  fix: Wrench,
};

// Tinted icon-chip color per session type, used on the session header.
const sessionTone = {
  pr_review: 'bg-primary/10 text-primary',
  rca: 'bg-emerald-100 text-emerald-600',
  fix: 'bg-amber-100 text-amber-600',
};

const activeSessionStatuses = new Set(['running', 'queued', 'pending']);

function timelineSignature(events = []) {
  const last = events[events.length - 1];
  return `${events.length}:${last?.id || ''}:${last?.status || ''}:${last?.occurred_at || last?.created_at || ''}`;
}

function JsonBlock({ value }) {
  if (!value) return null;
  return (
    <pre className="mt-2 max-h-72 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-300">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

// Circular timeline node, colored by event status (done/running/failed/waiting).
function TimelineNode({ status, spin }) {
  const map = {
    success: ['bg-emerald-100 text-emerald-700', Check],
    info: ['bg-emerald-100 text-emerald-700', Check],
    running: ['bg-blue-100 text-blue-700', Loader2],
    failed: ['bg-red-100 text-red-700', XCircle],
    error: ['bg-red-100 text-red-700', XCircle],
  };
  const [tone, Icon] = map[status] || ['bg-muted text-muted-foreground', Circle];
  const isSpin = spin ?? status === 'running';
  return (
    <span className={cn('grid h-6 w-6 shrink-0 place-items-center rounded-full', tone)}>
      <Icon className={cn('h-3.5 w-3.5', isSpin && 'animate-spin')} />
    </span>
  );
}

function eventTime(event) {
  const raw = event.occurred_at || event.created_at;
  if (!raw) return '';
  try {
    return new Date(raw).toLocaleTimeString();
  } catch {
    return '';
  }
}

function Timeline({ events, active }) {
  if (events.length === 0 && !active) {
    return <div className="text-sm text-muted-foreground">No events yet.</div>;
  }
  return (
    <ol>
      {events.map((event, index) => {
        const last = index === events.length - 1 && !active;
        return (
          <li key={event.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <TimelineNode status={event.status} />
              {!last ? <span className="my-1 w-px flex-1 bg-border" /> : null}
            </div>
            <div className="min-w-0 pb-5">
              <div className="text-sm font-medium">{event.title}</div>
              {event.message ? (
                <div className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {event.message}
                </div>
              ) : null}
              {eventTime(event) ? (
                <div className="mt-1 font-mono text-[10px] text-muted-foreground">
                  {eventTime(event)}
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
      {active ? (
        <li className="flex gap-3">
          <TimelineNode status="running" />
          <div className="min-w-0">
            <div className="text-sm font-medium text-blue-700">Working…</div>
            <div className="mt-0.5 text-xs text-muted-foreground">streaming live updates</div>
          </div>
        </li>
      ) : null}
    </ol>
  );
}

// Compact terminal-style stream of the session's running logs (the relayed agent output +
// milestones), auto-scrolling to the newest line. Denser than the milestone Timeline so it shows
// the actual running output without eating the page.
function LogStream({ events, active }) {
  const containerRef = useRef(null);
  useEffect(() => {
    const el = containerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [events.length, active]);
  const toneFor = (status) => {
    if (status === 'failed' || status === 'error') return 'text-red-400';
    if (status === 'running') return 'text-blue-300';
    if (status === 'success') return 'text-emerald-300';
    return 'text-slate-300';
  };
  if (events.length === 0 && !active) {
    return <div className="text-sm text-muted-foreground">No logs yet.</div>;
  }
  return (
    <div
      ref={containerRef}
      className="h-[60vh] overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11.5px] leading-relaxed"
    >
      {events.map((event) => (
        <div key={event.id} className="flex gap-2 py-[1px]">
          <span className="shrink-0 select-none text-slate-600">{eventTime(event)}</span>
          <span className={cn('min-w-0 break-words', toneFor(event.status))}>
            <span className="font-semibold">{event.title}</span>
            {event.message ? <span className="text-slate-400"> — {event.message}</span> : null}
          </span>
        </div>
      ))}
      {active ? (
        <div className="flex items-center gap-2 py-0.5 text-blue-300">
          <Loader2 className="h-3 w-3 animate-spin" />
          <span className="animate-pulse">streaming…</span>
        </div>
      ) : null}
    </div>
  );
}

function LiveDot() {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
      </span>
      Live
    </span>
  );
}

function StatusBadge({ status }) {
  const base =
    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize';
  if (activeSessionStatuses.has(status)) {
    return (
      <span className={cn(base, 'bg-blue-50 text-blue-700')}>
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        {status}
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className={cn(base, 'bg-red-50 text-red-700')}>
        <XCircle className="h-3.5 w-3.5" />
        {status}
      </span>
    );
  }
  return (
    <span className={cn(base, 'bg-emerald-50 text-emerald-700')}>
      <CheckCircle2 className="h-3.5 w-3.5" />
      {status || 'unknown'}
    </span>
  );
}

// Uppercase-label + value block used across the RCA and Fix session outputs.
function Field({ label, children }) {
  return (
    <div>
      <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 text-sm leading-relaxed text-foreground/90">{children}</div>
    </div>
  );
}

// Compact stat card for the PR-review output summary grid.
function StatCard({ label, value, valueClassName }) {
  return (
    <div className="rounded-lg border bg-muted/40 p-3">
      <div className="text-[10.5px] font-semibold text-muted-foreground">{label}</div>
      <div className={cn('mt-1.5 text-sm font-semibold', valueClassName)}>{value}</div>
    </div>
  );
}

function sessionTypeLabel(type) {
  if (type === 'pr_review') return 'PR review';
  if (type === 'rca') return 'RCA';
  if (type === 'fix') return 'Fix session';
  return 'Session';
}

function RunningOutput({ session, events }) {
  const latest = events[events.length - 1];
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      <div className="text-sm font-medium">
        {sessionTypeLabel(session.session_type)} in progress…
      </div>
      <div className="max-w-md text-xs text-muted-foreground">
        {latest
          ? `${latest.title}${latest.message ? ` — ${latest.message}` : ''}`
          : 'Gathering evidence and running the sandbox + LLM review. Results appear here when the run completes.'}
      </div>
    </div>
  );
}

function reviewFindings(output) {
  const comments = output?.findings?.comments;
  return Array.isArray(comments) ? comments : [];
}

function reviewFindingStats(output) {
  const mapping = output?.findings?.comment_mapping || {};
  return {
    inline: mapping.inline_comments_count ?? mapping.mapped_count ?? reviewFindings(output).length,
    suggestions: mapping.suggested_changes_count ?? 0,
    fixSessions: mapping.fix_session_candidates ?? 0,
    skipped: mapping.skipped_count ?? 0,
  };
}

function FindingCard({ finding, onGenerateFix, fixing }) {
  const fixMode = finding.fix_mode || 'none';
  const location = `${finding.path || 'General'}${finding.line ? `:${finding.line}` : ''}`;
  const canGenerateFix =
    finding.finding_id && (fixMode === 'fix_session' || fixMode === 'suggestion');
  return (
    <div className="rounded-xl border p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase',
                findingTone(finding.severity)
              )}
            >
              {finding.severity || 'warning'}
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">{location}</span>
            {finding.confidence ? (
              <span className="text-[11px] text-muted-foreground">
                {finding.confidence} confidence
              </span>
            ) : null}
          </div>
          <p className="text-sm leading-relaxed text-foreground/90">{finding.body}</p>
        </div>
        {canGenerateFix ? (
          <Button
            size="sm"
            variant={fixMode === 'fix_session' ? 'default' : 'outline'}
            onClick={() => onGenerateFix(finding)}
            disabled={fixing}
          >
            <Wrench className="h-4 w-4" />
            {fixing ? 'Starting...' : 'Generate fix'}
          </Button>
        ) : null}
      </div>
      {fixMode === 'suggestion' && finding.suggested_change ? (
        <div className="mt-3">
          <div className="mb-1 text-[11px] font-medium text-muted-foreground">
            GitHub suggested change
          </div>
          <pre className="max-h-48 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
            <code>{finding.suggested_change}</code>
          </pre>
        </div>
      ) : null}
      {fixMode === 'fix_session' ? (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
          {finding.fix_prompt || 'This finding needs a sandbox-backed fix session.'}
        </div>
      ) : null}
      {finding.suggestion_status === 'downgraded' ? (
        <div className="mt-2 text-xs text-muted-foreground">
          Suggested change was downgraded: {finding.suggestion_skip_reason}
        </div>
      ) : null}
    </div>
  );
}

function PRReviewOutput({ output, onGenerateFix, fixingFindingID }) {
  const findings = reviewFindings(output);
  const stats = reviewFindingStats(output);
  const verdict = output.verdict || 'draft';
  const verdictClass =
    verdict === 'approve'
      ? 'text-emerald-700'
      : verdict === 'request_changes' || verdict === 'changes_requested'
        ? 'text-amber-700'
        : '';
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
        <StatCard label="Verdict" value={verdict} valueClassName={verdictClass} />
        <StatCard label="Review status" value={output.review_status || 'draft'} />
        <StatCard label="Suggested changes" value={stats.suggestions} />
        <StatCard label="Fix candidates" value={stats.fixSessions} />
      </div>
      {output.posted_at ? (
        <div className="text-xs text-muted-foreground">
          Posted {new Date(output.posted_at).toLocaleString()}
        </div>
      ) : null}
      {output.summary ? <p className="text-sm text-muted-foreground">{output.summary}</p> : null}
      <div className="rounded-lg border bg-primary/5 p-3 text-xs text-muted-foreground">
        {stats.inline} inline comment(s), {stats.suggestions} GitHub suggested change(s),{' '}
        {stats.fixSessions} sandbox fix candidate(s), {stats.skipped} skipped.
      </div>
      {findings.length === 0 ? (
        <div className="text-sm text-muted-foreground">No actionable findings recorded.</div>
      ) : (
        <div className="space-y-3">
          {findings.map((finding, index) => (
            <FindingCard
              key={finding.finding_id || `${finding.path}-${finding.line}-${index}`}
              finding={finding}
              onGenerateFix={onGenerateFix}
              fixing={fixingFindingID === finding.finding_id}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function PulseSessionDetail() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [session, setSession] = useState(null);
  const [events, setEvents] = useState([]);
  const [output, setOutput] = useState(null);
  const [contextBundles, setContextBundles] = useState([]);
  const [evidenceItems, setEvidenceItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [retriggering, setRetriggering] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [fixingFindingID, setFixingFindingID] = useState('');
  const [activityView, setActivityView] = useState('logs');
  const loadInFlightRef = useRef(false);
  const lastTimelineSignatureRef = useRef('');

  const Icon = useMemo(
    () => typeIcon[session?.session_type] || ShieldCheck,
    [session?.session_type]
  );
  const workspace = useMemo(() => {
    const metadata = output?.metadata || {};
    return metadata.workspace || metadata.sandbox || {};
  }, [output]);
  const workspacePulseId = workspace?.pulse_id || '';
  const workspaceHref = useMemo(() => {
    if (!workspacePulseId) return '';
    const url = new URL(
      `/api/v1/pulse/workspaces/${encodeURIComponent(workspacePulseId)}/ide/`,
      `${getBackendBaseUrl().replace(/\/+$/, '')}/`
    );
    if (token) {
      url.searchParams.set('token', token);
    }
    return url.toString();
  }, [token, workspacePulseId]);

  const load = useCallback(
    async (options = {}) => {
      const { silent = false, skipEvents = false } = options;
      if (silent && loadInFlightRef.current) return;
      loadInFlightRef.current = true;
      try {
        const sessionRes = await pulseApi.session(sessionId);
        setSession(sessionRes);

        const requests = [];
        if (!skipEvents) {
          requests.push(pulseApi.sessionEvents(sessionId));
        } else {
          requests.push(Promise.resolve(null));
        }

        if (sessionRes.session_type === 'pr_review') {
          requests.push(pulseApi.prReview(sessionId));
        } else if (sessionRes.session_type === 'rca') {
          requests.push(pulseApi.rca(sessionId));
        } else if (sessionRes.session_type === 'fix') {
          requests.push(pulseApi.fix(sessionId));
        } else {
          requests.push(Promise.resolve(null));
        }

        requests.push(pulseApi.sessionContext(sessionId), pulseApi.sessionEvidence(sessionId));

        const [eventsRes, outputRes, contextRes, evidenceRes] = await Promise.allSettled(requests);
        if (eventsRes.status === 'fulfilled' && eventsRes.value) {
          const nextEvents = eventsRes.value?.events || [];
          lastTimelineSignatureRef.current = timelineSignature(nextEvents);
          setEvents(nextEvents);
        }
        if (outputRes.status === 'fulfilled') {
          setOutput(outputRes.value);
        } else if (!activeSessionStatuses.has(sessionRes.status)) {
          setOutput(null);
        }
        if (contextRes.status === 'fulfilled') {
          setContextBundles(contextRes.value?.bundles || []);
        }
        if (evidenceRes.status === 'fulfilled') {
          setEvidenceItems(evidenceRes.value?.evidence || []);
        }
      } catch (error) {
        if (!silent) {
          toast.error(error.message || 'Failed to load session');
        }
      } finally {
        loadInFlightRef.current = false;
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [sessionId]
  );

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let source;
    let cancelled = false;
    pulseEventsUrl(sessionId)
      .then((url) => {
        if (cancelled) return;
        source = new window.EventSource(url);
        source.addEventListener('timeline', (event) => {
          try {
            const payload = JSON.parse(event.data);
            const nextEvents = payload.events || [];
            setEvents(nextEvents);
            const signature = timelineSignature(nextEvents);
            if (signature !== lastTimelineSignatureRef.current) {
              lastTimelineSignatureRef.current = signature;
              load({ silent: true, skipEvents: true });
            }
          } catch {
            /* ignore malformed stream events */
          }
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      source?.close();
    };
  }, [load, sessionId]);

  useEffect(() => {
    if (!activeSessionStatuses.has(session?.status)) return undefined;
    const interval = window.setInterval(() => {
      load({ silent: true });
    }, 5000);
    return () => window.clearInterval(interval);
  }, [load, session?.status]);

  const retrigger = useCallback(async () => {
    const type = session?.session_type;
    if (!session?.id || (type !== 'pr_review' && type !== 'rca')) return;
    const label = type === 'rca' ? 'RCA' : 'PR review';
    setRetriggering(true);
    try {
      const nextSession = await pulseApi.retriggerSession(session.id);
      toast.success(`${label} re-run started`);
      if (nextSession?.id) {
        navigate(`/pulse/sessions/${nextSession.id}`);
      } else {
        await load();
      }
    } catch (error) {
      toast.error(error.message || `Failed to re-run ${label}`);
    } finally {
      setRetriggering(false);
    }
  }, [load, navigate, session]);

  const stopSession = useCallback(async () => {
    if (!session?.id) return;
    setStopping(true);
    try {
      await pulseApi.cancelSession(session.id);
      toast.success('Session stopped');
      await load();
    } catch (error) {
      toast.error(error.message || 'Failed to stop session');
    } finally {
      setStopping(false);
    }
  }, [load, session?.id]);

  const generateFindingFix = useCallback(
    async (finding) => {
      if (!session?.id || !finding?.finding_id) return;
      setFixingFindingID(finding.finding_id);
      try {
        const fixSession = await pulseApi.startFindingFix(session.id, finding.finding_id, {
          provision_pod: true,
          auto_approve: true,
        });
        toast.success('Fix session created');
        if (fixSession?.id) {
          navigate(`/pulse/sessions/${fixSession.id}`);
        }
      } catch (error) {
        toast.error(error.message || 'Failed to create fix session');
      } finally {
        setFixingFindingID('');
      }
    },
    [navigate, session?.id]
  );

  if (loading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading Pulse session...</div>;
  }

  if (!session) {
    return <div className="p-6 text-sm text-muted-foreground">Session not found.</div>;
  }

  const sessionActive = activeSessionStatuses.has(session.status);

  return (
    <div className="flex min-h-full flex-col gap-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" asChild>
            <Link to="/pulse">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <IconChip
            icon={Icon}
            size="h-10 w-10"
            iconClassName="h-5 w-5"
            className={sessionTone[session.session_type] || sessionTone.pr_review}
          />
          <div>
            <div className="flex items-center gap-2">
              {(() => {
                const sourceUrl =
                  session.pr_url ||
                  session.metadata?.incident_url ||
                  session.metadata?.issue_url ||
                  session.metadata?.html_url ||
                  '';
                return sourceUrl ? (
                  <a
                    href={sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="group inline-flex items-center gap-1.5 underline-offset-4 hover:underline"
                    title="Open the source issue/PR on GitHub"
                  >
                    <h1 className="text-2xl font-semibold tracking-normal">{session.title}</h1>
                    <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                  </a>
                ) : (
                  <h1 className="text-2xl font-semibold tracking-normal">{session.title}</h1>
                );
              })()}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>{session.session_type}</span>
              <span>·</span>
              <StatusBadge status={session.status} />
              {session.created_at ? (
                <>
                  <span>·</span>
                  <span title={new Date(session.created_at).toLocaleString()}>
                    started {relativeTime(session.created_at)}
                  </span>
                </>
              ) : null}
              {session.completed_at && session.status === 'completed' ? (
                <span title={new Date(session.completed_at).toLocaleString()}>
                  · finished {relativeTime(session.completed_at)}
                </span>
              ) : null}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {sessionActive && (
            <Button variant="outline" onClick={stopSession} disabled={stopping}>
              <Square className="h-4 w-4" />
              {stopping ? 'Stopping...' : 'Stop'}
            </Button>
          )}
          {(session.session_type === 'pr_review' || session.session_type === 'rca') && (
            <Button
              variant="outline"
              onClick={retrigger}
              disabled={retriggering || session.status === 'running'}
            >
              <RotateCcw className="h-4 w-4" />
              {retriggering
                ? 'Starting...'
                : session.session_type === 'rca'
                  ? 'Re-run RCA'
                  : 'Re-run review'}
            </Button>
          )}
          {workspaceHref && (
            <Button variant="outline" asChild>
              <a href={workspaceHref} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" />
                Open workspace
              </a>
            </Button>
          )}
          {session.pr_url && (
            <Button variant="outline" asChild>
              <a href={session.pr_url} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" />
                Open PR
              </a>
            </Button>
          )}
        </div>
      </div>

      {session.session_type === 'fix' && workspacePulseId ? (
        <section className="min-h-[72vh] overflow-hidden rounded-xl border bg-background shadow-sm">
          <PulseIDE pulseId={workspacePulseId} />
        </section>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section className="rounded-xl border bg-background p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <div className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setActivityView('logs')}
                className={cn(
                  'rounded-md px-2.5 py-1 transition-colors',
                  activityView === 'logs' ? 'bg-background shadow-sm' : 'text-muted-foreground'
                )}
              >
                Logs
              </button>
              <button
                type="button"
                onClick={() => setActivityView('timeline')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition-colors',
                  activityView === 'timeline' ? 'bg-background shadow-sm' : 'text-muted-foreground'
                )}
              >
                <GitCommit className="h-3.5 w-3.5" /> Timeline
              </button>
            </div>
            {sessionActive ? <LiveDot /> : null}
          </div>
          {activityView === 'logs' ? (
            <LogStream events={events} active={sessionActive} />
          ) : (
            <Timeline events={events} active={sessionActive} />
          )}
        </section>

        <section className="rounded-xl border bg-background p-4 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <ClipboardCheck className="h-4 w-4 text-muted-foreground" /> Session output
            </h2>
            {sessionActive ? <LiveDot /> : null}
          </div>
          {!output && sessionActive ? (
            <RunningOutput session={session} events={events} />
          ) : !output ? (
            <div className="text-sm text-muted-foreground">
              No output recorded for this session.
            </div>
          ) : session.session_type === 'pr_review' ? (
            <PRReviewOutput
              output={output}
              onGenerateFix={generateFindingFix}
              fixingFindingID={fixingFindingID}
            />
          ) : session.session_type === 'rca' ? (
            <div className="space-y-4">
              <Field label="Impact">{output.impact_summary || '—'}</Field>
              <Field label="Root cause">{output.root_cause || '—'}</Field>
              <Field label="Recommended fix">{output.recommended_fix || '—'}</Field>
              <Field label="Approval">
                <span className="capitalize">{output.approval_status || 'pending'}</span>
              </Field>
              {output.evidence_refs ? (
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                    Evidence refs
                  </div>
                  <JsonBlock value={output.evidence_refs} />
                </div>
              ) : null}
            </div>
          ) : session.session_type === 'fix' ? (
            <div className="space-y-4">
              <Field label="Branch">
                <span className="font-mono text-xs">{output.branch_name || '—'}</span>
              </Field>
              <Field label="Tests">
                <span className="capitalize">{output.tests_status || 'not run'}</span>
              </Field>
              <Field label="Approval">
                <span className="capitalize">{output.approval_status || 'pending'}</span>
              </Field>
              {workspacePulseId ? (
                <Field label="Workspace">
                  {workspace.runtime || 'vscode.dev+fusionx'} · {workspace.branch_name}
                </Field>
              ) : null}
              <JsonBlock value={output} />
            </div>
          ) : null}
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-xl border bg-background p-4 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
            <Layers className="h-4 w-4 text-muted-foreground" /> Context used
          </h2>
          {contextBundles.length === 0 ? (
            <div className="text-sm text-muted-foreground">No context bundle recorded.</div>
          ) : (
            <div className="space-y-4">
              {contextBundles.map((bundle) => (
                <div key={bundle.id} className="rounded-md border p-3">
                  <div className="text-sm font-medium">
                    {bundle.bundle_type} · {bundle.token_estimate || 0} tokens
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {(bundle.file_paths || []).join(', ') || 'No files recorded'}
                  </div>
                  <JsonBlock value={bundle.dependencies} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border bg-background p-4 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
            <SearchCheck className="h-4 w-4 text-muted-foreground" /> RCA evidence
          </h2>
          {evidenceItems.length === 0 ? (
            <div className="text-sm text-muted-foreground">No RCA evidence recorded.</div>
          ) : (
            <div className="space-y-3">
              {evidenceItems.map((item) => (
                <div key={item.id} className="rounded-md border p-3">
                  <div className="text-sm font-medium">{item.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {item.evidence_type} · {item.source} · {item.confidence}
                  </div>
                  {item.summary && (
                    <p className="mt-2 text-sm text-muted-foreground">{item.summary}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
