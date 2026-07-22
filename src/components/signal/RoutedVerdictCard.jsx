// RoutedVerdictCard — Block 04 "Your move — routed". Shows the deterministic
// remediation routing verdict from classify.go: the CLASS (infra | application
// | mixed), RATIONALE string verbatim, and SIGNALS audit chips. For non-mixed
// states, the recommended lane expands and the other collapses to an accordion.
// For mixed, both lanes render and a "what would break the tie" panel shows the
// missing facts and the classify.go branches they unlock.
//
// Props:
//   incident: the incident record (service, change_anchor, chain_name, etc.)
//   classification: the Classify() output {class, rationale, signals[]}
//   codeVerdict: the Atlas code_incident_impact finding (change_intersects | change_no_intersection | "")
//   impact: the code impact finding from derived data
//   canRespond: whether user can execute actions
//   pendingAction: the action currently pending
//   onRunAction: callback when an action is run

import PropTypes from 'prop-types';
import { AlertTriangle, ZapOff, Lock, ShieldCheck, Play } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { signalApi } from '@/services/signalApiService';
import StateXPane from '@/components/signal/StateXPane';
import useStateXPane from '@/components/signal/useStateXPane';

const mono = 'font-mono tabular-nums';
const micro = 'text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground';

// ClassChip — renders the CLASS verdict badge (INFRA | APPLICATION | MIXED)
function ClassChip({ classification }) {
  const classMap = {
    infra: 'border-blue-400/50 bg-blue-500/[0.07] text-blue-700 dark:text-blue-300',
    application: 'border-violet-400/50 bg-violet-500/[0.07] text-violet-700 dark:text-violet-300',
    mixed: 'border-amber-400/50 bg-amber-500/[0.07] text-amber-700 dark:text-amber-300',
  };
  return (
    <span
      className={cn(
        mono,
        'inline-flex items-center rounded border px-2 py-0.5 text-[10.5px] font-semibold tracking-[0.05em]',
        classMap[classification] || 'border-border text-muted-foreground'
      )}
    >
      {classification.toUpperCase()}
    </span>
  );
}
ClassChip.propTypes = {
  classification: PropTypes.string.isRequired,
};

// SignalChip — renders one signal audit trail chip
function SignalChip({ signal }) {
  return (
    <span
      className={cn(
        mono,
        'inline-flex items-center rounded border border-border bg-muted/40 px-2 py-1 text-[10px] text-foreground'
      )}
    >
      {signal}
    </span>
  );
}
SignalChip.propTypes = {
  signal: PropTypes.string.isRequired,
};

