// RecommendedActionCard — block 04's pause point (zone C). Renders one of:
//   • NOVEL   — no verified precedent → "Signal waits for you" + the server
//               action catalog (RemediationActions), each with Accept/Reject/Defer.
//   • RECOMMENDED — a verified precedent points at a runbook step → the receipt
//               (prior incidents, verification status, match reasons) + the
//               action, with an expandable pre-execution dossier.
//   • REFUSED — conflicting precedents → the server's refusal reason, verbatim.
//   • EXECUTED — one row per ActionRun with its live transcript pane.
//
// Governance rendered in the pixels: precedent comes from Signal's own history,
// so it uses the plain Chip atom, NOT AtlasChip (which stays reserved for the
// code-graph claims). Nothing here derives a recommendation client-side — the
// server's recommended_action is the sole authority; absence is the novel state.
import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Cpu,
  Lock,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { CodeVerdictBadge, SymbolChip } from '@/components/signal/codeReceipts';
import { signalApi } from '@/services/signalApiService';

const mono = 'font-mono tabular-nums';
const micro = 'text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground';

// The application lane — the code side of remediation. Everything else is infra.
// Used to split the catalog under labeled lane headers.
const APPLICATION_ACTIONS = new Set(['diagnose', 'fix_pr', 'app_remediate']);
const LANE_LABEL = { infra: 'Infra lane', application: 'Application lane' };
const LANE_HINT = {
  infra: 'rollback / restart / scale the deployment',
  application: 'investigate the service, fix the code, or run governed runtime ops',
};

function verificationTone(status) {
  switch (status) {
    case 'verified':
      return 'border-emerald-400/50 text-emerald-700 dark:text-emerald-300';
    case 'contradicted':
      return 'border-red-400/50 text-red-600 dark:text-red-400';
    default:
      return 'border-border text-muted-foreground';
  }
}

/** One prior-incident receipt chip; links to the incident, tone by verification. */
function PrecedentChip({ ref: precedent }) {
  return (
    <Link
      to={`/signal/incidents/${precedent.incident_id}`}
      title={[
        (precedent.match_reasons || []).join(' · '),
        Number.isFinite(precedent.score) ? `score ${precedent.score.toFixed(2)}` : '',
      ]
        .filter(Boolean)
        .join(' — ')}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] hover:underline',
        verificationTone(precedent.verification_status)
      )}
    >
      {precedent.incident_id}
      <span className="opacity-70">· {precedent.verification_status}</span>
      {precedent.verification_status === 'verified' && precedent.effectiveness ? (
        <span className="opacity-70">· {precedent.effectiveness}</span>
      ) : null}
    </Link>
  );
}
PrecedentChip.propTypes = { ref: PropTypes.object.isRequired };

const CLASS_TONES = {
  infra: 'border-sky-400/50 bg-sky-500/[0.07] text-sky-700 dark:text-sky-300',
  application: 'border-violet-400/50 bg-violet-500/[0.07] text-violet-700 dark:text-violet-300',
  mixed: 'border-border bg-muted/40 text-muted-foreground',
};
const CLASS_LABEL = {
  infra: 'infrastructure',
  application: 'application / code',
  mixed: 'undetermined',
};

/**
 * RoutingBanner — the LLM router's read on the incident (block 04's "AI
 * suggests" surface). Shows the remediation class, why, and which option the
 * router would pick. It is ALWAYS advisory: the deterministic floor is the
 * honest default, an LLM only enriches it, and nothing here executes. The
 * source chip makes "the model said" vs "the deterministic floor said" scannable.
 */
