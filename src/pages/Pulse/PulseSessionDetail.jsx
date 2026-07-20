import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { findingTone, relativeTime } from '@/lib/pulse/format';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  ExternalLink,
  FileDiff,
  FileText,
  FolderGit2,
  GitBranch,
  GitCompare,
  Layers,
  Loader2,
  PackageOpen,
  RotateCcw,
  SearchX,
  Server,
  Terminal,
  Sparkles,
  Square,
  ShieldCheck,
  GitPullRequest,
  Wrench,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Chip, EmptyState, IconChip, LiveDot, VerdictBadge } from '@/components/pulse/atoms';
import PulseTimeline from '@/components/pulse/PulseTimeline';
import PulseWorkspaceDrawer from '@/components/pulse/PulseWorkspaceDrawer';
import PulseRcaRunDetail from '@/pages/Pulse/PulseRcaRunDetail';
import PulsePrReviewRunDetail from '@/pages/Pulse/PulsePrReviewRunDetail';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import { buildPipeline } from '@/lib/pulseTimeline';
import { isQueuedCommand, queuedCommandMessage } from '@/services/pulseCommandResult';
import { pulseApi, pulseEventsUrl } from '@/services/pulseApiService';

const typeIcon = {
  pr_review: GitPullRequest,
  rca: ShieldCheck,
  fix: Wrench,
};

// Tinted icon-chip color per session type, used on the session header (theme-aware).
const sessionTone = {
  pr_review: 'bg-primary/10 text-primary',
  rca: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  fix: 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
};

const activeSessionStatuses = new Set(['running', 'queued', 'pending']);
const SESSION_DETAIL_LIVE_QUERY_OPTIONS = {
  staleTime: 30 * 1000,
  refetchOnMount: false,
};
const sessionDetailQueryKey = {
  session: (sessionId) => ['pulse', 'session-detail', sessionId, 'session'],
  events: (sessionId) => ['pulse', 'session-detail', sessionId, 'events'],
  output: (sessionId, sessionType) => ['pulse', 'session-detail', sessionId, 'output', sessionType],
  feedback: (sessionId) => ['pulse', 'session-detail', sessionId, 'feedback'],
  context: (sessionId) => ['pulse', 'session-detail', sessionId, 'context'],
  evidence: (sessionId) => ['pulse', 'session-detail', sessionId, 'evidence'],
  flowRun: (flowRunId) => ['pulse', 'flow-run', flowRunId],
};

// readFixInstruction returns the instruction that drove a fix session — the "@aziron fix ..."
// GitHub comment text. New fix sessions store it at metadata.task_prompt; older ones only carried
// it inside the internal queued_request blob, so fall back to parsing that. Empty for non-fix.
function readFixInstruction(session) {
  if (session?.session_type !== 'fix') return '';
  const direct = session?.metadata?.task_prompt;
  if (direct && String(direct).trim()) return String(direct).trim();
  try {
    const qr = session?.metadata?.queued_request;
    const parsed = typeof qr === 'string' ? JSON.parse(qr) : qr;
    return String(parsed?.TaskPrompt || '').trim();
  } catch {
    return '';
  }
}

// A requeue / runner-down event in the feed → the live editor is paused.
function hasPauseSignal(events = []) {
  return events.some((e) => /requeue|went down|runner.*down|timeout/i.test(e.title || ''));
}

function timelineSignature(events = []) {
  const last = events[events.length - 1];
  return `${events.length}:${last?.id || ''}:${last?.status || ''}:${last?.occurred_at || last?.created_at || ''}`;
}

// Merge a freshly-fetched/streamed event batch into the events we already hold, keyed by id, then
// re-sort chronologically. The SSE stream and the REST poll each return only a recent WINDOW of
// events; replacing state with that window dropped the session's earliest steps (the plan + first
// searches) the moment a chatty run exceeded the window — the timeline visibly "lost" data. Union-
// by-id is monotonic: session_events are append-only with stable ids, so we only ever grow the set.
function mergeEvents(prev = [], incoming = []) {
  if (!incoming.length) return prev;
  if (!prev.length) return incoming;
  const byId = new Map();
  const keyOf = (e, i) =>
    e?.id || `${e?.occurred_at || e?.created_at || ''}:${e?.event_type || ''}:${i}`;
  prev.forEach((e, i) => byId.set(keyOf(e, `p${i}`), e));
  incoming.forEach((e, i) => byId.set(keyOf(e, `i${i}`), e));
  const merged = [...byId.values()];
  merged.sort((a, b) => {
    const ta = new Date(a?.occurred_at || a?.created_at || 0).getTime();
    const tb = new Date(b?.occurred_at || b?.created_at || 0).getTime();
    return ta - tb;
  });
  return merged;
}

