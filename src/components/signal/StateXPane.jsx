// StateXPane — Block 04 State-X / FusionX remediation session pane (milestone M5).
// The REAL approval surface for the L3 actions (ROLLBACK, APP_REMEDIATE). Shows:
//   - Pre-flight runtime checklist — the probe results fetched from
//     GET /incidents/{id}/actions/{name}/preflight when the pane opened,
//     rendered verbatim (pass | warn | fail | unknown; "unknown" is the honest
//     "Signal cannot probe this from where it sits" — never shown as pass)
//   - Dispatch mode chip — pulse (governed FusionX session) | webhook
//     (deterministic runner) | simulation (no rule for this service+action)
//   - L3 approve-and-launch gate — dispatches through the SAME onRunAction hook
//     path as the lane buttons, including the acknowledge-warnings confirm
//     sheet (the backend re-evaluates its gates at dispatch and answers 409
//     warnings_unacknowledged; those warnings render verbatim)
//   - The runner's real execution transcript, tailed from /runs/{id}/log every
//     2.5s while the run is live (the TranscriptRow pattern) — no scripted lines
//   - Settle/verify window driven by the run's real settle_until / verify_by
//     timestamps, ticking in real time (no acceleration), with the two exits
//     driven by the run's real status
//
// This component manages real dispatch + transcript-tail state — it is no
// longer presentational-only. The preflight fetch itself lives in the parent
// (RoutedVerdictCard) so reopening the pane re-probes.
//
// FAIL-HONEST: nothing here claims a probe ran, a token was spent, or a session
// progressed unless the data came from the API. Loading renders a skeleton; a
// failed probe renders the error, never invented rows.
//
// Props:
//   incident: the LIVE incident record {id, service, actions[]} — refreshed by
//             the 2.5s incident poll, so the dispatched run (found by id in
//             actions[]) drives the status badge and settle window
//   action: the action name (rollback, app_remediate, etc.)
//   target: the action target (deploy/orders-api, aziron-pulse · pulse-db, etc.)
//   runbook: the ratified runbook description
//   preflight: null while the probe is in flight | {error} when it failed |
//              the preflight response {mode, checks, warnings, blocked,
//              block_reason, generated_at}
//   warnings: the catalog entry's advisory warnings — the acknowledge-sheet
//             fallback when the pre-flight probe itself failed
//   pendingAction: the hook's in-flight marker ("action:<name>")
//   onRunAction: the EXISTING dispatch hook — (name, {acknowledgeWarnings}) →
//                {ok, run} | {ok:false, needsAck, warnings} | {ok:false, message}
//   onRefreshPreflight: re-run the pre-flight probe (error-state retry)
//   onClose: callback to close the pane

import PropTypes from 'prop-types';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  HelpCircle,
  Lock,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { signalApi } from '@/services/signalApiService';

const mono = 'font-mono tabular-nums';
const micro = 'text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground';

// Dispatch mode chip — the real mode from the preflight response. The copy is
// the product copy: simulate is the review step, and only the "simulation" mode
// means the dispatch itself stays a simulation (audited, no rule matched).
const MODE_CHIPS = {
  pulse: {
    label: 'mode: pulse — governed FusionX session',
    cls: 'border-violet-400/50 bg-violet-500/[0.07] text-violet-700 dark:text-violet-300',
  },
  webhook: {
    label: 'mode: webhook — deterministic runner',
    cls: 'border-blue-400/50 bg-blue-500/[0.07] text-blue-700 dark:text-blue-300',
  },
  simulation: {
    label: 'mode: simulation — audited simulation only (no rule for this service+action)',
    cls: 'border-amber-400/50 bg-amber-500/[0.07] text-amber-700 dark:text-amber-300',
  },
};

// Session badge from the run's REAL status strings (the same ones
// RecommendedActionCard/TranscriptRow and IncidentStory read): running |
// verifying | verified | failed | complete. "failed" is the escalate exit —
// verification not corroborated, Signal escalates (the run is never retried
// silently); "escalated" is accepted defensively should the backend emit it.
const BADGE_BY_STATUS = {
  running: 'RUNNING',
  verifying: 'SETTLING',
  verified: 'RESOLVED',
  complete: 'RESOLVED',
  failed: 'ESCALATED',
  escalated: 'ESCALATED',
};