// TieBreakerPanel — for MIXED class only. Shows the missing facts that would
// unlock a decisive classification. Maps each fact to the classify.go branch
// preconditions that would enable routing.
function TieBreakerPanel({ incident, codeVerdict }) {
  const missingFacts = [];

  // Missing code verdict: without one, neither Atlas verdict branch can fire.
  // A repo: mapping in the service catalog is its precondition — but the
  // observable fact on THIS incident is only that no verdict is recorded, so
  // that is all the copy asserts.
  if (!codeVerdict) {
    missingFacts.push({
      id: 'repo-mapping',
      title:
        'A code verdict — needs a repo: mapping for ' +
        (incident.service || 'this service') +
        ' in the service catalog',
      now: 'today: no code verdict is recorded for this incident. Without a repo: mapping Atlas cannot compute one; with a mapping (and the anchor below) it returns change_intersects or change_no_intersection.',
      unlocks: [
        { branch: 'anchored deploy + change_intersects', class: 'application' },
        { branch: 'anchored change + change_no_intersection', class: 'infra' },
      ],
    });
  }

  // Missing change anchor: needed for infra routing
  if (!incident.change_anchor) {
    missingFacts.push({
      id: 'change-anchor',
      title: 'A change anchor from deploy events (jenkins/argo webhook or deploy marker)',
      now: 'today: no change anchor recorded in the correlation window — nothing for a rollback to target and nothing for Atlas to diff.',
      unlocks: [
        { branch: 'anchored deploy, no code verdict yet', class: 'infra' },
        { branch: 'with mapping above + code verdict', class: 'both' },
      ],
    });
  }

  // Missing failure chain: needed for decisive chain-based routing
  if (!incident.chain_name || incident.chain_name.trim() === '') {
    missingFacts.push({
      id: 'failure-chain',
      title: 'A matched failure chain (causal chain identity)',
      now: "today: no chain matched this incident's event sequence, so keyword routing never ran.",
      unlocks: [
        { branch: 'memory leak · conn_pool · deadlock · panic', class: 'application' },
        { branch: 'oom · node pressure · failover · saturation · hpa', class: 'infra' },
      ],
    });
  }

  if (!missingFacts.length) return null;

  return (
    <div className="mt-4 rounded-lg border border-blue-400/50 bg-blue-500/[0.07] px-4 py-3">
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.07em] text-blue-700 dark:text-blue-300">
        <ZapOff className="h-4 w-4" />
        What would break the tie — the fix path for {incident.id || 'this incident'}
      </div>
      <p className="mt-2 text-[11.5px] text-foreground/90">
        <b>mixed is the classifier telling the truth:</b> none of its decisive branches had
        evidence. Each item below is a concrete, obtainable fact for this incident — and the exact
        classify.go branch it unlocks.
      </p>

      <div className="mt-3 grid gap-3">
        {missingFacts.map((fact) => (
          <div
            key={fact.id}
            className="grid grid-cols-[20px_1fr] gap-3 border-t border-border/50 pt-3 first:border-t-0 first:pt-0"
          >
            <div className="h-3.5 w-3.5 rounded-full border-2 border-blue-400/60 mt-1" />
            <div>
              <p className="text-[12px] font-semibold text-foreground">{fact.title}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{fact.now}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="text-[10px] text-muted-foreground">unlocks</span>
                {fact.unlocks.map((u, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        mono,
                        'text-[9.5px] px-1.5 py-0.5 rounded border border-border bg-card text-foreground/80'
                      )}
                    >
                      {u.branch}
                    </span>
                    <span
                      className={cn(
                        mono,
                        'text-[10px] px-1.5 py-0.5 rounded',
                        u.class === 'application'
                          ? 'border border-violet-400/50 bg-violet-500/[0.07] text-violet-700 dark:text-violet-300'
                          : 'border border-blue-400/50 bg-blue-500/[0.07] text-blue-700 dark:text-blue-300'
                      )}
                    >
                      {u.class === 'both' ? 'BOTH' : u.class.toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
TieBreakerPanel.propTypes = {
  incident: PropTypes.object.isRequired,
  codeVerdict: PropTypes.string,
};

// ActionCard — single action card, extracted from RemediationActions for lane-based rendering
// TODO(M5 phase 2): re-introduce `impact` here to render the code-identity
// receipt (changed symbols, file:line, owner, untested flag) at the approval
// gate, as RemediationActions does — dropped from this first cut.
function ActionCard({
  action,
  incident,
  pendingAction,
  onRunAction,
  confirming,
  setConfirming,
  onOpenStateXPane,
}) {
  const pending = pendingAction === `action:${action.name}`;
  const disabled = !action.available || pending;
  const warned = action.available && action.warnings?.length > 0;
  const isConfirming = confirming?.name === action.name;

  // ROLLBACK and APP_REMEDIATE additionally offer the State-X session pane —
  // the review-first approval surface: real pre-flight probes on open, then the
  // L3 approve-and-launch gate that dispatches through the SAME onRunAction
  // path (acknowledge-warnings flow included). The lane's own Execute button
  // keeps its unchanged direct path.
  const offersPanePreview = ['rollback', 'app_remediate'].includes(action.name);

  const attemptRun = () => {
    if (action.warnings?.length) {
      setConfirming({ name: action.name, warnings: action.warnings });
      return;
    }
    onRunAction?.(action.name);
  };

  const confirmRun = async () => {
    const result = await onRunAction?.(action.name, { acknowledgeWarnings: true });
    if (result?.needsAck && result.warnings?.length) {
      setConfirming({ name: action.name, warnings: result.warnings });
    } else {
      setConfirming(null);
    }
  };

  return (
    <div
      className={cn(
        'flex flex-col gap-2 rounded-lg border bg-card p-3.5',
        warned ? 'border-amber-400/50' : 'border-border',
        disabled && 'opacity-75'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <b className="text-[11.5px] uppercase tracking-[0.06em] text-foreground">{action.name}</b>
        <span
          className={cn(
            mono,
            'rounded border border-border px-1.5 py-0.5 text-[9px] text-muted-foreground'
          )}
        >
          {action.level}
        </span>
      </div>
      <p className="flex-1 text-[12px] text-muted-foreground">{action.summary}</p>
      {warned ? (
        <ul className="grid gap-1">
          {action.warnings.map((warning) => (
            <li
              key={warning}
              className="flex items-start gap-1.5 text-[10.5px] text-amber-700 dark:text-amber-400"
            >
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
              <span>{warning}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {isConfirming ? (
        <div className="rounded-lg border border-amber-400/60 bg-amber-500/[0.08] px-2.5 py-2">
          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            Run {action.name} anyway?
          </div>
          <p className="mt-1 text-[10px] text-muted-foreground">
            Your override of {confirming.warnings.length} warning
            {confirming.warnings.length === 1 ? '' : 's'} is recorded.
          </p>
          <div className="mt-2 flex items-center gap-1.5">
            <Button
              size="sm"
              disabled={pending}
              onClick={() => confirmRun()}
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
        <Button
          size="sm"
          variant={warned ? 'default' : action.executable ? 'default' : 'outline'}
          disabled={disabled}
          onClick={() => attemptRun()}
          title={action.reason || undefined}
          className={cn(
            'w-full justify-start overflow-hidden',
            warned && 'bg-amber-600 text-white hover:bg-amber-700'
          )}
        >
          {warned ? (
            <AlertTriangle className="mr-1.5 h-3.5 w-3.5 shrink-0" />
          ) : action.executable ? (
            <ShieldCheck className="mr-1.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <Play className="mr-1.5 h-3.5 w-3.5 shrink-0" />
          )}
          <span className="truncate">
            {pending
              ? 'Dispatching…'
              : warned
                ? action.executable
                  ? 'Review & execute'
                  : 'Review & simulate'
                : action.executable
                  ? 'Execute'
                  : 'Simulate'}
          </span>
        </Button>
      )}
      {offersPanePreview && onOpenStateXPane ? (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            onOpenStateXPane(
              incident,
              action.name,
              action.target,
              'ratified runbook',
              action.warnings || []
            )
          }
          className="w-full justify-start"
          title="Opens the State-X session pane — probes the runtime pre-flight now; nothing dispatches until you approve inside"
        >
          <Play className="mr-1.5 h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Review &amp; simulate</span>
        </Button>
      ) : null}
      {action.target ? (
        <span
          className={cn(mono, 'truncate text-[10px] text-muted-foreground')}
          title={action.target}
        >
          {action.target}
        </span>
      ) : null}
    </div>
  );
}

ActionCard.propTypes = {
  action: PropTypes.object.isRequired,
  incident: PropTypes.object,
  pendingAction: PropTypes.string,
  onRunAction: PropTypes.func,
  confirming: PropTypes.object,
  setConfirming: PropTypes.func,
  onOpenStateXPane: PropTypes.func,
};

/**
 * RoutedVerdictCard — the complete block 04 routing verdict. Shows the class,
 * rationale, and signals, then renders actions organized by lane based on the
 * classification (infra, application, or mixed). Integrates StateXPane for
 * L3 actions (rollback, app_remediate).
 */
export function RoutedVerdictCard({
  incident,
  classification,
  codeVerdict,
  impact = null,
  canRespond = true,
  pendingAction,
  onRunAction,
}) {
  const [confirming, setConfirming] = useState(null);
  const { isOpen: stateXOpen, paneData, openPane, closePane } = useStateXPane();

  // Pre-flight probe results for the pane's action: null while the probe is in
  // flight, {error} when it failed (the pane renders the honest error state —
  // never invented rows), else the backend's preflight response verbatim.
  // Re-fetched on every open/reopen so the rows are never stale.
  const [preflight, setPreflight] = useState(null);
  const preflightSeq = useRef(0);
  const incidentId = incident?.id;

  const fetchPreflight = useCallback(
    async (actionName) => {
      const seq = preflightSeq.current + 1;
      preflightSeq.current = seq;
      setPreflight(null);
      try {
        const data = await signalApi.preflight(incidentId, actionName);
        if (preflightSeq.current === seq) setPreflight(data);
      } catch (err) {
        if (preflightSeq.current !== seq) return;
        setPreflight({
          error:
            err.response?.data?.error ||
            err.response?.data?.message ||
            err.message ||
            'pre-flight request failed',
        });
      }
    },
    [incidentId]
  );

  const handleOpenStateXPane = useCallback(
    (paneIncident, actionName, target, runbook, warnings) => {
      openPane(paneIncident, actionName, target, runbook, warnings);
      fetchPreflight(actionName);
    },
    [fetchPreflight, openPane]
  );

  const handleRefreshPreflight = useCallback(() => {
    if (paneData?.action) fetchPreflight(paneData.action);
  }, [fetchPreflight, paneData]);

  if (!classification) return null;

  const { class: verdictClass, rationale, signals } = classification;
  const isRecommendedInfra = verdictClass === 'infra';
  const isRecommendedApp = verdictClass === 'application';
  const isMixed = verdictClass === 'mixed';

  // Separate actions into infra and application lanes
  const catalog = incident.available_actions || [];
  const infraActions = catalog.filter((a) => ['rollback', 'restart', 'scale'].includes(a.name));
  const appActions = catalog.filter((a) =>
    ['diagnose', 'fix_pr', 'app_remediate'].includes(a.name)
  );

  if (!canRespond) {
    return (
      <div className="rounded-lg border border-border bg-card p-4">
        <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 px-4 py-3 text-[12px] text-muted-foreground">
          <Lock className="mt-0.5 h-3.5 w-3.5" />
          Remediation requires the responder or admin role. You have read access to the full
          investigation.
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      {/* Header: class chip, rationale, deterministic badge */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className={micro}>04 Your move — routed</span>
        <ClassChip classification={verdictClass} />
        <span
          className={cn(
            mono,
            'text-[10px] px-1.5 py-0.5 rounded border border-border text-muted-foreground'
          )}
          title="pure function of the recorded facts — replays identically, auditable"
        >
          DETERMINISTIC
        </span>
      </div>

      {/* Rationale */}
      <p className="text-[15px] font-semibold leading-snug text-foreground mb-2">{rationale}</p>

      {/* Signals audit trail */}
      {signals?.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className={micro}>signals[] — audit trail</span>
          {signals.map((signal, i) => (
            <SignalChip key={i} signal={signal} />
          ))}
        </div>
      )}

      {/* Action lanes */}
      {isMixed ? (
        <>
          {/* MIXED: both lanes shown, neither preferred */}
          <div className="mt-4">
            <div className={micro + ' text-blue-600 dark:text-blue-400 mb-2'}>Infra lane</div>
            <p className="text-[10px] text-muted-foreground mb-2">
              rendered, not preferred — mixed offers both
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {infraActions.map((action) => (
                <ActionCard
                  key={action.name}
                  action={action}
                  impact={impact}
                  incident={incident}
                  pendingAction={pendingAction}
                  onRunAction={onRunAction}
                  confirming={confirming}
                  setConfirming={setConfirming}
                  onOpenStateXPane={handleOpenStateXPane}
                />
              ))}
            </div>
          </div>
          <div className="mt-4">
            <div className={micro + ' text-violet-600 dark:text-violet-400 mb-2'}>
              Application lane
            </div>
            <p className="text-[10px] text-muted-foreground mb-2">
              rendered, not preferred — mixed offers both
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {appActions.map((action) => (
                <ActionCard
                  key={action.name}
                  action={action}
                  impact={impact}
                  incident={incident}
                  pendingAction={pendingAction}
                  onRunAction={onRunAction}
                  confirming={confirming}
                  setConfirming={setConfirming}
                  onOpenStateXPane={handleOpenStateXPane}
                />
              ))}
            </div>
          </div>

          {/* Tie-breaker panel */}
          <TieBreakerPanel incident={incident} codeVerdict={codeVerdict} />
        </>
      ) : isRecommendedInfra ? (
        <>
          {/* INFRA: recommended lane expanded */}
          <div className="mt-3">
            <div className={micro + ' text-blue-600 dark:text-blue-400 mb-2'}>
              Recommended lane — Infra
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {infraActions.map((action) => (
                <ActionCard
                  key={action.name}
                  action={action}
                  impact={impact}
                  incident={incident}
                  pendingAction={pendingAction}
                  onRunAction={onRunAction}
                  confirming={confirming}
                  setConfirming={setConfirming}
                  onOpenStateXPane={handleOpenStateXPane}
                />
              ))}
            </div>
          </div>
          {/* Other lane: collapsed accordion */}
          {appActions.length > 0 && (
            <details className="mt-3 rounded-lg border border-border bg-muted/40 p-3">
              <summary className="cursor-pointer select-none text-[11.5px] font-semibold text-foreground">
                Application lane — not the recommended lane for this verdict
              </summary>
              <div className="mt-2 text-[10.5px] text-muted-foreground mb-3">
                {codeVerdict === 'change_no_intersection' ? (
                  <>
                    the code verdict is <span className={mono}>change_no_intersection</span> — no
                    changed symbol reaches the failing path
                  </>
                ) : (
                  <>the verdict routed to the infra lane: {rationale}</>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {appActions.map((action) => (
                  <ActionCard
                    key={action.name}
                    action={action}
                    impact={impact}
                    incident={incident}
                    pendingAction={pendingAction}
                    onRunAction={onRunAction}
                    confirming={confirming}
                    setConfirming={setConfirming}
                    onOpenStateXPane={handleOpenStateXPane}
                  />
                ))}
              </div>
            </details>
          )}
        </>
      ) : isRecommendedApp ? (
        <>
          {/* APPLICATION: recommended lane expanded */}
          <div className="mt-3">
            <div className={micro + ' text-violet-600 dark:text-violet-400 mb-2'}>
              Recommended lane — Application
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {appActions.map((action) => (
                <ActionCard
                  key={action.name}
                  action={action}
                  impact={impact}
                  incident={incident}
                  pendingAction={pendingAction}
                  onRunAction={onRunAction}
                  confirming={confirming}
                  setConfirming={setConfirming}
                  onOpenStateXPane={handleOpenStateXPane}
                />
              ))}
            </div>
          </div>
          {/* Other lane: collapsed accordion */}
          {infraActions.length > 0 && (
            <details className="mt-3 rounded-lg border border-border bg-muted/40 p-3">
              <summary className="cursor-pointer select-none text-[11.5px] font-semibold text-foreground">
                Infra lane — not the recommended lane for this verdict
              </summary>
              <div className="mt-2 text-[10.5px] text-muted-foreground mb-3">
                per the verdict: &ldquo;{rationale}&rdquo; — the infra lane stays one click away
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {infraActions.map((action) => (
                  <ActionCard
                    key={action.name}
                    action={action}
                    impact={impact}
                    incident={incident}
                    pendingAction={pendingAction}
                    onRunAction={onRunAction}
                    confirming={confirming}
                    setConfirming={setConfirming}
                    onOpenStateXPane={handleOpenStateXPane}
                  />
                ))}
              </div>
            </details>
          )}
        </>
      ) : null}

      {/* State-X pane — the REAL approval surface (M5). Pre-flight rows come
          from the probe endpoint; Approve & launch dispatches through the SAME
          onRunAction hook path as the ActionCard button (acknowledge-warnings
          flow included) and the transcript tails the runner's real log. The
          LIVE incident prop (not the open-time snapshot) keeps the dispatched
          run's status current via the 2.5s incident poll; keying by action
          resets the pane's dispatch state when a different action opens it. */}
      {stateXOpen && paneData && (
        <StateXPane
          key={paneData.action}
          incident={incident}
          action={paneData.action}
          target={paneData.target}
          runbook={paneData.runbook}
          warnings={paneData.warnings}
          preflight={preflight}
          pendingAction={pendingAction}
          onRunAction={onRunAction}
          onRefreshPreflight={handleRefreshPreflight}
          onClose={closePane}
        />
      )}

      <p className="mt-3 text-[10.5px] text-muted-foreground border-t border-border pt-2">
        typed by the deterministic runbook compiler · advisory — Signal never executes without
        approval; L3 actions require it explicitly
      </p>
    </div>
  );
}

RoutedVerdictCard.propTypes = {
  incident: PropTypes.object.isRequired,
  classification: PropTypes.shape({
    class: PropTypes.string,
    rationale: PropTypes.string,
    signals: PropTypes.arrayOf(PropTypes.string),
  }),
  codeVerdict: PropTypes.string,
  impact: PropTypes.object,
  canRespond: PropTypes.bool,
  pendingAction: PropTypes.string,
  onRunAction: PropTypes.func,
};

export default RoutedVerdictCard;
