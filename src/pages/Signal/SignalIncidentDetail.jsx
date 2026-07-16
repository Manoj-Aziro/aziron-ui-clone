import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BellOff,
  BookOpen,
  Bot,
  Check,
  CircleDot,
  DatabaseZap,
  FileText,
  GitMerge,
  History,
  ExternalLink,
  LoaderCircle,
  MessageSquarePlus,
  RotateCcw,
  Ticket,
  UserRound,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { cn } from '@/lib/utils';
import { ago, hhmmss } from '@/lib/signal/format';
import { buildAiIncidentBrief } from '@/lib/signal/aiIncidentBrief';
import { buildResolutionAssurance, canReopenFromAssurance } from '@/lib/signal/resolutionAssurance';
import { SeverityBadge, StateBadge } from '@/components/signal/atoms';
import StateStepper from '@/components/signal/StateStepper';
import CorrelationTimeline from '@/components/signal/CorrelationTimeline';
import RcaPanel from '@/components/signal/RcaPanel';
import AgentLoop from '@/components/signal/AgentLoop';
import AiIncidentCommand from '@/components/signal/AiIncidentCommand';
import { deriveIncidentClaimVerdict } from '@/components/signal/signalReferenceState';
import ResolutionLearningCard from '@/components/signal/ResolutionLearningCard';
import { useSignalIncidentDetail } from '@/pages/Signal/hooks/useSignalIncidentDetail';
import { useSignalRuntime } from '@/pages/Signal/SignalRuntimeContext';

function Panel({ icon: Icon, title, right, children, className }) {
  return (
    <section className={cn('overflow-hidden rounded-xl border border-border bg-card', className)}>
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        {Icon ? <Icon className="h-4 w-4 text-primary" /> : null}
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {right ? <span className="ml-auto">{right}</span> : null}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function StatCell({ label, value, sub, valueClass }) {
  return (
    <div className="border-r border-border bg-card px-4 py-3 last:border-r-0">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className={cn('mt-0.5 font-mono text-lg font-bold text-foreground', valueClass)}>
        {value}
        {sub ? (
          <span className="ml-1 text-[10px] font-normal text-muted-foreground">{sub}</span>
        ) : null}
      </div>
    </div>
  );
}

function ActionStatus({ action }) {
  const tone =
    action.status === 'verified'
      ? 'text-emerald-600 dark:text-emerald-400'
      : action.status === 'failed'
        ? 'text-destructive'
        : 'text-amber-600 dark:text-amber-400';
  return (
    <span className={cn('text-[10.5px] font-bold', tone)}>
      {action.name}: {action.status}
      {action.status === 'verifying' && action.verify_by
        ? ` until ${hhmmss(action.verify_by)}`
        : ''}
    </span>
  );
}

function RecoveryAssuranceBadge({ assurance }) {
  const success = assurance.tone === 'success';
  const danger = assurance.tone === 'danger';
  const Icon = success ? Check : AlertTriangle;
  return (
    <span
      aria-label={`Recovery assurance: ${assurance.label}`}
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        success
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
          : danger
            ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300'
            : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
      )}
    >
      <Icon aria-hidden="true" className="h-3 w-3" />
      {assurance.label}
    </span>
  );
}

const HUMAN_INTAKE_SOURCES = new Set(['api', 'jira', 'manual', 'slack', 'teams', 'ui', 'user']);
const TELEMETRY_SOURCES = new Set([
  'alertmanager',
  'canvas',
  'cloudtrail',
  'cloudwatch',
  'datadog',
  'eks',
  'eventbridge',
  'eventexplorer',
  'fluentbit',
  'go-mcp',
  'gomcp',
  'grafana',
  'jenkins',
  'kubernetes',
  'loki',
  'prometheus',
  'pulse',
  'tempo',
]);

const INCIDENT_FEEDBACK_OPTIONS = [
  { kind: 'useful', label: 'Useful correlation' },
  { kind: 'false_positive', label: 'False positive' },
  { kind: 'false_merge', label: 'False merge' },
  { kind: 'false_split', label: 'False split' },
];

const incidentFeedbackLabel = (kind) =>
  INCIDENT_FEEDBACK_OPTIONS.find((option) => option.kind === kind)?.label ||
  String(kind || 'Feedback').replaceAll('_', ' ');

const sourceKey = (source) =>
  String(typeof source === 'string' ? source : source?.key || source?.source || source?.name || '')
    .trim()
    .toLowerCase();

const isSyntheticIncident = (incident) =>
  String(incident?.data_origin || '').toLowerCase() === 'synthetic';

