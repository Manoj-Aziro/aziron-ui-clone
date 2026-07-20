import { useState } from 'react';

import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Fingerprint,
  LoaderCircle,
  RefreshCcw,
  Wrench,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { effectiveEvidenceStatus } from '@/lib/signal/aiIncidentBrief';
import { hhmmss } from '@/lib/signal/format';
import { evidenceAnchorId } from '@/components/signal/signalReferenceState';

const DEGRADED_EVIDENCE = new Set([
  'degraded',
  'error',
  'failed',
  'rejected',
  'timeout',
  'unavailable',
]);
const SUCCESSFUL_EVIDENCE = new Set(['ok', 'complete', 'completed', 'success', 'succeeded']);

const displayedEvidenceStatus = (records, reportedStatus) => {
  const reported = String(reportedStatus || '').toLowerCase();
  const statuses = records.map(effectiveEvidenceStatus);

  if (DEGRADED_EVIDENCE.has(reported)) return reported;
  if (statuses.some((status) => DEGRADED_EVIDENCE.has(status))) return 'degraded';
  if (statuses.length && statuses.every((status) => status === 'empty')) {
    return 'no supporting evidence';
  }
  return reported || (statuses.length ? 'unknown' : '');
};

const displayedEvidenceResult = (result) => {
  if (typeof result === 'string') return result;
  try {
    return JSON.stringify(result);
  } catch {
    return String(result);
  }
};

// Legacy citations arrive one string per normalized event — a duplicate storm
// produces hundreds of near-identical lines differing only in event id and
// timestamp. Group them by their descriptive tail so the reader gets "what
// happened ×N over a time range", not a wall to scroll.
const CITATION_RE = /^normalized event \S+ — (.*?)(?: at (\S+))?$/;
function groupCitations(items) {
  const groups = new Map();
  for (const raw of items) {
    const text = String(raw);
    const m = text.match(CITATION_RE);
    const key = m ? m[1] : text;
    const at = m && m[2] ? m[2] : null;
    const g = groups.get(key) || { label: key, count: 0, first: null, last: null };
    g.count += 1;
    if (at) {
      if (!g.first || at < g.first) g.first = at;
      if (!g.last || at > g.last) g.last = at;
    }
    groups.set(key, g);
  }
  return [...groups.values()];
}

function CitationList({ items }) {
  const [showAll, setShowAll] = useState(false);
  const groups = groupCitations(items);
  const visible = showAll ? groups : groups.slice(0, 8);
  return (
    <div className="space-y-1.5">
      {visible.map((g) => (
        <div key={g.label} className="flex gap-2 text-[12px] text-muted-foreground">
          <Fingerprint className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0">
            {g.label}
            {g.count > 1 ? (
              <span className="ml-1.5 rounded-full border border-border bg-muted px-1.5 py-px font-mono text-[9.5px] font-bold text-foreground">
                ×{g.count}
              </span>
            ) : null}
            {g.first ? (
              <span className="ml-1.5 font-mono text-[9.5px] text-muted-foreground/80">
                {hhmmss(g.first)}
                {g.last && g.last !== g.first ? ` – ${hhmmss(g.last)}` : ''}
              </span>
            ) : null}
          </span>
        </div>
      ))}
      {groups.length > 8 ? (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="text-[10.5px] font-semibold text-primary hover:underline"
        >
          {showAll ? 'Show less' : `Show all ${groups.length} evidence groups`}
        </button>
      ) : null}
    </div>
  );
}

// Provider evidence that failed for the SAME configuration reason is one
// problem, not N problems — surface a single actionable callout and keep the
// raw per-collection records behind a disclosure for whoever needs them.
function ProviderEvidenceList({ records }) {
  const [showRaw, setShowRaw] = useState(false);
  const failed = new Map();
  const healthy = [];
  for (const item of records) {
    const err = typeof item.error === 'string' ? item.error.trim() : '';
    if (err) {
      const g = failed.get(err) || [];
      g.push(item);
      failed.set(err, g);
    } else healthy.push(item);
  }
  return (
    <div className="space-y-2">
      {[...failed.entries()].map(([err, items]) => (
        <div
          key={err}
          className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/30 dark:bg-amber-500/10"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0 flex-1 text-[11.5px] leading-relaxed text-amber-800 dark:text-amber-200">
              <b>Provider evidence unavailable</b> — {err}
              {items.length > 1 ? ` (affects ${items.length} checks)` : ''}. Ask an operator to
              configure the Signal engine; correlation evidence above is unaffected.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowRaw((v) => !v)}
            className="mt-1.5 pl-5 text-[10px] font-semibold text-amber-700 hover:underline dark:text-amber-300"
          >
            {showRaw
              ? 'Hide raw records'
              : `Show ${items.length} raw record${items.length > 1 ? 's' : ''}`}
          </button>
          {showRaw ? (
            <div className="mt-2 space-y-2 pl-5">
              {items.map((item, index) => (
                <StructuredEvidence key={item.id || `${item.provider}-${index}`} item={item} />
              ))}
            </div>
          ) : null}
        </div>
      ))}
      {healthy.map((item, index) => (
        <StructuredEvidence key={item.id || `${item.provider}-${index}`} item={item} />
      ))}
    </div>
  );
}

