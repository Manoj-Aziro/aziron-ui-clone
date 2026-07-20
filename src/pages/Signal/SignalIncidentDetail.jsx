// SignalIncidentDetail — the incident console, ported from the approved
// proto-final design (mesh-e2e/artifacts/ux-prototypes/proto-final.html).
// Layout: command bar → "What happened" strip → 3-column cockpit
// (correlation fingerprint rail · numbered verdict stack 01–04 · evidence
// ledger tabs) → stat ticker. Deep engineering internals stay out of the
// page (Engineering Wiki link in the ticker).
// Atlas code intelligence renders as a first-class layer (violet accent):
// left-rail code context, the 01 corroboration strip, code-evidence rows,
// with honest states for "no linked repository" and "no code mapping".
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
import { useSignalRuntime } from '@/pages/Signal/SignalRuntimeContext';
import IncidentStory from '@/components/signal/IncidentStory';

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

const atlasChip =
  'inline-flex items-center gap-1 rounded border border-violet-400/50 px-1.5 py-0.5 font-mono text-[9px] tracking-wide text-violet-600 dark:text-violet-300';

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

function parseResultJSON(record) {
  if (!record?.result) return null;
  try {
    return JSON.parse(record.result);
  } catch {
    return null;
  }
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
function AtlasCorroboration({ impact, changeScan, logSites }) {
  const impactFinding = parseResultJSON(impact)?.results?.[0];
  if (impact && impact.status === 'ok' && impactFinding) {
    const intersects = impactFinding.finding === 'change_intersects';
    const against = impactFinding.finding === 'change_no_intersection';
    if (intersects || against) {
      const symbols = impactFinding.changed_symbols || [];
      const owners = [...new Set(symbols.map((symbol) => symbol.owner).filter(Boolean))];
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
              <span className={atlasChip}>
                {String(impactFinding.commit || '').slice(0, 9) || 'commit'}
              </span>
              {owners.length ? (
                <span className={atlasChip} title="CODEOWNERS of the changed files">
                  suspect: {owners.slice(0, 2).join(' ')}
                </span>
              ) : null}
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
                      {symbol.symbol} ·{' '}
                      {String(symbol.file || '')
                        .split('/')
                        .pop()}
                      :{symbol.line}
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
    ack,
    resolve,
    refreshEvidence,
    runAction,
  } = useSignalIncidentDetail(id);

  // Cockpit answers "what do I do now"; Story answers "what happened and what
  // proved it" (proto-b). Remediation approval lives in Story's last chapter.
  const [view, setView] = useState('cockpit');
  const { role } = useSignalRuntime();
  const canRespond = role === 'admin' || role === 'responder';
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
      unavailable,
      corroborating,
      dims: dimCount ? dims : null,
      suppressed,
      confidence,
      moments: storyMoments(incident),
    };
  }, [incident]);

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
        <h1 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-foreground">
          {inc.title}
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
          <Fact label="signature" value={(inc.signature_hash || '').slice(0, 10) || '—'} />
          {inc.chain_name ? <Fact label="chain" value={inc.chain_name} /> : null}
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
            <AtlasCorroboration
              impact={d.incidentImpact}
              changeScan={d.changeScan}
              logSites={d.logSites}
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
                {groupLookalikeEvents(d.events).map(({ key, members }) => {
                  const event = members[0];
                  return (
                    <div
                      key={key}
                      className="mb-2 rounded-lg border border-border bg-muted/40 px-3 py-2"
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
                        <time
                          className={cn(
                            'whitespace-nowrap text-[10px] text-muted-foreground',
                            mono
                          )}
                        >
                          {hhmmss(event.observed_at || event.timestamp)}
                        </time>
                      </div>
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
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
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
                        {Object.keys(event.dimensions || {})
                          .filter((key) => event.dimensions[key] > 0)
                          .map((key) => (
                            <span
                              key={key}
                              className="rounded border border-blue-400/40 px-1.5 font-mono text-[9px] uppercase text-blue-600 dark:text-blue-400"
                            >
                              {key}
                            </span>
                          ))}
                      </div>
                    </div>
                  );
                })}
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