const BADGE_TONES = {
  'PRE-FLIGHT': 'border-border text-muted-foreground bg-card',
  RUNNING: 'border-blue-400/50 text-blue-600 dark:text-blue-400 bg-blue-500/[0.07]',
  SETTLING: 'border-amber-400/50 text-amber-600 dark:text-amber-300 bg-amber-500/[0.07]',
  RESOLVED: 'border-green-400/50 text-green-600 dark:text-green-400 bg-green-500/[0.07]',
  ESCALATED: 'border-red-400/50 text-red-600 dark:text-red-400 bg-red-500/[0.07]',
};

// A zero time.Time serializes as 0001-01-01T00:00:00Z — parseable but not a
// real deadline. Only epoch-positive timestamps count.
const realTime = (value) => {
  const ms = Date.parse(value || '');
  return Number.isFinite(ms) && ms > 0 ? ms : null;
};

// Pre-flight row. status pass | warn | fail | unknown come verbatim from the
// probe; pend is client-side only (the two rows that flip via the real flow).
// "unknown" is an honest answer — not probeable from Signal — and renders as
// its own neutral style, never as pass.
function PreFlightRow({ row }) {
  const statusConfig = {
    pass: {
      icon: Check,
      color: 'text-green-600 dark:text-green-400',
      bg: 'bg-green-500/[0.07] border-green-400/50',
    },
    warn: {
      icon: AlertTriangle,
      color: 'text-amber-600 dark:text-amber-300',
      bg: 'bg-amber-500/[0.07] border-amber-400/50',
    },
    fail: {
      icon: XCircle,
      color: 'text-red-600 dark:text-red-400',
      bg: 'bg-red-500/[0.07] border-red-400/50',
    },
    unknown: {
      icon: HelpCircle,
      color: 'text-muted-foreground',
      bg: 'bg-muted/20 border-dashed border-border',
    },
    pend: { icon: Clock, color: 'text-muted-foreground', bg: 'bg-muted/40 border-border' },
  };
  const config = statusConfig[row.status] || statusConfig.unknown;
  const Icon = config.icon;

  return (
    <div
      className={cn(
        'grid grid-cols-[18px_200px_1fr_64px] gap-2.5 rounded-lg border px-3 py-2',
        config.bg
      )}
    >
      <Icon className={cn('h-4 w-4 mt-0.5', config.color)} />
      <div className="text-[11.5px] font-semibold text-foreground">{row.name}</div>
      <div className="text-[11px] text-muted-foreground">{row.detail}</div>
      <div className={cn(mono, 'text-[9px] font-semibold text-right py-0.5', config.color)}>
        {row.status.toUpperCase()}
      </div>
    </div>
  );
}
PreFlightRow.propTypes = {
  row: PropTypes.shape({
    id: PropTypes.string,
    status: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    detail: PropTypes.string,
  }).isRequired,
};

