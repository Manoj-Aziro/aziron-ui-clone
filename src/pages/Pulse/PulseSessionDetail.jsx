import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { relativeTime } from '@/lib/pulse/format';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  ExternalLink,
  GitPullRequest,
  Loader2,
  RotateCcw,
  Square,
  ShieldCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { PulseIDE } from '@/components/pulse/PulseIDE';
import { useAuth } from '@/hooks/use-auth';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import { pulseApi, pulseEventsUrl } from '@/services/pulseApiService';

const typeIcon = {
  pr_review: GitPullRequest,
  rca: ShieldCheck,
  fix: Wrench,
};

const activeSessionStatuses = new Set(['running', 'queued', 'pending']);

function timelineSignature(events = []) {
  const last = events[events.length - 1];
  return `${events.length}:${last?.id || ''}:${last?.status || ''}:${last?.occurred_at || last?.created_at || ''}`;
}

function JsonBlock({ value }) {
  if (!value) return null;
  return (
    <pre className="max-h-72 overflow-auto rounded-md border bg-muted/30 p-3 text-xs">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function eventIcon(status) {
  if (status === 'failed' || status === 'error') {
    return <XCircle className="h-4 w-4 text-red-600" />;
  }
  if (status === 'running') {
    return <Loader2 className="h-4 w-4 animate-spin text-blue-600" />;
  }
  if (status === 'success' || status === 'info') {
    return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
  }
  return <Circle className="h-4 w-4 text-amber-600" />;
}

function Timeline({ events, active }) {
  return (
    <div className="space-y-3">
      {events.length === 0 && !active ? (
        <div className="text-sm text-muted-foreground">No events yet.</div>
      ) : (
        events.map((event) => (
          <div key={event.id} className="flex gap-3">
            <div className="mt-0.5">{eventIcon(event.status)}</div>
            <div className="min-w-0">
              <div className="text-sm font-medium">{event.title}</div>
              {event.message && (
                <div className="text-xs text-muted-foreground">{event.message}</div>
              )}
              <div className="text-xs text-muted-foreground">
                {new Date(event.occurred_at || event.created_at).toLocaleString()}
              </div>
            </div>
          </div>
        ))
      )}
      {active ? (
        <div className="flex items-center gap-3 pt-1">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          <span className="text-sm font-medium text-blue-700">Working…</span>
          <span className="text-xs text-muted-foreground">streaming live updates</span>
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
  if (activeSessionStatuses.has(status)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-blue-700">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        {status}
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-red-600">
        <XCircle className="h-3.5 w-3.5" />
        {status}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-emerald-700">
      <CheckCircle2 className="h-3.5 w-3.5" />
      {status || 'unknown'}
    </span>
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
    <div className="rounded-md border p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded border px-2 py-0.5 text-xs font-medium">
              {finding.severity || 'warning'}
            </span>
            <span className="text-xs text-muted-foreground">{location}</span>
            {finding.confidence ? (
              <span className="text-xs text-muted-foreground">confidence {finding.confidence}</span>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">{finding.body}</p>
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
          <div className="mb-1 text-xs font-medium text-muted-foreground">
            GitHub suggested change
          </div>
          <pre className="max-h-48 overflow-auto rounded-md border bg-muted/30 p-3 text-xs">
            {finding.suggested_change}
          </pre>
        </div>
      ) : null}
      {fixMode === 'fix_session' ? (
        <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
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
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-4">
        <div>
          <div className="text-xs text-muted-foreground">Verdict</div>
          <div className="text-sm font-medium">{output.verdict || 'draft'}</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Review status</div>
          <div className="text-sm font-medium">{output.review_status || 'draft'}</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Suggested changes</div>
          <div className="text-sm font-medium">{stats.suggestions}</div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Fix candidates</div>
          <div className="text-sm font-medium">{stats.fixSessions}</div>
        </div>
      </div>
      {output.posted_at ? (
        <div className="text-xs text-muted-foreground">
          Posted {new Date(output.posted_at).toLocaleString()}
        </div>
      ) : null}
      {output.summary ? <p className="text-sm text-muted-foreground">{output.summary}</p> : null}
      <div className="rounded-md border bg-muted/20 p-3 text-xs text-muted-foreground">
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

  const retriggerPRReview = useCallback(async () => {
    if (!session?.id || session.session_type !== 'pr_review') return;
    setRetriggering(true);
    try {
      const nextSession = await pulseApi.retriggerPRReview(session.id);
      toast.success('PR review re-run started');
      if (nextSession?.id) {
        navigate(`/pulse/sessions/${nextSession.id}`);
      } else {
        await load();
      }
    } catch (error) {
      toast.error(error.message || 'Failed to re-run PR review');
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
          <div>
            <div className="flex items-center gap-2">
              <Icon className="h-5 w-5 text-muted-foreground" />
              <h1 className="text-2xl font-semibold tracking-normal">{session.title}</h1>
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
          {session.session_type === 'pr_review' && (
            <Button
              variant="outline"
              onClick={retriggerPRReview}
              disabled={retriggering || session.status === 'running'}
            >
              <RotateCcw className="h-4 w-4" />
              {retriggering ? 'Starting...' : 'Re-run review'}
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
        <section className="min-h-[72vh] overflow-hidden rounded-lg border bg-background">
          <PulseIDE pulseId={workspacePulseId} />
        </section>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <section className="rounded-lg border bg-background p-4">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Timeline</h2>
            {sessionActive ? <LiveDot /> : null}
          </div>
          <Timeline events={events} active={sessionActive} />
        </section>

        <section className="rounded-lg border bg-background p-4">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Session Output</h2>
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
              <div>
                <div className="text-sm font-medium">Impact</div>
                <p className="text-sm text-muted-foreground">{output.impact_summary}</p>
              </div>
              <div>
                <div className="text-sm font-medium">Root Cause</div>
                <p className="text-sm text-muted-foreground">{output.root_cause}</p>
              </div>
              <div>
                <div className="text-sm font-medium">Recommended Fix</div>
                <p className="text-sm text-muted-foreground">{output.recommended_fix}</p>
              </div>
              <div>
                <div className="text-sm font-medium">Approval</div>
                <p className="text-sm text-muted-foreground">{output.approval_status}</p>
              </div>
              <JsonBlock value={output.evidence_refs} />
            </div>
          ) : session.session_type === 'fix' ? (
            <div className="space-y-4">
              <div>
                <div className="text-sm font-medium">Branch</div>
                <p className="text-sm text-muted-foreground">{output.branch_name}</p>
              </div>
              <div>
                <div className="text-sm font-medium">Tests</div>
                <p className="text-sm text-muted-foreground">{output.tests_status}</p>
              </div>
              <div>
                <div className="text-sm font-medium">Approval</div>
                <p className="text-sm text-muted-foreground">{output.approval_status}</p>
              </div>
              {workspacePulseId ? (
                <div>
                  <div className="text-sm font-medium">Workspace</div>
                  <p className="text-sm text-muted-foreground">
                    {workspace.runtime || 'vscode.dev+fusionx'} · {workspace.branch_name}
                  </p>
                </div>
              ) : null}
              <JsonBlock value={output} />
            </div>
          ) : null}
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-lg border bg-background p-4">
          <h2 className="mb-4 text-base font-semibold">Context Used</h2>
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

        <section className="rounded-lg border bg-background p-4">
          <h2 className="mb-4 text-base font-semibold">RCA Evidence</h2>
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