const isLegacyUnverifiedIncident = (incident) => {
  const events = Array.isArray(incident?.events) ? incident.events : [];
  return (
    incident?.jira?.simulated === true &&
    events.length > 0 &&
    events.every((event) => !event?.fingerprint && !event?.external_id)
  );
};

const isUncorroboratedManualIncident = (incident) => {
  const sources = (incident.sources || []).map(sourceKey).filter(Boolean);
  const hasHumanEvent = (incident.events || []).some((event) => {
    const eventType = String(event?.event_type || event?.type || '').toLowerCase();
    return eventType === 'userreport' || HUMAN_INTAKE_SOURCES.has(sourceKey(event?.source));
  });
  const isDeclared = Boolean(incident.origin) || hasHumanEvent || sources.includes('ui');
  const hasTelemetry = sources.some((source) => TELEMETRY_SOURCES.has(source));
  return (
    !isSyntheticIncident(incident) &&
    isDeclared &&
    !hasTelemetry &&
    buildAiIncidentBrief(incident).evidenceSupporting === 0
  );
};

function IncidentProvenance({ incident, instance }) {
  const sources = (incident.sources || []).map(sourceKey).filter(Boolean);
  const telemetrySources = sources.filter((source) => TELEMETRY_SOURCES.has(source));
  const hasHumanEvent = (incident.events || []).some((event) => {
    const eventType = String(event?.event_type || event?.type || '').toLowerCase();
    return eventType === 'userreport' || HUMAN_INTAKE_SOURCES.has(sourceKey(event?.source));
  });
  const isSynthetic = isSyntheticIncident(incident);
  const isLegacyUnverified = isLegacyUnverifiedIncident(incident);
  const isDeclared = Boolean(incident.origin) || hasHumanEvent || sources.includes('ui');
  const hasTelemetry = telemetrySources.length > 0;
  const evidence = buildAiIncidentBrief(incident);
  const instanceLabel = instance || 'unknown Signal instance';
  const environment = incident.environment || 'unknown environment';
  const eventCount = Number(incident.event_count) || (incident.events || []).length;
  const declaredVia =
    typeof incident.origin === 'object' && incident.origin?.channel
      ? incident.origin.channel
      : sources.find((source) => HUMAN_INTAKE_SOURCES.has(source)) || 'manual intake';

  let title;
  let summary;
  let tone;
  let Icon;

  if (isSynthetic) {
    title = 'Synthetic lab incident · not live operational data';
    summary =
      'This record was generated by the Demo Lab. It is isolated from live incidents, KPIs, and alert-quality calculations.';
    tone = 'border-amber-300/60 bg-amber-500/10';
    Icon = AlertTriangle;
  } else if (isLegacyUnverified) {
    title = 'Legacy record · provenance unverified';
    summary =
      'This record predates durable normalized event identity and its Jira delivery was simulated. Its source labels alone cannot prove whether it came from fixtures or live telemetry; inspect the event payloads before treating it as outage evidence.';
    tone = 'border-slate-300/60 bg-slate-500/10';
    Icon = AlertTriangle;
  } else if (isDeclared && hasTelemetry) {
    title = 'Manually declared · telemetry attached';
    summary = `This incident began through ${declaredVia}. Signal has also linked system events from ${telemetrySources.join(', ')}; inspect those events and provider results before accepting the RCA.`;
    tone = 'border-blue-300/60 bg-blue-500/10';
    Icon = CircleDot;
  } else if (isDeclared) {
    title = 'Manually declared · not telemetry-detected';
    summary = `This record began through ${declaredVia}. The response plan below is advisory workflow content; it does not prove that an outage occurred.`;
    tone = 'border-amber-300/60 bg-amber-500/10';
    Icon = UserRound;
  } else if (hasTelemetry) {
    title = 'Telemetry-detected incident';
    summary = `Signal created this incident from normalized system events received from ${telemetrySources.join(', ')}. Open the event timeline and evidence results to validate impact and cause.`;
    tone = 'border-emerald-300/60 bg-emerald-500/10';
    Icon = CircleDot;
  } else {
    title = 'Incident provenance not verified';
    summary =
      'Signal did not record a recognized manual or telemetry source. Verify the normalized events before treating this record as a live incident.';
    tone = 'border-border bg-muted/30';
    Icon = AlertTriangle;
  }

  const evidenceLabel =
    evidence.evidenceSupporting > 0
      ? `${evidence.evidenceSupporting} corroborating provider result${evidence.evidenceSupporting === 1 ? '' : 's'}`
      : evidence.evidenceTotal > 0
        ? `0 corroborating of ${evidence.evidenceTotal} provider records`
        : 'No provider evidence recorded';

  return (
    <section aria-label="Incident provenance" className={cn('rounded-xl border p-4', tone)}>
      <div className="flex items-start gap-3">
        <Icon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-foreground" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-foreground">{title}</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{summary}</p>
          <div className="mt-3 flex flex-wrap gap-2 font-mono text-[10px] text-muted-foreground">
            <span className="rounded border border-current/15 bg-background/70 px-2 py-1">
              instance: {instanceLabel}
            </span>
            <span className="rounded border border-current/15 bg-background/70 px-2 py-1">
              environment: {environment}
            </span>
            <span className="rounded border border-current/15 bg-background/70 px-2 py-1">
              {eventCount} event{eventCount === 1 ? '' : 's'}
            </span>
            <span className="rounded border border-current/15 bg-background/70 px-2 py-1">
              sources: {sources.length ? sources.join(', ') : 'none recorded'}
            </span>
            <span className="rounded border border-current/15 bg-background/70 px-2 py-1">
              evidence: {evidenceLabel}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-20 w-full rounded-xl" />
      <Skeleton className="h-16 w-full rounded-xl" />
      <div className="grid grid-cols-2 gap-px sm:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Skeleton className="h-96 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    </div>
  );
}

