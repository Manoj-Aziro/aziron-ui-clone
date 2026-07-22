// SignalIncidentDetail — the incident console, ported from the approved
// proto-final design (mesh-e2e/artifacts/ux-prototypes/proto-final.html).
// Layout: command bar → "What happened" strip → 3-column cockpit
// (correlation fingerprint rail · numbered verdict stack 01–04 · evidence
// ledger tabs) → stat ticker. Deep engineering internals stay out of the
// page (Engineering Wiki link in the ticker).
// Atlas code intelligence renders as a first-class layer (violet accent):
// left-rail code context, the 01 corroboration strip, code-evidence rows,
// with honest states for "no linked repository" and "no code mapping".
import PropTypes from 'prop-types';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CircleDot,
  Clock,
  FileText,
  LoaderCircle,
  Lock,
  RotateCcw,
  Ticket,
  X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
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
import { signalApi } from '@/services/signalApiService';
import { useSignalIncidentDetail } from '@/pages/Signal/hooks/useSignalIncidentDetail';
import { workstationsClaimingIncident } from '@/pages/Signal/hooks/useSignalWorkstations';
import { useSignalRuntime } from '@/pages/Signal/SignalRuntimeContext';
import IncidentStory from '@/components/signal/IncidentStory';
import ResolutionLearningCard from '@/components/signal/ResolutionLearningCard';
import RecommendedActionCard from '@/components/signal/RecommendedActionCard';
import { atlasChipClass } from '@/components/signal/atoms';
import {
  CodeVerdictBadge,
  ConfidenceArithmetic,
  CallPath,
  SimilarIncidentsPanel,
  UntestedChangedWarning,
  baseName,
  latestImpactFinding,
  parseResultJSON,
} from '@/components/signal/codeReceipts';

// Correlation dimension weights (engine defaults; presentation only).
const DIM_WEIGHTS = [
  ['signature', 0.4],
  ['topology', 0.25],
  ['causal', 0.2],
  ['change', 0.1],
  ['temporal', 0.05],
];
const CONFIDENCE_GATE = 70;

const mono = 'font-mono tabular-nums';
const micro = 'text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground';

const atlasChip = atlasChipClass;

/**
 * groupLookalikeEvents folds consecutive events that share class, service and
 * timestamp into one row. These are real, distinct alerts — a grouped
 * Alertmanager webhook fans out into one event per firing series — but they
 * render as identical rows, so the stream reads like duplicated data. Folding
 * them and surfacing the fingerprints that differ shows the truth: N distinct
 * alerts, not one repeated N times.
 */
function groupLookalikeEvents(events) {
  const groups = [];
  for (const event of events) {
    const key = `${event.class || event.event_type}|${event.service}|${event.observed_at || event.timestamp}`;
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.members.push(event);
      continue;
    }
    groups.push({ key, members: [event] });
  }
  return groups;
}

/**
 * EventRow — one ingested event, with the two things the chips alone cannot
 * answer: WHAT the alert said, and WHY it attached. The score and per-dimension
 * values are the engine's actual arithmetic; `reason` is its own words. All of
 * it is already on the event — it was simply not being shown.
 */
// Canonical scoring dimensions; anything else in the map is an auxiliary
// receipt (topology_proximity, topology_unknown) rendered as context, never
// as a scored bar.
const SCORING_DIMS = new Set(['signature', 'topology', 'causal', 'change', 'temporal']);