function RoutingBanner({ routing, reasonerModel }) {
  if (!routing?.class) return null;
  const tone = CLASS_TONES[routing.class] || CLASS_TONES.mixed;
  const bySource = routing.source === 'reasoner';
  return (
    <div className={cn('rounded-lg border px-3 py-2.5', tone)}>
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="h-4 w-4" />
        <b className="text-[12.5px]">
          {bySource ? 'AI suggests' : 'Signal routing'} —{' '}
          {CLASS_LABEL[routing.class] || routing.class}
        </b>
        <span
          className={cn(
            mono,
            'rounded-full border px-1.5 py-0.5 text-[9px] uppercase tracking-wide opacity-80'
          )}
          title={
            bySource
              ? `enriched by the reasoner${reasonerModel ? ` (${reasonerModel})` : ''}`
              : 'deterministic classification — the honest floor when the gateway is degraded'
          }
        >
          {bySource ? reasonerModel || 'reasoner' : 'deterministic'}
        </span>
      </div>
      {routing.rationale ? (
        <p className="mt-1 text-[11.5px] text-foreground/80">{routing.rationale}</p>
      ) : null}
      {routing.preferred_option ? (
        <p className="mt-1 text-[11.5px] text-foreground/85">
          <b className="uppercase tracking-[0.05em]">{routing.preferred_option}</b>
          {routing.option_validated ? (
            <span className={cn(micro, 'ml-1.5 normal-case tracking-normal')}>· preferred</span>
          ) : (
            <span className={cn(micro, 'ml-1.5 normal-case tracking-normal text-amber-600')}>
              · not currently offered
            </span>
          )}
          {routing.preferred_rationale ? (
            <span className="text-muted-foreground"> — {routing.preferred_rationale}</span>
          ) : null}
        </p>
      ) : routing.preferred_rationale ? (
        <p className="mt-1 text-[11.5px] text-muted-foreground">{routing.preferred_rationale}</p>
      ) : null}
    </div>
  );
}
RoutingBanner.propTypes = { routing: PropTypes.object, reasonerModel: PropTypes.string };

/**
 * ActionDossier — the "what would happen" panel, expandable before any execute.
 * Deterministic facts (target, blast radius, verification contract) rendered as
 * receipts; the RCA-linkage caution renders inline when Atlas contradicts. When
 * this action is the router's preferred option and the reasoner authored a
 * briefing, it renders as a clearly-labeled advisory layer — never mixed into
 * the deterministic receipts.
 */
