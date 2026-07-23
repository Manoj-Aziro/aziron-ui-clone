// codeReceipts — the ONE receipt grammar for Atlas-derived code claims.
// Cockpit (SignalIncidentDetail), Story (IncidentStory) and the incidents
// board all render code evidence through these atoms so a verdict, a symbol
// citation or a call path reads identically everywhere.
//
// Honesty contract shared by every export: each element binds one payload
// field and renders NOTHING when the field is absent — no placeholders, no
// invented arithmetic (ConfidenceArithmetic refuses to render a breakdown
// that does not sum to the recorded total).
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import { cn } from '@/lib/utils';
import { atlasChipClass } from '@/components/signal/atoms';

const mono = 'font-mono tabular-nums';
const micro = 'text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground';

export function baseName(path) {
  return String(path || '')
    .split('/')
    .pop();
}

/** Parse an evidence record's JSON result; null on absence or bad JSON. */
export function parseResultJSON(record) {
  if (!record?.result) return null;
  try {
    return JSON.parse(record.result);
  } catch {
    return null;
  }
}

/**
 * latestImpactFinding — JS mirror of the engine's consumed-verdict guard
 * (aziron-signal internal/correlate/code_verdict.go): the NEWEST ok
 * code_incident_impact whose finding is about the commit currently anchored.
 * A stale verdict from a previous anchor must not be presented as the current
 * one, exactly as it must not score the hypothesis engine-side.
 */
export function latestImpactFinding(incident) {
  if (!incident?.change_anchor) return null;
  const evidence = incident.evidence || [];
  for (let i = evidence.length - 1; i >= 0; i -= 1) {
    const record = evidence[i];
    if (record?.query_type !== 'code_incident_impact' || record.status !== 'ok') continue;
    const finding = parseResultJSON(record)?.results?.[0];
    if (!finding) continue;
    const anchorSha = incident.change_anchor.commit_sha || '';
    if (finding.commit && anchorSha && finding.commit !== anchorSha) continue;
    return { finding: finding.finding, result: finding, record };
  }
  return null;
}

const VERDICT_META = {
  change_intersects: {
    label: 'CORROBORATED',
    glyph: '✓',
    className:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
    title: 'Atlas code verdict: the anchored change reaches the failing path · advisory',
  },
  change_no_intersection: {
    label: 'CONTRADICTED',
    glyph: '✗',
    className:
      'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300',
    title: 'Atlas code verdict: no code path from the anchored change to this service · advisory',
  },
};

/**
 * CodeVerdictBadge — the explicit CORROBORATED / CONTRADICTED pill. Any other
 * verdict value renders null: absence is the honest state, never an "unknown"
 * badge.
 */
export function CodeVerdictBadge({ verdict, compact = false, className }) {
  const meta = VERDICT_META[verdict];
  if (!meta) return null;
  return (
    <span
      title={compact ? `${meta.title} — open the incident for the receipt` : meta.title}
      className={cn(
        'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wide',
        meta.className,
        className
      )}
    >
      CODE {meta.glyph}
      {compact ? '' : ` ${meta.label}`}
    </span>
  );
}
CodeVerdictBadge.propTypes = {
  verdict: PropTypes.string,
  compact: PropTypes.bool,
  className: PropTypes.string,
};

/** SymbolChip — `symbol · file:line · owner`, title carries the full path. */
export function SymbolChip({ symbol, className }) {
  if (!symbol?.symbol && !symbol?.file) return null;
  return (
    <span
      className={cn(atlasChipClass, className)}
      title={symbol.file ? `${symbol.file}:${symbol.line}` : symbol.symbol}
    >
      {symbol.symbol}
      {symbol.file ? (
        <>
          {' '}
          · {baseName(symbol.file)}:{symbol.line}
        </>
      ) : null}
      {symbol.owner ? <> · {symbol.owner}</> : null}
    </span>
  );
}
SymbolChip.propTypes = {
  symbol: PropTypes.shape({
    symbol: PropTypes.string,
    file: PropTypes.string,
    line: PropTypes.number,
    owner: PropTypes.string,
  }),
  className: PropTypes.string,
};

/**
 * CallPath — one intersecting_paths entry (symbol names, changed symbol →
 * route handler). file:line is attached ONLY to hops Atlas cited in
 * changed_symbols; uncited hops render as plain symbols — a location is never
 * invented for them.
 */
export function CallPath({ path, changedSymbols }) {
  if (!Array.isArray(path) || !path.length) return null;
  const bySymbol = new Map((changedSymbols || []).map((symbol) => [symbol.symbol, symbol]));
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {path.map((hop, index) => {
        const changed = bySymbol.get(hop);
        return (
          <span key={`${hop}-${index}`} className="inline-flex items-center gap-1.5">
            {index > 0 ? <span className="text-[10px] text-muted-foreground">→</span> : null}
            <span
              className={cn(
                'inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[9px] tracking-wide',
                changed
                  ? 'border-violet-400/50 text-violet-600 dark:text-violet-300'
                  : 'border-border text-muted-foreground'
              )}
              title={changed ? `${changed.file}:${changed.line}` : undefined}
            >
              {hop}
              {changed?.file ? ` (${baseName(changed.file)}:${changed.line})` : ''}
            </span>
          </span>
        );
      })}
    </span>
  );
}
CallPath.propTypes = {
  path: PropTypes.arrayOf(PropTypes.string),
  changedSymbols: PropTypes.array,
};