function EventRow({ event, members }) {
  const [open, setOpen] = useState(false);
  const dims = Object.entries(event.dimensions || {}).filter(
    ([key, v]) => v > 0 && SCORING_DIMS.has(key)
  );
  const proximity = event.dimensions?.topology_proximity;
  const summary = event.annotations?.summary || '';
  return (
    <div className="mb-2 rounded-lg border border-border bg-muted/40 px-3 py-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full text-left"
        aria-expanded={open}
      >
        <div className="flex items-baseline justify-between gap-2">
          <b className="truncate text-xs font-semibold text-foreground">
            {event.class || event.event_type} · {event.service}
            {members.length > 1 ? (
              <span className={cn(mono, 'ml-1.5 font-normal text-muted-foreground')}>
                ×{members.length}
              </span>
            ) : null}
          </b>
          <time className={cn('whitespace-nowrap text-[10px] text-muted-foreground', mono)}>
            {hhmmss(event.observed_at || event.timestamp)}
          </time>
        </div>
        {/* What actually fired — the alert's own words. */}
        {summary ? (
          <p className="mt-0.5 truncate text-[11px] text-foreground/80" title={summary}>
            {summary}
          </p>
        ) : null}
        {members.length > 1 ? (
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            {members.length} distinct alerts in one grouped webhook —{' '}
            <span className={mono}>
              {members
                .map((m) => String(m.fingerprint || m.event_id || '').slice(-6))
                .filter(Boolean)
                .join(' · ')}
            </span>
          </p>
        ) : null}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="rounded border border-border px-1.5 font-mono text-[9px] text-muted-foreground">
            {event.source}
          </span>
          {event.decision ? (
            <span
              className={cn(
                'rounded border px-1.5 font-mono text-[9px]',
                event.decision === 'suppressed'
                  ? 'border-amber-400/50 text-amber-600 dark:text-amber-300'
                  : 'border-border text-muted-foreground'
              )}
            >
              {event.decision}
            </span>
          ) : null}
          {dims.map(([key]) => (
            <span
              key={key}
              className="rounded border border-blue-400/40 px-1.5 font-mono text-[9px] uppercase text-blue-600 dark:text-blue-400"
            >
              {key}
            </span>
          ))}
          {typeof event.score === 'number' ? (
            <span className={cn(mono, 'ml-auto text-[10px] text-muted-foreground')}>
              score {event.score.toFixed(2)}
            </span>
          ) : null}
          <span className="text-[10px] text-muted-foreground">{open ? '▴' : '▾'}</span>
        </div>
      </button>

      {open ? (
        <div className="mt-2 border-t border-border pt-2">
          {/* Why it attached: the engine's own sentence, then its arithmetic. */}
          {event.reason ? (
            <p className="mb-2 text-[11px] text-foreground/90">
              <span className={micro}>decision · </span>
              {event.reason}
            </p>
          ) : null}
          {dims.length ? (
            <div className="mb-2">
              <div className={micro}>dimension scores</div>
              {dims.map(([key, value]) => (
                <div key={key} className="mt-1 grid grid-cols-[70px_1fr_34px] items-center gap-2">
                  <span className="text-[10.5px] text-foreground/80">
                    {key}
                    {key === 'topology' && proximity ? (
                      <span className="block text-[9px] text-muted-foreground">
                        0.9×{Number(proximity).toFixed(2)} edge
                      </span>
                    ) : null}
                  </span>
                  <span className="h-1.5 overflow-hidden rounded bg-muted">
                    <span
                      className="block h-full rounded-r bg-blue-500"
                      style={{ width: `${Math.min(100, Math.round(value * 100))}%` }}
                    />
                  </span>
                  <span className={cn(mono, 'text-right text-[10.5px] text-foreground/70')}>
                    {value.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
          <div className="grid gap-0.5">
            {[
              ['alert rule', event.event_type],
              ['resource', event.resource],
              ['severity', event.severity],
              ['status', event.status],
              ['fingerprint', event.fingerprint || event.external_id],
              ['observed', event.observed_at],
              ['received', event.received_at],
            ]
              .filter(([, v]) => v)
              .map(([label, value]) => (
                <div key={label} className="flex justify-between gap-2 text-[10.5px]">
                  <span className="text-muted-foreground">{label}</span>
                  <span
                    className={cn(mono, 'truncate text-right text-foreground/80')}
                    title={value}
                  >
                    {value}
                  </span>
                </div>
              ))}
          </div>
          {/* The monitoring tool's own webhook body, verbatim as ingested —
              the ground truth every normalized field above derives from. */}
          {event.raw_payload ? (
            <details className="mt-2">
              <summary className="cursor-pointer select-none text-[10.5px] font-medium text-muted-foreground hover:text-foreground">
                raw payload · {event.source}
                {event.source_instance ? `/${event.source_instance}` : ''} webhook (as received)
              </summary>
              <pre
                className={cn(
                  mono,
                  'mt-1.5 max-h-64 overflow-auto rounded-md border border-border bg-muted/60 p-2 text-[10px] leading-relaxed text-foreground/80'
                )}
              >
                {JSON.stringify(event.raw_payload, null, 2)}
              </pre>
            </details>
          ) : (
            <p className="mt-2 text-[10px] text-muted-foreground">
              raw payload not retained for this event
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

function Chip({ tone = 'default', children, title }) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px]',
        tone === 'warn' &&
          'border-amber-400/50 text-amber-700 dark:border-amber-400/40 dark:text-amber-300',
        tone === 'crit' &&
          'border-red-400/50 text-red-600 dark:border-red-400/40 dark:text-red-400',
        tone === 'default' && 'border-border text-muted-foreground'
      )}
    >
      {children}
    </span>
  );
}

function DimRow({ label, value, weight, hint }) {
  const zero = value === null || value === undefined;
  return (
    <div className="my-1.5 grid grid-cols-[64px_1fr_64px] items-center gap-2" title={hint}>
      <span className="text-[11px] text-foreground/80">{label}</span>
      <span
        className={cn(
          'relative h-1.5 overflow-hidden rounded bg-muted',
          zero &&
            'bg-[repeating-linear-gradient(45deg,hsl(var(--muted))_0_4px,hsl(var(--border))_4px_5px)]'
        )}
      >
        {!zero && (
          <span
            className="absolute inset-y-0 left-0 rounded-r bg-blue-500"
            style={{ width: `${Math.min(100, Math.round(value * 100))}%` }}
          />
        )}
      </span>
      <span className={cn('text-right text-[11px] text-foreground/70', mono)}>
        {zero ? '—' : value.toFixed(2)}·
        <span className="text-muted-foreground">w.{Math.round(weight * 100)}</span>
      </span>
    </div>
  );
}

function FunnelRow({ label, width, value }) {
  return (
    <div className="my-1.5 grid grid-cols-[74px_1fr_48px] items-center gap-2">
      <span className="text-[11px] text-foreground/80">{label}</span>
      <span
        className="h-3 rounded-r bg-blue-500/80"
        style={{ width: `${Math.max(1, width)}%`, minWidth: 4 }}
      />
      <span className={cn('text-right text-[11px] text-foreground', mono)}>{value}</span>
    </div>
  );
}

// The estate Grafana hosting the Loki drilldown. Overridable per deployment;
// the default is the dogfood estate this console currently observes.
const GRAFANA_BASE_URL = import.meta.env?.VITE_GRAFANA_BASE_URL || 'http://172.30.38.246:3000';

// grafanaLokiStreamUrl deep-links the Loki logs drilldown filtered to one
// service's error stream. Signal stores the canonical environment (stg01/stg02)
// while Loki streams carry the wire label (stg) — translate, never pass
// through, or the drilldown opens empty.
function grafanaLokiStreamUrl(service, environment) {
  const lokiEnv = /^stg\d+$/.test(environment || '') ? 'stg' : environment || '';
  const filters = [
    `var-filters=${encodeURIComponent(`environment|=|${lokiEnv}`)}`,
    `var-filters=${encodeURIComponent(`service_name|=|${service || ''}`)}`,
    `var-filters=${encodeURIComponent('level|=|error')}`,
  ].join('&');
  return `${GRAFANA_BASE_URL}/a/grafana-lokiexplore-app/explore/environment/${encodeURIComponent(lokiEnv)}/logs?from=now-1h&to=now&var-ds=loki&${filters}`;
}

function Fact({ label, value, valueClass }) {
  return (
    <div className="my-1.5 flex justify-between gap-2 text-[11px]">
      <span className="text-muted-foreground">{label}</span>
      <b className={cn('text-right font-semibold text-foreground', mono, valueClass)}>{value}</b>
    </div>
  );
}

function RailHeading({ children }) {
  return <h2 className={cn(micro, 'mb-2.5 mt-0')}>{children}</h2>;
}

function VerdictHeading({ k, children }) {
  return (
    <h3 className={cn(micro, 'mb-2 flex items-center gap-2 text-[11px]')}>
      <span className="rounded bg-muted-foreground px-1.5 py-0.5 font-mono text-[10px] normal-case tracking-normal text-background">
        {k}
      </span>
      {children}
    </h3>
  );
}

// TriageStrip — zone B of block 04. The triage actions (Ack / Assign / Note)
// that are never gated by remediation: an operator can always take ownership of
// an incident and record a note, independent of whether any action can run.
// Assign prefills from the engine's suggested_owner.
function TriageStrip({ incident, canRespond, pendingAction, onAck, onAssign, onNote }) {
  const [owner, setOwner] = useState(incident?.owner || incident?.suggested_owner || '');
  const [note, setNote] = useState('');
  if (!canRespond) return null;
  const acked = Boolean(incident?.acked_by);
  const assigned = Boolean(incident?.owner);
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2">
      <span className={cn(micro, 'text-[10px]')}>triage</span>
      <Button
        size="sm"
        variant="outline"
        disabled={acked || pendingAction === 'ack'}
        onClick={onAck}
        title={acked ? `acknowledged by ${incident.acked_by}` : undefined}
      >
        {acked ? `Acked · ${incident.acked_by}` : 'Ack'}
      </Button>
      <div className="flex items-center gap-1">
        <input
          value={owner}
          onChange={(e) => setOwner(e.target.value)}
          placeholder="owner@team"
          className="h-8 w-44 rounded-md border border-border bg-background px-2 text-[12px] outline-none focus:ring-1 focus:ring-ring"
        />
        <Button
          size="sm"
          variant="outline"
          disabled={!owner.trim() || pendingAction === 'assign'}
          onClick={() => onAssign?.(owner.trim())}
        >
          {assigned ? 'Reassign' : 'Assign'}
        </Button>
        {incident?.suggested_owner && owner !== incident.suggested_owner ? (
          <button
            type="button"
            onClick={() => setOwner(incident.suggested_owner)}
            className="text-[10.5px] text-muted-foreground underline hover:text-foreground"
            title="use the engine's suggested owner"
          >
            suggested: {incident.suggested_owner}
          </button>
        ) : null}
      </div>
      <div className="flex flex-1 items-center gap-1">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && note.trim()) {
              onNote?.(note.trim());
              setNote('');
            }
          }}
          placeholder="add a note…"
          className="h-8 min-w-[8rem] flex-1 rounded-md border border-border bg-background px-2 text-[12px] outline-none focus:ring-1 focus:ring-ring"
        />
        <Button
          size="sm"
          variant="outline"
          disabled={!note.trim() || pendingAction === 'note'}
          onClick={() => {
            onNote?.(note.trim());
            setNote('');
          }}
        >
          Note
        </Button>
      </div>
    </div>
  );
}
TriageStrip.propTypes = {
  incident: PropTypes.object,
  canRespond: PropTypes.bool,
  pendingAction: PropTypes.string,
  onAck: PropTypes.func,
  onAssign: PropTypes.func,
  onNote: PropTypes.func,
};

// AutoArmBanner — AUTO MODE State A (P6). When the gate stack armed an
// unattended remediation, this shows the live abort countdown and an oversized
// ABORT. The server timer is the authority; when the page can't confirm live
// state the countdown falls back to honest text. Aborted/fired arms don't render.
function AutoArmBanner({ incident, pendingAction, onAbort }) {
  const arm = incident?.auto_arm;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!arm || arm.aborted) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [arm]);
  if (!arm || arm.aborted) return null;
  const fireMs = new Date(arm.fire_at).getTime();
  const remaining = Math.max(0, Math.round((fireMs - now) / 1000));
  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');
  return (
    <div className="mb-3 rounded-lg border border-red-400/60 bg-red-500/[0.07] px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-[13px] text-red-700 dark:text-red-300">
          AUTO MODE — remediation fires in{' '}
          <span className={cn(mono, 'tabular-nums')}>{remaining > 0 ? `${mm}:${ss}` : 'now'}</span>
        </b>
        <span className={cn(micro, 'normal-case tracking-normal')}>
          actor {arm.actor} · policy {arm.policy_id}
        </span>
        <Button
          size="sm"
          disabled={pendingAction === 'auto-abort'}
          onClick={onAbort}
          className="ml-auto bg-red-600 px-4 text-white hover:bg-red-700"
        >
          {pendingAction === 'auto-abort' ? 'Aborting…' : 'ABORT'}
        </Button>
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Signal armed this from a machine-verified precedent. The server timer is the authority —
        abort any time before it fires; every arm, abort, and fire is ledgered.
      </p>
    </div>
  );
}
AutoArmBanner.propTypes = {
  incident: PropTypes.object,
  pendingAction: PropTypes.string,
  onAbort: PropTypes.func,
};

// The three operator lanes (proto block 04). Deterministic response-plan
// decisions, bucketed by operator level; the LLM does NOT author these. A lane
// with no catalog runbook (source: generated_hypothesis) or unmet preconditions
// renders locked with its real reason — never a fabricated "do this".
const MOVE_LANES = [
  { level: 'L1', title: 'OBSERVE' },
  { level: 'L2', title: 'VERIFY' },
  { level: 'L3', title: 'ESCALATE' },
];

function MoveLane({ title, level, decision, receipt, canRespond, pendingAction, onReview }) {
  if (!decision) {
    return (
      <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5 opacity-70">
        <div className="flex items-center justify-between">
          <b className="text-[11px] tracking-wide text-foreground">{title}</b>
          <span className="rounded border border-border px-1.5 font-mono text-[9px] text-muted-foreground">
            {level}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          No move typed at this level for this incident.
        </p>
      </div>
    );
  }
  const policy = decision.policy === 'approval_required' ? 'approval_required' : 'advisory';
  // Locked = a mutating/approval move with no versioned failure-mode runbook
  // backing it (the catalog gate), or explicit unmet preconditions.
  const noRunbook = decision.source === 'generated_hypothesis' || !decision.runbook_id;
  const locked = policy === 'approval_required' && noRunbook;
  const lockReason =
    (decision.preconditions && decision.preconditions[0]) ||
    'preconditions unmet — no versioned failure modes for this service';
  // W1.4 code receipt: only remediation-relevant lanes cite the change —
  // L3/escalate, or any lane whose typed decision is a mitigate/rollback.
  // The leading verb is the decision's real kind, never invented; without a
  // kind the receipt starts at the anchor ref.
  const remediationKind = decision.kind === 'mitigate' || decision.kind === 'rollback';
  const receiptLine =
    receipt && (level === 'L3' || remediationKind)
      ? receipt.caution
        ? receipt.body
        : `${remediationKind ? `${decision.kind} ` : ''}${receipt.body}`
      : null;
  return (
    <div
      className={cn(
        'flex flex-col gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5',
        locked && 'opacity-75'
      )}
    >
      <div className="flex items-center justify-between">
        <b className="text-[11px] tracking-wide text-foreground">{title}</b>
        <span className="rounded border border-border px-1.5 font-mono text-[9px] text-muted-foreground">
          {level} · {policy}
        </span>
      </div>
      <p className="flex-1 text-xs text-foreground/80">{decision.instruction || decision.title}</p>
      {receiptLine ? (
        <p
          title="from the incident's change anchor + Atlas code_incident_impact verdict · advisory"
          className={cn(
            'rounded border px-2 py-1 font-mono text-[10px]',
            receipt.caution
              ? 'border-amber-400/50 bg-amber-500/[0.07] text-amber-700 dark:text-amber-300'
              : 'border-violet-400/40 bg-violet-500/[0.06] text-violet-700 dark:text-violet-300'
          )}
        >
          {receiptLine}
        </p>
      ) : null}
      {locked ? (
        <span className="flex items-center gap-1.5 text-[10px] text-amber-600 dark:text-amber-400">
          <Lock className="h-2.5 w-2.5" />
          {lockReason}
        </span>
      ) : decision.deep_link ? (
        <a
          href={decision.deep_link}
          target="_blank"
          rel="noreferrer"
          className="text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
        >
          Open →
        </a>
      ) : (
        // No deep link recorded on this decision — say so rather than render
        // link-styled text that goes nowhere.
        <span className="text-[10.5px] text-muted-foreground">
          advisory — no deep link recorded; run from your observability tooling
        </span>
      )}
      {/* Accept / Reject / Defer — records the operator's disposition on this
          decision via the review endpoint. Never executes; it is the audited
          "I acted on this / I'm not / later" signal. */}
      {canRespond && decision.id ? (
        <DecisionReview
          decision={decision}
          pending={pendingAction === `decision:${decision.id}`}
          onReview={onReview}
        />
      ) : null}
    </div>
  );
}
MoveLane.propTypes = {
  title: PropTypes.string,
  level: PropTypes.string,
  decision: PropTypes.object,
  receipt: PropTypes.object,
  canRespond: PropTypes.bool,
  pendingAction: PropTypes.string,
  onReview: PropTypes.func,
};

// DecisionReview — the Accept/Reject/Defer control for one response-plan
// decision. Shows the current disposition when one exists; the three buttons
// record a new one. Disabled while the plan is an unrefreshed preview (the hook
// enforces that and surfaces the reason).
function DecisionReview({ decision, pending, onReview }) {
  const reviews = decision.reviews || [];
  const current = reviews.length ? reviews[reviews.length - 1].disposition : null;
  const tone = {
    accepted: 'text-emerald-600 dark:text-emerald-400',
    rejected: 'text-red-600 dark:text-red-400',
    deferred: 'text-amber-600 dark:text-amber-400',
  };
  const options = [
    { key: 'accepted', label: 'Accept' },
    { key: 'rejected', label: 'Reject' },
    { key: 'deferred', label: 'Defer' },
  ];
  return (
    <div className="mt-1 flex items-center gap-1.5 border-t border-border/60 pt-1.5">
      {current ? (
        <span className={cn('text-[10px] font-semibold', tone[current])}>{current}</span>
      ) : (
        <span className={cn(micro, 'text-[9px]')}>disposition</span>
      )}
      <div className="ml-auto flex items-center gap-1">
        {options.map((opt) => (
          <button
            key={opt.key}
            type="button"
            disabled={pending || current === opt.key}
            onClick={() => onReview?.(decision.id, opt.key)}
            className={cn(
              'rounded border px-1.5 py-0.5 text-[10px] font-semibold transition-colors disabled:opacity-40',
              current === opt.key
                ? 'border-foreground/30 bg-foreground/[0.06] text-foreground'
                : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}
DecisionReview.propTypes = {
  decision: PropTypes.object,
  pending: PropTypes.bool,
  onReview: PropTypes.func,
};

function Blocker({ icon: Icon, title, detail, actionLabel, onAction, pending }) {
  return (
    <div className="mt-2 grid grid-cols-[18px_1fr_auto] items-start gap-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
      <Icon className="mt-0.5 h-4 w-4 text-amber-500" />
      <div>
        <div className="text-[12.5px] font-semibold text-foreground">{title}</div>
        <div className="mt-0.5 text-xs text-muted-foreground">{detail}</div>
      </div>
      {actionLabel ? (
        <button
          type="button"
          onClick={onAction}
          disabled={pending}
          className="mt-0.5 whitespace-nowrap text-[11px] font-semibold text-blue-600 hover:underline disabled:opacity-50 dark:text-blue-400"
        >
          {pending ? 'Working…' : `${actionLabel} →`}
        </button>
      ) : null}
    </div>
  );
}

// Atlas corroboration strip — the code-graph verdict on the change dimension.
// PRIMARY state: the composite impact verdict for an anchored commit
// (code_incident_impact) — causality confirmed with commit + symbol citations,
// or "argues against rollback". FALLBACK: the change-scan story (clean window
// corroborates a non-change cause; in-window commits to inspect).
function AtlasCorroboration({ impact, changeScan, logSites, service }) {
  const impactFinding = parseResultJSON(impact)?.results?.[0];
  if (impact && impact.status === 'ok' && impactFinding) {
    const intersects = impactFinding.finding === 'change_intersects';
    const against = impactFinding.finding === 'change_no_intersection';
    if (intersects || against) {
      const symbols = impactFinding.changed_symbols || [];
      // Owner → owned changed symbols. The chip states its provenance
      // ("CODEOWNERS of changed <file>") so operators can calibrate trust in
      // the routing suggestion per source, not just see a bare handle.
      const ownerGroups = new Map();
      for (const symbol of symbols) {
        if (!symbol.owner) continue;
        const group = ownerGroups.get(symbol.owner) || [];
        group.push(symbol);
        ownerGroups.set(symbol.owner, group);
      }
      const owners = [...ownerGroups.entries()];
      const callPaths = Array.isArray(impactFinding.intersecting_paths)
        ? impactFinding.intersecting_paths.filter((path) => Array.isArray(path) && path.length)
        : [];
      const snapshot = String(impactFinding.snapshot_id || '').slice(0, 8);
      return (
        <div className="mt-2.5 grid grid-cols-[18px_1fr] items-start gap-2.5 rounded-lg border border-violet-400/50 bg-violet-500/[0.07] px-3 py-2.5">
          {intersects ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 text-violet-500" />
          ) : (
            <Check className="mt-0.5 h-4 w-4 text-violet-500" />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold text-foreground">
              {intersects
                ? 'Code causality confirmed — the anchored commit reaches the failing path'
                : 'Anchored commit does not touch the failing path — argues against rollback'}
              <CodeVerdictBadge verdict={impactFinding.finding} />
              <span className={atlasChip}>
                {String(impactFinding.commit || '').slice(0, 9) || 'commit'}
              </span>
              {snapshot ? <span className={atlasChip}>snapshot {snapshot}</span> : null}
              {owners.slice(0, 2).map(([owner, ownedSymbols]) => (
                <span
                  key={owner}
                  className={atlasChip}
                  title={ownedSymbols.map((symbol) => `${symbol.file}:${symbol.line}`).join(', ')}
                >
                  {owner} — CODEOWNERS of changed {baseName(ownedSymbols[0].file)}
                  {ownedSymbols.length > 1 ? ` +${ownedSymbols.length - 1}` : ''}
                </span>
              ))}
              <span className={atlasChip}>ATLAS · advisory</span>
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {intersects ? (
                <>
                  Changed symbol(s) reaching the service:{' '}
                  {symbols.slice(0, 4).map((symbol) => (
                    <span
                      key={`${symbol.file}:${symbol.line}`}
                      className={cn(atlasChip, 'mr-1.5')}
                      title={symbol.symbol}
                    >
                      {symbol.symbol} · {baseName(symbol.file)}:{symbol.line}
                    </span>
                  ))}
                  {symbols.length > 4 ? <>+{symbols.length - 4} more</> : null} in{' '}
                  <b className="text-foreground">{impactFinding.repo}</b>.
                </>
              ) : (
                <>
                  The blast radius of{' '}
                  <span className={mono}>{String(impactFinding.commit || '').slice(0, 9)}</span> in{' '}
                  <b className="text-foreground">{impactFinding.repo}</b> does not intersect this
                  service&apos;s code path — the deploy is likely coincidental.
                </>
              )}
            </div>
            {callPaths.length ? (
              <div className="mt-2">
                <div className={micro}>
                  call path — how the change reaches {service || 'the service'}
                </div>
                <div className="mt-1 grid gap-1">
                  {callPaths.slice(0, 3).map((path, index) => (
                    <CallPath key={path.join('→') || index} path={path} changedSymbols={symbols} />
                  ))}
                </div>
                {callPaths.length > 3 ? (
                  <p className="mt-1 text-[10.5px] text-muted-foreground">
                    +{callPaths.length - 3} more paths
                  </p>
                ) : null}
              </div>
            ) : null}
            <UntestedChangedWarning
              className="mt-2"
              symbols={impactFinding.untested_changed}
              commit={impactFinding.commit}
              snapshotId={impactFinding.snapshot_id}
            />
          </div>
        </div>
      );
    }
  }
  if (!changeScan) return null;
  const parsed = parseResultJSON(changeScan);
  const finding = parsed?.results?.[0];
  if (changeScan.status === 'unavailable') {
    return (
      <div className="mt-2.5 flex items-center gap-2 text-[11px] text-muted-foreground">
        <span className={atlasChip}>ATLAS</span>
        {changeScan.summary} — {changeScan.error}
      </div>
    );
  }
  if (!finding) return null;
  const clean = finding.finding === 'no_code_changes_in_window';
  const changes = finding.indexed_changes || [];
  return (
    <div className="mt-2.5 grid grid-cols-[18px_1fr] items-start gap-2.5 rounded-lg border border-violet-400/50 bg-violet-500/[0.07] px-3 py-2.5">
      {clean ? (
        <Check className="mt-0.5 h-4 w-4 text-violet-500" />
      ) : (
        <AlertTriangle className="mt-0.5 h-4 w-4 text-violet-500" />
      )}
      <div>
        <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold text-foreground">
          {clean
            ? 'Code graph corroborates a non-change cause'
            : `Code graph: ${changes.length} change(s) indexed inside the window`}
          <span className={atlasChip}>ATLAS · advisory</span>
        </div>
        <div className="mt-0.5 text-xs text-muted-foreground">
          {clean ? (
            <>
              No commit indexed for <b className="text-foreground">{finding.repo}</b> in the scan
              window{logSites?.length ? <> and the known emitting sites are unchanged</> : null}.{' '}
              <b className="text-foreground">Nothing to roll back</b>: this does not read as a
              change-caused incident.
            </>
          ) : (
            <>
              Inspect before rollback:{' '}
              {changes.slice(0, 3).map((change) => (
                <span key={change.snapshot_id} className={cn('mr-2', mono)}>
                  {String(change.commit_sha || change.snapshot_id).slice(0, 9)}
                </span>
              ))}
              indexed for <b className="text-foreground">{finding.repo}</b> within the diagnostic
              window.
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function GateItem({ check }) {
  const passed = ['supporting', 'passed', 'verified', 'ok'].includes(
    String(check.status || '').toLowerCase()
  );
  return (
    <div className="rounded-lg border border-border bg-muted/40 px-3 py-2">
      <div
        className={cn(
          'flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide',
          passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-orange-600 dark:text-orange-400'
        )}
      >
        {passed ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
        {check.title || check.id}
      </div>
      <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
        {check.detail || check.status}
      </p>
    </div>
  );
}

function EvidenceRow({ record }) {
  const status = String(record.status || '').toLowerCase();
  const isAtlas = record.provider === 'atlas';
  const ok = status === 'ok';
  const empty = status === 'empty';
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-2 border-b border-dashed border-border px-0.5 py-1.5 text-[11px] last:border-b-0">
      <span className="text-foreground/80">
        {record.query_type}
        {record.summary ? (
          <small className="block text-[10px] text-muted-foreground">{record.summary}</small>
        ) : null}
      </span>
      <span
        className={cn(
          'inline-flex items-center gap-1 font-mono text-[9px] tracking-wide',
          ok
            ? isAtlas
              ? 'text-violet-600 dark:text-violet-300'
              : 'text-emerald-600 dark:text-emerald-400'
            : empty
              ? 'text-muted-foreground'
              : 'text-amber-600 dark:text-amber-400'
        )}
      >
        {ok ? (
          <Check className="h-2.5 w-2.5" />
        ) : empty ? null : (
          <AlertTriangle className="h-2.5 w-2.5" />
        )}
        {ok ? 'OK' : empty ? 'EMPTY' : status.toUpperCase() || 'UNKNOWN'}
      </span>
    </div>
  );
}

function storyMoments(incident) {
  const moments = [];
  if (incident.opened_at) {
    moments.push({
      at: incident.opened_at,
      state: 'OPEN',
      tone: 'open',
      text: (
        <>
          The correlation engine opened <b>one ticket</b> for {incident.service} —{' '}
          {incident.event_count} events became one incident.
        </>
      ),
    });
  }
  for (const step of incident.lifecycle || []) {
    if (step.to === 'quiet') {
      moments.push({
        at: step.at,
        state: 'QUIET',
        tone: 'quiet',
        text: <>The stream went silent — parked quiet with the reopen guard armed.</>,
      });
    } else if (step.to === 'open' && step.from === 'quiet') {
      moments.push({
        at: step.at,
        state: 'REOPENED',
        tone: 'reopen',
        text: (
          <>
            The same signature returned. Signal reopened the <b>same ticket</b> — no duplicate was
            created.
          </>
        ),
      });
    } else if (step.to === 'resolved') {
      moments.push({
        at: step.at,
        state: 'RESOLVED',
        tone: 'quiet',
        text: <>{step.why || 'Resolved.'}</>,
      });
    }
  }
  const trimmed = moments.length > 4 ? [moments[0], ...moments.slice(-3)] : moments;
  if (trimmed.length) trimmed[trimmed.length - 1].now = true;
  return trimmed;
}

export default function SignalIncidentDetail() {
  const { id } = useParams();
  const {
    incident,
    loading,
    error,
    pendingAction,
    postmortem,
    postmortemLoading,
    loadPostmortem,
    resolutionGate,
    responsePlan,
    resolutionLearning,
    resolutionLearningLoading,
    resolutionLearningError,
    recordResolutionOutcome,
    reloadResolutionLearning,
    ack,
    assign,
    addNote,
    resolve,
    refreshEvidence,
    runAction,
    resolveOp,
    abortAutoMode,
    reviewResponseDecision,
  } = useSignalIncidentDetail(id);

  // Cockpit answers "what do I do now"; Story answers "what happened and what
  // proved it" (proto-b). Remediation approval lives in Story's last chapter.
  const [view, setView] = useState('cockpit');
  // Correlation tuning comes from the running engine, so the Story's score
  // formula shows what actually scored this incident rather than a UI copy of
  // the weights that could silently drift from signal.yaml.
  const [tuning, setTuning] = useState(null);
  useEffect(() => {
    let cancelled = false;
    signalApi
      .config()
      .then((cfg) => {
        if (cancelled || !cfg?.weights) return;
        const weights = cfg.weights;
        const order = Object.keys(weights).sort((a, b) => weights[b] - weights[a]);
        setTuning({
          weights,
          order,
          threshold: Number(cfg.attach_threshold ?? 0),
          sum: order.reduce((total, key) => total + weights[key], 0),
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const { role, meta: runtimeMeta } = useSignalRuntime();
  const canRespond = role === 'admin' || role === 'responder';
  // Server-supplied Jira browse base (meta.jira_browse_base). Absent → the
  // ticket key renders as a plain chip; the UI never invents a Jira host.
  const jiraBrowseBase = runtimeMeta?.jira_browse_base || '';
  const [tab, setTab] = useState('stream');
  const [postmortemOpen, setPostmortemOpen] = useState(false);
  // Keyed by service so a route change never shows a stale service's sites;
  // deriving the visible value avoids a synchronous reset inside the effect.
  const [codeSitesState, setCodeSitesState] = useState({ service: null, data: null });

  const service = incident?.service;
  useEffect(() => {
    let cancelled = false;
    if (!service) return undefined;
    signalApi
      .codesites(service)
      .then((response) => {
        if (!cancelled) setCodeSitesState({ service, data: response });
      })
      .catch(() => {
        if (!cancelled)
          setCodeSitesState({ service, data: { catalog_configured: false, sites: [] } });
      });
    return () => {
      cancelled = true;
    };
  }, [service]);
  const codeSites = codeSitesState.service === service ? codeSitesState.data : null;

  // Workstation views claiming this incident. Server list preferred (D8 API);
  // the seeded definitions are the labeled offline fallback. Keyed by service
  // so a route change never shows a stale service's claims.
  const [workstationState, setWorkstationState] = useState({ service: null, data: null });
  useEffect(() => {
    let cancelled = false;
    if (!service) return undefined;
    Promise.resolve()
      .then(() => signalApi.workstations())
      .then(async (response) => {
        if (cancelled) return;
        const list = Array.isArray(response?.workstations) ? response.workstations : null;
        const claims = workstationsClaimingIncident(list, { service });
        // Server-truth membership: a workstation scopes reads by its instance
        // members + label_selector, which only the server can evaluate (the
        // client can't see per-event source instances). Ask the scoped
        // incident list per non-default row and claim on an exact id hit —
        // this is the same filter the board and deep links use.
        if (list && id) {
          const rows = list.filter((w) => w.id !== 'default' && !claims.some((c) => c.id === w.id));
          const hits = await Promise.all(
            rows.map(async (w) => {
              try {
                const page = await signalApi.incidents({ workstation: w.id, limit: 100 });
                return (page?.incidents || []).some((i) => i.id === id) ? w : null;
              } catch {
                return null;
              }
            })
          );
          if (cancelled) return;
          for (const w of hits) {
            if (w)
              claims.push({
                id: w.id,
                name: w.name || w.id,
                reason: 'server view scope — instance + label selector match',
              });
          }
        }
        setWorkstationState({
          service,
          data: {
            server: Boolean(list),
            claims,
          },
        });
      })
      .catch(() => {
        if (!cancelled)
          setWorkstationState({
            service,
            data: { server: false, claims: workstationsClaimingIncident(null, { service }) },
          });
      });
    return () => {
      cancelled = true;
    };
  }, [service, id]);
  const workstationClaims = workstationState.service === service ? workstationState.data : null;

  const derived = useMemo(() => {
    if (!incident) return null;
    const events = incident.events || [];
    // Evidence executions are immutable and accumulate per collection cycle;
    // the console shows the LATEST collection only (the ledger keeps history).
    const allEvidence = incident.evidence || [];
    let latestCollection = '';
    let latestObserved = 0;
    for (const record of allEvidence) {
      const observed = Date.parse(record.observed_at || '') || 0;
      if (observed >= latestObserved) {
        latestObserved = observed;
        latestCollection = record.collection_id || '';
      }
    }
    const evidence = latestCollection
      ? allEvidence.filter((record) => (record.collection_id || '') === latestCollection)
      : allEvidence;
    const atlasRecords = evidence.filter((record) => record.provider === 'atlas');
    const providerRecords = evidence.filter((record) => record.provider !== 'atlas');
    const changeScan = atlasRecords.find((record) => record.query_type === 'code_change_scan');
    const incidentImpact = atlasRecords.find(
      (record) => record.query_type === 'code_incident_impact'
    );
    const logSiteRecord = atlasRecords.find((record) => record.query_type === 'code_log_sites');
    const freshness = atlasRecords.find((record) => record.query_type === 'code_freshness');
    // code_context carries what the graph answer COST — cited spans + the token
    // size of the bounded context. It is the measurable form of the
    // deterministic-evidence claim, so the story view leads with it.
    const codeContext = atlasRecords.find((record) => record.query_type === 'code_context');
    // code_log_context resolves THIS incident's log phrases onto symbols —
    // stronger than the service-level catalog lookup in code_log_sites.
    const logContext = atlasRecords.find((record) => record.query_type === 'code_log_context');
    const logSites = parseResultJSON(logSiteRecord)?.results || [];
    const unavailable = evidence.filter((record) => record.status === 'unavailable').length;
    const corroborating = evidence.filter((record) => record.status === 'ok').length;

    const dims = {};
    let dimCount = 0;
    for (const event of events) {
      if (event.dimensions && Object.keys(event.dimensions).length) {
        dimCount += 1;
        for (const [key, value] of Object.entries(event.dimensions)) {
          dims[key] = (dims[key] || 0) + value;
        }
      }
    }
    for (const key of Object.keys(dims)) dims[key] /= dimCount || 1;

    const suppressed = incident.suppressed_count || 0;
    const confidence = incident.rca?.confidence ?? null;

    // Block 04 lanes: the deterministic response-plan decisions bucketed by
    // operator level (L1→observe, L2→verify, L3→escalate). The selected
    // decision at each level wins; absent → the lane renders its empty state.
    const decisions = responsePlan?.decisions || [];
    const moveFor = (lvl) =>
      decisions.find((x) => x.operator_level === lvl && x.selected) ||
      decisions.find((x) => x.operator_level === lvl) ||
      null;
    const moves = ['L1', 'L2', 'L3'].map(moveFor);
    const planGeneratedBy = responsePlan?.generated_by || '';

    // W1.4 — the code receipt for remediation lanes: the anchored change's
    // identity (ref + commit + changed symbols) cited on the move it
    // justifies, or the wrong-rollback caution when the change provably does
    // not reach this service. Assembled ONLY from real fields: no anchor
    // commit or no ok code_incident_impact verdict → no receipt (the lane
    // renders exactly as before). Owner and "untested" are echoed from the
    // verdict payload, never inferred.
    const anchor = incident.change_anchor || null;
    let moveReceipt = null;
    if (anchor?.commit_sha && incidentImpact?.status === 'ok') {
      const impactRes = parseResultJSON(incidentImpact)?.results?.[0];
      const shortSha = String(anchor.commit_sha).slice(0, 9);
      const refText = anchor.ref ? `${anchor.ref} (${shortSha})` : shortSha;
      // A verdict recorded for a different commit than the current anchor is
      // stale — never presented as this anchor's receipt (mirrors the
      // consumed-verdict guard in latestImpactFinding).
      const commitMatches = !impactRes?.commit || impactRes.commit === anchor.commit_sha;
      if (impactRes && commitMatches && impactRes.finding === 'change_intersects') {
        const untested = new Set(impactRes.untested_changed || []);
        const cited = (impactRes.changed_symbols || []).slice(0, 2).map((s) => {
          const where = s.file
            ? ` (${baseName(s.file)}:${s.line}${s.owner ? `, ${s.owner}` : ''})`
            : s.owner
              ? ` (${s.owner})`
              : '';
          return `${s.symbol}${where}${untested.has(s.symbol) ? ', untested' : ''}`;
        });
        moveReceipt = {
          caution: false,
          body: cited.length ? `${refText} — changed ${cited.join('; ')}` : refText,
        };
      } else if (impactRes && commitMatches && impactRes.finding === 'change_no_intersection') {
        moveReceipt = {
          caution: true,
          body: `${refText} does not touch this service's path — rollback likely ineffective`,
        };
      }
    }

    return {
      events,
      evidence,
      atlasRecords,
      providerRecords,
      changeScan,
      incidentImpact,
      logSiteRecord,
      logSites,
      freshness,
      codeContext,
      logContext,
      unavailable,
      corroborating,
      dims: dimCount ? dims : null,
      suppressed,
      confidence,
      moves,
      planGeneratedBy,
      moveReceipt,
      moments: storyMoments(incident),
    };
  }, [incident, responsePlan]);

  if (loading && !incident) {
    return (
      <div className="space-y-3 p-4">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-[280px_1fr_360px] gap-3">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }
  if (error || !incident) {
    return (
      <Empty className="mt-16">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <AlertTriangle className="h-6 w-6" />
          </EmptyMedia>
          <EmptyTitle>Incident unavailable</EmptyTitle>
          <EmptyDescription>
            {error?.message || `No incident ${id} is visible to this workstation.`}{' '}
            <Link className="text-blue-500 hover:underline" to="/signal/incidents">
              Back to incidents
            </Link>
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const inc = incident;
  const d = derived;
  const blocked = resolutionGate ? !resolutionGate.can_resolve : false;
  const evidenceDegraded = d.unavailable > 0;
  const atlasHealthy = d.atlasRecords.some((record) => record.status === 'ok');
  const gateChecks = resolutionGate?.checks?.length
    ? resolutionGate.checks
    : [
        {
          id: 'recovery',
          title: 'Recovery corroborated',
          status: 'pending',
          detail: 'Recovery must be proven by catalog-bound evidence before Resolve unlocks.',
        },
      ];
  const pendingRCA = inc.rca?.pending !== false;
  const learningHasContent = Boolean(
    resolutionLearning &&
      (resolutionLearning.outcome ||
        resolutionLearning.priorCases?.length ||
        resolutionLearning.knowledgeGap)
  );
  // The verdict the RCA consumed vs the newest verdict on the current anchor.
  // A divergence means the headline confidence was computed against evidence
  // that has since flipped — say so instead of letting it stand silently.
  const currentImpact = latestImpactFinding(inc);
  const staleVerdict = Boolean(
    inc.rca?.code_verdict &&
      currentImpact?.finding &&
      currentImpact.finding !== inc.rca.code_verdict
  );

  return (
    <div className="flex min-h-full flex-col text-[13px]">
      {/* ═══ command bar ═══ */}
      <header className="flex flex-wrap items-center gap-3 border-b border-border bg-card px-4 py-3">
        <Link to="/signal/incidents" className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <span className={cn('text-[13px] text-foreground', mono)}>{inc.id}</span>
        <span className="rounded bg-orange-600 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">
          {inc.severity}
        </span>
        {/* The header prefers the model-authored display title (stamped from
            the accepted decision pack's headline) — operator language instead
            of the engine's deterministic phrasing. The deterministic title
            stays one hover away and remains the audit identity everywhere
            else; the AI chip attributes the wording. */}
        <h1
          className="min-w-0 flex-1 truncate text-[15px] font-semibold text-foreground"
          title={inc.display_title ? `deterministic: ${inc.title}` : undefined}
        >
          {inc.display_title || inc.title}
          {inc.display_title ? (
            <span
              className="ml-2 inline-flex translate-y-[-1px] items-center rounded border border-violet-400/50 px-1 font-mono text-[9px] font-semibold uppercase text-violet-600 dark:text-violet-400"
              title={`title by ${inc.display_title_by || 'AI reasoner'} — advisory`}
            >
              ai
            </span>
          ) : null}
        </h1>
        <Chip>
          <CircleDot className="h-2.5 w-2.5" />
          {String(inc.state || '').toUpperCase()}
          {inc.reopen_count ? ` · reopened ×${inc.reopen_count}` : ''}
        </Chip>
        {blocked ? (
          <Chip tone="crit">
            <AlertTriangle className="h-2.5 w-2.5" />
            RESOLUTION BLOCKED
          </Chip>
        ) : null}
        {evidenceDegraded ? (
          <Chip tone="warn">
            <AlertTriangle className="h-2.5 w-2.5" />
            EVIDENCE DEGRADED
          </Chip>
        ) : null}
        <Chip title={inc.opened_at}>
          {inc.service} · {inc.environment} · opened {hhmmss(inc.opened_at)}
        </Chip>
        {inc.jira?.key ? (
          jiraBrowseBase ? (
            <a
              href={`${jiraBrowseBase}${inc.jira.key}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-700 hover:underline dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"
              title={inc.jira.title || inc.jira.key}
            >
              <Ticket className="h-3 w-3" />
              {inc.jira.key}
              {inc.jira.simulated ? ' · sim' : ''} ↗
            </a>
          ) : (
            <Chip title={inc.jira.title || undefined}>
              <Ticket className="h-2.5 w-2.5" />
              {inc.jira.key}
              {inc.jira.simulated ? ' · sim' : ''}
            </Chip>
          )
        ) : null}
        <div className="flex overflow-hidden rounded-md border border-border" role="tablist">
          {[
            ['cockpit', 'Cockpit'],
            ['story', 'Story'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              onClick={() => setView(key)}
              className={cn(
                'px-2.5 py-1 text-[11px] font-semibold transition',
                view === key
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <Button size="sm" variant="outline" disabled={pendingAction === 'ack'} onClick={ack}>
          Ack
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setPostmortemOpen(true);
            loadPostmortem();
          }}
        >
          Postmortem
        </Button>
        <Button
          size="sm"
          disabled={blocked || pendingAction === 'resolve'}
          title={blocked ? resolutionGate?.reason : undefined}
          onClick={resolve}
        >
          {blocked ? <Lock className="mr-1 h-3 w-3" /> : null}
          Resolve
        </Button>
      </header>

      {/* ═══ STORY — the incident as chapters on one time spine (proto-b) ═══ */}
      {view === 'story' ? (
        <IncidentStory
          incident={inc}
          derived={d}
          tuning={tuning}
          canRespond={canRespond}
          pendingAction={pendingAction}
          onRunAction={runAction}
        />
      ) : null}

      {/* ═══ WHAT HAPPENED — plain language, always visible ═══ */}
      {view === 'cockpit' && d.moments.length ? (
        <section className="border-b border-border bg-card px-4 pb-3.5 pt-2.5">
          <div className="mb-2.5 flex items-baseline gap-2.5">
            <h2 className={micro}>What happened</h2>
            <span className="text-[11px] text-muted-foreground">
              the whole storm in {d.moments.length} moments ·{' '}
              <b className="text-foreground/80">one ticket, zero duplicates</b>
            </span>
          </div>
          <ol
            className="relative grid gap-5 before:absolute before:left-1 before:right-1 before:top-[5px] before:h-0.5 before:bg-border"
            style={{ gridTemplateColumns: `repeat(${d.moments.length}, 1fr)` }}
          >
            {d.moments.map((moment, index) => (
              <li key={index} className="relative pt-4">
                <span
                  className={cn(
                    'absolute left-0 top-0 h-3 w-3 rounded-full border-[3px] bg-card',
                    moment.tone === 'reopen'
                      ? 'border-amber-500'
                      : moment.tone === 'quiet'
                        ? 'border-border'
                        : 'border-blue-500'
                  )}
                />
                <span className="flex items-center gap-2">
                  <time className={cn('text-[11px] text-muted-foreground', mono)}>
                    {hhmmss(moment.at)}
                  </time>
                  <span
                    className={cn(
                      'rounded border border-border px-1.5 font-mono text-[10px] font-bold tracking-wide',
                      moment.tone === 'reopen' &&
                        'border-amber-400/60 text-amber-600 dark:text-amber-300',
                      moment.now && 'border-blue-400/60 text-blue-600 dark:text-blue-400'
                    )}
                  >
                    {moment.state}
                    {moment.now && inc.state !== 'resolved' ? ' · NOW' : ''}
                  </span>
                </span>
                <p className="mt-1 text-xs leading-relaxed text-foreground/80 [&_b]:font-semibold [&_b]:text-foreground">
                  {moment.text}
                </p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <div
        className={cn(
          'grid flex-1 grid-cols-1 lg:grid-cols-[280px_1fr_380px]',
          view === 'story' && 'hidden'
        )}
      >
        {/* ═══ left rail : why these grouped ═══ */}
        <aside className="border-r border-border bg-card px-4 py-3.5">
          <RailHeading>Why these grouped</RailHeading>
          {d.dims ? (
            DIM_WEIGHTS.map(([key, weight]) => (
              <DimRow key={key} label={key} value={d.dims[key] ?? null} weight={weight} />
            ))
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Per-event dimension contributions are not present on this incident.
            </p>
          )}
          <div className="my-3.5 border-t border-border" />

          <RailHeading>Noise absorbed</RailHeading>
          <FunnelRow label="ingested" width={100} value={inc.event_count} />
          <FunnelRow
            label="suppressed"
            width={inc.event_count ? (d.suppressed / inc.event_count) * 100 : 0}
            value={d.suppressed}
          />
          <FunnelRow label="incidents" width={2} value={1} />
          <Fact
            label="page-outs avoided"
            value={
              inc.event_count ? `${((d.suppressed / inc.event_count) * 100).toFixed(1)}%` : '—'
            }
          />
          <Fact label="reopens folded into same ticket" value={inc.reopen_count || 0} />
          <div className="my-3.5 border-t border-border" />

          <RailHeading>Identity</RailHeading>
          <Fact label="service" value={inc.service} />
          <Fact label="environment" value={inc.environment} />
          <Fact label="sources" value={(inc.sources || []).join(', ') || '—'} />
          <Fact
            label="signature"
            value={
              inc.signature_hash ? (
                /* The signature identifies one (class, resource, environment)
                   error stream — the same stream the estate Grafana can show
                   raw. Deep-link it to the Loki drilldown scoped to this
                   incident's service + environment so "what is this actually?"
                   is one click, not a manual filter build. */
                <a
                  href={grafanaLokiStreamUrl(inc.service, inc.environment)}
                  target="_blank"
                  rel="noreferrer"
                  className="underline decoration-dotted underline-offset-2 hover:text-violet-600 dark:hover:text-violet-400"
                  title={`Open the ${inc.service} ${inc.environment} error stream in Grafana`}
                >
                  {inc.signature_hash.slice(0, 10)}
                </a>
              ) : (
                '—'
              )
            }
          />
          {inc.chain_name ? <Fact label="chain" value={inc.chain_name} /> : null}
          <div className="my-3.5 border-t border-border" />

          {/* ─ Workstations claiming this incident. These are read-time views,
              not an incident field: the default view shows everything and uc-*
              views claim by service scope — each chip states its reason and
              deep-links to that workstation's board (?ws= activates it). */}
          <RailHeading>Workstations</RailHeading>
          {workstationClaims === null ? (
            <p className="text-[11px] text-muted-foreground">Resolving workstation views…</p>
          ) : workstationClaims.claims.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">
              No workstation view scopes this service.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {workstationClaims.claims.map((claim) => (
                  <Link
                    key={claim.id}
                    to={`/signal/integrations?ws=${encodeURIComponent(claim.id)}`}
                    title={claim.reason}
                    className="inline-flex items-center gap-1 rounded border border-blue-400/40 px-1.5 py-0.5 font-mono text-[9.5px] text-blue-600 hover:bg-blue-500/10 dark:text-blue-400"
                  >
                    {claim.name || claim.id} →
                  </Link>
                ))}
              </div>
              <p className={cn(micro, 'mt-1.5 normal-case tracking-normal')}>
                {workstationClaims.server
                  ? 'from the workstation API — views, not incident fields'
                  : 'seeded definitions (API unavailable) — views, not incident fields'}
              </p>
            </>
          )}
          <div className="my-3.5 border-t border-border" />

          {/* ─ Atlas code context ─ */}
          <RailHeading>
            Code context · <span className="text-violet-500 dark:text-violet-400">Atlas</span>
          </RailHeading>
          {codeSites === null ? (
            <p className="text-[11px] text-muted-foreground">Resolving code sites…</p>
          ) : !codeSites.catalog_configured ? (
            <p className="text-[11px] text-muted-foreground">
              Code-site catalog not configured — set{' '}
              <span className={mono}>SIGNAL_CODESITE_CATALOG</span> to enable file:line context.
            </p>
          ) : (
            <>
              <Fact label="repo" value={codeSites.repo || '—'} />
              {codeSites.mapped ? (
                <>
                  <Fact label="emitting sites" value={codeSites.sites.length} />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {codeSites.sites.slice(0, 4).map((site) => (
                      <span
                        key={`${site.file}:${site.line}`}
                        className={atlasChip}
                        title={`${site.function} — ${site.phrase || site.signal_class}`}
                      >
                        {site.file.split('/').pop()}:{site.line}
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <Fact
                  label="emitting log site"
                  value="no mapping · 3rd-party"
                  valueClass="text-muted-foreground"
                />
              )}
            </>
          )}
          {d.freshness ? (
            <Fact
              label="code graph"
              value={
                d.freshness.status === 'ok'
                  ? `reachable · ${ago(d.freshness.observed_at)}`
                  : 'unreachable'
              }
              valueClass={
                d.freshness.status === 'ok' ? undefined : 'text-amber-600 dark:text-amber-400'
              }
            />
          ) : null}
        </aside>

        {/* ═══ center : verdict stack ═══ */}
        <main className="flex flex-col gap-3 overflow-y-auto px-4 py-3.5">
          <section className="rounded-xl border border-border bg-card px-4 py-3">
            <VerdictHeading k="01">Current hypothesis</VerdictHeading>
            <p className="text-[16px] font-semibold leading-snug text-foreground">
              {inc.rca?.root_cause || inc.title}
              {pendingRCA ? (
                <span className="ml-2 inline-flex translate-y-[-2px] items-center gap-1 rounded-full border border-amber-400/50 px-2 py-0.5 align-middle text-[10px] font-semibold tracking-wide text-amber-600 dark:text-amber-300">
                  <AlertTriangle className="h-2.5 w-2.5" />
                  UNVERIFIED
                </span>
              ) : null}
            </p>
            <p className="mt-1 text-xs text-muted-foreground [&_b]:font-semibold [&_b]:text-foreground">
              {inc.change_anchor ? (
                <>
                  Change anchor: <b>{inc.change_anchor.kind}</b> via {inc.change_anchor.source} (
                  <span className={mono}>{inc.change_anchor.ref}</span>) on{' '}
                  {inc.change_anchor.service} at {hhmmss(inc.change_anchor.at)}.
                </>
              ) : (
                <>
                  No change anchor in the lookback window — reads as an <b>organic / infra cause</b>
                  .
                </>
              )}{' '}
              {inc.chain_name ? (
                <>
                  Causal chain matched: <b>{inc.chain_name}</b>.
                </>
              ) : (
                <>No known causal chain matched.</>
              )}
            </p>
            {/* The catalog's diagnosis — the deterministic bridge between the
                alert storm and what the underlying telemetry actually says.
                Rendered only from the compiled response plan: the matched
                failure mode names the mechanism (e.g. "legacy webhooks
                duplicate the command ingress") and the diagnostic summary
                carries the measured value, so the operator can connect the
                incident to the raw log/metric stream without guessing. */}
            {responsePlan?.runbook_selection?.failure_mode_id ? (
              <div className="mt-2 rounded-lg border border-border bg-muted/40 px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Catalog diagnosis ·{' '}
                  {responsePlan.runbook_selection.status === 'matched'
                    ? 'confirmed failure mode'
                    : 'candidate failure mode'}
                </p>
                <p className="mt-0.5 text-xs text-foreground">
                  <span className={mono}>{responsePlan.runbook_selection.failure_mode_id}</span>
                  {(() => {
                    const checks = responsePlan?.diagnostic_assessment?.checks || [];
                    const evaluated = checks.find(
                      (check) => check.status === 'evaluated' && check.summary
                    );
                    return evaluated ? (
                      <span className="text-muted-foreground"> — {evaluated.summary}</span>
                    ) : null;
                  })()}
                </p>
              </div>
            ) : null}
            {/* AI reasoning — the shadow decision pack rendered as ranked
                hypotheses. The deterministic verdict above stays primary
                (packs are validated shadow-only and never gate or execute);
                this surfaces what the model concluded from the same evidence
                ledger, with its provenance stated. Degraded generation renders
                the honest degraded state, never stale hypotheses. */}
            {inc.decision_pack?.generation_status === 'succeeded' &&
            inc.decision_pack?.hypotheses?.length ? (
              <div className="mt-3 rounded-lg border border-violet-300/40 bg-violet-500/[0.04] px-3 py-2.5 dark:border-violet-400/25">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                  AI hypotheses ·{' '}
                  <span className={mono}>
                    {inc.decision_pack.model || inc.decision_pack.provider || 'reasoner'}
                  </span>{' '}
                  · advisory
                </p>
                <ul className="mt-1.5 flex flex-col gap-1.5">
                  {[...inc.decision_pack.hypotheses]
                    .sort((a, b) => (b.confidence || 0) - (a.confidence || 0))
                    .map((hyp) => (
                      <li key={hyp.id || hyp.statement} className="flex items-start gap-2">
                        <span
                          className={cn(
                            'mt-0.5 inline-block w-9 shrink-0 text-right text-[11px] font-bold',
                            mono,
                            (hyp.confidence || 0) >= 50
                              ? 'text-foreground'
                              : 'text-muted-foreground'
                          )}
                        >
                          {hyp.confidence ?? 0}%
                        </span>
                        <span className="text-xs leading-snug text-foreground">
                          {hyp.statement}
                          {hyp.supporting_evidence_refs?.length ? (
                            <span className="ml-1.5 text-[10px] text-muted-foreground">
                              {hyp.supporting_evidence_refs.length} supporting citation
                              {hyp.supporting_evidence_refs.length === 1 ? '' : 's'}
                            </span>
                          ) : null}
                        </span>
                      </li>
                    ))}
                </ul>
                <p className="mt-1.5 text-[10px] text-muted-foreground">
                  generated by {inc.decision_pack.provider || '—'}{' '}
                  {inc.decision_pack.model ? `· ${inc.decision_pack.model}` : ''}
                  {inc.decision_pack.reasoning_attempts?.[0]?.duration_ms
                    ? ` · ${Math.round(inc.decision_pack.reasoning_attempts[0].duration_ms / 1000)}s`
                    : ''}{' '}
                  · cites only ledger evidence · shadow — never gates closure, never executes
                </p>
              </div>
            ) : inc.decision_pack &&
              inc.decision_pack.generation_status &&
              inc.decision_pack.generation_status !== 'succeeded' ? (
              <p className="mt-2 text-[11px] text-amber-600 dark:text-amber-400">
                AI reasoning degraded (
                <span className={mono}>{inc.decision_pack.generation_status}</span>) — showing the
                deterministic verdict only.
              </p>
            ) : null}
            <AtlasCorroboration
              impact={d.incidentImpact}
              changeScan={d.changeScan}
              logSites={d.logSites}
              service={inc.service}
            />
            {d.confidence !== null ? (
              <div className="mt-3 flex items-center gap-3">
                <div className="leading-none">
                  <span className={cn('text-2xl font-bold text-foreground', mono)}>
                    {d.confidence}%
                  </span>
                  <small className="block text-[11px] font-medium text-muted-foreground">
                    RCA confidence
                  </small>
                </div>
                <div className="relative h-2.5 flex-1 rounded bg-muted">
                  <span
                    className="absolute inset-y-0 left-0 rounded-r bg-blue-500"
                    style={{ width: `${Math.min(100, d.confidence)}%` }}
                  />
                  <span
                    className="absolute -top-1 bottom-[-4px] w-0.5 bg-foreground/80"
                    style={{ left: `${CONFIDENCE_GATE}%` }}
                    title={`verify gate ${CONFIDENCE_GATE}`}
                  />
                </div>
                {d.confidence < CONFIDENCE_GATE ? (
                  <Chip tone="warn">
                    <AlertTriangle className="h-2.5 w-2.5" />
                    {CONFIDENCE_GATE - d.confidence} pts below gate
                  </Chip>
                ) : null}
              </div>
            ) : null}
            {inc.rca?.code_verdict ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <CodeVerdictBadge verdict={inc.rca.code_verdict} />
                <span className={micro}>
                  consumed at synthesis
                  {inc.rca.synthesized_at ? ` · ${hhmmss(inc.rca.synthesized_at)}` : ''}
                </span>
                {staleVerdict ? (
                  <Chip tone="warn">
                    <AlertTriangle className="h-2.5 w-2.5" />
                    verdict changed since synthesis — re-analysis pending
                  </Chip>
                ) : null}
              </div>
            ) : null}
            <ConfidenceArithmetic
              className="mt-2"
              factors={inc.rca?.confidence_factors}
              confidence={inc.rca?.confidence}
            />
            {/* RCA summary: the recorded advisory steps + blast radius. These
                come from the matched chain's runbook (or the generic OBSERVE/
                VERIFY/ESCALATE fallback) — rendered verbatim, never executed. */}
            {Array.isArray(inc.rca?.remediation) && inc.rca.remediation.length ? (
              <div className="mt-3 border-t border-border pt-2.5">
                <div className={micro}>
                  advisory next steps — recorded runbook, never auto-executed
                </div>
                <ol className="mt-1.5 grid gap-1">
                  {inc.rca.remediation.map((step, index) => (
                    <li key={step} className="flex gap-2 text-xs text-foreground/85">
                      <span className={cn(mono, 'text-[10px] text-muted-foreground')}>
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>
                {inc.rca.code_verdict === 'change_no_intersection' &&
                inc.rca.remediation.some((step) => /rollback/i.test(step)) ? (
                  <p className="mt-1.5 text-[10.5px] text-amber-700 dark:text-amber-400">
                    Weigh the rollback step against the CODE ✗ receipt above — Atlas found no code
                    path from the anchored change to this service.
                  </p>
                ) : null}
                {inc.rca.impacted_services?.length ? (
                  <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    blast radius:
                    {inc.rca.impacted_services.map((service) => (
                      <span
                        key={service}
                        className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-foreground/80"
                      >
                        {service}
                      </span>
                    ))}
                  </p>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className="rounded-xl border border-border bg-card px-4 py-3">
            <VerdictHeading k="02">What is holding verification back</VerdictHeading>
            {evidenceDegraded ? (
              <Blocker
                icon={AlertTriangle}
                title={`Provider evidence degraded — ${d.unavailable} of ${d.evidence.length} records unavailable`}
                detail={`${d.corroborating} corroborating record(s). Correlation evidence${atlasHealthy ? ' and local code evidence (Atlas)' : ''} ${atlasHealthy ? 'are' : 'is'} unaffected.`}
                actionLabel="Re-run evidence"
                onAction={refreshEvidence}
                pending={pendingAction === 'evidence'}
              />
            ) : null}
            {pendingRCA ? (
              <Blocker
                icon={Clock}
                title={
                  d.confidence !== null && d.confidence < CONFIDENCE_GATE
                    ? `RCA confidence ${d.confidence}% — below the ≥ ${CONFIDENCE_GATE}% gate`
                    : `RCA pending — ${d.confidence ?? '—'}% clears the gate but provider corroboration is missing`
                }
                detail="Hypothesis is deterministic over stored normalized events; investigation remains pending until bounded provider evidence lands."
                actionLabel="Re-run evidence"
                onAction={refreshEvidence}
                pending={pendingAction === 'evidence'}
              />
            ) : null}
            {!evidenceDegraded && !pendingRCA ? (
              <p className="text-xs text-muted-foreground">
                Nothing — evidence is healthy and the hypothesis clears the verification gate.
              </p>
            ) : null}
          </section>

          <section className="rounded-xl border border-border bg-card px-4 py-3">
            <VerdictHeading k="03">
              Gate to close — why Resolve is {blocked ? 'locked' : 'open'}
            </VerdictHeading>
            {resolutionGate?.reason ? (
              <p className="mb-2 text-xs text-muted-foreground">{resolutionGate.reason}</p>
            ) : null}
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {gateChecks.map((check) => (
                <GateItem key={check.id || check.title} check={check} />
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card px-4 py-3">
            <VerdictHeading k="04">Your move</VerdictHeading>
            {/* AUTO MODE State A — the armed countdown + abort (P6). */}
            <AutoArmBanner incident={inc} pendingAction={pendingAction} onAbort={abortAutoMode} />
            {/* Zone B — triage, never gated by remediation. */}
            <TriageStrip
              incident={inc}
              canRespond={canRespond}
              pendingAction={pendingAction}
              onAck={ack}
              onAssign={assign}
              onNote={addNote}
            />
            {/* Zone C — the pause point. Recommendation (or its honest absence)
                + the server action catalog + executed-run transcripts. */}
            <RecommendedActionCard
              recommendation={responsePlan?.recommended_action || null}
              routing={inc.decision_pack?.remediation || null}
              reasonerModel={inc.decision_pack?.model || inc.decision_pack?.provider || null}
              incidentId={inc.id}
              actions={inc.available_actions || []}
              runs={inc.actions || []}
              impact={currentImpact?.result || null}
              canRespond={canRespond}
              pendingAction={pendingAction}
              onRunAction={runAction}
              onOpAction={(runId, opId, disposition) => resolveOp(runId, opId, disposition)}
            />
            {/* The typed L1/L2/L3 lanes stay as compiled — the investigate/
                escalate context beneath the decision. */}
            {d.moves.some(Boolean) ? (
              <>
                <div className="mt-3.5 grid gap-2.5 sm:grid-cols-3">
                  {MOVE_LANES.map((lane, i) => (
                    <MoveLane
                      key={lane.level}
                      title={lane.title}
                      level={lane.level}
                      decision={d.moves[i]}
                      receipt={d.moveReceipt}
                      canRespond={canRespond}
                      pendingAction={pendingAction}
                      onReview={reviewResponseDecision}
                    />
                  ))}
                </div>
                <p className={cn(micro, 'mt-2.5')}>
                  {d.planGeneratedBy
                    ? `typed by ${d.planGeneratedBy} · advisory — Signal never executes`
                    : 'deterministic runbook compiler · advisory — Signal never executes'}
                </p>
              </>
            ) : null}
          </section>

          <section className="rounded-xl border border-border bg-card px-4 py-3">
            <VerdictHeading k="05">Seen before — institutional memory</VerdictHeading>
            {inc.similar?.length ? (
              <SimilarIncidentsPanel className="mb-3" similar={inc.similar} />
            ) : null}
            {/* Mount the learning card only when it has something to say — a
                header over an empty body reads as broken, not as honest. */}
            {learningHasContent || resolutionLearningLoading || resolutionLearningError ? (
              <ResolutionLearningCard
                incident={inc}
                learning={resolutionLearning}
                loading={resolutionLearningLoading}
                error={resolutionLearningError}
                canRecord={canRespond}
                onRetry={reloadResolutionLearning}
                onRecord={recordResolutionOutcome}
                pending={pendingAction === 'resolution-learning'}
              />
            ) : !inc.similar?.length ? (
              <p className="text-xs text-muted-foreground">
                No resembling past incident is on record for this service. Recorded resolution
                outcomes and same-signature history will appear here.
              </p>
            ) : null}
          </section>
        </main>

        {/* ═══ right rail : evidence ledger ═══ */}
        {/* The rail scrolls independently of the page: without a bounded
            height its inner overflow-y-auto can never engage, so a long stream
            just stretches the page. */}
        <aside className="flex max-h-screen flex-col border-l border-border bg-card lg:sticky lg:top-0">
          <div className="flex border-b border-border" role="tablist">
            {[
              ['stream', `Stream ${d.events.length}`],
              ['evidence', `Evidence ${d.corroborating}/${d.evidence.length}`],
              ['agent', `Agent ${(inc.agent_loop || []).length}`],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn(
                  'flex-1 border-b-2 px-1 py-3 text-[11px] font-semibold uppercase tracking-wide',
                  tab === key
                    ? 'border-blue-500 text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            {tab === 'stream' ? (
              <>
                {groupLookalikeEvents(d.events).map(({ key, members }) => (
                  <EventRow key={key} event={members[0]} members={members} />
                ))}
              </>
            ) : null}
            {tab === 'evidence' ? (
              <>
                {evidenceDegraded ? (
                  <div className="mb-2 rounded-lg border border-amber-400/50 bg-amber-500/[0.07] px-3 py-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      PROVIDER EVIDENCE DEGRADED
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {d.unavailable} record(s) unavailable. Correlation evidence is unaffected.
                    </p>
                    {atlasHealthy ? (
                      <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <Check className="h-3 w-3" />
                        Code evidence runs on the local Atlas graph — unaffected by the outage
                      </p>
                    ) : null}
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-2"
                      disabled={pendingAction === 'evidence'}
                      onClick={refreshEvidence}
                    >
                      {pendingAction === 'evidence' ? (
                        <LoaderCircle className="mr-1 h-3 w-3 animate-spin" />
                      ) : (
                        <RotateCcw className="mr-1 h-3 w-3" />
                      )}
                      Refresh evidence
                    </Button>
                  </div>
                ) : null}
                {d.providerRecords.length ? (
                  <>
                    <p className={cn(micro, 'mb-1 mt-2')}>Telemetry evidence</p>
                    {d.providerRecords.map((record) => (
                      <EvidenceRow key={record.id} record={record} />
                    ))}
                  </>
                ) : null}
                {d.atlasRecords.length ? (
                  <>
                    <p className={cn(micro, 'mb-1 mt-3')}>
                      Code evidence · local{' '}
                      <span className="text-violet-500 dark:text-violet-400">Atlas</span> graph
                    </p>
                    {d.atlasRecords.map((record) => (
                      <EvidenceRow key={record.id} record={record} />
                    ))}
                  </>
                ) : (
                  <p className="mt-3 text-[11px] text-muted-foreground">
                    No code evidence yet — configure <span className={mono}>SIGNAL_ATLAS_URL</span>{' '}
                    / <span className={mono}>SIGNAL_CODESITE_CATALOG</span> and re-run evidence.
                  </p>
                )}
              </>
            ) : null}

            {tab === 'agent' ? (
              <>
                {(inc.agent_loop || []).map((step, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-[16px_1fr] gap-2 border-b border-border px-0.5 py-2 last:border-b-0"
                  >
                    <span
                      className={cn(
                        'mt-1 h-2 w-2 justify-self-center rounded-full',
                        step.kind === 'pass' || step.kind === 'success'
                          ? 'bg-emerald-500'
                          : step.kind === 'warn'
                            ? 'bg-amber-500'
                            : 'bg-blue-500'
                      )}
                    />
                    <div>
                      <b className="text-xs font-semibold text-foreground">{step.title}</b>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">{step.result}</div>
                    </div>
                  </div>
                ))}
                <p className={cn(micro, 'mt-2')}>recorded live · every step replayable</p>
              </>
            ) : null}
          </div>
        </aside>
      </div>

      {/* ═══ stat ticker ═══ */}
      <footer className="flex flex-wrap items-center gap-5 border-t border-border bg-card px-4 py-2.5 text-[11px] text-muted-foreground">
        <span>
          <b className={cn('text-[13px] text-foreground', mono)}>{inc.event_count}</b> correlated
          events
        </span>
        <span>
          <b className={cn('text-[13px] text-foreground', mono)}>{(inc.sources || []).length}</b>{' '}
          sources
        </span>
        {d.confidence !== null ? (
          <span>
            <b
              className={cn('text-[13px]', mono, pendingRCA ? 'text-amber-500' : 'text-foreground')}
            >
              {d.confidence}%
            </b>{' '}
            RCA claim{pendingRCA ? ' · unverified' : ''}
          </span>
        ) : null}
        <span>
          <b className={cn('text-[13px] text-foreground', mono)}>{d.suppressed}</b> alerts
          suppressed
        </span>
        <span>
          <b className={cn('text-[13px] text-foreground', mono)}>{inc.reopen_count || 0}</b> reopens
        </span>
        {d.changeScan?.status === 'ok' ? (
          <span>
            <b className={cn('text-[13px] text-foreground', mono)}>
              {parseResultJSON(d.changeScan)?.results?.[0]?.indexed_changes?.length ?? 0}
            </b>{' '}
            code changes in window
          </span>
        ) : null}
        <span className="flex-1" />
        <span>
          Machine provenance &amp; architecture →{' '}
          <b className="font-semibold text-blue-600 dark:text-blue-400">Engineering Wiki</b>
        </span>
      </footer>

      {/* postmortem dialog */}
      <Dialog open={postmortemOpen} onOpenChange={setPostmortemOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4" /> Postmortem — {inc.id}
            </DialogTitle>
            <DialogDescription>
              Generated from the incident&apos;s recorded facts.
            </DialogDescription>
          </DialogHeader>
          {postmortemLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : (
            <Textarea readOnly value={postmortem} className="h-72 font-mono text-xs" />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPostmortemOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
