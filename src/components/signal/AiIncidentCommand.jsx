import { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  History,
  LoaderCircle,
  RefreshCcw,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
  UserRound,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { hhmmss } from '@/lib/signal/format';
import { buildAiIncidentBrief } from '@/lib/signal/aiIncidentBrief';
import { buildResolutionAssurance } from '@/lib/signal/resolutionAssurance';
import { normalizeResponsePlan } from '@/lib/signal/responsePlan';
import SignalReference, { SignalReferenceProvider } from '@/components/signal/SignalReference';
import {
  deriveIncidentClaimVerdict,
  referencesResolve,
  useSignalClaimVerdict,
  useSignalReferenceIncident,
} from '@/components/signal/signalReferenceState';

const tierIcon = {
  L1: ClipboardCheck,
  L2: SearchCheck,
  L3: ShieldCheck,
};

const gateCopy = {
  ready: ['Recovery evidence ready', 'All catalog-owned recovery checks passed.'],
  blocked: ['Resolution blocked', 'Recovery has not been corroborated by the required checks.'],
  closed_verified: ['Closed with recovery proof', 'Closure cites a verified recovery decision.'],
  closed_override: [
    'Closed by audited override',
    'An operator overrode the recovery-evidence gate.',
  ],
  closed_without_recovery_proof: [
    'Closed without recovery proof',
    'This legacy closure has no structured recovery decision and must not be treated as proof of health.',
  ],
  unknown: [
    'Recovery verification unknown',
    'Signal received an unrecognized resolution-gate status and will not treat it as proof of health.',
  ],
};

const selectionTone = {
  matched: 'border-emerald-300/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  supported: 'border-emerald-300/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  no_match: 'border-amber-300/60 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  candidate: 'border-amber-300/60 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  contradicted: 'border-red-300/60 bg-red-500/10 text-red-700 dark:text-red-300',
  not_required: 'border-border bg-muted/60 text-muted-foreground',
  unknown: 'border-amber-300/60 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  unavailable: 'border-border bg-muted/60 text-muted-foreground',
};

const hypothesisTone = {
  supported: 'border-emerald-300/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  contested: 'border-red-300/60 bg-red-500/10 text-red-700 dark:text-red-300',
  contradicted: 'border-red-300/60 bg-red-500/10 text-red-700 dark:text-red-300',
  unverified: 'border-amber-300/60 bg-amber-500/10 text-amber-700 dark:text-amber-300',
};

function uniqueText(values) {
  return [
    ...new Set(
      (Array.isArray(values) ? values : [])
        .filter((value) => value !== null && value !== undefined)
        .map(String)
        .map((v) => v.trim())
    ),
  ].filter(Boolean);
}

function hypothesisProof(hypothesis, incident) {
  const explicitSupporting = uniqueText(hypothesis.supporting_evidence_refs);
  const supporting = explicitSupporting.length
    ? explicitSupporting
    : uniqueText(hypothesis.evidence_refs);
  const contradicting = uniqueText(hypothesis.contradicting_evidence_refs);
  const context = uniqueText(hypothesis.context_refs);
  const missing = uniqueText(hypothesis.missing_evidence);

  let status = 'unverified';
  if (supporting.length && contradicting.length) status = 'contested';
  else if (contradicting.length) status = 'contradicted';
  else if (supporting.length && !missing.length && referencesResolve(incident, supporting)) {
    status = 'supported';
  }

  return { supporting, contradicting, context, missing, status };
}

function ProofRefs({ label, refs, tone = 'border-border bg-muted/50 text-muted-foreground' }) {
  if (!refs.length) return null;
  return (
    <div>
      <div className="text-[8.5px] font-bold uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <ul aria-label={label} className="mt-1 flex flex-wrap gap-1">
        {refs.map((ref) => (
          <li key={ref}>
            <SignalReference reference={ref} className={tone} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function HypothesisProof({ hypothesis }) {
  const incident = useSignalReferenceIncident();
  const proof = hypothesisProof(hypothesis, incident);
  return (
    <section aria-label={`Proof for ${hypothesis.id}`} className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            'rounded border px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase',
            hypothesisTone[proof.status]
          )}
        >
          {proof.status}
        </span>
        <span className="text-[9px] text-muted-foreground">
          {proof.supporting.length
            ? `${proof.supporting.length} supporting citation${proof.supporting.length === 1 ? '' : 's'}`
            : 'No supporting evidence cited'}
        </span>
      </div>
      <ProofRefs
        label="Supporting evidence"
        refs={proof.supporting}
        tone="border-emerald-300/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      />
      <ProofRefs
        label="Contradicting evidence"
        refs={proof.contradicting}
        tone="border-red-300/50 bg-red-500/10 text-red-700 dark:text-red-300"
      />
      <ProofRefs label="Context only" refs={proof.context} />
      {proof.missing.length ? (
        <div>
          <div className="text-[8.5px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
            Missing evidence
          </div>
          <ul
            aria-label="Missing evidence"
            className="mt-1 list-disc space-y-1 pl-4 text-[9.5px] text-muted-foreground"
          >
            {proof.missing.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function versionedIdentity(id, version, fallback = 'not recorded') {
  if (!id) return fallback;
  return version ? `${id}@${version}` : id;
}

const diagnosticCheckTone = {
  supporting: 'border-emerald-300/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  contradicting: 'border-red-300/60 bg-red-500/10 text-red-700 dark:text-red-300',
  context: 'border-border bg-muted/60 text-muted-foreground',
  inconclusive: 'border-amber-300/60 bg-amber-500/10 text-amber-700 dark:text-amber-300',
};

function normalizedDiagnosticLabel(value, fallback) {
  const label = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return label || fallback;
}

function diagnosticNumber(value, delta = false) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'not observed';
  const normalized = Object.is(value, -0) ? 0 : value;
  const absolute = Math.abs(normalized);
  const formatted =
    absolute >= 1000 || (absolute > 0 && absolute < 0.001)
      ? normalized.toExponential(2)
      : Number(normalized.toPrecision(4)).toString();
  return delta && normalized > 0 ? `+${formatted}` : formatted;
}

function diagnosticCount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.trunc(value)
    : 'unknown';
}

function diagnosticSampleCount(value) {
  const count = diagnosticCount(value);
  if (count === 'unknown') return 'samples unknown';
  return `${count} sample${count === 1 ? '' : 's'}`;
}

function diagnosticCheckProof(check) {
  const classification = normalizedDiagnosticLabel(check?.classification, 'inconclusive');
  const status = normalizedDiagnosticLabel(check?.status, 'unavailable');
  const supporting = uniqueText(check?.supporting_evidence_refs);
  const contradicting = uniqueText(check?.contradicting_evidence_refs);
  const context = uniqueText(check?.context_refs);
  const missing = uniqueText(check?.missing_evidence);
  const queryEvidence = uniqueText([check?.incident_evidence_ref, check?.baseline_evidence_ref]);
  const supported =
    classification === 'supporting' && status === 'evaluated' && supporting.length > 0;

  return {
    classification,
    status,
    supporting,
    contradicting,
    context,
    missing,
    queryEvidence,
    supported,
  };
}

function DiagnosticCheckProof({ check, index, allowSupportedTone }) {
  const proof = diagnosticCheckProof(check);
  const identity = versionedIdentity(check.id, check.version, `check ${index + 1}`);
  const template = versionedIdentity(check.template_id, check.template_version);
  const rendersSupported = allowSupportedTone && proof.supported;
  const classificationTone = rendersSupported
    ? diagnosticCheckTone.supporting
    : proof.classification === 'contradicting' && proof.status === 'evaluated'
      ? diagnosticCheckTone.contradicting
      : proof.classification === 'context' && proof.status === 'evaluated'
        ? diagnosticCheckTone.context
        : diagnosticCheckTone.inconclusive;
  const supportingTone = rendersSupported
    ? diagnosticCheckTone.supporting
    : diagnosticCheckTone.inconclusive;

  return (
    <article
      aria-label={`Diagnostic check ${check.id || index + 1}`}
      className="rounded-lg border border-border bg-card p-3"
    >
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[8.5px] text-muted-foreground">{identity}</div>
          <h4 className="mt-0.5 text-[11px] font-semibold text-foreground">
            {check.title || check.id || `Diagnostic check ${index + 1}`}
          </h4>
          {check.summary ? (
            <p className="mt-0.5 text-[9.5px] leading-relaxed text-muted-foreground">
              {check.summary}
            </p>
          ) : null}
        </div>
        <span
          aria-label={`Check classification ${proof.classification}`}
          className={cn(
            'rounded border px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase',
            classificationTone
          )}
        >
          {proof.classification}
        </span>
        <span
          aria-label={`Check status ${proof.status}`}
          className={cn(
            'rounded border px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase',
            proof.status === 'evaluated' && rendersSupported
              ? diagnosticCheckTone.supporting
              : proof.status === 'evaluated' && proof.classification === 'contradicting'
                ? diagnosticCheckTone.contradicting
                : proof.status === 'evaluated' && proof.classification === 'context'
                  ? diagnosticCheckTone.context
                  : diagnosticCheckTone.inconclusive
          )}
        >
          {proof.status}
        </span>
      </div>

      <dl className="mt-2 grid grid-cols-2 gap-1.5 text-[9.5px] sm:grid-cols-4">
        <div className="rounded border border-border bg-background px-2 py-1.5">
          <dt className="text-[8px] uppercase tracking-wide text-muted-foreground">Incident</dt>
          <dd aria-label="Incident value" className="mt-0.5 font-mono font-bold text-foreground">
            {diagnosticNumber(check.value)}
          </dd>
          <div className="text-[8.5px] text-muted-foreground">
            {diagnosticSampleCount(check.incident_sample_count)}
          </div>
        </div>
        <div className="rounded border border-border bg-background px-2 py-1.5">
          <dt className="text-[8px] uppercase tracking-wide text-muted-foreground">
            Healthy baseline
          </dt>
          <dd
            aria-label="Healthy baseline value"
            className="mt-0.5 font-mono font-bold text-foreground"
          >
            {diagnosticNumber(check.baseline_value)}
          </dd>
          <div className="text-[8.5px] text-muted-foreground">
            {diagnosticSampleCount(check.baseline_sample_count)}
          </div>
        </div>
        <div className="rounded border border-border bg-background px-2 py-1.5">
          <dt className="text-[8px] uppercase tracking-wide text-muted-foreground">Delta</dt>
          <dd aria-label="Diagnostic delta" className="mt-0.5 font-mono font-bold text-foreground">
            {diagnosticNumber(check.delta, true)}
          </dd>
          <div className="text-[8.5px] text-muted-foreground">
            {check.aggregation || 'aggregation unknown'}
          </div>
        </div>
        <div className="rounded border border-border bg-background px-2 py-1.5">
          <dt className="text-[8px] uppercase tracking-wide text-muted-foreground">Rule</dt>
          <dd
            aria-label="Diagnostic comparator"
            className="mt-0.5 font-mono font-bold text-foreground"
          >
            {check.comparator || 'not recorded'} · {diagnosticNumber(check.threshold)}
          </dd>
          <div className="truncate text-[8.5px] text-muted-foreground">
            {check.provider || 'provider unknown'} · {check.query_type || 'query type unknown'}
          </div>
        </div>
      </dl>

      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[8.5px] text-muted-foreground">
        <span className="uppercase tracking-wide">Template</span>
        <span aria-label="Diagnostic template" className="font-mono font-semibold text-foreground">
          {template}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-1 gap-2 lg:grid-cols-2">
        <ProofRefs label="Supporting evidence" refs={proof.supporting} tone={supportingTone} />
        <ProofRefs
          label="Contradicting evidence"
          refs={proof.contradicting}
          tone={diagnosticCheckTone.contradicting}
        />
        <ProofRefs label="Context evidence" refs={proof.context} />
        <ProofRefs label="Query evidence pair" refs={proof.queryEvidence} />
        <ProofRefs
          label="Missing evidence"
          refs={proof.missing}
          tone={diagnosticCheckTone.inconclusive}
        />
      </div>
    </article>
  );
}

function DiagnosticClaimProof({ assessment }) {
  const sharedVerdict = useSignalClaimVerdict();
  if (!assessment || typeof assessment !== 'object') return null;
  const checks = (Array.isArray(assessment.checks) ? assessment.checks : []).filter(
    (check) => check && typeof check === 'object'
  );
  const reportedStatus = normalizedDiagnosticLabel(assessment.status, 'unknown');
  const hasLegacyContent =
    Boolean(assessment.status || assessment.summary || assessment.failure_mode_id) ||
    checks.length > 0;
  if (!hasLegacyContent) return null;

  const knownStatus = ['supported', 'candidate', 'contradicted', 'not_required'].includes(
    reportedStatus
  )
    ? reportedStatus
    : 'unknown';
  const supportingRefs = uniqueText(assessment.supporting_evidence_refs);
  const contradictingRefs = uniqueText(assessment.contradicting_evidence_refs);
  const contextRefs = uniqueText(assessment.context_refs);
  const missingEvidence = uniqueText(assessment.missing_evidence);
  const checkProofs = checks.map(diagnosticCheckProof);
  const hasMissingEvidence =
    missingEvidence.length > 0 || checkProofs.some((proof) => proof.missing.length > 0);
  const safelySupported =
    sharedVerdict === 'supported' &&
    knownStatus === 'supported' &&
    !hasMissingEvidence &&
    checks.length > 0 &&
    checkProofs.every((proof) => proof.supported);
  const displayStatus =
    knownStatus === 'not_required'
      ? knownStatus
      : sharedVerdict === 'supported' && safelySupported
        ? 'supported'
        : sharedVerdict === 'contradicted'
          ? 'contradicted'
          : knownStatus === 'unknown'
            ? 'unknown'
            : 'candidate';
  const statusTone =
    displayStatus === 'supported'
      ? selectionTone.supported
      : displayStatus === 'contradicted'
        ? selectionTone.contradicted
        : displayStatus === 'not_required'
          ? selectionTone.not_required
          : selectionTone.candidate;

  return (
    <section aria-label="Claim proof" className="rounded-lg border border-border bg-background p-3">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[9.5px] font-bold uppercase tracking-wide text-muted-foreground">
              Claim proof
            </h3>
            <span
              aria-label={`Claim status ${displayStatus}`}
              className={cn(
                'rounded border px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase',
                statusTone
              )}
            >
              {displayStatus.replaceAll('_', ' ')}
            </span>
          </div>
          <p className="mt-1 text-[9.5px] leading-relaxed text-muted-foreground">
            {assessment.summary || 'No deterministic diagnostic summary was recorded.'}
          </p>
        </div>
        {assessment.failure_mode_id ? (
          <span className="rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[8.5px] text-muted-foreground">
            {versionedIdentity(assessment.failure_mode_id, assessment.failure_mode_version)}
          </span>
        ) : null}
      </div>

      <dl className="mt-2 grid grid-cols-2 gap-1.5 text-[9px] sm:grid-cols-5">
        {[
          ['Required', assessment.required_checks],
          ['Supporting', assessment.supporting_checks],
          ['Contradicting', assessment.contradicting_checks],
          ['Context', assessment.context_checks],
          ['Inconclusive', assessment.inconclusive_checks],
        ].map(([label, value]) => (
          <div key={label} className="rounded border border-border bg-card px-2 py-1.5">
            <dt className="text-[8px] uppercase tracking-wide text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 font-mono font-bold text-foreground">{diagnosticCount(value)}</dd>
          </div>
        ))}
      </dl>

      {checks.length ? (
        <div className="mt-2 grid grid-cols-1 gap-2 xl:grid-cols-2">
          {checks.map((check, index) => (
            <DiagnosticCheckProof
              key={check.id || `${check.query_type}-${index}`}
              check={check}
              index={index}
              allowSupportedTone={safelySupported}
            />
          ))}
        </div>
      ) : knownStatus !== 'not_required' ? (
        <p className="mt-2 rounded border border-amber-300/50 bg-amber-500/10 px-2 py-1.5 text-[9px] text-amber-800 dark:text-amber-200">
          No diagnostic checks were recorded; this claim has no operator-verifiable proof pair.
        </p>
      ) : null}

      <div className="mt-2 grid grid-cols-1 gap-2 lg:grid-cols-2">
        <ProofRefs
          label="Supporting evidence"
          refs={supportingRefs}
          tone={safelySupported ? diagnosticCheckTone.supporting : diagnosticCheckTone.inconclusive}
        />
        <ProofRefs
          label="Contradicting evidence"
          refs={contradictingRefs}
          tone={diagnosticCheckTone.contradicting}
        />
        <ProofRefs label="Context evidence" refs={contextRefs} />
        <ProofRefs
          label="Missing evidence"
          refs={missingEvidence}
          tone={diagnosticCheckTone.inconclusive}
        />
      </div>
    </section>
  );
}

function RunbookSelectionProvenance({ selection = {} }) {
  const status = selection.status || 'unavailable';
  const matchedEvents = Array.isArray(selection.matched_event_ids)
    ? selection.matched_event_ids
    : [];

  return (
    <section
      aria-label="Runbook selection provenance"
      className="rounded-lg border border-border bg-background p-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[9.5px] font-bold uppercase tracking-wide text-muted-foreground">
          Runbook selection provenance
        </h3>
        <span
          className={cn(
            'rounded border px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase',
            selectionTone[status] || selectionTone.unavailable
          )}
        >
          {status.replaceAll('_', ' ')}
        </span>
      </div>
      <p className="mt-1 text-[9.5px] leading-relaxed text-muted-foreground">
        {selection.reason || 'No catalog-owned selection decision was recorded.'}
      </p>
      <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div>
          <dt className="text-[8.5px] uppercase tracking-wide text-muted-foreground">Catalog</dt>
          <dd className="mt-0.5 font-mono text-[9.5px] font-semibold text-foreground">
            {selection.catalog_version || 'not recorded'}
          </dd>
        </div>
        <div>
          <dt className="text-[8.5px] uppercase tracking-wide text-muted-foreground">Runbook</dt>
          <dd className="mt-0.5 font-mono text-[9.5px] font-semibold text-foreground">
            {versionedIdentity(selection.runbook_id, selection.runbook_version)}
          </dd>
        </div>
        <div>
          <dt className="text-[8.5px] uppercase tracking-wide text-muted-foreground">
            Failure mode
          </dt>
          <dd className="mt-0.5 font-mono text-[9.5px] font-semibold text-foreground">
            {versionedIdentity(selection.failure_mode_id, selection.failure_mode_version)}
          </dd>
        </div>
      </dl>
      <div className="mt-2">
        <div className="text-[8.5px] uppercase tracking-wide text-muted-foreground">
          Matched normalized events
        </div>
        {matchedEvents.length ? (
          <ul aria-label="Matched normalized events" className="mt-1 flex flex-wrap gap-1">
            {matchedEvents.map((eventID) => (
              <li key={eventID}>
                <SignalReference
                  reference={eventID.startsWith('event:') ? eventID : `event:${eventID}`}
                  className="border-border bg-muted/50 text-muted-foreground"
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-0.5 text-[9.5px] text-muted-foreground">None recorded</p>
        )}
      </div>
    </section>
  );
}

function AuthorityBoundary({
  infrastructureExecution = 'disabled',
  authoritative = true,
  preview = false,
}) {
  if (preview) {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-amber-300/30 bg-amber-500/5 px-4 py-2.5 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
          Ephemeral backend derivation · not an audited response-plan revision
        </span>
        <span>Refresh plan before recording decision reviews</span>
        <span className="font-mono">infrastructure execution: disabled</span>
      </div>
    );
  }

  if (!authoritative) {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-amber-300/30 bg-amber-500/5 px-4 py-2.5 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
          Fallback: stored facts only · action and resolution readiness unknown
        </span>
        <span>Current backend response plan required for operator decisions</span>
        <span className="font-mono">infrastructure execution: disabled</span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-violet-300/30 bg-violet-500/5 px-4 py-2.5 text-[10px] text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <Bot className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" />
        AI: correlate · collect · recommend · verify
      </span>
      <span className="inline-flex items-center gap-1.5">
        <UserRound className="h-3.5 w-3.5" />
        Operator: approve · execute externally · communicate · resolve
      </span>
      <span className="font-mono">infrastructure execution: {infrastructureExecution}</span>
    </div>
  );
}

function ResolutionGateBanner({ gate }) {
  if (!gate) return null;
  const reportedStatus = String(gate.status || '').toLowerCase();
  const status = Object.prototype.hasOwnProperty.call(gateCopy, reportedStatus)
    ? reportedStatus
    : 'unknown';
  const [title, fallback] = gateCopy[status] || ['Resolution status', gate.reason || status];
  const warning = status !== 'ready' && status !== 'closed_verified';

  return (
    <div
      role={warning ? 'alert' : 'status'}
      className={cn(
        'rounded-lg border p-3',
        warning
          ? 'border-amber-300/60 bg-amber-500/10 text-amber-950 dark:text-amber-100'
          : 'border-emerald-300/60 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100'
      )}
    >
      <div className="flex items-start gap-2">
        {warning ? (
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
        )}
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold">{title}</div>
          <p className="mt-0.5 text-[10.5px] leading-relaxed opacity-85">
            {gate.reason || fallback}
          </p>
          {gate.closure ? (
            <p className="mt-1.5 font-mono text-[9.5px] opacity-75">
              {gate.closure.mode} · {gate.closure.by || 'unknown actor'} · {hhmmss(gate.closure.at)}
              {gate.closure.reason ? ` · ${gate.closure.reason}` : ''}
            </p>
          ) : null}
          {(gate.closure?.evidence_refs || []).length ? (
            <div className="mt-2 flex flex-wrap gap-1" aria-label="Closure evidence references">
              {gate.closure.evidence_refs.map((ref) => (
                <SignalReference
                  key={ref}
                  reference={ref}
                  className="border-current/20 bg-background/50"
                />
              ))}
            </div>
          ) : null}
        </div>
        <span className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase">
          {status.replaceAll('_', ' ')}
        </span>
      </div>
    </div>
  );
}

function EvidenceReferences({ label, refs = [], tone = 'neutral' }) {
  if (!Array.isArray(refs) || !refs.length) return null;
  return (
    <div className="mt-2">
      <div
        className={cn(
          'text-[8.5px] font-bold uppercase tracking-wide',
          tone === 'danger' ? 'text-red-700 dark:text-red-300' : 'text-muted-foreground'
        )}
      >
        {label}
      </div>
      <div className="mt-1 flex flex-wrap gap-1">
        {refs.map((ref) => (
          <SignalReference
            key={ref}
            reference={ref}
            className={cn(
              tone === 'danger'
                ? 'border-red-300/60 bg-red-500/10 text-red-700 dark:text-red-300'
                : 'border-border bg-muted/50 text-muted-foreground'
            )}
          />
        ))}
      </div>
    </div>
  );
}

function ResolutionAssurance({ incident, plan }) {
  const assessment = plan.resolution_assessment;
  if (!assessment) return null;
  const assurance = buildResolutionAssurance(incident, plan);
  const success = assurance.tone === 'success';
  const danger = assurance.tone === 'danger';
  const warning = !success;
  const Icon = success ? ShieldCheck : ShieldAlert;

  return (
    <section
      aria-label="Resolution assurance"
      role={warning ? 'alert' : 'status'}
      className={cn(
        'rounded-lg border p-3',
        success
          ? 'border-emerald-300/60 bg-emerald-500/10'
          : danger
            ? 'border-red-300/60 bg-red-500/10'
            : 'border-amber-300/60 bg-amber-500/10'
      )}
    >
      <div className="flex flex-wrap items-start gap-2">
        <Icon
          aria-hidden="true"
          className={cn(
            'mt-0.5 h-4 w-4 shrink-0',
            success
              ? 'text-emerald-600 dark:text-emerald-300'
              : danger
                ? 'text-red-600 dark:text-red-300'
                : 'text-amber-600 dark:text-amber-300'
          )}
        />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold text-foreground">{assurance.label}</div>
          <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted-foreground">
            {assurance.summary}
          </p>
        </div>
        <span className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-foreground">
          {assurance.status}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-2 text-[9.5px] sm:grid-cols-3">
        <div>
          <dt className="uppercase tracking-wide text-muted-foreground">Recommendation</dt>
          <dd className="mt-0.5 font-mono font-semibold text-foreground">
            {assessment.recommendation || 'not recorded'}
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide text-muted-foreground">Basis</dt>
          <dd className="mt-0.5 text-foreground">{assessment.basis || 'not recorded'}</dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide text-muted-foreground">Planner</dt>
          <dd className="mt-0.5 font-mono font-semibold text-foreground">
            {versionedIdentity(assessment.planner, assessment.planner_version)}
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide text-muted-foreground">Generated</dt>
          <dd className="mt-0.5 font-mono text-foreground">{hhmmss(assessment.generated_at)}</dd>
        </div>
        <div>
          <dt className="uppercase tracking-wide text-muted-foreground">Valid until</dt>
          <dd className="mt-0.5 font-mono text-foreground">{hhmmss(assessment.valid_until)}</dd>
        </div>
      </dl>
      <EvidenceReferences
        label="Supporting recovery evidence"
        refs={assurance.supportingEvidenceRefs}
      />
      <EvidenceReferences
        label="Contradicting evidence"
        refs={assurance.contradictingEvidenceRefs}
        tone="danger"
      />
      {assurance.missingEvidence.length ? (
        <div className="mt-2">
          <div className="text-[8.5px] font-bold uppercase tracking-wide text-muted-foreground">
            Missing evidence
          </div>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-[9.5px] text-muted-foreground">
            {assurance.missingEvidence.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

const SOURCE_HEALTH_STATUSES = new Set(['healthy', 'blocked', 'not_applicable']);

function SourceHealthCard({ health }) {
  if (!health) return null;
  const reportedStatus = String(health.status || '').toLowerCase();
  const status = SOURCE_HEALTH_STATUSES.has(reportedStatus) ? reportedStatus : 'unknown';
  const safe = status === 'healthy' && !health.blocking;
  const neutral = status === 'not_applicable' && !health.blocking;
  const sources = Array.isArray(health.sources) ? health.sources : [];

  return (
    <section
      aria-label="Incident source health"
      role={safe || neutral ? 'status' : 'alert'}
      className={cn(
        'rounded-lg border p-3',
        safe
          ? 'border-emerald-300/60 bg-emerald-500/10'
          : neutral
            ? 'border-border bg-background'
            : 'border-amber-300/60 bg-amber-500/10'
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[9.5px] font-bold uppercase tracking-wide text-muted-foreground">
          Source delivery health
        </h3>
        <span className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase text-foreground">
          {status}
        </span>
        {health.blocking ? (
          <span className="rounded bg-amber-600 px-1.5 py-0.5 text-[8px] font-bold uppercase text-white">
            blocks recovery claim
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-[9.5px] leading-relaxed text-muted-foreground">
        {health.summary || 'No source-health summary was recorded.'}
      </p>
      {sources.length ? (
        <div className="mt-2 space-y-1">
          {sources.map((source, index) => (
            <div
              key={`${source.source || source.registry_key || 'source'}-${index}`}
              className="flex flex-wrap items-center gap-2 rounded border border-border bg-background/70 px-2 py-1.5 text-[9px]"
            >
              <span className="font-mono font-bold text-foreground">
                {source.source || source.registry_key || 'unknown source'}
              </span>
              {source.registry_key && source.registry_key !== source.source ? (
                <span className="font-mono text-muted-foreground">→ {source.registry_key}</span>
              ) : null}
              <span className="ml-auto font-bold uppercase text-muted-foreground">
                {source.state || 'unknown'}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

const ATTRIBUTION_STATUSES = new Set(['canonical', 'exporter_attributed', 'ambiguous', 'unknown']);

function AttributionCard({ attribution }) {
  if (!attribution) return null;
  const reportedStatus = String(attribution.status || '').toLowerCase();
  const status = ATTRIBUTION_STATUSES.has(reportedStatus) ? reportedStatus : 'unknown';
  const canonical = status === 'canonical';
  const candidates = Array.isArray(attribution.candidates) ? attribution.candidates : [];

  return (
    <section
      aria-label="Service attribution"
      role={canonical ? 'status' : 'alert'}
      className={cn(
        'rounded-lg border p-3',
        canonical
          ? 'border-emerald-300/60 bg-emerald-500/10'
          : 'border-amber-300/60 bg-amber-500/10'
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[9.5px] font-bold uppercase tracking-wide text-muted-foreground">
          Service attribution
        </h3>
        <span className="rounded bg-background/60 px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase text-foreground">
          {status.replaceAll('_', ' ')}
        </span>
      </div>
      <p className="mt-1 text-[10.5px] font-semibold text-foreground">
        Canonical service: {attribution.canonical_service || 'not established'}
      </p>
      <p className="mt-1 text-[9.5px] leading-relaxed text-muted-foreground">
        {attribution.summary || 'No attribution summary was recorded.'}
      </p>
      {candidates.length ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {candidates.map((candidate, index) => (
            <span
              key={`${candidate.value || 'candidate'}-${candidate.source || index}`}
              className="rounded border border-border bg-background/70 px-1.5 py-0.5 font-mono text-[8.5px] text-muted-foreground"
            >
              {candidate.value || 'unknown'} · {candidate.source || 'unknown source'}
              {candidate.trusted ? ' · trusted' : ''}
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function OperatorBriefs({ briefs = [] }) {
  if (!Array.isArray(briefs) || !briefs.length) return null;
  const rank = { L1: 1, L2: 2, L3: 3 };
  const ordered = [...briefs].sort(
    (left, right) => (rank[left.level] || 99) - (rank[right.level] || 99)
  );

  return (
    <section className="border-b border-violet-300/30 bg-card/95 p-4" aria-label="Operator briefs">
      <h3 className="flex items-center gap-2 text-xs font-semibold text-foreground">
        <UserRound className="h-4 w-4 text-violet-600 dark:text-violet-300" />
        L1/L2/L3 operator briefs
      </h3>
      <div className="mt-2 grid grid-cols-1 gap-2 xl:grid-cols-3">
        {ordered.map((brief) => {
          const level = String(brief.level || 'L1').toUpperCase();
          const Icon = tierIcon[level] || ClipboardCheck;
          return (
            <article
              key={level}
              aria-label={`${level} operator brief`}
              className="rounded-lg border border-border bg-background p-3"
            >
              <div className="flex items-center gap-2">
                <Icon aria-hidden="true" className="h-4 w-4 text-violet-600 dark:text-violet-300" />
                <span className="font-mono text-[10px] font-bold text-foreground">{level}</span>
                <span className="text-[11px] font-semibold text-foreground">
                  {brief.objective || 'Objective not recorded'}
                </span>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
                {brief.summary || 'No brief summary was recorded.'}
              </p>
              <div className="mt-2 rounded border border-border bg-card/70 p-2">
                <div className="text-[8px] font-bold uppercase tracking-wide text-muted-foreground">
                  Next step
                </div>
                <p className="mt-0.5 text-[9.5px] text-foreground">
                  {brief.next_step || 'No next step was recorded.'}
                </p>
              </div>
              {brief.escalate_to ? (
                <p className="mt-2 text-[9.5px] text-muted-foreground">
                  Escalate to <b className="text-foreground">{brief.escalate_to}</b>
                </p>
              ) : null}
              {(brief.blockers || []).length ? (
                <ul className="mt-2 list-disc space-y-1 pl-4 text-[9.5px] text-amber-700 dark:text-amber-300">
                  {brief.blockers.map((blocker) => (
                    <li key={blocker}>{blocker}</li>
                  ))}
                </ul>
              ) : null}
              <EvidenceReferences label="Brief evidence" refs={brief.evidence_refs} />
            </article>
          );
        })}
      </div>
    </section>
  );
}

function Hypotheses({ hypotheses = [] }) {
  if (!Array.isArray(hypotheses) || !hypotheses.length) return null;
  const hypothesesHaveProof = hypotheses.some((hypothesis) => {
    const proof = hypothesisProof(hypothesis);
    return proof.supporting.length > 0 || proof.contradicting.length > 0;
  });

  return (
    <div className="border-b border-violet-300/30 bg-card/95 p-4">
      <h3 className="flex items-center gap-2 text-xs font-semibold text-foreground">
        <SearchCheck className="h-4 w-4 text-violet-600 dark:text-violet-300" />
        {hypothesesHaveProof ? 'Evidence-linked hypotheses' : 'Unverified hypotheses'}
      </h3>
      <p className="mt-1 text-[9.5px] text-muted-foreground">
        A score is not proof. Supporting, contradicting, contextual, and missing evidence are shown
        separately.
      </p>
      <div className="mt-2 space-y-2">
        {hypotheses.map((hypothesis) => (
          <article
            key={hypothesis.id}
            className="rounded-lg border border-border bg-background p-3"
          >
            <div className="flex items-center gap-2">
              <span className="font-mono text-[9px] text-muted-foreground">{hypothesis.id}</span>
              <span className="ml-auto font-mono text-[10px] font-bold text-foreground">
                score {hypothesis.confidence || 0} / 100
              </span>
            </div>
            <p className="mt-1 text-[11px] font-medium text-foreground">{hypothesis.statement}</p>
            <HypothesisProof hypothesis={hypothesis} />
            {(hypothesis.verification_steps || []).length ? (
              <ul className="mt-2 list-disc space-y-1 pl-4 text-[9.5px] text-muted-foreground">
                {hypothesis.verification_steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            ) : null}
          </article>
        ))}
      </div>
    </div>
  );
}

function normalizeDecisionPack(value) {
  const pack = value?.pack || value?.decision_pack || value;
  if (!pack || typeof pack !== 'object' || Array.isArray(pack)) return null;
  return {
    ...pack,
    preview: pack.preview !== false,
    hypotheses: Array.isArray(pack.hypotheses) ? pack.hypotheses : [],
    operator_briefs: Array.isArray(pack.operator_briefs) ? pack.operator_briefs : [],
    candidate_runbook_step_ids: Array.isArray(pack.candidate_runbook_step_ids)
      ? pack.candidate_runbook_step_ids
      : [],
  };
}

function DecisionPackStatus({
  pack,
  history,
  loading,
  error,
  hasResponsePlan,
  canRefresh,
  onRefresh,
  pending,
}) {
  const externalModelPack = Boolean(pack && !pack.fallback && pack.provider !== 'signal');
  if (!pack) {
    return (
      <div
        role="status"
        className={cn(
          'flex flex-wrap items-center gap-2 border-b px-4 py-2 text-[10px]',
          error
            ? 'border-amber-300/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
            : 'border-violet-300/30 bg-violet-500/5 text-muted-foreground'
        )}
      >
        <span>
          {loading
            ? 'Loading the server-issued reasoning decision pack…'
            : error
              ? `Reasoning decision pack unavailable; ${hasResponsePlan ? 'deterministic response-plan reasoning' : 'the conservative stored-field fallback'} remains visible.`
              : `No reasoning decision pack was returned; ${hasResponsePlan ? 'deterministic response-plan reasoning' : 'the conservative stored-field fallback'} remains visible.`}
        </span>
        {canRefresh && onRefresh && !loading ? (
          <Button
            size="sm"
            variant="outline"
            className="ml-auto h-7 text-[10px]"
            disabled={pending}
            onClick={onRefresh}
          >
            {pending ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCcw className="h-3.5 w-3.5" />
            )}
            Retry reasoning decision pack
          </Button>
        ) : null}
      </div>
    );
  }

  const revisions = (Array.isArray(history) ? history : [])
    .filter((item) => Number(item?.revision) > 0)
    .sort((left, right) => Number(right.revision) - Number(left.revision));
  const identity = [pack.provider, pack.model, pack.model_version].filter(Boolean).join(' / ');
  const previewBasis = Number(pack.based_on_revision) || 0;
  const statusLabel = pack.preview
    ? `Preview${previewBasis > 0 ? ` from R${previewBasis}` : ''}`
    : `Recorded R${pack.revision || 1}`;
  // Engineering provenance (schema ids, prompt versions, attempt telemetry,
  // revision chips) is audit material, not triage material — one disclosure,
  // collapsed by default, keeps it a click away instead of above the fold.
  const [showProvenance, setShowProvenance] = useState(false);

  return (
    <section
      aria-label="Incident reasoning decision pack"
      className="space-y-2 border-b border-violet-300/30 bg-violet-500/5 px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h3 className="text-xs font-semibold text-foreground">
            {externalModelPack ? 'AI decision pack' : 'Deterministic decision pack'}
          </h3>
          <p className="mt-0.5 text-[9.5px] text-muted-foreground">
            generated {hhmmss(pack.generated_at)}
            {pack.shadow === true ? ' · advisory only — never acts on its own' : ''}
          </p>
        </div>
        <span
          className={cn(
            'ml-auto rounded border px-2 py-1 font-mono text-[9px] font-bold uppercase',
            pack.preview
              ? 'border-amber-300/60 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              : 'border-violet-300/50 bg-violet-500/10 text-violet-700 dark:text-violet-300'
          )}
        >
          {statusLabel}
        </span>
        {canRefresh && onRefresh ? (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-[10px]"
            disabled={pending}
            onClick={onRefresh}
          >
            {pending ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCcw className="h-3.5 w-3.5" />
            )}
            Record new AI revision
          </Button>
        ) : null}
      </div>

      {pack.fallback ? (
        <span className="inline-block rounded border border-amber-300/50 bg-amber-500/10 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-700 dark:text-amber-300">
          deterministic fallback · no model-generated reasoning
        </span>
      ) : null}

      <button
        type="button"
        onClick={() => setShowProvenance((v) => !v)}
        className="text-[9.5px] font-semibold text-violet-700 hover:underline dark:text-violet-300"
        aria-expanded={showProvenance}
      >
        {showProvenance ? 'Hide technical provenance' : 'Technical provenance'}
      </button>

      <div className={showProvenance ? 'space-y-2' : 'hidden'}>
        <p className="text-[9.5px] text-muted-foreground">
          {identity || 'Provider identity not recorded'} · prompt{' '}
          {pack.prompt_version || 'version not recorded'}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-[9.5px] text-muted-foreground">
          <span className="font-mono">schema: {pack.schema_version || 'unknown'}</span>
          <span className="font-mono">
            generation: {pack.generation_status?.replaceAll('_', ' ') || 'legacy unknown'}
          </span>
          <span className="font-mono">
            response plan: {pack.response_plan_id || 'preview'}
            {pack.response_plan_revision ? ` R${pack.response_plan_revision}` : ''}
          </span>
          <span>{pack.shadow === true ? 'shadow advisory' : 'authority boundary unverified'}</span>
        </div>

        {(pack.reasoning_attempts || []).length ? (
          <div aria-label="Reasoning execution provenance" className="flex flex-wrap gap-1.5">
            {pack.reasoning_attempts.map((attempt, index) => (
              <span
                key={`${attempt.provider || 'provider'}-${attempt.model || 'model'}-${index}`}
                className={cn(
                  'rounded border px-1.5 py-0.5 font-mono text-[8.5px]',
                  attempt.status === 'succeeded'
                    ? 'border-emerald-300/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-amber-300/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                )}
              >
                {attempt.provider || 'unknown'} / {attempt.model || 'unknown'} ·{' '}
                {attempt.status || 'unknown'}
                {attempt.error_code ? ` · ${attempt.error_code.replaceAll('_', ' ')}` : ''}
                {Number.isFinite(attempt.duration_ms) ? ` · ${attempt.duration_ms} ms` : ''}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[9px] text-amber-700 dark:text-amber-300">
            Execution provenance was not recorded for this legacy decision pack.
          </p>
        )}

        {error ? (
          <p role="status" className="text-[9.5px] text-amber-700 dark:text-amber-300">
            Latest refresh failed; retaining the last-known-good decision pack.
          </p>
        ) : null}

        <div aria-label="Decision pack history" className="flex flex-wrap items-center gap-1.5">
          <span className="text-[9px] font-bold uppercase tracking-wide text-muted-foreground">
            Recorded history
          </span>
          {revisions.length ? (
            revisions.slice(0, 8).map((item) => (
              <span
                key={item.id || item.revision}
                title={`${item.id || `revision ${item.revision}`} · ${hhmmss(item.generated_at)}`}
                className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[8.5px] text-muted-foreground"
              >
                R{item.revision}
              </span>
            ))
          ) : (
            <span className="text-[9px] text-muted-foreground">none yet</span>
          )}
        </div>
      </div>
    </section>
  );
}

function CandidateRunbookSteps({ stepIDs = [] }) {
  if (!Array.isArray(stepIDs) || !stepIDs.length) return null;
  return (
    <section className="border-b border-violet-300/30 bg-card/95 px-4 py-3">
      <h3 className="text-[9.5px] font-bold uppercase tracking-wide text-muted-foreground">
        AI-nominated runbook step IDs
      </h3>
      <p className="mt-1 text-[9.5px] text-muted-foreground">
        Candidates only; the response plan and operator review determine whether a step is usable.
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {stepIDs.map((stepID) => (
          <span
            key={stepID}
            className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[8.5px] text-foreground"
          >
            {stepID}
          </span>
        ))}
      </div>
    </section>
  );
}

function DecisionCard({ decision, canRespond, onReview, pendingAction }) {
  const [note, setNote] = useState('');
  const Icon = tierIcon[decision.operator_level] || ClipboardCheck;
  const reviews = Array.isArray(decision.reviews) ? decision.reviews : [];
  const latestReview = reviews.at(-1);
  const pending = pendingAction === `decision:${decision.id}`;
  const preconditions = Array.isArray(decision.preconditions) ? decision.preconditions : [];
  const provenance = decision.selected
    ? 'selected failure mode'
    : decision.source === 'service_checklist'
      ? 'service checklist'
      : 'generated guidance';
  const operationalFields = [
    ['Target', decision.target],
    ['Risk', decision.risk],
    ['Blast radius', decision.blast_radius],
    ['Timeout', decision.timeout],
    ['Idempotency', decision.idempotency],
  ].filter(([, value]) => value);

  const review = async (disposition) => {
    const saved = await onReview?.(decision.id, disposition, note);
    if (saved) setNote('');
  };

  return (
    <article
      aria-label={`Response decision ${decision.title || decision.id}`}
      className="rounded-lg border border-border bg-background p-3"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Icon aria-hidden="true" className="h-4 w-4 text-violet-600 dark:text-violet-300" />
        <span className="font-mono text-[10px] font-bold text-foreground">
          {decision.operator_level || 'L1'}
        </span>
        <span className="text-[12px] font-semibold text-foreground">{decision.title}</span>
        <span className="rounded bg-muted px-1.5 py-0.5 text-[8.5px] font-bold uppercase text-muted-foreground">
          {decision.mode || 'observe'}
        </span>
        <span className="rounded border border-border bg-card px-1.5 py-0.5 text-[8.5px] font-bold uppercase text-muted-foreground">
          {decision.policy || 'policy not recorded'}
        </span>
        <span
          className={cn(
            'ml-auto rounded border px-1.5 py-0.5 text-[8.5px] font-bold uppercase',
            decision.selected
              ? 'border-violet-300/60 bg-violet-500/10 text-violet-700 dark:text-violet-300'
              : 'border-border bg-muted/50 text-muted-foreground'
          )}
        >
          {provenance}
        </span>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-foreground">{decision.instruction}</p>
      {decision.rationale ? (
        <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
          Why: {decision.rationale}
        </p>
      ) : null}
      {decision.verification ? (
        <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
          Verify: {decision.verification}
        </p>
      ) : null}
      {operationalFields.length ? (
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 rounded border border-border bg-card/70 p-2 sm:grid-cols-3">
          {operationalFields.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[8px] font-bold uppercase tracking-wide text-muted-foreground">
                {label}
              </dt>
              <dd className="mt-0.5 break-words font-mono text-[9px] text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {preconditions.length ? (
        <div className="mt-2">
          <div className="text-[8.5px] font-bold uppercase tracking-wide text-muted-foreground">
            Preconditions
          </div>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-[9.5px] text-muted-foreground">
            {preconditions.map((precondition) => (
              <li key={precondition}>{precondition}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {decision.deep_link ? (
        <a
          href={decision.deep_link}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-[9.5px] font-semibold text-primary hover:underline"
        >
          Open decision target <ExternalLink aria-hidden="true" className="h-3 w-3" />
        </a>
      ) : null}
      {(decision.evidence_refs || []).length ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {decision.evidence_refs.slice(0, 6).map((ref) => (
            <SignalReference
              key={ref}
              reference={ref}
              className="border-border bg-muted/50 text-muted-foreground"
            />
          ))}
        </div>
      ) : null}
      {latestReview ? (
        <div className="mt-2 rounded border border-border bg-card px-2 py-1.5 text-[9.5px] text-muted-foreground">
          Latest review: <b className="text-foreground">{latestReview.disposition}</b> by{' '}
          {latestReview.by} · {hhmmss(latestReview.at)}
          {latestReview.note ? ` · ${latestReview.note}` : ''}
        </div>
      ) : null}
      {canRespond && onReview ? (
        <div className="mt-3 border-t border-border pt-2">
          <label
            htmlFor={`response-decision-note-${decision.id}`}
            className="text-[9.5px] font-medium text-muted-foreground"
          >
            Review note (optional)
          </label>
          <Input
            id={`response-decision-note-${decision.id}`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Record validation or handoff context"
            className="mt-1 h-8 text-[11px]"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button
              size="sm"
              className="h-7 text-[10px]"
              disabled={pending}
              onClick={() => review('accepted')}
            >
              Accept
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-[10px]"
              disabled={pending}
              onClick={() => review('deferred')}
            >
              Defer
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-[10px]"
              disabled={pending}
              onClick={() => review('rejected')}
            >
              Reject
            </Button>
            {pending ? <LoaderCircle className="h-3.5 w-3.5 animate-spin self-center" /> : null}
          </div>
        </div>
      ) : null}
    </article>
  );
}

function BackendResponsePlan({
  incident,
  plan,
  history,
  operatorBriefs,
  hypotheses,
  candidateRunbookStepIDs,
  canRespond,
  onRefresh,
  onReview,
  pendingAction,
}) {
  const evidence = plan.evidence_assessment;
  const decisions = Array.isArray(plan.decisions) ? plan.decisions : [];
  const isPreview = plan.preview;
  const canReview = canRespond && !isPreview;
  const unboundLabel =
    evidence.attribution_unbound_queries === null
      ? 'unknown attribution-unbound'
      : `${evidence.attribution_unbound_queries} attribution-unbound`;

  return (
    <>
      <div className="space-y-3 border-b border-violet-300/30 bg-card/95 p-4">
        <ResolutionGateBanner gate={plan.resolution_gate} />
        <ResolutionAssurance incident={incident} plan={plan} />
        {plan.source_health || plan.attribution ? (
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            <SourceHealthCard health={plan.source_health} />
            <AttributionCard attribution={plan.attribution} />
          </div>
        ) : null}
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="rounded-lg border border-border bg-background p-3">
            <dt className="text-[9.5px] uppercase tracking-wide text-muted-foreground">
              Evidence assessment
            </dt>
            <dd className="mt-1 font-mono text-[11px] font-bold text-foreground">
              {evidence.corroborating} corroborating · {unboundLabel} · {evidence.empty} empty
            </dd>
            <p className="mt-1 text-[9.5px] text-muted-foreground">
              {evidence.summary || 'No provider assessment recorded.'}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-background p-3">
            <dt className="text-[9.5px] uppercase tracking-wide text-muted-foreground">Runbook</dt>
            <dd className="mt-1 text-[11px] font-bold text-foreground">
              {plan.structured_runbook
                ? 'Structured steps'
                : plan.runbook_available
                  ? 'Linked guidance'
                  : 'Generated hypothesis only'}
            </dd>
            {plan.runbook_url ? (
              <a
                href={plan.runbook_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-[9.5px] font-semibold text-primary hover:underline"
              >
                Open owned runbook <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
          </div>
          <div className="rounded-lg border border-border bg-background p-3">
            <dt className="text-[9.5px] uppercase tracking-wide text-muted-foreground">Planner</dt>
            <dd className="mt-1 font-mono text-[10px] font-bold text-foreground">
              {plan.planner || 'signal-response-planner'}
            </dd>
            <p className="mt-1 text-[9.5px] text-muted-foreground">
              {isPreview
                ? `Ephemeral preview · ${plan.based_on_revision > 0 ? `based on R${plan.based_on_revision}` : 'durable baseline unknown'} · ${hhmmss(plan.generated_at)}`
                : `R${plan.revision || 1} · ${history.length} prior revision${history.length === 1 ? '' : 's'} · ${hhmmss(plan.generated_at)}`}
            </p>
          </div>
        </dl>
        <RunbookSelectionProvenance selection={plan.runbook_selection} />
        <DiagnosticClaimProof assessment={plan.diagnostic_assessment} />
      </div>

      <OperatorBriefs briefs={operatorBriefs} />

      <Hypotheses hypotheses={hypotheses} />

      <CandidateRunbookSteps stepIDs={candidateRunbookStepIDs} />

      <div className="bg-card/95 p-4">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h3 className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <BookOpen className="h-4 w-4 text-violet-600 dark:text-violet-300" />
            L1/L2/L3 response decisions
          </h3>
          <span className="text-[9.5px] text-muted-foreground">
            {isPreview
              ? 'ephemeral preview; refresh to create an audited revision'
              : 'reviews record judgment; they never execute an action'}
          </span>
          {canRespond && onRefresh ? (
            <Button
              size="sm"
              variant="outline"
              className="ml-auto h-7 text-[10px]"
              disabled={pendingAction === 'response-plan'}
              onClick={onRefresh}
            >
              {pendingAction === 'response-plan' ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCcw className="h-3.5 w-3.5" />
              )}
              Refresh plan
            </Button>
          ) : null}
        </div>
        <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
          {decisions.map((decision) => (
            <DecisionCard
              key={decision.id}
              decision={decision}
              canRespond={canReview}
              onReview={onReview}
              pendingAction={pendingAction}
            />
          ))}
        </div>
      </div>
    </>
  );
}

function DerivedIncidentBrief({ incident }) {
  const brief = buildAiIncidentBrief(incident);
  const degraded = brief.evidenceDegraded > 0;

  return (
    <>
      <div className="grid grid-cols-1 gap-px bg-border lg:grid-cols-[1.4fr_1fr]">
        <div className="bg-card/95 p-4">
          <div className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            Derived assessment
          </div>
          <p className="mt-1 text-sm font-semibold leading-relaxed text-foreground">
            {brief.headline}
          </p>
          <div className="mt-4 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            Fallback safety boundary
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-foreground">{brief.nextAction}</p>
        </div>
        <div className="space-y-3 bg-card/95 p-4">
          <div className="flex items-center gap-2">
            {brief.decisionGate.startsWith('Blocked') ? (
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            )}
            <span className="text-xs font-semibold text-foreground">{brief.decisionGate}</span>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-[10.5px]">
            <div className="rounded-lg border border-border bg-background px-3 py-2">
              <dt className="text-muted-foreground">Legacy RCA model score</dt>
              <dd className="mt-0.5 font-mono font-bold text-foreground">
                {brief.confidence} / 100
              </dd>
            </div>
            <div className="rounded-lg border border-border bg-background px-3 py-2">
              <dt className="text-muted-foreground">Provider evidence</dt>
              <dd
                className={cn(
                  'mt-0.5 font-mono font-bold',
                  degraded ? 'text-amber-600 dark:text-amber-400' : 'text-foreground'
                )}
              >
                {brief.evidenceSupporting} non-empty · {brief.evidenceEmpty} empty ·{' '}
                {brief.evidenceDegraded} degraded
              </dd>
            </div>
          </dl>
          <div className="text-[10.5px] text-muted-foreground">
            Unavailable or absent:{' '}
            <span className="font-medium text-foreground">
              {brief.missingInputs.length ? brief.missingInputs.join(' · ') : 'no decision inputs'}
            </span>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 border-t border-violet-300/30 bg-card/90 p-4 md:grid-cols-3">
        {brief.tierGuidance.map((tier) => {
          const Icon = tierIcon[tier.id];
          const active = tier.id === brief.activeTier;
          return (
            <article
              key={tier.id}
              className={cn(
                'rounded-lg border p-3',
                active
                  ? 'border-violet-400/70 bg-violet-500/10 shadow-sm'
                  : 'border-border bg-background'
              )}
            >
              <div className="flex items-center gap-2">
                <Icon
                  className={active ? 'h-4 w-4 text-violet-600' : 'h-4 w-4 text-muted-foreground'}
                />
                <span className="font-mono text-[10px] font-bold text-foreground">{tier.id}</span>
                <span className="text-[11px] font-semibold text-foreground">{tier.title}</span>
                {active ? (
                  <span className="ml-auto rounded bg-violet-600 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-white">
                    next
                  </span>
                ) : null}
              </div>
              <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
                {tier.copy}
              </p>
            </article>
          );
        })}
      </div>
    </>
  );
}

export default function AiIncidentCommand({
  incident,
  claimVerdict,
  responsePlan,
  responsePlanHistory = [],
  responsePlanLoading = false,
  responsePlanError,
  decisionPack,
  decisionPackHistory = [],
  decisionPackLoading = false,
  decisionPackError,
  canRespond = false,
  onRefresh,
  onRefreshDecisionPack,
  onReview,
  pendingAction,
}) {
  const plan = normalizeResponsePlan(responsePlan);
  const pack = normalizeDecisionPack(decisionPack);
  const hasBackendPlan = Boolean(plan);
  const isPreview = Boolean(plan?.preview);
  const previewBasis = plan?.based_on_revision || 0;
  const reasoning = pack || plan;
  const operatorBriefs = reasoning?.operator_briefs || [];
  const hypotheses = reasoning?.hypotheses || [];
  const effectiveClaimVerdict = claimVerdict || deriveIncidentClaimVerdict(incident, plan);
  const externalModelPack = Boolean(pack && !pack.fallback && pack.provider !== 'signal');

  return (
    <SignalReferenceProvider incident={incident} claimVerdict={effectiveClaimVerdict}>
      <section
        aria-label="Incident decision support"
        className="overflow-hidden rounded-xl border border-violet-300/40 bg-gradient-to-br from-violet-500/10 via-card to-card"
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-violet-300/30 px-4 py-3">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-violet-600 text-white shadow-sm">
            <Bot className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              {externalModelPack ? 'AI incident command' : 'Incident decision support'}
            </h2>
            <p className="text-[10.5px] text-muted-foreground">
              {pack
                ? pack.preview
                  ? 'AI decision-pack preview · shadow advisory · not audited'
                  : `${externalModelPack ? 'AI' : 'Deterministic'} decision pack ${pack.id} · shadow advisory`
                : hasBackendPlan
                  ? isPreview
                    ? 'Ephemeral backend response-plan preview · not audited'
                    : `Evidence-backed response plan ${plan.id}`
                  : 'Derived incident brief while the response plan is unavailable'}
            </p>
          </div>
          {responsePlanLoading && !hasBackendPlan ? (
            <LoaderCircle className="ml-auto h-4 w-4 animate-spin text-violet-600" />
          ) : hasBackendPlan ? (
            <span
              aria-label={
                isPreview
                  ? `Ephemeral preview; ${previewBasis > 0 ? `based on durable revision ${previewBasis}` : 'durable baseline unknown'}`
                  : `Audited response plan revision ${plan.revision || 1}`
              }
              className={cn(
                'ml-auto inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[9px] font-bold uppercase tracking-wide',
                isPreview
                  ? 'border-amber-300/60 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : 'border-violet-300/50 bg-violet-500/10 text-violet-700 dark:text-violet-300'
              )}
            >
              {isPreview ? <ShieldAlert className="h-3 w-3" /> : <History className="h-3 w-3" />}
              {isPreview
                ? `Preview · ${previewBasis > 0 ? `based on R${previewBasis}` : 'baseline unknown'}`
                : `R${plan.revision || 1}`}
            </span>
          ) : null}
        </div>

        <DecisionPackStatus
          pack={pack}
          history={decisionPackHistory}
          loading={decisionPackLoading}
          error={decisionPackError}
          hasResponsePlan={hasBackendPlan}
          canRefresh={canRespond}
          onRefresh={onRefreshDecisionPack}
          pending={pendingAction === 'decision-pack'}
        />

        {responsePlanError && !hasBackendPlan ? (
          <div
            role="status"
            className="border-b border-amber-300/40 bg-amber-500/10 px-4 py-2 text-[10px] text-amber-800 dark:text-amber-200"
          >
            Live response plan unavailable; showing the conservative field-derived fallback.
          </div>
        ) : null}

        {hasBackendPlan ? (
          <BackendResponsePlan
            incident={incident}
            plan={plan}
            history={responsePlanHistory}
            operatorBriefs={operatorBriefs}
            hypotheses={hypotheses}
            candidateRunbookStepIDs={pack?.candidate_runbook_step_ids}
            canRespond={canRespond}
            onRefresh={onRefresh}
            onReview={onReview}
            pendingAction={pendingAction}
          />
        ) : pack ? (
          <>
            <div
              role="status"
              className="border-b border-amber-300/40 bg-amber-500/10 px-4 py-2 text-[10px] text-amber-800 dark:text-amber-200"
            >
              AI reasoning is available, but action and resolution readiness remain unknown without
              a current response plan.
            </div>
            <OperatorBriefs briefs={operatorBriefs} />
            <Hypotheses hypotheses={hypotheses} />
            <CandidateRunbookSteps stepIDs={pack.candidate_runbook_step_ids} />
          </>
        ) : (
          <DerivedIncidentBrief incident={incident} />
        )}

        <AuthorityBoundary
          authoritative={hasBackendPlan && !isPreview}
          preview={isPreview}
          infrastructureExecution={plan?.infrastructure_execution}
        />
      </section>
    </SignalReferenceProvider>
  );
}
