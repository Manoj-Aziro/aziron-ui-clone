import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  ExternalLink,
  GitPullRequest,
  RotateCcw,
  ShieldCheck,
  Wrench,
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

function JsonBlock({ value }) {
  if (!value) return null;
  return (
    <pre className="max-h-72 overflow-auto rounded-md border bg-muted/30 p-3 text-xs">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function Timeline({ events }) {
  return (
    <div className="space-y-3">
      {events.length === 0 ? (
        <div className="text-sm text-muted-foreground">No events yet.</div>
      ) : (
        events.map((event) => {
          const done = event.status === 'success' || event.status === 'info';
          return (
            <div key={event.id} className="flex gap-3">
              <div className="mt-0.5">
                {done ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Circle className="h-4 w-4 text-amber-600" />
                )}
              </div>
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
          );
        })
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

  const load = useCallback(async () => {
    try {
      const sessionRes = await pulseApi.session(sessionId);
      setSession(sessionRes);
      const eventsRes = await pulseApi.sessionEvents(sessionId);
      setEvents(eventsRes?.events || []);
      if (sessionRes.session_type === 'pr_review') {
        setOutput(await pulseApi.prReview(sessionId));
      } else if (sessionRes.session_type === 'rca') {
        setOutput(await pulseApi.rca(sessionId));
      } else if (sessionRes.session_type === 'fix') {
        setOutput(await pulseApi.fix(sessionId));
      }
      const [contextRes, evidenceRes] = await Promise.allSettled([
        pulseApi.sessionContext(sessionId),
        pulseApi.sessionEvidence(sessionId),
      ]);
      if (contextRes.status === 'fulfilled') {
        setContextBundles(contextRes.value?.bundles || []);
      }
      if (evidenceRes.status === 'fulfilled') {
        setEvidenceItems(evidenceRes.value?.evidence || []);
      }
    } catch (error) {
      toast.error(error.message || 'Failed to load session');
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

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
            setEvents(payload.events || []);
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
  }, [sessionId]);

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

  if (loading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading Pulse session...</div>;
  }

  if (!session) {
    return <div className="p-6 text-sm text-muted-foreground">Session not found.</div>;
  }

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
            <p className="text-sm text-muted-foreground">
              {session.session_type} · {session.status}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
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
          <h2 className="mb-4 text-base font-semibold">Timeline</h2>
          <Timeline events={events} />
        </section>

        <section className="rounded-lg border bg-background p-4">
          <h2 className="mb-4 text-base font-semibold">Session Output</h2>
          {session.session_type === 'pr_review' && output && (
            <div className="space-y-4">
              <div>
                <div className="text-sm font-medium">Verdict</div>
                <div className="text-sm text-muted-foreground">{output.verdict || 'draft'}</div>
              </div>
              <div>
                <div className="text-sm font-medium">Review Status</div>
                <p className="text-sm text-muted-foreground">
                  {output.review_status || 'draft'}
                  {output.posted_at
                    ? ` · posted ${new Date(output.posted_at).toLocaleString()}`
                    : ''}
                </p>
              </div>
              <div>
                <div className="text-sm font-medium">Summary</div>
                <p className="text-sm text-muted-foreground">{output.summary}</p>
              </div>
              <JsonBlock value={output.findings} />
            </div>
          )}

          {session.session_type === 'rca' && output && (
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
          )}

          {session.session_type === 'fix' && output && (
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
          )}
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