// ConfidenceRing — the RCA confidence donut. Full circumference is 2πr with r=31
// ≈ 194.8 (matching the prototype's dasharray math). Amber while the RCA is
// pending investigation, green only for a fully evidence-supported claim.
function ConfidenceRing({ confidence, verdict }) {
  const conf = Math.max(0, Math.min(100, Number(confidence) || 0));
  const circumference = 194.8;
  const dash = (conf / 100) * circumference;
  return (
    <div className="relative h-[74px] w-[74px] shrink-0">
      <svg viewBox="0 0 74 74" className="h-full w-full -rotate-90">
        <circle cx="37" cy="37" r="31" fill="none" className="stroke-muted" strokeWidth="7" />
        <circle
          cx="37"
          cy="37"
          r="31"
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          className={cn(
            'transition-[stroke-dasharray] duration-700 ease-out',
            verdict === 'supported'
              ? 'stroke-emerald-600'
              : verdict === 'contradicted'
                ? 'stroke-red-600'
                : 'stroke-amber-500'
          )}
          strokeDasharray={`${dash} ${circumference}`}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-mono text-sm font-bold text-foreground">{conf}%</div>
          <div className="text-[8px] uppercase tracking-wide text-muted-foreground">
            model score
          </div>
        </div>
      </div>
    </div>
  );
}