/**
 * UntestedChangedWarning — the coverage risk statement. Amber (risk), not
 * violet: this is a warning about the change, not an Atlas brand mark.
 */
export function UntestedChangedWarning({ symbols, commit, snapshotId, className }) {
  if (!Array.isArray(symbols) || !symbols.length) return null;
  const sha = String(commit || '').slice(0, 9);
  const snap = String(snapshotId || '').slice(0, 8);
  return (
    <p
      className={cn(
        'rounded border border-amber-400/50 bg-amber-500/[0.07] px-2 py-1 font-mono text-[10.5px] text-amber-700 dark:text-amber-300',
        className
      )}
    >
      untested change: {symbols.join(', ')}
      {sha ? <> — changed in {sha} with no covering test</> : <> — no covering test</>}
      {snap ? <> (Atlas snapshot {snap})</> : null}
    </p>
  );
}
UntestedChangedWarning.propTypes = {
  symbols: PropTypes.arrayOf(PropTypes.string),
  commit: PropTypes.string,
  snapshotId: PropTypes.string,
  className: PropTypes.string,
};

/**
 * ConfidenceArithmetic — the RCA confidence factor breakdown, verbatim from
 * rca.confidence_factors. Renders ONLY when the recorded deltas sum exactly to
 * the recorded confidence; on mismatch it says so instead of showing numbers
 * that do not add up (a mismatch is an engine bug, not a display choice).
 */
export function ConfidenceArithmetic({ factors, confidence, className }) {
  if (!Array.isArray(factors) || !factors.length || !Number.isFinite(Number(confidence))) {
    return null;
  }
  const sum = factors.reduce((total, factor) => total + (Number(factor?.delta) || 0), 0);
  if (sum !== Number(confidence)) {
    return (
      <p className={cn('text-[10.5px] text-muted-foreground', className)}>
        confidence breakdown inconsistent with the recorded total — not shown
      </p>
    );
  }
  return (
    <div className={className}>
      <div className={micro}>confidence breakdown</div>
      <p className={cn(mono, 'mt-0.5 text-[11.5px] text-foreground/80')}>
        {factors.map((factor, index) => {
          const delta = Number(factor?.delta) || 0;
          const negative = delta < 0;
          const codeTerm = /code/i.test(String(factor?.label || ''));
          return (
            <span
              key={`${factor.label}-${index}`}
              className={cn(
                'mr-1.5',
                negative
                  ? 'text-red-600 dark:text-red-400'
                  : codeTerm
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : undefined
              )}
            >
              {index === 0 ? '' : negative ? '− ' : '+ '}
              {Math.abs(delta)} {factor.label}
            </span>
          );
        })}
        <b className="text-foreground">= {confidence}</b>
      </p>
    </div>
  );
}
ConfidenceArithmetic.propTypes = {
  factors: PropTypes.arrayOf(PropTypes.shape({ label: PropTypes.string, delta: PropTypes.number })),
  confidence: PropTypes.number,
  className: PropTypes.string,
};

/**
 * SimilarIncidentsPanel — incident.similar rendered as receipts: link, score,
 * and the engine's outcome sentence VERBATIM (the sentence is the receipt; the
 * UI adds no editorial). Advisory only — similarity never feeds a merge
 * decision, and the provenance line says so.
 */
export function SimilarIncidentsPanel({ similar, className }) {
  if (!Array.isArray(similar) || !similar.length) return null;
  return (
    <div className={className}>
      <div className="grid gap-2">
        {similar.map((ref) => (
          <div key={ref.id} className="rounded-lg border border-border bg-muted/40 px-3 py-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <Link
                to={`/signal/incidents/${ref.id}`}
                className="text-[12px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                {ref.id}
                {ref.title ? (
                  <span className="font-normal text-foreground"> — {ref.title}</span>
                ) : null}
              </Link>
              {Number.isFinite(Number(ref.score)) ? (
                <span className={cn(mono, 'text-[10.5px] text-muted-foreground')}>
                  {Math.round(Number(ref.score) * 100)}% similar
                </span>
              ) : null}
            </div>
            {ref.outcome ? (
              <p className="mt-0.5 text-[11px] text-muted-foreground">{ref.outcome}</p>
            ) : null}
            {Array.isArray(ref.match_reasons) && ref.match_reasons.length ? (
              <p className={cn(mono, 'mt-0.5 text-[10px] text-violet-600 dark:text-violet-300')}>
                Matched on: {ref.match_reasons.join(' · ')}
              </p>
            ) : null}
          </div>
        ))}
      </div>
      <p className={cn(micro, 'mt-2 normal-case tracking-normal')}>
        similarity from signature/chain/service/class overlap · advisory — never a merge input
      </p>
    </div>
  );
}
SimilarIncidentsPanel.propTypes = {
  similar: PropTypes.array,
  className: PropTypes.string,
};