// Settle/verify window — REAL times only. Ticks each second toward the run's
// own settle_until / verify_by deadlines (no acceleration, no demo speed-up);
// the two exits are driven by the run's real status: verified → recovery
// corroborated, failed → not corroborated, Signal escalates.
function SettleWindow({ run }) {
  const [now, setNow] = useState(() => Date.now());
  const settleUntil = realTime(run.settle_until);
  const verifyBy = realTime(run.verify_by);
  const live = run.status === 'verifying' || run.status === 'running';

  useEffect(() => {
    if (!live) return undefined;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [live]);

  const remaining = (deadline) => {
    if (!deadline) return null;
    const secs = Math.max(0, Math.floor((deadline - now) / 1000));
    return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  };

  const settleLeft = remaining(settleUntil);
  const verifyLeft = remaining(verifyBy);
  const resolvedExit = run.status === 'verified' || run.status === 'complete';
  const escalatedExit = run.status === 'failed' || run.status === 'escalated';

  return (
    <div className="mt-3 rounded-lg border border-border p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
        <Clock className="h-3.5 w-3.5" />
        Settle / verify window
        {settleLeft !== null ? (
          <span className={mono} title={`settle_until ${run.settle_until}`}>
            settle {settleLeft}
          </span>
        ) : null}
        {verifyLeft !== null ? (
          <span className={mono} title={`verify_by ${run.verify_by}`}>
            verify {verifyLeft}
          </span>
        ) : null}
        {settleLeft === null && verifyLeft === null ? (
          <span className="font-medium normal-case tracking-normal">
            no window timestamps on this run
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div
          className={cn(
            'rounded border p-2',
            resolvedExit ? 'border-green-400/50 bg-green-500/[0.07]' : 'border-border bg-muted/40',
            escalatedExit && 'opacity-60'
          )}
        >
          <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-foreground">
            <Check className="h-3 w-3 text-green-600 dark:text-green-400" />
            Recovery corroborated → RESOLVED
            {resolvedExit ? (
              <span className={cn(mono, 'ml-auto text-[8.5px] text-green-600 dark:text-green-400')}>
                TAKEN
              </span>
            ) : null}
          </div>
          <p className="text-[10px] text-muted-foreground">
            alert stream quiet through the window · verification contract holds
          </p>
        </div>
        <div
          className={cn(
            'rounded border p-2',
            escalatedExit ? 'border-red-400/50 bg-red-500/[0.07]' : 'border-border bg-muted/40',
            resolvedExit && 'opacity-60'
          )}
        >
          <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-foreground">
            <AlertTriangle className="h-3 w-3 text-amber-600 dark:text-amber-300" />
            Not corroborated → ESCALATE
            {escalatedExit ? (
              <span className={cn(mono, 'ml-auto text-[8.5px] text-red-600 dark:text-red-400')}>
                TAKEN
              </span>
            ) : null}
          </div>
          <p className="text-[10px] text-muted-foreground">
            incident stays OPEN · operator paged · transcript attached
          </p>
        </div>
      </div>
    </div>
  );
}
SettleWindow.propTypes = {
  run: PropTypes.shape({
    status: PropTypes.string,
    settle_until: PropTypes.string,
    verify_by: PropTypes.string,
  }).isRequired,
};

/**
 * StateXPane — the FusionX remediation session pane: live pre-flight probe
 * results, the L3 approve-and-launch gate (real dispatch through onRunAction,
 * acknowledge-warnings flow included), the runner's real transcript tail, and
 * the real settle/verify window. Stateful — it owns the dispatched run's
 * client-side snapshot and the transcript poll.
 */
export function StateXPane({
  incident,
  action = 'rollback',
  target = 'deploy/orders-api',
  runbook = 'rb-rollback-v3 (ratified)',
  preflight = null,
  warnings = [],
  pendingAction = null,
  onRunAction,
  onRefreshPreflight,
  onClose,
}) {
  // The ActionRun snapshot returned by the dispatch. The LIVE version of the
  // run — status, settle window, transcript_ref, artifact_ref — is read from
  // incident.actions[] (refreshed by the 2.5s incident poll) by id.
  const [dispatchedRun, setDispatchedRun] = useState(null);
  // The acknowledge-warnings confirm step: { warnings: [...] } | null.
  const [confirming, setConfirming] = useState(null);
  const [dispatchError, setDispatchError] = useState('');
  const [log, setLog] = useState('');
  const paneRef = useRef(null);

  const incidentId = incident.id;
  const liveRun = useMemo(() => {
    if (!dispatchedRun) return null;
    if (!dispatchedRun.id) return dispatchedRun;
    return (incident.actions || []).find((run) => run.id === dispatchedRun.id) || dispatchedRun;
  }, [incident.actions, dispatchedRun]);

  const preflightLoading = preflight == null;
  const preflightFailed = Boolean(preflight?.error);
  const preflightData = !preflightLoading && !preflightFailed ? preflight : null;
  const blocked = Boolean(preflightData?.blocked);
  const modeChip = preflightData?.mode ? MODE_CHIPS[preflightData.mode] : null;
  // The advisory warnings the approve click must pause on: the probe's own list
  // (the same strings the dispatch 409 carries); the catalog entry's warnings
  // only as the fallback when the probe itself failed.
  const gateWarnings = preflightData ? preflightData.warnings || [] : warnings || [];

  const pending = pendingAction === `action:${action}`;
  const sessionStatus = liveRun ? BADGE_BY_STATUS[liveRun.status] || 'RUNNING' : 'PRE-FLIGHT';
  const runIsLive = liveRun?.status === 'verifying' || liveRun?.status === 'running';

  // The two client-side rows: they flip only via the real flow — operator
  // approval passes when the dispatch actually succeeded; the token row stays
  // pend because Signal mints (and spends) it server-side, and only the
  // transcript is evidence of that.
  const clientRows = [
    {
      id: 'client-action-token',
      status: 'pend',
      name: 'Action token',
      detail:
        'minted server-side at dispatch — scope pins incident · service · action · single-use; the spend shows up in the transcript',
    },
    {
      id: 'client-operator-approval',
      status: liveRun ? 'pass' : 'pend',
      name: 'Operator approval',
      detail: liveRun
        ? 'recorded — this run was dispatched on your approval; the audit ledger carries operator identity + timestamp'
        : 'L3 — waiting for approval; recorded to the audit ledger with operator identity + timestamp',
    },
  ];

  // Dispatch through the EXISTING hook path — never a bespoke API call. The
  // hook toasts and reloads the incident; here we consume its return value:
  // ok:true stores the run; needsAck re-opens the confirm sheet with the
  // backend's re-evaluated warnings; any other failure renders in the pane.
  const dispatch = async (opts) => {
    setDispatchError('');
    const result = await onRunAction?.(action, opts);
    if (!result) return;
    if (result.ok) {
      setConfirming(null);
      setDispatchedRun(result.run || null);
      return;
    }
    if (result.needsAck) {
      setConfirming(result.warnings?.length ? { warnings: result.warnings } : null);
      return;
    }
    setConfirming(null);
    setDispatchError(result.message || `Failed to dispatch ${action}`);
  };

  const handleApprove = () => {
    if (gateWarnings.length) {
      setConfirming({ warnings: gateWarnings });
      return;
    }
    dispatch();
  };

  // Tail the runner's real execution log — the TranscriptRow pattern verbatim:
  // gated on transcript_ref, poll every 2500ms while the run is live, stop on a
  // terminal status.
  useEffect(() => {
    if (!incidentId || !liveRun?.id || !liveRun?.transcript_ref) return undefined;
    let cancelled = false;
    let timer = null;
    const tick = async () => {
      try {
        const res = await signalApi.runLog(incidentId, liveRun.id);
        if (!cancelled && res?.log) setLog(res.log);
      } catch {
        /* transient — the next incident poll re-renders and retries */
      }
      if (!cancelled && (liveRun.status === 'verifying' || liveRun.status === 'running')) {
        timer = setTimeout(tick, 2500);
      }
    };
    tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [incidentId, liveRun?.id, liveRun?.transcript_ref, liveRun?.status]);

  const liveLog = log || liveRun?.transcript || '';

  // Autoscroll the terminal as new lines arrive.
  useEffect(() => {
    if (paneRef.current) paneRef.current.scrollTop = paneRef.current.scrollHeight;
  }, [liveLog]);

  const runStatusTone =
    liveRun?.status === 'verified' || liveRun?.status === 'complete'
      ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
      : liveRun?.status === 'failed'
        ? 'border-red-500/40 text-red-600 dark:text-red-400'
        : 'border-amber-500/50 text-amber-700 dark:text-amber-400';

  const showSettle = Boolean(
    liveRun &&
    (['verifying', 'verified', 'failed', 'escalated', 'complete'].includes(liveRun.status) ||
      realTime(liveRun.settle_until) ||
      realTime(liveRun.verify_by))
  );

  return (
    <div className="relative rounded-lg border border-violet-400/50 bg-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2.5 pr-10">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={micro + ' text-violet-600 dark:text-violet-400'}>
            State-X — FusionX remediation session
          </span>
          {modeChip ? (
            <span
              className={cn(
                mono,
                'rounded border px-1.5 py-0.5 text-[9px] font-semibold',
                modeChip.cls
              )}
              title={
                preflightData?.generated_at ? `probed ${preflightData.generated_at}` : undefined
              }
            >
              {modeChip.label}
            </span>
          ) : preflightLoading ? (
            <span
              className={cn(
                mono,
                'rounded border border-border px-1.5 py-0.5 text-[9px] font-semibold text-muted-foreground'
              )}
            >
              probing pre-flight…
            </span>
          ) : null}
        </div>
        <span
          className={cn(
            mono,
            'text-[10px] font-semibold px-2 py-1 rounded border',
            BADGE_TONES[sessionStatus] || BADGE_TONES['PRE-FLIGHT']
          )}
        >
          {sessionStatus}
        </span>
      </div>

      {/* Scope */}
      <div
        className={cn(
          mono,
          'flex flex-wrap gap-3 px-4 py-2 text-[10.5px] text-muted-foreground text-xs'
        )}
      >
        <span>
          action <b className="text-foreground">{action}</b>
        </span>
        <span>
          target <b className="text-foreground">{target}</b>
        </span>
        <span>
          incident <b className="text-foreground">{incident.id}</b>
        </span>
        <span>
          service <b className="text-foreground">{incident.service}</b>
        </span>
        <span>
          runbook <b className="text-foreground">{runbook}</b>
        </span>
      </div>

      {/* Body */}
      <div className="px-4 py-3">
        {/* Pre-flight checklist — live probe results, never invented */}
        <h4 className={micro + ' mb-2 flex items-center gap-2 flex-wrap'}>
          Pre-flight — runtime dependencies
          <span className="rounded border border-border px-1.5 py-0.5 text-[9px] normal-case tracking-normal font-medium">
            {preflightLoading
              ? 'probing now…'
              : preflightFailed
                ? 'probe failed'
                : `live probes · re-probed on reopen${
                    preflightData?.generated_at ? ` · ${preflightData.generated_at}` : ''
                  }`}
          </span>
        </h4>
        {preflightLoading ? (
          <div className="grid gap-2 mb-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-9 rounded-lg border border-border bg-muted/40 motion-safe:animate-pulse"
              />
            ))}
          </div>
        ) : preflightFailed ? (
          <div className="mb-3 rounded-lg border border-red-400/50 bg-red-500/[0.06] px-3 py-2.5">
            <div className="flex items-start gap-1.5 text-[11.5px] font-semibold text-red-600 dark:text-red-400">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>pre-flight could not be probed — {preflight.error}</span>
            </div>
            {onRefreshPreflight ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onRefreshPreflight()}
                className="mt-2"
              >
                Retry pre-flight
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="grid gap-2 mb-3">
            {(preflightData.checks || []).map((check) => (
              <PreFlightRow
                key={check.id}
                row={{ id: check.id, status: check.status, name: check.name, detail: check.detail }}
              />
            ))}
            {clientRows.map((row) => (
              <PreFlightRow key={row.id} row={row} />
            ))}
          </div>
        )}

        {/* Approve gate / acknowledge-warnings confirm sheet */}
        {confirming ? (
          <div className="mb-3 rounded-lg border border-amber-400/60 bg-amber-500/[0.08] px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-amber-800 dark:text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              Run {action} anyway?
            </div>
            <ul className="mt-1 grid gap-0.5 text-[11px] text-amber-800/90 dark:text-amber-300/90">
              {confirming.warnings.map((warning) => (
                <li key={warning}>• {warning}</li>
              ))}
            </ul>
            <p className="mt-1 text-[10.5px] text-muted-foreground">
              Your override of {confirming.warnings.length} warning
              {confirming.warnings.length === 1 ? '' : 's'} is recorded on the run and in the audit
              trail.
            </p>
            <div className="mt-2 flex items-center gap-1.5">
              <Button
                size="sm"
                disabled={pending}
                onClick={() => dispatch({ acknowledgeWarnings: true })}
                className="bg-amber-600 text-white hover:bg-amber-700"
              >
                <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                {pending ? 'Dispatching…' : 'Run anyway'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => setConfirming(null)}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5 mb-3">
            {/* Disabled while the probe is in flight, while the engine blocks
                the dispatch, while a dispatch is pending, or once launched. A
                failed probe does NOT disable it: the backend re-checks its own
                gates at dispatch and its answer is authoritative. */}
            <Button
              onClick={handleApprove}
              disabled={preflightLoading || blocked || pending || Boolean(liveRun)}
              className="w-full bg-blue-600 text-white hover:bg-blue-700"
              size="sm"
            >
              {pending
                ? 'Dispatching…'
                : liveRun
                  ? 'Launched — session dispatched'
                  : 'Approve & launch — L3'}
            </Button>
            {blocked ? (
              <p className="mt-2 flex items-start gap-1.5 text-[11px] text-red-600 dark:text-red-400">
                <Lock className="mt-0.5 h-3 w-3 shrink-0" />
                blocked — {preflightData.block_reason || 'the engine refused this dispatch'}
              </p>
            ) : null}
            {dispatchError ? (
              <p className="mt-2 flex items-start gap-1.5 text-[11px] text-red-600 dark:text-red-400">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                {dispatchError}
              </p>
            ) : null}
            <p className="mt-2 text-[11px] text-muted-foreground">
              Approval dispatches the <b className="text-foreground">real action</b> through
              Signal&apos;s governed path for the mode above and is recorded to the audit ledger
              with your identity. The backend re-checks its gates at dispatch — live advisory
              warnings pause here for your explicit acknowledgement.
            </p>
          </div>
        )}

        {/* The dispatched run — real status, detail, artifact */}
        {liveRun ? (
          <div className="mb-3 rounded-lg border border-border bg-card px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b className="text-[12px] text-foreground">
                {liveRun.name || action} — run{' '}
                <span className={mono}>{liveRun.id || 'id pending'}</span>
              </b>
              <span
                className={cn(
                  mono,
                  'rounded border px-1.5 py-0.5 text-[9px] uppercase',
                  runStatusTone
                )}
              >
                {liveRun.status}
              </span>
            </div>
            {liveRun.artifact_ref && /^https?:\/\//.test(liveRun.artifact_ref) ? (
              <a
                href={liveRun.artifact_ref}
                target="_blank"
                rel="noreferrer"
                className="mt-0.5 inline-block text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                {liveRun.artifact_ref} →
              </a>
            ) : null}
            {liveRun.detail ? (
              <p className="mt-0.5 text-[11px] text-muted-foreground">{liveRun.detail}</p>
            ) : null}
          </div>
        ) : null}

        {/* Terminal transcript — the runner's own log, tailed live */}
        <h4 className={micro + ' mb-2 flex items-center gap-2 flex-wrap'}>
          Session transcript
          <span className="rounded border border-border px-1.5 py-0.5 text-[9px] normal-case tracking-normal font-medium">
            the runner&apos;s own log — nothing scripted
          </span>
        </h4>
        <div className="rounded-lg border border-border bg-slate-950 overflow-hidden mb-3">
          <div className="border-b border-slate-800 bg-slate-900 px-3 py-2 text-[10px] text-slate-500 flex items-center gap-2">
            <div className="flex gap-1">
              <div className="w-2 h-2 rounded-full bg-slate-700" />
              <div className="w-2 h-2 rounded-full bg-slate-700" />
              <div className="w-2 h-2 rounded-full bg-slate-700" />
            </div>
            <span className={mono}>
              {liveRun
                ? `${liveRun.name || action} · run ${liveRun.id || 'id pending'} · ${liveRun.status}`
                : 'no session — nothing dispatched'}
            </span>
          </div>
          <div ref={paneRef} className="max-h-64 overflow-auto p-3">
            {!liveRun ? (
              <p className="text-[11px] text-slate-600 italic">
                session not launched — Approve &amp; launch dispatches the real action; the
                transcript tails the runner&apos;s log.
              </p>
            ) : !liveLog ? (
              <p className="text-[11px] text-slate-500 italic">
                waiting for the run log — first lines arrive when the runner reports
              </p>
            ) : (
              <pre
                className={cn(
                  mono,
                  'whitespace-pre-wrap break-words text-[11px] leading-relaxed text-slate-300'
                )}
              >
                {liveLog}
                {runIsLive ? <span className="motion-safe:animate-pulse"> ▋</span> : null}
              </pre>
            )}
          </div>
        </div>

        {/* Settle / verify window — real timestamps, real status */}
        {showSettle ? <SettleWindow run={liveRun} /> : null}

        {/* Footer */}
        <p className="text-[10.5px] text-muted-foreground text-center mt-3">
          every row above is live data — pre-flight from the probe endpoint, transcript from the
          runner&apos;s log, status from the incident record. Signal never executes without the
          recorded approval above.
        </p>
      </div>

      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute top-2 right-2 p-1 hover:bg-muted rounded transition-colors"
        aria-label="Close"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

StateXPane.propTypes = {
  incident: PropTypes.shape({
    id: PropTypes.string,
    service: PropTypes.string,
    actions: PropTypes.arrayOf(PropTypes.object),
  }).isRequired,
  action: PropTypes.string,
  target: PropTypes.string,
  runbook: PropTypes.string,
  preflight: PropTypes.shape({
    action: PropTypes.string,
    service: PropTypes.string,
    mode: PropTypes.oneOf(['pulse', 'webhook', 'simulation']),
    checks: PropTypes.arrayOf(
      PropTypes.shape({
        id: PropTypes.string,
        name: PropTypes.string,
        status: PropTypes.oneOf(['pass', 'warn', 'fail', 'unknown']),
        detail: PropTypes.string,
      })
    ),
    warnings: PropTypes.arrayOf(PropTypes.string),
    blocked: PropTypes.bool,
    block_reason: PropTypes.string,
    generated_at: PropTypes.string,
    error: PropTypes.string,
  }),
  warnings: PropTypes.arrayOf(PropTypes.string),
  pendingAction: PropTypes.string,
  onRunAction: PropTypes.func,
  onRefreshPreflight: PropTypes.func,
  onClose: PropTypes.func,
};

export default StateXPane;