// SignalIncidentDetail — the full incident view: state stepper, correlation
// timeline, RCA panel (confidence ring + evidence + remediation), agent loop,
// Jira ticket, similar incidents, and coordinated response controls. Signal is
// intentionally read-only toward infrastructure: runbooks and recommendations
// replace restart/scale/rollback execution.
export default function SignalIncidentDetail() {
  const { id } = useParams();
  const { role, meta } = useSignalRuntime();
  const canRespond = role === 'admin' || role === 'responder';
  const {
    incident,
    loading,
    error,
    actionError,
    pendingAction,
    postmortem,
    postmortemLoading,
    postmortemError,
    responsePlan,
    responsePlanHistory,
    responsePlanLoading,
    responsePlanError,
    decisionPack,
    decisionPackHistory,
    decisionPackLoading,
    decisionPackError,
    resolutionGate,
    resolutionLearning,
    resolutionLearningLoading,
    resolutionLearningError,
    ack,
    assign,
    addNote,
    addFeedback,
    refreshEvidence,
    refreshResponsePlan,
    refreshDecisionPack,
    reviewResponseDecision,
    recordResolutionOutcome,
    reloadResolutionLearning,
    loadPostmortem,
    resolve,
    overrideResolve,
    reopen,
    reload,
  } = useSignalIncidentDetail(id);
  const [ownerDraft, setOwnerDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [feedbackKind, setFeedbackKind] = useState('useful');
  const [feedbackNote, setFeedbackNote] = useState('');
  const [postmortemOpen, setPostmortemOpen] = useState(false);
  const [resolveOpen, setResolveOpen] = useState(false);
  const [showOverride, setShowOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  const showPostmortem = () => {
    setPostmortemOpen(true);
    loadPostmortem();
  };

  const submitAssignment = async (event) => {
    event.preventDefault();
    if (await assign(ownerDraft)) setOwnerDraft('');
  };

  const submitNote = async (event) => {
    event.preventDefault();
    if (await addNote(noteDraft)) setNoteDraft('');
  };

  const submitFeedback = async (event) => {
    event.preventDefault();
    if (await addFeedback(feedbackKind, feedbackNote)) {
      setFeedbackKind('useful');
      setFeedbackNote('');
    }
  };

  const changeResolveOpen = (open) => {
    setResolveOpen(open);
    if (!open) {
      setShowOverride(false);
      setOverrideReason('');
    }
  };

  const attemptResolve = async () => {
    const result = await resolve();
    if (result?.ok) {
      changeResolveOpen(false);
      return;
    }
    if (result?.blocked) setShowOverride(true);
  };

  const submitOverride = async (event) => {
    event.preventDefault();
    const result = await overrideResolve(overrideReason);
    if (result?.ok) changeResolveOpen(false);
  };

  const changeReopenOpen = (open) => {
    setReopenOpen(open);
    if (!open) setReopenReason('');
  };

  const submitReopen = async (event) => {
    event.preventDefault();
    const result = await reopen(reopenReason);
    if (result?.ok) changeReopenOpen(false);
  };

  if (loading && !incident) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <DetailSkeleton />
      </section>
    );
  }

  if (!incident) {
    return (
      <section className="space-y-6 px-4 py-6 lg:px-8">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <DatabaseZap className="h-5 w-5" />
            </EmptyMedia>
            <EmptyTitle>Incident not found</EmptyTitle>
            <EmptyDescription>{error?.message || `No incident with id ${id}.`}</EmptyDescription>
          </EmptyHeader>
          <div className="mt-4 flex gap-2">
            <Button variant="outline" onClick={reload}>
              Retry
            </Button>
            <Button asChild>
              <Link to="/signal/incidents">Back to incidents</Link>
            </Button>
          </div>
        </Empty>
      </section>
    );
  }

  const d = incident;
  const rca = d.rca || {};
  const isResolved = d.state === 'RESOLVED';
  const sources = d.sources || [];
  const runbookUrl = d.runbook_url || rca.runbook_url || rca.remediation?.runbook_url;
  const recoveryAssurance = buildResolutionAssurance(d, responsePlan, resolutionGate);
  const claimVerdict = deriveIncidentClaimVerdict(d, responsePlan);
  const canReopen = canRespond && canReopenFromAssurance(d, recoveryAssurance);
  const collapseAdvisoryPlan = isUncorroboratedManualIncident(d);
  const incidentCommand = (
    <AiIncidentCommand
      incident={d}
      claimVerdict={claimVerdict}
      responsePlan={responsePlan}
      responsePlanHistory={responsePlanHistory}
      responsePlanLoading={responsePlanLoading}
      responsePlanError={responsePlanError}
      decisionPack={decisionPack}
      decisionPackHistory={decisionPackHistory}
      decisionPackLoading={decisionPackLoading}
      decisionPackError={decisionPackError}
      canRespond={canRespond}
      onRefresh={refreshResponsePlan}
      onRefreshDecisionPack={refreshDecisionPack}
      onReview={reviewResponseDecision}
      pendingAction={pendingAction}
    />
  );

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      {/* header */}
      <header className="flex flex-wrap items-start gap-3">
        <Button variant="outline" size="icon" asChild aria-label="Back to incidents">
          <Link to="/signal/incidents">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-destructive/10 text-destructive">
          <DatabaseZap className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold text-foreground">{d.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
            <span className="font-mono">{d.id}</span>
            <SeverityBadge severity={d.severity} />
            <span
              aria-label={`Workflow state: ${d.state}`}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-1 py-0.5"
            >
              <span className="text-[8px] font-bold uppercase tracking-wide text-muted-foreground">
                Workflow
              </span>
              <StateBadge state={d.state} className="border-0 px-1 py-0" />
            </span>
            <RecoveryAssuranceBadge assurance={recoveryAssurance} />
            {isSyntheticIncident(d) ? (
              <span className="rounded border border-amber-300/60 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                Synthetic · excluded from live KPIs
              </span>
            ) : null}
            {isLegacyUnverifiedIncident(d) ? (
              <span className="rounded border border-slate-300/60 bg-slate-500/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                Legacy record · provenance unverified
              </span>
            ) : null}
            <span>
              opened <b className="text-foreground">{hhmmss(d.opened_at)}</b> · last event{' '}
              {ago(d.last_event_at)}
            </span>
            {d.jira ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
                <Ticket className="h-3 w-3" />
                {d.jira.key}
                {d.jira.simulated ? ' · simulated' : ''}
              </span>
            ) : null}
            {d.origin ? (
              <span className="rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300">
                declared via {d.origin.channel} · {d.origin.reporter}
              </span>
            ) : null}
            {d.suggested_owner ? (
              <span className="text-[10.5px] font-bold text-violet-600 dark:text-violet-400">
                → {d.suggested_owner}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={showPostmortem}
            disabled={postmortemLoading}
          >
            {postmortemLoading ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <FileText className="h-4 w-4" />
            )}
            Postmortem
          </Button>
          {d.acked_by ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Check className="h-3.5 w-3.5" />
              acked · {d.acked_by}
            </span>
          ) : canRespond ? (
            <Button variant="outline" size="sm" onClick={ack} disabled={pendingAction === 'ack'}>
              <BellOff className="h-4 w-4" />
              Ack
            </Button>
          ) : (
            <span className="rounded-md border border-border px-2.5 py-1.5 text-xs text-muted-foreground">
              Read-only access
            </span>
          )}
          {!isResolved && canRespond ? (
            <Button size="sm" onClick={() => setResolveOpen(true)}>
              <Check className="h-4 w-4" />
              Resolve
            </Button>
          ) : null}
          {canReopen ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReopenOpen(true)}
              disabled={pendingAction === 'reopen'}
            >
              {pendingAction === 'reopen' ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              Reopen for investigation
            </Button>
          ) : null}
        </div>
      </header>

      <IncidentProvenance incident={d} instance={meta?.instance_id || meta?.instance} />

      <Dialog open={reopenOpen} onOpenChange={changeReopenOpen}>
        <DialogContent className="max-w-xl">
          <form onSubmit={submitReopen}>
            <DialogHeader>
              <DialogTitle>Reopen incident · {d.id}</DialogTitle>
              <DialogDescription>
                Workflow state is resolved, but {recoveryAssurance.label.toLowerCase()}. Reopening
                records a new human decision; Signal does not execute infrastructure changes.
              </DialogDescription>
            </DialogHeader>
            <div className="my-4 rounded-lg border border-amber-300/60 bg-amber-500/10 p-3">
              <div className="text-xs font-bold text-foreground">{recoveryAssurance.label}</div>
              <p className="mt-1 text-[10.5px] text-muted-foreground">
                {recoveryAssurance.summary}
              </p>
            </div>
            <label
              htmlFor="signal-reopen-reason"
              className="block text-xs font-medium text-foreground"
            >
              Reopen reason
            </label>
            <Textarea
              id="signal-reopen-reason"
              value={reopenReason}
              onChange={(event) => setReopenReason(event.target.value)}
              placeholder="Describe the missing, contradictory, or expired recovery evidence"
              className="mt-1 min-h-24"
            />
            <DialogFooter className="mt-4 border-t border-border pt-3">
              <Button type="button" variant="outline" onClick={() => changeReopenOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!reopenReason.trim() || pendingAction === 'reopen'}>
                {pendingAction === 'reopen' ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw className="h-4 w-4" />
                )}
                Reopen incident
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={postmortemOpen} onOpenChange={setPostmortemOpen}>
        <DialogContent className="max-w-4xl" bodyClassName="min-h-0 overflow-hidden">
          <DialogHeader>
            <DialogTitle>Postmortem · {d.id}</DialogTitle>
            <DialogDescription>
              Retrieved through the authenticated Signal gateway for this tenant.
            </DialogDescription>
          </DialogHeader>
          {postmortemLoading ? (
            <div className="grid min-h-64 place-items-center" aria-label="Loading postmortem">
              <LoaderCircle className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : postmortemError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              {postmortemError.message || 'Failed to load postmortem'}
              <Button variant="outline" size="sm" className="mt-3 block" onClick={loadPostmortem}>
                Retry
              </Button>
            </div>
          ) : (
            <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/30 p-4 font-mono text-xs leading-relaxed text-foreground">
              {postmortem || 'No postmortem content is available yet.'}
            </pre>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={resolveOpen} onOpenChange={changeResolveOpen}>
        <DialogContent className="max-w-2xl" bodyClassName="min-h-0 overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Resolution evidence gate · {d.id}</DialogTitle>
            <DialogDescription>
              Signal will attempt the normal evidence-gated close first. An override is available
              only after the backend rejects that attempt and always requires an audit reason.
            </DialogDescription>
          </DialogHeader>

          {resolutionGate || responsePlan?.resolution_gate ? (
            <div className="space-y-3">
              {(() => {
                const gate = resolutionGate || responsePlan.resolution_gate;
                return (
                  <>
                    <div
                      className={cn(
                        'rounded-lg border p-3',
                        gate.can_resolve
                          ? 'border-emerald-300/60 bg-emerald-500/10'
                          : 'border-amber-300/60 bg-amber-500/10'
                      )}
                    >
                      <div className="flex items-center gap-2">
                        {gate.can_resolve ? (
                          <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                        )}
                        <span className="text-xs font-bold text-foreground">
                          {gate.status?.replaceAll('_', ' ') || 'not evaluated'}
                        </span>
                      </div>
                      <p className="mt-1 text-[10.5px] text-muted-foreground">{gate.reason}</p>
                    </div>

                    <div className="space-y-2" aria-label="Recovery checks">
                      {(gate.checks || []).map((check) => (
                        <div
                          key={check.id}
                          className="rounded-lg border border-border bg-card px-3 py-2"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-semibold text-foreground">
                              {check.title}
                            </span>
                            <span
                              className={cn(
                                'ml-auto rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase',
                                check.status === 'passed'
                                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                              )}
                            >
                              {check.status}
                            </span>
                          </div>
                          <p className="mt-1 text-[10px] text-muted-foreground">{check.detail}</p>
                          {check.evidence_ref ? (
                            <p className="mt-1 font-mono text-[9px] text-muted-foreground">
                              evidence: {check.evidence_ref}
                            </p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </>
                );
              })()}
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-muted/30 p-4 text-xs text-muted-foreground">
              The response plan has not loaded yet. The backend will still evaluate all recovery
              checks when you attempt resolution.
            </div>
          )}

          {showOverride &&
          canRespond &&
          (resolutionGate || responsePlan?.resolution_gate)?.override_allowed ? (
            <form
              onSubmit={submitOverride}
              className="rounded-lg border border-destructive/30 bg-destructive/5 p-3"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-destructive">
                <AlertTriangle className="h-4 w-4" /> Audited override
              </div>
              <p className="mt-1 text-[10.5px] text-muted-foreground">
                This closes the incident without recovery proof. Signal records your identity and
                reason but performs no infrastructure action.
              </p>
              <label
                htmlFor="signal-resolution-override-reason"
                className="mt-3 block text-xs font-medium text-foreground"
              >
                Override reason
              </label>
              <Textarea
                id="signal-resolution-override-reason"
                value={overrideReason}
                onChange={(event) => setOverrideReason(event.target.value)}
                placeholder="Explain why operational closure is necessary despite missing recovery evidence"
                className="mt-1 min-h-20"
              />
              <div className="mt-2 flex justify-end">
                <Button
                  type="submit"
                  variant="destructive"
                  size="sm"
                  disabled={!overrideReason.trim() || pendingAction === 'resolve-override'}
                >
                  {pendingAction === 'resolve-override' ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <AlertTriangle className="h-4 w-4" />
                  )}
                  Resolve with override
                </Button>
              </div>
            </form>
          ) : null}

          <DialogFooter className="border-t border-border pt-3">
            <Button type="button" variant="outline" onClick={() => changeResolveOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={attemptResolve}
              disabled={pendingAction === 'resolve' || pendingAction === 'resolve-override'}
            >
              {pendingAction === 'resolve' ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Attempt evidence-gated resolve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* lifecycle stepper */}
      <StateStepper incident={d} />

      {collapseAdvisoryPlan ? (
        <details className="group overflow-hidden rounded-xl border border-amber-300/60 bg-card">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 marker:hidden">
            <BookOpen className="h-4 w-4 text-amber-600 dark:text-amber-300" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-foreground">
                Advisory response plan · no telemetry corroboration
              </div>
              <div className="text-[10.5px] text-muted-foreground">
                Collapsed because this incident is manual-only. Open it for suggested checks, not
                proof of an outage.
              </div>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wide text-amber-700 group-open:hidden dark:text-amber-300">
              Open
            </span>
            <span className="hidden text-[10px] font-bold uppercase tracking-wide text-muted-foreground group-open:inline">
              Close
            </span>
          </summary>
          <div className="border-t border-border p-3">{incidentCommand}</div>
        </details>
      ) : (
        incidentCommand
      )}

      <ResolutionLearningCard
        incident={d}
        learning={resolutionLearning}
        loading={resolutionLearningLoading}
        error={resolutionLearningError}
        canRecord={canRespond}
        onRetry={reloadResolutionLearning}
        onRecord={recordResolutionOutcome}
        pending={pendingAction === 'resolution-learning'}
      />

      {/* coordination-only response guidance */}
      {!isResolved || (d.actions || []).length || actionError ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
          <BookOpen className="h-4 w-4 text-primary" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-foreground">Recommended response</div>
            <div className="text-xs text-muted-foreground">
              {d.change_anchor
                ? `Review change ${d.change_anchor.ref} on ${d.change_anchor.service || 'the affected service'} and follow the owned runbook.`
                : 'Validate the cited evidence and follow the service runbook. Signal will not mutate infrastructure.'}
            </div>
          </div>
          {runbookUrl ? (
            <Button variant="outline" size="sm" asChild>
              <a href={runbookUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" />
                Open runbook
              </a>
            </Button>
          ) : null}
          {actionError ? (
            <span className="text-[10.5px] font-semibold text-destructive">{actionError}</span>
          ) : null}
          {(d.actions || []).map((action, i) => (
            <ActionStatus key={`${action.name}-${i}`} action={action} />
          ))}
        </div>
      ) : null}

      <Panel
        icon={UserRound}
        title="Response coordination"
        right={
          <span className="text-[10px] text-muted-foreground">
            {d.owner ? `owned by ${d.owner}` : 'unassigned'}
          </span>
        }
      >
        {canRespond ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <form onSubmit={submitAssignment}>
              <label
                htmlFor="signal-incident-owner"
                className="mb-1.5 block text-xs font-medium text-foreground"
              >
                Assign owner
              </label>
              <div className="flex gap-2">
                <Input
                  id="signal-incident-owner"
                  value={ownerDraft}
                  onChange={(event) => setOwnerDraft(event.target.value)}
                  placeholder={d.owner || d.suggested_owner || 'Team or operator'}
                />
                <Button
                  type="submit"
                  variant="outline"
                  disabled={!ownerDraft.trim() || pendingAction === 'assign'}
                >
                  <UserRound className="h-4 w-4" />
                  Assign
                </Button>
              </div>
            </form>
            <form onSubmit={submitNote}>
              <label
                htmlFor="signal-incident-note"
                className="mb-1.5 block text-xs font-medium text-foreground"
              >
                Add operator note
              </label>
              <Textarea
                id="signal-incident-note"
                value={noteDraft}
                onChange={(event) => setNoteDraft(event.target.value)}
                placeholder="Record evidence, a decision, or handoff context…"
                className="min-h-20"
              />
              <div className="mt-2 flex justify-end">
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  disabled={!noteDraft.trim() || pendingAction === 'note'}
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  Add note
                </Button>
              </div>
            </form>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Viewer access can inspect ownership and notes; responders can update them.
          </p>
        )}

        <div className="mt-4 border-t border-border pt-3">
          <h3 className="text-xs font-semibold text-foreground">Operator notes</h3>
          {(d.notes || []).length ? (
            <div className="mt-2 space-y-2">
              {d.notes.map((note, index) => (
                <div
                  key={`${note.at || 'note'}-${index}`}
                  className="rounded-lg border border-border bg-background px-3 py-2"
                >
                  <div className="font-mono text-[9.5px] text-muted-foreground">
                    {note.by || 'unknown actor'} · {hhmmss(note.at)}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[12px] text-foreground">
                    {note.text}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">No operator notes yet.</p>
          )}
        </div>
      </Panel>

      <Panel
        icon={MessageSquarePlus}
        title="Incident quality feedback"
        right={
          <span className="text-[10px] text-muted-foreground">
            {(d.feedback || []).length} recorded
          </span>
        }
      >
        <p className="text-xs leading-relaxed text-muted-foreground">
          Record whether Signal created the right incident boundary. Feedback is audited operator
          input for alert-quality and correlation proposals; it never changes a live rule by itself.
        </p>
        {canRespond ? (
          <form onSubmit={submitFeedback} className="mt-3">
            <div
              role="radiogroup"
              aria-label="Incident feedback classification"
              className="flex flex-wrap gap-2"
            >
              {INCIDENT_FEEDBACK_OPTIONS.map((option) => (
                <Button
                  key={option.kind}
                  type="button"
                  size="sm"
                  variant={feedbackKind === option.kind ? 'default' : 'outline'}
                  role="radio"
                  aria-checked={feedbackKind === option.kind}
                  onClick={() => setFeedbackKind(option.kind)}
                >
                  {option.label}
                </Button>
              ))}
            </div>
            <label
              htmlFor="signal-incident-feedback-note"
              className="mt-3 block text-xs font-medium text-foreground"
            >
              Feedback note (optional)
            </label>
            <Textarea
              id="signal-incident-feedback-note"
              value={feedbackNote}
              onChange={(event) => setFeedbackNote(event.target.value)}
              placeholder="What should Signal preserve or change in future correlation?"
              className="mt-1 min-h-20"
              maxLength={2000}
            />
            <div className="mt-2 flex justify-end">
              <Button type="submit" size="sm" disabled={pendingAction === 'feedback'}>
                {pendingAction === 'feedback' ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <MessageSquarePlus className="h-4 w-4" />
                )}
                Record feedback
              </Button>
            </div>
          </form>
        ) : (
          <p className="mt-3 text-xs text-muted-foreground">
            Viewer access can inspect feedback; responders can append it.
          </p>
        )}

        {(d.feedback || []).length ? (
          <div
            className="mt-4 space-y-2 border-t border-border pt-3"
            aria-label="Recorded incident feedback"
          >
            {d.feedback.map((feedback, index) => (
              <div
                key={`${feedback.at || 'feedback'}-${index}`}
                className="rounded-lg border border-border bg-background px-3 py-2"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-foreground">
                    {incidentFeedbackLabel(feedback.kind)}
                  </span>
                  <span className="font-mono text-[9.5px] text-muted-foreground">
                    {feedback.by || 'unknown actor'} · {hhmmss(feedback.at)}
                  </span>
                </div>
                {feedback.note ? (
                  <p className="mt-1 whitespace-pre-wrap text-[12px] text-foreground">
                    {feedback.note}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
            No incident quality feedback recorded yet.
          </p>
        )}
      </Panel>

      {/* stat strip */}
      <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-5">
        <StatCell label="Correlated events" value={d.event_count ?? 0} />
        <StatCell label="Sources involved" value={sources.length} sub="of 9" />
        <StatCell
          label="RCA claim"
          value={claimVerdict}
          sub={
            Number.isFinite(Number(rca.confidence)) ? `model score ${rca.confidence}%` : undefined
          }
          valueClass={
            claimVerdict === 'supported'
              ? 'text-emerald-600 dark:text-emerald-400'
              : claimVerdict === 'contradicted'
                ? 'text-red-600 dark:text-red-400'
                : 'text-amber-600 dark:text-amber-400'
          }
        />
        <StatCell label="Alerts suppressed" value={d.suppressed_count ?? 0} sub="→ 1 ticket" />
        <StatCell label="Reopens" value={d.reopen_count ?? 0} sub="0 duplicates" />
      </div>

      {/* two-column body */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* left: correlation timeline, similar, lifecycle */}
        <div className="space-y-5">
          <Panel
            icon={GitMerge}
            title="Correlation timeline"
            right={<span className="text-[10px] text-muted-foreground">oldest first</span>}
          >
            <CorrelationTimeline events={d.events} />
          </Panel>

          {(d.similar || []).length ? (
            <Panel
              icon={History}
              title="Similar past incidents"
              right={<span className="text-[10px] text-muted-foreground">incident memory</span>}
            >
              <div className="space-y-2">
                {d.similar.map((sim) => (
                  <Link
                    key={sim.id}
                    to={`/signal/incidents/${sim.id}`}
                    className="flex gap-2 rounded-lg border border-border bg-background px-3 py-2 text-[12px] transition-colors hover:bg-accent/40"
                  >
                    <History className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
                    <span>
                      <b className="text-foreground">
                        {Math.round((sim.score || 0) * 100)}% similar
                      </b>{' '}
                      — {sim.id}: {sim.title}
                      {sim.outcome ? (
                        <span className="block text-muted-foreground">{sim.outcome}</span>
                      ) : null}
                    </span>
                  </Link>
                ))}
              </div>
            </Panel>
          ) : null}

          <Panel icon={CircleDot} title="Lifecycle">
            {(d.lifecycle || []).length ? (
              <div className="space-y-2">
                {d.lifecycle.map((node, i) => (
                  <div key={i} className="flex gap-2 text-[12px] text-muted-foreground">
                    <CircleDot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                    <span>
                      <b className="text-foreground">
                        {node.from} → {node.to}
                      </b>{' '}
                      — {node.why}{' '}
                      <span className="font-mono text-[10px]">· {hhmmss(node.at)}</span>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-muted-foreground">—</div>
            )}
          </Panel>
        </div>

        {/* right: RCA, agent loop, jira */}
        <div className="space-y-5">
          <RcaPanel
            incident={d}
            claimVerdict={claimVerdict}
            canRefresh={canRespond}
            onRefresh={refreshEvidence}
            refreshing={pendingAction === 'evidence'}
          />

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <Panel
              icon={Bot}
              title="Agent loop"
              right={<span className="text-[10px] text-muted-foreground">recorded live</span>}
            >
              <AgentLoop steps={d.agent_loop} />
            </Panel>

            <Panel
              icon={Ticket}
              title="Jira ticket"
              right={
                d.jira ? (
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {d.jira.key}
                    {d.jira.simulated ? ' · simulated' : ''}
                  </span>
                ) : null
              }
            >
              {d.jira ? (
                <pre className="max-h-[430px] overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-slate-950 px-3 py-3 font-mono text-[10.8px] leading-relaxed text-slate-200">
                  {d.jira.body || ''}
                  {d.jira.comments && d.jira.comments.length
                    ? `\n\n--- comments ---\n${d.jira.comments.join('\n')}`
                    : ''}
                </pre>
              ) : (
                <div className="text-xs text-muted-foreground">No ticket.</div>
              )}
            </Panel>
          </div>
        </div>
      </div>
    </section>
  );
}