function ActionDossier({ action, impact, briefing, reasonerModel }) {
  const contradicted = impact?.finding === 'change_no_intersection';
  const symbols = impact?.changed_symbols || [];
  return (
    <div className="mt-2 grid gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-[11.5px]">
      <div>
        <div className={micro}>what happens if you run this</div>
        <ul className="mt-1 grid gap-0.5 text-foreground/85">
          {action.target ? (
            <li>
              target <span className={mono}>{action.target}</span>
            </li>
          ) : null}
          {action.summary ? <li>{action.summary}</li> : null}
          {action.name === 'diagnose' ? (
            <li className="text-muted-foreground">
              read-only: collects findings and mutates nothing — no settle/verify, it completes when
              the investigation returns.
            </li>
          ) : (
            <li className="text-muted-foreground">
              verification: the bound recovery verifier must pass within the settle window, else the
              run escalates — it is never retried silently.
            </li>
          )}
        </ul>
        {/* diagnose lists the read-only surfaces it will investigate, so the
            operator sees exactly what it can read before running it. */}
        {action.connections?.length ? (
          <div className="mt-1.5">
            <div className={micro}>reads (read-only)</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {action.connections.map((conn) => (
                <span
                  key={`${conn.kind}:${conn.ref}`}
                  title={conn.detail || ''}
                  className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground"
                >
                  <span className="font-semibold uppercase">{conn.kind}</span>
                  <span className={mono}>{conn.ref}</span>
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      {action.name === 'rollback' && impact ? (
        <div>
          <div className={micro}>how this addresses the RCA</div>
          {contradicted ? (
            <p className="mt-1 text-amber-700 dark:text-amber-300">
              Atlas found no code path from{' '}
              <span className={mono}>{String(impact.commit || '').slice(0, 9)}</span> to this
              service — rollback does not address the proven cause. Weigh against the code verdict.
            </p>
          ) : (
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-foreground/85">
              reverts <span className={mono}>{String(impact.commit || '').slice(0, 9)}</span> —
              changed
              {symbols.slice(0, 3).map((symbol) => (
                <SymbolChip key={`${symbol.file}:${symbol.line}`} symbol={symbol} />
              ))}
            </p>
          )}
        </div>
      ) : null}
      {briefing ? (
        <div>
          <div className="flex items-center gap-1.5">
            <Cpu className="h-3 w-3 text-violet-500" />
            <span className={cn(micro, 'text-violet-600 dark:text-violet-300')}>
              {reasonerModel || 'reasoner'} · advisory
            </span>
          </div>
          <p className="mt-1 whitespace-pre-wrap text-foreground/85">{briefing}</p>
        </div>
      ) : null}
    </div>
  );
}
ActionDossier.propTypes = {
  action: PropTypes.object,
  impact: PropTypes.object,
  briefing: PropTypes.string,
  reasonerModel: PropTypes.string,
};

/** A live transcript pane — tails the runner's execution log (rung 2). While
 *  the run verifies, it polls the proxied /runs/{id}/log endpoint so the
 *  operator watches the rollout happen, then freezes on the final output. */
function TranscriptRow({ run, incidentId, pendingAction, onOpAction }) {
  const statusTone =
    run.status === 'verified' || run.status === 'complete'
      ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
      : run.status === 'failed'
        ? 'border-red-500/40 text-red-600 dark:text-red-400'
        : 'border-amber-500/50 text-amber-700 dark:text-amber-400';
  const initiator = run.initiator_kind === 'auto' ? `auto (${run.by})` : run.by;

  // Live execution log: fetch once the run has a transcript, and keep polling
  // while it verifies so the pane fills in as the runner streams output.
  const [log, setLog] = useState('');
  const paneRef = useRef(null);
  useEffect(() => {
    if (!incidentId || !run.id || !run.transcript_ref) return undefined;
    let cancelled = false;
    let timer = null;
    const tick = async () => {
      try {
        const res = await signalApi.runLog(incidentId, run.id);
        if (!cancelled && res?.log) setLog(res.log);
      } catch {
        /* transient — the next incident poll re-renders and retries */
      }
      if (!cancelled && (run.status === 'verifying' || run.status === 'running')) {
        timer = setTimeout(tick, 2500);
      }
    };
    tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [incidentId, run.id, run.transcript_ref, run.status]);
  // Autoscroll the pane as new lines arrive.
  useEffect(() => {
    if (paneRef.current) paneRef.current.scrollTop = paneRef.current.scrollHeight;
  }, [log]);

  const liveLog = log || run.transcript;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b className="text-[12px] text-foreground">
          {run.name} —{' '}
          {run.initiator_kind === 'auto'
            ? 'dispatched by'
            : run.name === 'diagnose' || run.name === 'fix_pr'
              ? 'run by'
              : 'approved by'}{' '}
          {initiator}
        </b>
        <span className={cn(mono, 'rounded border px-1.5 py-0.5 text-[9px] uppercase', statusTone)}>
          {run.status}
        </span>
      </div>
      {run.artifact_ref && /^https?:\/\//.test(run.artifact_ref) ? (
        <a
          href={run.artifact_ref}
          target="_blank"
          rel="noreferrer"
          className="mt-0.5 inline-block text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
        >
          {run.artifact_ref} →
        </a>
      ) : null}
      {run.detail ? <p className="mt-0.5 text-[11px] text-muted-foreground">{run.detail}</p> : null}
      {run.acknowledged_warnings?.length ? (
        <div className="mt-1 flex flex-wrap items-center gap-1">
          <span
            className={cn(micro, 'normal-case tracking-normal text-amber-700 dark:text-amber-400')}
          >
            overrode:
          </span>
          {run.acknowledged_warnings.map((warning) => (
            <span
              key={warning}
              title={warning}
              className="inline-flex max-w-full items-start gap-1 rounded-lg border border-amber-400/40 px-2 py-0.5 text-[10px] text-amber-700 line-through decoration-amber-500/50 dark:text-amber-400"
            >
              <AlertTriangle className="mt-0.5 h-2.5 w-2.5 shrink-0" />
              <span className="whitespace-normal break-words">{warning}</span>
            </span>
          ))}
        </div>
      ) : null}
      {liveLog ? (
        <pre
          ref={paneRef}
          className="mt-1.5 max-h-48 overflow-auto rounded bg-foreground/[0.04] p-2 font-mono text-[10.5px] leading-snug text-foreground/80"
        >
          {liveLog}
          {run.status === 'verifying' || run.status === 'running' ? (
            <span className="animate-pulse"> ▋</span>
          ) : null}
        </pre>
      ) : run.transcript_ref ? (
        <p className={cn(micro, 'mt-1 normal-case tracking-normal')}>
          {run.status === 'verifying'
            ? 'streaming execution transcript…'
            : 'execution transcript recorded'}{' '}
          · <span className={mono}>{run.transcript_ref}</span>
        </p>
      ) : null}
      <OpQueue run={run} pendingAction={pendingAction} onOpAction={onOpAction} />
    </div>
  );
}
TranscriptRow.propTypes = {
  run: PropTypes.object.isRequired,
  incidentId: PropTypes.string,
  pendingAction: PropTypes.string,
  onOpAction: PropTypes.func,
};

/** The per-op approval queue for an app_remediate run (M6). Each op shows its
 *  exact command verbatim; Approve mints a single-use grant and executes it,
 *  Deny records the refusal. Resolved ops show their result + grant fingerprint
 *  — the audit proof that a human authorized exactly this operation. */
function OpQueue({ run, pendingAction, onOpAction }) {
  if (!run.ops?.length) return null;
  const kindTone = {
    db: 'text-sky-600 dark:text-sky-400',
    ssh: 'text-amber-600 dark:text-amber-400',
    mcp: 'text-violet-600 dark:text-violet-400',
  };
  return (
    <div className="mt-2 grid gap-1.5">
      <div className={cn(micro, 'text-[9px]')}>operations — each approved individually</div>
      {run.ops.map((op) => {
        const pending = pendingAction === `op:${op.id}`;
        const isProposed = op.status === 'proposed';
        return (
          <div key={op.id} className="rounded-lg border border-border bg-card px-2.5 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn(mono, 'text-[9px] font-bold uppercase', kindTone[op.kind] || '')}>
                {op.kind}
              </span>
              <span className="text-[11.5px] text-foreground">{op.description}</span>
              <span
                className={cn(
                  mono,
                  'ml-auto rounded border px-1.5 py-0.5 text-[9px] uppercase',
                  op.status === 'executed'
                    ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                    : op.status === 'failed'
                      ? 'border-red-500/40 text-red-600 dark:text-red-400'
                      : op.status === 'denied'
                        ? 'border-border text-muted-foreground line-through'
                        : 'border-amber-500/50 text-amber-700 dark:text-amber-400'
                )}
              >
                {op.status}
              </span>
            </div>
            {/* The exact command must ALWAYS be fully readable before approval —
                the core safety property. Wrap; never clip the tail. */}
            <pre className="mt-1 whitespace-pre-wrap break-all rounded bg-foreground/[0.04] px-2 py-1 font-mono text-[10px] leading-snug text-foreground/80">
              {op.command}
            </pre>
            {op.target ? (
              <div className={cn(micro, 'mt-0.5 normal-case tracking-normal')}>
                via <span className={mono}>{op.target}</span>
              </div>
            ) : null}
            {isProposed ? (
              <div className="mt-1.5 flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => onOpAction?.(run.id, op.id, 'approve')}
                  className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <ShieldCheck className="h-3 w-3" />
                  {pending ? 'Approving…' : 'Approve & run'}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => onOpAction?.(run.id, op.id, 'deny')}
                  className="rounded-md border border-border px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-accent disabled:opacity-50"
                >
                  Deny
                </button>
              </div>
            ) : (
              <div className="mt-1 grid gap-0.5">
                {op.result ? (
                  <div className="text-[10.5px] text-muted-foreground">{op.result}</div>
                ) : null}
                <div className={cn(micro, 'normal-case tracking-normal')}>
                  {op.approved_by ? <>by {op.approved_by}</> : null}
                  {op.grant_hash ? (
                    <>
                      {' '}
                      · grant <span className={mono}>{op.grant_hash}</span>
                    </>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
OpQueue.propTypes = {
  run: PropTypes.object,
  pendingAction: PropTypes.string,
  onOpAction: PropTypes.func,
};

export default function RecommendedActionCard({
  recommendation,
  routing = null,
  reasonerModel = null,
  incidentId = null,
  actions = [],
  runs = [],
  impact = null,
  canRespond = false,
  pendingAction,
  onRunAction,
  onReviewDecision,
  onOpAction,
}) {
  const [expanded, setExpanded] = useState(false);
  // The action currently in its acknowledge-confirm step: { name, warnings }.
  // Set when an operator clicks a warned action; cleared on run or cancel.
  const [confirming, setConfirming] = useState(null);
  const status = recommendation?.status;
  const recommendedName = recommendation?.action_name;
  // The router's preferred option, only when the server actually offers it —
  // an unvalidated suggestion never highlights a runnable button.
  const preferredName = routing?.option_validated ? routing.preferred_option : null;

  // Dispatch decision: an action carrying advisory warnings pauses at the
  // confirm sheet; a clean action runs immediately. The confirm sheet is the
  // pixels of "manual intervention is the gate" — the human overrides the
  // warning with eyes on exactly what it is.
  const attemptRun = async (action) => {
    if (action.warnings?.length) {
      setConfirming({ name: action.name, warnings: action.warnings });
      return;
    }
    await onRunAction?.(action.name);
  };
  const confirmRun = async (name) => {
    const result = await onRunAction?.(name, { acknowledgeWarnings: true });
    // If the server surfaced fresh warnings (state changed since render), keep
    // the sheet open showing ITS warnings; otherwise close.
    if (result?.needsAck && result.warnings?.length) {
      setConfirming({ name, warnings: result.warnings });
    } else {
      setConfirming(null);
    }
  };

  return (
    <div className="grid gap-3">
      {/* ── the recommendation / novel banner ── */}
      {status === 'recommended' ? (
        <div className="rounded-lg border border-emerald-400/50 bg-emerald-500/[0.06] px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Play className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <b className="text-[13px] text-foreground">
              Recommended — seen before
              {recommendedName ? <>: {recommendedName}</> : null}
            </b>
            <span className={cn(micro, 'normal-case tracking-normal')}>
              {recommendation.eligible?.length || 0} verified precedent
              {(recommendation.eligible?.length || 0) === 1 ? '' : 's'}
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {(recommendation.eligible || []).map((precedent) => (
              <PrecedentChip key={precedent.incident_id} ref={precedent} />
            ))}
            {impact ? <CodeVerdictBadge verdict={impact.finding} /> : null}
          </div>
          <p className={cn(micro, 'mt-1.5 normal-case tracking-normal')}>
            precedent from this tenant&apos;s resolved incidents · advisory — never a merge input
          </p>
        </div>
      ) : status === 'none' && recommendation?.reason ? (
        <div className="rounded-lg border border-amber-400/50 bg-amber-500/[0.06] px-3 py-2.5">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" />
            No single recommendation — {recommendation.reason}
          </div>
          {(recommendation.context_only || []).length ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {recommendation.context_only.map((precedent) => (
                <PrecedentChip key={precedent.incident_id} ref={precedent} />
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-foreground">
            <Pause className="h-4 w-4 text-muted-foreground" />
            Never seen before — Signal waits for you
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            No verified precedent in this tenant&apos;s history matches this failure mode. Review
            the options below; execution stays a human decision.
          </p>
        </div>
      )}

      {/* ── the LLM router's read (advisory; deterministic floor + AI enrichment) ── */}
      <RoutingBanner routing={routing} reasonerModel={reasonerModel} />

      {/* ── the action catalog (server-owned; gates & reasons verbatim) ── */}
      {!canRespond ? (
        <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-[12px] text-muted-foreground">
          <Lock className="mt-0.5 h-3.5 w-3.5" />
          Remediation requires the responder or admin role. You have read access to the full
          investigation and its evidence.
        </div>
      ) : actions.length === 0 ? (
        <p className="text-[12px] text-muted-foreground">
          This engine offers no remediation actions for this service.
        </p>
      ) : (
        <div className="grid gap-2">
          {actions.map((action, actionIndex) => {
            const isRecommended = action.name === recommendedName && status === 'recommended';
            const isPreferred = action.name === preferredName;
            const pending = pendingAction === `action:${action.name}`;
            // The catalog is ordered infra-first (rollback/restart/scale) then
            // application (diagnose/fix_pr/app_remediate). Render a lane header
            // before the first action of each lane so the split the routing
            // banner names is explicit, not just colour-coded.
            const lane = APPLICATION_ACTIONS.has(action.name) ? 'application' : 'infra';
            const prevLane =
              actionIndex === 0
                ? null
                : APPLICATION_ACTIONS.has(actions[actionIndex - 1].name)
                  ? 'application'
                  : 'infra';
            const laneHeader = lane !== prevLane ? lane : null;
            // Only a HARD block (reason) disables the button. Advisory warnings
            // keep it enabled — they route through the confirm sheet instead.
            const disabled = !action.available || pending;
            const warned = action.available && action.warnings?.length > 0;
            const isConfirming = confirming?.name === action.name;
            const card = (
              <div
                className={cn(
                  'rounded-lg border px-3 py-2.5',
                  isRecommended
                    ? 'border-emerald-400/50 bg-emerald-500/[0.04]'
                    : isPreferred
                      ? 'border-violet-400/50 bg-violet-500/[0.04]'
                      : 'border-border bg-card'
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <b className="text-[11.5px] uppercase tracking-[0.06em] text-foreground">
                      {action.name}
                    </b>
                    <span
                      className={cn(
                        mono,
                        'rounded border border-border px-1.5 py-0.5 text-[9px] text-muted-foreground'
                      )}
                    >
                      {action.level}
                    </span>
                    {isRecommended ? (
                      <span className="rounded-full border border-emerald-400/50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                        recommended
                      </span>
                    ) : null}
                    {isPreferred && !isRecommended ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-violet-700 dark:text-violet-300">
                        <Sparkles className="h-2.5 w-2.5" />
                        AI suggests
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpanded((v) => (v === action.name ? false : action.name))}
                    className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                    aria-expanded={expanded === action.name}
                  >
                    {expanded === action.name ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                    what happens
                  </button>
                </div>
                <p className="mt-1 text-[12px] text-muted-foreground">{action.summary}</p>
                {/* Advisory warnings — amber, and the action stays runnable. A
                    human clicking through IS the intervention the gate stood in
                    for. Distinct from the red hard-lock (reason) below. */}
                {warned ? (
                  <ul className="mt-1.5 grid gap-1">
                    {action.warnings.map((warning) => (
                      <li
                        key={warning}
                        className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-400"
                      >
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                        <span>{warning}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {expanded === action.name ? (
                  <ActionDossier
                    action={action}
                    impact={impact}
                    briefing={isPreferred ? routing?.model_briefing : null}
                    reasonerModel={reasonerModel}
                  />
                ) : null}
                {isConfirming ? (
                  <div className="mt-2 rounded-lg border border-amber-400/60 bg-amber-500/[0.07] px-3 py-2.5">
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Run {action.name} anyway?
                    </div>
                    <ul className="mt-1 grid gap-0.5 text-[11px] text-amber-800/90 dark:text-amber-300/90">
                      {confirming.warnings.map((warning) => (
                        <li key={warning}>• {warning}</li>
                      ))}
                    </ul>
                    <p className="mt-1 text-[10.5px] text-muted-foreground">
                      Your acknowledgement is recorded on the run and in the ticket — the audit
                      trail shows you overrode {confirming.warnings.length} warning
                      {confirming.warnings.length === 1 ? '' : 's'}.
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => confirmRun(action.name)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-amber-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {pending ? 'Dispatching…' : 'Run anyway — I acknowledge'}
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => setConfirming(null)}
                        className="rounded-md border border-border px-3 py-1.5 text-[12px] font-semibold text-foreground hover:bg-accent disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={disabled}
                      title={action.reason || undefined}
                      onClick={() => attemptRun(action)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-semibold',
                        warned
                          ? 'bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50'
                          : action.executable
                            ? 'bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50'
                            : 'border border-border text-foreground hover:bg-accent disabled:opacity-50'
                      )}
                    >
                      {warned ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : action.executable ? (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      {pending
                        ? 'Dispatching…'
                        : action.name === 'diagnose'
                          ? 'Investigate'
                          : action.name === 'fix_pr'
                            ? 'Raise fix PR'
                            : warned
                              ? action.executable
                                ? 'Review & execute'
                                : 'Review & simulate'
                              : action.executable
                                ? 'Approve & execute'
                                : 'Simulate'}
                    </button>
                    {action.reason ? (
                      <span className="inline-flex items-center gap-1 text-[10.5px] text-red-600 dark:text-red-400">
                        <Lock className="h-3 w-3" />
                        {action.reason}
                      </span>
                    ) : null}
                    {action.target ? (
                      <span
                        className={cn(mono, 'text-[10px] text-muted-foreground')}
                        title={action.target}
                      >
                        {action.target}
                      </span>
                    ) : null}
                  </div>
                )}
              </div>
            );
            if (!laneHeader) return <div key={action.name}>{card}</div>;
            return (
              <div key={action.name} className="grid gap-2">
                <div className={cn(micro, 'mt-1 flex items-baseline gap-2')}>
                  {LANE_LABEL[laneHeader]}
                  <span className="font-normal normal-case tracking-normal text-muted-foreground/70">
                    {LANE_HINT[laneHeader]}
                  </span>
                </div>
                {card}
              </div>
            );
          })}
        </div>
      )}

      {/* ── executed runs + transcripts ── */}
      {runs.length ? (
        <div className="grid gap-2">
          <div className={micro}>execution — what ran</div>
          {runs.map((run) => (
            <TranscriptRow
              key={run.id || `${run.name}-${run.at}`}
              run={run}
              incidentId={incidentId}
              pendingAction={pendingAction}
              onOpAction={onOpAction}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

RecommendedActionCard.propTypes = {
  recommendation: PropTypes.object,
  routing: PropTypes.object,
  reasonerModel: PropTypes.string,
  incidentId: PropTypes.string,
  actions: PropTypes.array,
  runs: PropTypes.array,
  impact: PropTypes.object,
  canRespond: PropTypes.bool,
  pendingAction: PropTypes.string,
  onRunAction: PropTypes.func,
  onReviewDecision: PropTypes.func,
  onOpAction: PropTypes.func,
};