function StructuredEvidence({ item }) {
  const status = effectiveEvidenceStatus(item);
  const ok = SUCCESSFUL_EVIDENCE.has(status);
  const windowLabel =
    item.window_start || item.window_end
      ? `${hhmmss(item.window_start)} – ${hhmmss(item.window_end)}`
      : null;

  return (
    <article
      id={item.id ? evidenceAnchorId(item.id) : undefined}
      tabIndex={item.id ? -1 : undefined}
      className="scroll-mt-24 rounded-lg border border-border bg-background p-3 outline-none target:border-violet-400 target:bg-violet-500/10 target:ring-2 target:ring-violet-400/30"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {ok ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
        )}
        <span className="font-mono text-[10px] font-bold text-foreground">
          {item.provider || 'unknown provider'}
        </span>
        {item.id ? (
          <span className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[9px] text-foreground">
            {item.id}
          </span>
        ) : null}
        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
          {item.query_type || 'query'}
        </span>
        <span
          className={cn(
            'ml-auto text-[9px] font-bold uppercase tracking-wide',
            ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
          )}
        >
          {status}
        </span>
      </div>
      {status === 'empty' ? (
        <p className="mt-2 text-[10.5px] font-medium text-amber-700 dark:text-amber-300">
          Query executed successfully; zero observations returned.
        </p>
      ) : null}
      <p className="mt-2 text-[12px] font-medium text-foreground">
        {item.summary || 'No evidence summary was recorded.'}
      </p>
      {item.query ? (
        <code className="mt-2 block overflow-x-auto rounded bg-slate-950 px-2 py-1.5 font-mono text-[9.5px] text-slate-200">
          {item.query}
        </code>
      ) : null}
      {item.result || item.error ? (
        <p
          className={cn(
            'mt-2 text-[10.5px]',
            item.error ? 'text-destructive' : 'text-muted-foreground'
          )}
        >
          {item.error || displayedEvidenceResult(item.result)}
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[9px] text-muted-foreground">
        {item.collection_id ? <span>collection {item.collection_id}</span> : null}
        {item.binding_status ? (
          <span>binding {item.binding_status.replaceAll('_', ' ')}</span>
        ) : null}
        {windowLabel ? <span>window {windowLabel}</span> : null}
        {item.observed_at ? <span>observed {hhmmss(item.observed_at)}</span> : null}
        {Number.isFinite(item.duration_ms) ? <span>{item.duration_ms} ms</span> : null}
        {item.external_url ? (
          <a
            href={item.external_url}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1 font-sans text-[10px] font-semibold text-primary hover:underline"
          >
            Open evidence <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
      </div>
    </article>
  );
}

// RcaPanel — the root-cause box: model line, root-cause statement, change-anchor
// note, recorded evidence executions, and numbered remediation with blast radius.
export default function RcaPanel({
  incident,
  claimVerdict = 'unverified',
  canRefresh = false,
  onRefresh,
  refreshing = false,
}) {
  const rca = incident?.rca || {};
  const anchor = incident?.change_anchor;
  const legacyEvidence = rca.evidence || [];
  const evidenceRecords = incident?.evidence || [];
  const evidenceStatus = displayedEvidenceStatus(evidenceRecords, incident?.evidence_status);
  const evidenceWarning =
    evidenceStatus === 'no supporting evidence' || DEGRADED_EVIDENCE.has(evidenceStatus);
  const remediation = rca.remediation || [];
  const impacted = rca.impacted_services || [];
  const supported = claimVerdict === 'supported';
  const contradicted = claimVerdict === 'contradicted';
  const claimLabel = supported
    ? 'Supported root-cause claim'
    : contradicted
      ? 'Contradicted RCA claim'
      : rca.root_cause
        ? 'Correlation hypothesis · unverified'
        : 'RCA hypothesis · unverified';

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-primary/25 bg-gradient-to-b from-primary/5 to-transparent p-4">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-center gap-2">
              <span
                className={cn(
                  'rounded border px-1.5 py-px text-[9px] font-bold uppercase tracking-wide',
                  supported
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : contradicted
                      ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300'
                      : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
                )}
              >
                {claimLabel}
              </span>
              <span className="text-[10px] font-semibold text-muted-foreground">
                RCA engine: {rca.model || 'not recorded'}
                {!supported ? ' · not causally verified yet' : ''}
              </span>
            </div>
            <h3 className="text-sm font-bold leading-snug text-foreground">
              {rca.root_cause || 'No RCA hypothesis has been recorded yet.'}
            </h3>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              {anchor ? (
                <>
                  Change anchor: <b className="text-foreground">{anchor.ref}</b> ({anchor.kind} on{' '}
                  {anchor.service} at {hhmmss(anchor.at)}) · chain:{' '}
                  <b className="text-foreground">{incident.chain_name || '—'}</b>
                </>
              ) : (
                <>
                  No change anchor in lookback window — organic/infra cause. Chain:{' '}
                  <b className="text-foreground">{incident.chain_name || '—'}</b>
                </>
              )}
            </p>
          </div>
          <ConfidenceRing confidence={rca.confidence} verdict={claimVerdict} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
            <span className="flex items-center gap-2">
              <Fingerprint className="h-4 w-4 text-primary" />
              Evidence
            </span>
            {evidenceStatus ? (
              <span
                className={cn(
                  'rounded px-1.5 py-0.5 text-[9px] uppercase tracking-wide',
                  evidenceWarning
                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'bg-muted text-muted-foreground'
                )}
              >
                {evidenceStatus}
              </span>
            ) : null}
            {canRefresh && onRefresh ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ml-auto h-7 px-2 text-[10px]"
                onClick={onRefresh}
                disabled={refreshing}
              >
                {refreshing ? (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCcw className="h-3.5 w-3.5" />
                )}
                Refresh evidence
              </Button>
            ) : null}
          </div>
          {legacyEvidence.length ? (
            <section aria-label="Correlated evidence" className="space-y-1.5">
              {evidenceRecords.length ? (
                <h4 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Correlated evidence
                </h4>
              ) : null}
              <CitationList items={legacyEvidence} />
            </section>
          ) : null}
          {evidenceRecords.length ? (
            <section
              aria-label="Provider evidence"
              className={cn(
                'space-y-2',
                legacyEvidence.length && 'mt-3 border-t border-border pt-3'
              )}
            >
              {legacyEvidence.length ? (
                <h4 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Provider evidence
                </h4>
              ) : null}
              <ProviderEvidenceList records={evidenceRecords} />
            </section>
          ) : null}
          {!legacyEvidence.length && !evidenceRecords.length ? (
            <div className="text-xs text-muted-foreground">No evidence yet.</div>
          ) : null}
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Wrench className="h-4 w-4 text-primary" />
              {supported ? 'Advisory remediation' : 'Suggested next steps'}
            </span>
            {rca.estimated_resolution ? (
              <span className="text-[10px] text-muted-foreground">{rca.estimated_resolution}</span>
            ) : null}
          </div>
          {remediation.length ? (
            <div className="space-y-1.5">
              {remediation.map((step, i) => (
                <div key={i} className="flex gap-2 text-[12px] text-foreground">
                  <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary/10 font-mono text-[9px] font-bold text-primary">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-muted-foreground">No remediation steps yet.</div>
          )}
          {impacted.length ? (
            <div className="mt-3 text-[10.5px] text-muted-foreground">
              Blast radius:{' '}
              {impacted.map((svc, i) => (
                <span key={svc}>
                  {i > 0 ? ' · ' : ''}
                  <span className="font-mono text-foreground">{svc}</span>
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
