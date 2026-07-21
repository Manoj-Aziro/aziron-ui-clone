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
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Lock,
  Pause,
  Play,
  ShieldCheck,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { CodeVerdictBadge, SymbolChip } from '@/components/signal/codeReceipts';

const mono = 'font-mono tabular-nums';
const micro = 'text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground';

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

/**
 * ActionDossier — the "what would happen" panel, expandable before any execute.
 * Deterministic facts (target, blast radius, verification contract) rendered as
 * receipts; the RCA-linkage caution renders inline when Atlas contradicts.
 */
function ActionDossier({ action, impact }) {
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
          <li className="text-muted-foreground">
            verification: the bound recovery verifier must pass within the settle window, else the
            run escalates — it is never retried silently.
          </li>
        </ul>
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
    </div>
  );
}
ActionDossier.propTypes = { action: PropTypes.object, impact: PropTypes.object };

/** A live transcript pane fed by the incident poll — the execution receipt. */
function TranscriptRow({ run }) {
  const statusTone =
    run.status === 'verified'
      ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
      : run.status === 'failed'
        ? 'border-red-500/40 text-red-600 dark:text-red-400'
        : 'border-amber-500/50 text-amber-700 dark:text-amber-400';
  const initiator = run.initiator_kind === 'auto' ? `auto (${run.by})` : run.by;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b className="text-[12px] text-foreground">
          {run.name} — {run.initiator_kind === 'auto' ? 'dispatched by' : 'approved by'} {initiator}
        </b>
        <span className={cn(mono, 'rounded border px-1.5 py-0.5 text-[9px] uppercase', statusTone)}>
          {run.status}
        </span>
      </div>
      {run.detail ? <p className="mt-0.5 text-[11px] text-muted-foreground">{run.detail}</p> : null}
      {run.transcript ? (
        <pre className="mt-1.5 max-h-48 overflow-auto rounded bg-foreground/[0.04] p-2 font-mono text-[10.5px] leading-snug text-foreground/80">
          {run.transcript}
        </pre>
      ) : run.transcript_ref ? (
        <p className={cn(micro, 'mt-1 normal-case tracking-normal')}>
          execution transcript recorded · <span className={mono}>{run.transcript_ref}</span>
        </p>
      ) : null}
    </div>
  );
}
TranscriptRow.propTypes = { run: PropTypes.object.isRequired };

export default function RecommendedActionCard({
  recommendation,
  actions = [],
  runs = [],
  impact = null,
  canRespond = false,
  pendingAction,
  onRunAction,
  onReviewDecision,
}) {
  const [expanded, setExpanded] = useState(false);
  const status = recommendation?.status;
  const recommendedName = recommendation?.action_name;
  const catalogAction = actions.find((a) => a.name === recommendedName) || null;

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
          {actions.map((action) => {
            const isRecommended = action.name === recommendedName && status === 'recommended';
            const pending = pendingAction === `action:${action.name}`;
            const disabled = !action.available || pending;
            return (
              <div
                key={action.name}
                className={cn(
                  'rounded-lg border px-3 py-2.5',
                  isRecommended
                    ? 'border-emerald-400/50 bg-emerald-500/[0.04]'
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
                {expanded === action.name ? (
                  <ActionDossier action={action} impact={impact} />
                ) : null}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={disabled}
                    title={action.reason || undefined}
                    onClick={() => onRunAction?.(action.name)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-semibold',
                      action.executable
                        ? 'bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50'
                        : 'border border-border text-foreground hover:bg-accent disabled:opacity-50'
                    )}
                  >
                    {action.executable ? (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    {pending
                      ? 'Dispatching…'
                      : action.executable
                        ? 'Approve & execute'
                        : 'Simulate'}
                  </button>
                  {action.reason ? (
                    <span className="inline-flex items-center gap-1 text-[10.5px] text-amber-700 dark:text-amber-400">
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
            <TranscriptRow key={run.id || `${run.name}-${run.at}`} run={run} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

RecommendedActionCard.propTypes = {
  recommendation: PropTypes.object,
  actions: PropTypes.array,
  runs: PropTypes.array,
  impact: PropTypes.object,
  canRespond: PropTypes.bool,
  pendingAction: PropTypes.string,
  onRunAction: PropTypes.func,
  onReviewDecision: PropTypes.func,
};