function JsonBlock({ value }) {
  if (!value) return null;
  return (
    <pre className="mt-2 max-h-72 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-300">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function StatusBadge({ status }) {
  const base =
    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize';
  if (activeSessionStatuses.has(status)) {
    return (
      <span className={cn(base, 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300')}>
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        {status}
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className={cn(base, 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300')}>
        <XCircle className="h-3.5 w-3.5" />
        {status}
      </span>
    );
  }
  return (
    <span
      className={cn(
        base,
        'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
      )}
    >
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
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          {finding.fix_prompt || 'This finding needs a multi-mode fix flow.'}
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
      ? 'text-emerald-700 dark:text-emerald-300'
      : verdict === 'request_changes' || verdict === 'changes_requested'
        ? 'text-amber-700 dark:text-amber-300'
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

  return <PulseSessionDetailContent key={sessionId} sessionId={sessionId} />;
}

function PulseSessionDetailContent({ sessionId }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { token } = useAuth();
  const [fixingFindingID, setFixingFindingID] = useState('');
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState('changes');
  const loadErrorRef = useRef(null);
  const lastTimelineSignatureRef = useRef('');
  const {
    data: session,
    isLoading: sessionLoading,
    error: sessionError,
  } = useQuery({
    queryKey: sessionDetailQueryKey.session(sessionId),
    queryFn: () => pulseApi.session(sessionId),
    refetchInterval: (query) =>
      activeSessionStatuses.has(query.state.data?.status) ? 5000 : false,
    ...SESSION_DETAIL_LIVE_QUERY_OPTIONS,
  });
  const flowRunId = session?.flow_run_id || '';
  const currentSessionId = session?.id || '';
  const sessionType = session?.session_type || '';

  const eventsQuery = useQuery({
    queryKey: sessionDetailQueryKey.events(sessionId),
    queryFn: async () => {
      try {
        return await pulseApi.sessionEvents(sessionId);
      } catch {
        return { events: [] };
      }
    },
    enabled: Boolean(sessionId),
    ...SESSION_DETAIL_LIVE_QUERY_OPTIONS,
  });
  const events = useMemo(() => eventsQuery.data?.events || [], [eventsQuery.data]);

  const outputQuery = useQuery({
    queryKey: sessionDetailQueryKey.output(sessionId, sessionType || 'unknown'),
    queryFn: async () => {
      try {
        if (sessionType === 'pr_review') return await pulseApi.prReview(sessionId);
        if (sessionType === 'rca') return await pulseApi.rca(sessionId);
        if (sessionType === 'fix') return await pulseApi.fix(sessionId);
        return null;
      } catch {
        return null;
      }
    },
    enabled: Boolean(sessionId && sessionType),
    refetchInterval: activeSessionStatuses.has(session?.status) ? 5000 : false,
    ...SESSION_DETAIL_LIVE_QUERY_OPTIONS,
  });
  const output = outputQuery.data ?? null;

  const feedbackQuery = useQuery({
    queryKey: sessionDetailQueryKey.feedback(sessionId),
    queryFn: async () => {
      try {
        return await pulseApi.sessionFeedback(sessionId);
      } catch {
        return { events: [] };
      }
    },
    enabled: Boolean(sessionId && sessionType === 'pr_review'),
    ...SESSION_DETAIL_LIVE_QUERY_OPTIONS,
  });
  const feedbackEvents = useMemo(
    () => (Array.isArray(feedbackQuery.data?.events) ? feedbackQuery.data.events : []),
    [feedbackQuery.data]
  );

  const contextQuery = useQuery({
    queryKey: sessionDetailQueryKey.context(sessionId),
    queryFn: async () => {
      try {
        return await pulseApi.sessionContext(sessionId);
      } catch {
        return { bundles: [] };
      }
    },
    enabled: Boolean(sessionId),
    ...SESSION_DETAIL_LIVE_QUERY_OPTIONS,
  });
  const contextBundles = contextQuery.data?.bundles || [];

  const evidenceQuery = useQuery({
    queryKey: sessionDetailQueryKey.evidence(sessionId),
    queryFn: async () => {
      try {
        return await pulseApi.sessionEvidence(sessionId);
      } catch {
        return { evidence: [] };
      }
    },
    enabled: Boolean(sessionId),
    ...SESSION_DETAIL_LIVE_QUERY_OPTIONS,
  });
  const evidenceItems = evidenceQuery.data?.evidence || [];

  const flowRunQuery = useQuery({
    queryKey: sessionDetailQueryKey.flowRun(flowRunId),
    queryFn: async () => {
      try {
        return await pulseApi.flowRun(flowRunId);
      } catch {
        return null;
      }
    },
    enabled: Boolean(flowRunId),
    ...SESSION_DETAIL_LIVE_QUERY_OPTIONS,
  });
  const flowRunHref = useMemo(() => {
    const defId = flowRunQuery.data?.run?.flow_definition_id;
    return flowRunId && defId ? `/pulse/flows/${defId}/runs/${flowRunId}` : '';
  }, [flowRunId, flowRunQuery.data]);

  const loading =
    sessionLoading ||
    (Boolean(session) &&
      (eventsQuery.isPending ||
        outputQuery.isPending ||
        contextQuery.isPending ||
        evidenceQuery.isPending));

  useEffect(() => {
    if (!sessionError || loadErrorRef.current === sessionError) {
      return;
    }
    loadErrorRef.current = sessionError;
    toast.error(sessionError.message || 'Failed to load session');
  }, [sessionError]);

  useEffect(() => {
    if (!flowRunHref) return;
    navigate(flowRunHref, { replace: true });
  }, [flowRunHref, navigate]);

  const Icon = useMemo(
    () => typeIcon[session?.session_type] || ShieldCheck,
    [session?.session_type]
  );
  const workspace = useMemo(() => {
    const metadata = output?.metadata || {};
    return metadata.workspace || metadata.sandbox || {};
  }, [output]);
  // Derive the human-facing pipeline from the raw event feed: files the agent read (Context used)
  // and the commands it ran to verify the fix (RCA evidence). Backend context-bundle / evidence
  // tables stay empty for in-pod FusionX sessions, so we reconstruct them from the agent's actions.
  const pipeline = useMemo(() => buildPipeline(events), [events]);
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

  // Warm-pool live IDE: the runner reports its (pod,port) into session.metadata.ide while the job
  // runs; Pulse proxies it at /sessions/{id}/ide. Present only during the active run.
  const liveIde = session?.metadata?.ide;
  const hasLiveIde = Boolean(liveIde?.runner_pod && liveIde?.port);
  const sessionIdeWorkspacePath = `/api/v1/pulse/sessions/${encodeURIComponent(sessionId)}/ide/`;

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
            // Merge (not replace): the stream carries only a recent window; replacing dropped the
            // earliest steps (plan/searches) once the run got chatty. mergeEvents unions by id.
            queryClient.setQueryData(sessionDetailQueryKey.events(sessionId), (prev) => {
              const merged = mergeEvents(prev?.events || [], nextEvents);
              const signature = timelineSignature(merged);
              if (signature !== lastTimelineSignatureRef.current) {
                lastTimelineSignatureRef.current = signature;
                queryClient.invalidateQueries({
                  queryKey: sessionDetailQueryKey.session(sessionId),
                  exact: true,
                  refetchType: 'active',
                });
                if (sessionType) {
                  queryClient.invalidateQueries({
                    queryKey: sessionDetailQueryKey.output(sessionId, sessionType),
                    exact: true,
                    refetchType: 'active',
                  });
                }
                queryClient.invalidateQueries({
                  queryKey: sessionDetailQueryKey.context(sessionId),
                  exact: true,
                  refetchType: 'active',
                });
                queryClient.invalidateQueries({
                  queryKey: sessionDetailQueryKey.evidence(sessionId),
                  exact: true,
                  refetchType: 'active',
                });
              }
              return { ...(prev || {}), events: merged };
            });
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
  }, [queryClient, sessionId, sessionType]);

  const { mutateAsync: retriggerAsync, isPending: retriggering } = useMutation({
    mutationFn: (id) => pulseApi.retriggerSession(id),
  });

  const retrigger = useCallback(async () => {
    const type = session?.session_type;
    if (!session?.id || (type !== 'pr_review' && type !== 'rca')) return;
    const label = type === 'rca' ? 'RCA' : 'PR review';
    try {
      const nextSession = await retriggerAsync(session.id);
      toast.success(`${label} re-run started`);
      if (nextSession?.id) {
        navigate(`/pulse/sessions/${nextSession.id}`);
      } else {
        queryClient.invalidateQueries({ queryKey: ['pulse', 'session-detail', sessionId] });
      }
    } catch (error) {
      toast.error(error.message || `Failed to re-run ${label}`);
    }
  }, [navigate, queryClient, retriggerAsync, session, sessionId]);

  const { mutateAsync: cancelSessionAsync, isPending: stopping } = useMutation({
    mutationFn: (id) => pulseApi.cancelSession(id),
  });

  const stopSession = useCallback(async () => {
    if (!currentSessionId) return;
    try {
      await cancelSessionAsync(currentSessionId);
      toast.success('Session stopped');
      await queryClient.invalidateQueries({ queryKey: ['pulse', 'session-detail', sessionId] });
    } catch (error) {
      toast.error(error.message || 'Failed to stop session');
    }
  }, [cancelSessionAsync, currentSessionId, queryClient, sessionId]);

  const { mutateAsync: startFindingFixAsync } = useMutation({
    mutationFn: ({ findingId }) =>
      pulseApi.startFindingFix(currentSessionId, findingId, {
        provision_pod: true,
        auto_approve: true,
      }),
  });

  const generateFindingFix = useCallback(
    async (finding) => {
      if (!currentSessionId || !finding?.finding_id) return;
      setFixingFindingID(finding.finding_id);
      try {
        const fixFlow = await startFindingFixAsync({ findingId: finding.finding_id });
        // Command control queues the fix and creates the flow run later. Without this branch a
        // successfully queued fix fell through and reported "Fix flow was not created".
        if (isQueuedCommand(fixFlow)) {
          toast.success(queuedCommandMessage(fixFlow, 'Fix'));
        } else if (fixFlow?.flow_run_id && fixFlow?.flow_definition_id) {
          toast.success('Multi-mode fix flow started');
          navigate(`/pulse/flows/${fixFlow.flow_definition_id}/runs/${fixFlow.flow_run_id}`);
        } else {
          toast.error('Fix flow was not created');
        }
      } catch (error) {
        toast.error(error.message || 'Failed to start fix flow');
      } finally {
        setFixingFindingID('');
      }
    },
    [currentSessionId, navigate, startFindingFixAsync]
  );

  const { mutateAsync: submitFindingFeedbackAsync } = useMutation({
    mutationFn: ({ findingId, action, category }) =>
      pulseApi.submitFindingFeedback(currentSessionId, findingId, {
        action,
        category,
      }),
  });

  const submitFindingFeedback = useCallback(
    async (finding, action) => {
      if (!currentSessionId || !finding?.finding_id) return null;
      try {
        const ack = await submitFindingFeedbackAsync({
          findingId: finding.finding_id,
          action,
          category: finding.category,
        });
        queryClient.invalidateQueries({
          queryKey: sessionDetailQueryKey.feedback(currentSessionId),
        });
        toast.success(ack?.message || 'Feedback recorded');
        return ack;
      } catch (error) {
        toast.error(error.message || 'Failed to record feedback');
        throw error;
      }
    },
    [currentSessionId, queryClient, submitFindingFeedbackAsync]
  );

  const openWorkspace = useCallback((tab) => {
    setWorkspaceTab(tab);
    setWorkspaceOpen(true);
  }, []);

  if (loading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading Pulse session...</div>;
  }

  if (!session) {
    return <div className="p-6 text-sm text-muted-foreground">Session not found.</div>;
  }

  if (session.flow_run_id && flowRunQuery.isPending) {
    return <div className="p-6 text-sm text-muted-foreground">Opening flow run...</div>;
  }

  if (session.flow_run_id && flowRunHref) {
    return <div className="p-6 text-sm text-muted-foreground">Opening flow run...</div>;
  }

  const sessionActive = activeSessionStatuses.has(session.status);
  const isFix = session.session_type === 'fix';
  const isPrReview = session.session_type === 'pr_review';

  // PR-review header context (F16) — every value binds to a real field on the pr-review
  // `output` (or the session). Single-repo PR #686; no cross-repo claims. branch_name is
  // null on this session, so the branch falls back to evidence_refs.head_ref.
  const prRepo =
    (isPrReview &&
      (output?.repo_full_name ||
        output?.evidence_refs?.repo_full_name ||
        session.metadata?.repo_full_name)) ||
    '';
  const prNumber = (isPrReview && (output?.pr_number ?? session.pr_number)) || null;
  const prBaseRef = isPrReview ? output?.evidence_refs?.base_ref || '' : '';
  const prHeadRef = isPrReview ? output?.evidence_refs?.head_ref || '' : '';
  const prVerdict = isPrReview ? output?.verdict || '' : '';
  const prFiles = Array.isArray(output?.evidence_refs?.files) ? output.evidence_refs.files : [];
  const prChangedCount =
    output?.evidence_refs?.changed_files ?? output?.changed_files ?? prFiles.length ?? 0;
  const prAdds = prFiles.reduce((n, f) => n + (Number(f.additions) || 0), 0);
  const prDels = prFiles.reduce((n, f) => n + (Number(f.deletions) || 0), 0);

  const branchName =
    output?.branch_name ||
    session.branch_name ||
    workspace?.branch_name ||
    (isPrReview ? prHeadRef : '') ||
    '';
  const model = session.metadata?.model || session.model || workspace?.model || '';
  const runnerPod = liveIde?.runner_pod || session.metadata?.runner_pod || '';
  // The instruction that drove a fix — i.e. the "@aziron fix ..." GitHub comment text. New fix
  // sessions store it cleanly at metadata.task_prompt; older ones only carried it inside the
  // internal queued_request blob, so readFixInstruction falls back to that. Plain value (not a
  // hook) so it sits safely after the component's early returns.
  const fixInstruction = readFixInstruction(session);

  // Lifecycle state for the gated editor: ready when an IDE endpoint exists; paused on a
  // requeue/down signal; preparing while a fix is still warming up; otherwise paused (changes
  // remain viewable). The drawer renders our own cards for every non-ready state.
  const editorReady = Boolean(workspacePulseId || hasLiveIde);
  const workspaceState = editorReady
    ? 'ready'
    : sessionActive
      ? hasPauseSignal(events)
        ? 'paused'
        : 'preparing'
      : 'paused';

  if (isPrReview) {
    return (
      <div className="pulse-root pulse-grid flex min-h-full flex-col bg-background text-foreground">
        <PulsePrReviewRunDetail
          session={session}
          sessionId={sessionId}
          events={events}
          output={output}
          contextBundles={contextBundles}
          feedbackEvents={feedbackEvents}
          pipeline={pipeline}
          sessionActive={sessionActive}
          onGenerateFix={generateFindingFix}
          fixingFindingID={fixingFindingID}
          onSubmitFeedback={submitFindingFeedback}
          onRetrigger={retrigger}
          retriggering={retriggering}
        />
      </div>
    );
  }

  return (
    <div className="pulse-root pulse-grid flex min-h-full flex-col gap-5 p-6">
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
              {sessionActive ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                  <LiveDot size="h-1.5 w-1.5" /> live
                </span>
              ) : null}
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
          {isFix && (
            <Button variant="outline" onClick={() => openWorkspace('changes')}>
              <FolderGit2 className="h-4 w-4" />
              Workspace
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

      {/* Meta chip strip */}
      <div className="flex flex-wrap items-center gap-2">
        {isPrReview && output && prRepo ? (
          <Chip icon={FolderGit2}>
            <span className="font-mono text-foreground">{prRepo}</span>
            {prNumber ? <span className="ml-1 font-mono text-foreground">#{prNumber}</span> : null}
          </Chip>
        ) : null}
        {isPrReview && output && prBaseRef && prHeadRef ? (
          <Chip icon={GitCompare}>
            <span className="font-mono text-foreground">{prBaseRef}</span>
            <span className="mx-1 text-muted-foreground/70">←</span>
            <span className="font-mono text-foreground">{prHeadRef}</span>
          </Chip>
        ) : null}
        {isPrReview && output && prChangedCount > 0 ? (
          <Chip icon={FileDiff}>
            {prFiles.length ? (
              <>
                <span className="font-mono text-emerald-600 dark:text-emerald-400">+{prAdds}</span>
                <span className="ml-1 font-mono text-rose-600 dark:text-rose-400">−{prDels}</span>
                <span className="mx-1 text-muted-foreground/70">·</span>
              </>
            ) : null}
            <span className="font-mono text-foreground">
              {prChangedCount} file{prChangedCount === 1 ? '' : 's'}
            </span>
          </Chip>
        ) : null}
        {isPrReview && output && prVerdict ? <VerdictBadge verdict={prVerdict} /> : null}
        {runnerPod ? (
          <Chip icon={Server}>
            runner <span className="ml-1 font-mono text-foreground">{runnerPod}</span>
          </Chip>
        ) : null}
        {branchName && !(isPrReview && output && prBaseRef && prHeadRef) ? (
          <Chip icon={GitBranch}>
            <span className="font-mono text-foreground">{branchName}</span>
          </Chip>
        ) : null}
        {model ? (
          <Chip icon={Sparkles}>
            model <span className="ml-1 font-mono text-foreground">{model}</span>
          </Chip>
        ) : null}
      </div>

      {/* This session is ONE STAGE of a multi-mode flow — point back at the flow-run view, where
          the whole pipeline (architect → rca → coder → qa → reviewer) streams as a nested timeline. */}
      {session.flow_run_id ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
          <Layers className="h-4 w-4 shrink-0 text-primary" />
          <span>
            Part of a <b>multi-mode fix flow</b>
            {session.flow_node_id ? (
              <>
                {' '}
                — this is the <b className="capitalize">{session.flow_node_id}</b> stage
              </>
            ) : null}
            .
          </span>
          {flowRunHref ? (
            <Link to={flowRunHref} className="ml-auto font-medium text-primary hover:underline">
              View flow run →
            </Link>
          ) : null}
        </div>
      ) : null}

      {session.session_type === 'rca' ? (
        /* RCA run page per prototypes/aziron-pulse-rca-run.html: timeline + sticky rail
           (root-cause summary → RCA progress stepper → Evidence/Context/Tokens/Report). */
        <PulseRcaRunDetail
          session={session}
          sessionId={sessionId}
          events={events}
          output={output}
          contextBundles={contextBundles}
          evidenceItems={evidenceItems}
          pipeline={pipeline}
          sessionActive={sessionActive}
        />
      ) : session.session_type === 'pr_review' ? (
        /* PR-review run page per prototypes/aziron-pulse-pr-review-run.html. */
        <PulsePrReviewRunDetail
          session={session}
          sessionId={sessionId}
          events={events}
          output={output}
          contextBundles={contextBundles}
          feedbackEvents={feedbackEvents}
          pipeline={pipeline}
          sessionActive={sessionActive}
          onGenerateFix={generateFindingFix}
          fixingFindingID={fixingFindingID}
          onSubmitFeedback={submitFindingFeedback}
        />
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            {/* Consolidated timeline + docked steer composer (hidden for autonomous flow stages) */}
            <section className="flex h-[72vh] flex-col rounded-xl border bg-background p-4 shadow-sm">
              <PulseTimeline
                events={events}
                sessionId={sessionId}
                session={session}
                active={sessionActive}
                sessionStatus={session.status}
                steerEnabled={!session.flow_run_id}
              />
            </section>

            <div className="flex flex-col gap-4">
              {/* Fix request: the @aziron fix GitHub comment that drove this fix session. */}
              {isFix && fixInstruction ? (
                <section className="rounded-xl border bg-background p-4 shadow-sm">
                  <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                    <FileText className="h-4 w-4 text-muted-foreground" /> Fix request
                  </h2>
                  <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                    {fixInstruction}
                  </p>
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    From the @aziron fix GitHub comment
                  </p>
                </section>
              ) : null}
              {/* Workspace panel (fix sessions) */}
              {isFix ? (
                <section className="rounded-xl border bg-background p-4 shadow-sm">
                  <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                    <FolderGit2 className="h-4 w-4 text-muted-foreground" /> Workspace
                    {workspaceState !== 'ready' ? (
                      <span className="ml-auto text-[11px] font-medium capitalize text-amber-600 dark:text-amber-300">
                        editor {workspaceState}
                      </span>
                    ) : null}
                  </h2>
                  {branchName ? (
                    <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
                      <GitBranch className="h-3.5 w-3.5" /> branch{' '}
                      <span className="font-mono text-foreground">{branchName}</span>
                    </div>
                  ) : null}
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => openWorkspace('changes')}
                    >
                      <GitCompare className="h-4 w-4" /> Review changes
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => openWorkspace('editor')}
                    >
                      <Code2 className="h-4 w-4" /> Open editor
                    </Button>
                  </div>
                </section>
              ) : null}

              {/* Session output */}
              <section className="rounded-xl border bg-background p-4 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-semibold">
                    <ClipboardCheck className="h-4 w-4 text-muted-foreground" /> Session output
                  </h2>
                </div>
                {!output && sessionActive ? (
                  <EmptyState icon={Loader2} title="Working…">
                    Results appear here when the run completes. Follow live progress in the
                    timeline.
                  </EmptyState>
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
                    {workspace.llm_model || workspace.llm_provider ? (
                      <Field label="Model">
                        <span className="font-mono text-xs">
                          {workspace.llm_model || '—'}
                          {workspace.llm_provider ? ` (${workspace.llm_provider})` : ''}
                        </span>
                      </Field>
                    ) : null}
                    <JsonBlock value={output} />
                  </div>
                ) : null}
              </section>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <section className="rounded-xl border bg-background p-4 shadow-sm">
              <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
                <Layers className="h-4 w-4 text-muted-foreground" /> Context used
              </h2>
              <div className="max-h-64 overflow-y-auto">
                {contextBundles.length > 0 ? (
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
                ) : pipeline.filesRead.length > 0 || pipeline.filesEdited.length > 0 ? (
                  <div>
                    <div className="mb-2 text-xs text-muted-foreground">
                      {pipeline.filesRead.length} file{pipeline.filesRead.length === 1 ? '' : 's'}{' '}
                      read · {pipeline.filesEdited.length} edited
                    </div>
                    <ul className="space-y-1.5">
                      {[...new Set([...pipeline.filesEdited, ...pipeline.filesRead])].map((f) => {
                        const edited = pipeline.filesEdited.includes(f);
                        return (
                          <li key={f} className="flex items-center gap-2">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1 truncate font-mono text-xs" title={f}>
                              {f}
                            </span>
                            {edited ? (
                              <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                                edited
                              </span>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : (
                  <EmptyState icon={PackageOpen} title="No context bundle yet">
                    Retrieved files and snippets appear here once the agent reads code.
                  </EmptyState>
                )}
              </div>
            </section>

            <section className="rounded-xl border bg-background p-4 shadow-sm">
              <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
                <ShieldCheck className="h-4 w-4 text-muted-foreground" /> RCA evidence
              </h2>
              <div className="max-h-64 overflow-y-auto">
                {evidenceItems.length > 0 ? (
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
                ) : pipeline.commands.length > 0 ? (
                  <div>
                    <div className="mb-2 text-xs text-muted-foreground">
                      Commands the agent ran to reproduce / verify
                    </div>
                    <ul className="space-y-1.5">
                      {pipeline.commands.map((c, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Terminal className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          <code className="min-w-0 flex-1 break-words rounded bg-muted px-1.5 py-1 font-mono text-xs">
                            {c.command}
                          </code>
                          {c.time ? (
                            <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                              {c.time}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <EmptyState icon={SearchX} title="No root cause yet">
                    Evidence is collected as the agent reproduces and isolates the failure.
                  </EmptyState>
                )}
              </div>
            </section>
          </div>
        </>
      )}

      {isFix ? (
        <PulseWorkspaceDrawer
          open={workspaceOpen}
          onClose={() => setWorkspaceOpen(false)}
          sessionId={sessionId}
          branch={branchName}
          state={workspaceState}
          initialTab={workspaceTab}
          pulseId={workspacePulseId || undefined}
          workspacePath={!workspacePulseId && hasLiveIde ? sessionIdeWorkspacePath : undefined}
          label={sessionId}
          newTabHref={workspaceHref || undefined}
          onRetry={() =>
            queryClient.invalidateQueries({ queryKey: ['pulse', 'session-detail', sessionId] })
          }
        />
      ) : null}
    </div>
  );
}
