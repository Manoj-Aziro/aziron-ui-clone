// RootCauseVerdict — section 04 of the cockpit verdict stack: the dedicated
// "what we know now" root-cause panel. Split out of section 01 so the HYPOTHESIS
// (headline, confidence meter, verify gate) stays there and the VERDICT plus its
// receipts live here — the Atlas corroboration strip, the code verdict the
// synthesis consumed, the confidence arithmetic, and the advisory runbook.
//
// The honesty contract (see codeReceipts.jsx) governs every element: each binds
// one payload field and renders NOTHING when it is absent — no placeholders, no
// invented arithmetic, no "unknown" badges. The header resolves to one of three
// states from real fields only, never a hardcoded scenario:
//   UNDETERMINED  no rca, a pending rca, or confidence below the verify gate —
//                 there is no verified root cause, and the panel states why in
//                 the payload's own terms (pending vs below-gate).
//   CORROBORATED  rca cleared the gate AND the Atlas code verdict is
//                 change_intersects: the anchored change reaches the failing
//                 path, and CodeVerdictBadge renders the CODE ✓ pill.
//   VERIFIED      rca cleared the gate but the code verdict is absent (no code
//                 receipt — simply no badge) or change_no_intersection
//                 (contradicted — the receipt argues against rollback). Only the
//                 receipts that exist are shown.
import PropTypes from 'prop-types';
import { AlertTriangle, Check, Clock } from 'lucide-react';

import { cn } from '@/lib/utils';
import { ago, hhmmss } from '@/lib/signal/format';
import { atlasChipClass } from '@/components/signal/atoms';
import {
  CallPath,
  CodeVerdictBadge,
  ConfidenceArithmetic,
  UntestedChangedWarning,
  baseName,
  latestImpactFinding,
  parseResultJSON,
} from '@/components/signal/codeReceipts';

const mono = 'font-mono tabular-nums';
const micro = 'text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground';
const atlasChip = atlasChipClass;

// Chip — the same rounded pill the cockpit uses in SignalIncidentDetail; kept
// local (a presentation atom, not a shared receipt) so the panel carries its own
// heading tones without a cross-import back into the page.
function Chip({ tone = 'default', children, title }) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] normal-case tracking-normal',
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
Chip.propTypes = {
  tone: PropTypes.string,
  children: PropTypes.node,
  title: PropTypes.string,
};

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
AtlasCorroboration.propTypes = {
  impact: PropTypes.object,
  changeScan: PropTypes.object,
  logSites: PropTypes.array,
  service: PropTypes.string,
};

/**
 * RootCauseSection — the section-04 body. The page mounts it inside the standard
 * verdict-stack card; everything here is derived from `incident` and the page's
 * `derived` memo, plus the left-rail code-sites payload. `confidenceGate` is the
 * verify gate (CONFIDENCE_GATE) passed in so the threshold is never restated.
 */
export function RootCauseSection({ incident, derived, codeSites, confidenceGate = 70 }) {
  const { incidentImpact, changeScan, logSites, codeContext, freshness, confidence, unavailable } =
    derived;
  const rca = incident.rca || null;

  // State derivation — the same honesty gate the page applies to the headline
  // (pendingRCA = rca?.pending !== false), plus the verify gate on confidence.
  const hasConfidence = confidence !== null && confidence !== undefined;
  const clearsGate = hasConfidence && confidence >= confidenceGate;
  const pending = rca?.pending !== false;
  const undetermined = pending || !clearsGate;
  const corroborated = !undetermined && rca.code_verdict === 'change_intersects';

  // code_context carries what the graph answer cost — cited spans + token size.
  // Normalize the two count fields exactly as the Story view does: never render
  // a NaN, and fall back to the citations length when citation_count is absent.
  const rawCodeCtx = parseResultJSON(codeContext)?.results?.[0] || null;
  const codeCtx = rawCodeCtx
    ? {
        ...rawCodeCtx,
        estimated_tokens: Number.isFinite(Number(rawCodeCtx.estimated_tokens))
          ? Number(rawCodeCtx.estimated_tokens)
          : null,
        citation_count: Number.isFinite(Number(rawCodeCtx.citation_count))
          ? Number(rawCodeCtx.citation_count)
          : (rawCodeCtx.citations || []).length,
      }
    : null;
  const citations = codeCtx?.citations || [];

  // The verdict the RCA consumed vs the newest verdict on the current anchor —
  // a divergence means the headline confidence was computed against evidence
  // that has since flipped (mirrors the page's staleVerdict guard).
  const currentImpact = latestImpactFinding(incident);
  const staleVerdict = Boolean(
    rca?.code_verdict && currentImpact?.finding && currentImpact.finding !== rca.code_verdict
  );

  // Change anchor lead time — stated ONLY when both timestamps are real. The
  // anchor must precede the first event to read as "before" it.
  const anchor = incident.change_anchor || null;
  const anchorMs = anchor?.at ? Date.parse(anchor.at) : NaN;
  const firstMs = incident.opened_at ? Date.parse(incident.opened_at) : NaN;
  const leadMins =
    Number.isFinite(anchorMs) && Number.isFinite(firstMs) && firstMs >= anchorMs
      ? Math.round((firstMs - anchorMs) / 60000)
      : null;

  // Cross-repo discovery: only honest when the code_context record named a repo
  // while the catalog has NO mapping for this service — Atlas found the code by
  // search, not by a service→repo entry. Today's backend won't emit this shape;
  // the block is forward-compatible and renders nothing otherwise.
  const codeSitesLoaded = Boolean(codeSites);
  const noLinkedRepo = codeSitesLoaded && (!codeSites.catalog_configured || !codeSites.mapped);
  const crossRepoDiscovery = Boolean(codeCtx?.repo && noLinkedRepo);

  // UNDETERMINED copy — one plain reason in the payload's own terms, and one
  // line on what would unlock a verdict (never duplicating section 02's cards).
  let undeterminedReason;
  if (!rca) {
    undeterminedReason = 'no root-cause hypothesis has been synthesized for this incident yet.';
  } else if (hasConfidence && confidence < confidenceGate) {
    undeterminedReason = `confidence ${confidence}% is below the ≥ ${confidenceGate}% verify gate.`;
  } else {
    undeterminedReason = 'the hypothesis is still pending bounded provider corroboration.';
  }
  let unlock;
  if (noLinkedRepo) {
    unlock = (
      <>
        Code evidence is unavailable until a <span className={mono}>repo:</span> mapping is added to
        the service catalog for {incident.service}.
      </>
    );
  } else if (unavailable > 0) {
    unlock = (
      <>
        Provider evidence is degraded — verification is blocked on the records in <b>02</b>.
      </>
    );
  } else {
    unlock = (
      <>
        A verdict unlocks when bounded provider evidence corroborates this hypothesis above the ≥{' '}
        {confidenceGate}% gate.
      </>
    );
  }

  const isQuiet = incident.state === 'quiet' || Boolean(incident.quiet_at);

  return (
    <>
      <h3 className={cn(micro, 'mb-2 flex flex-wrap items-center gap-2 text-[11px]')}>
        <span className="rounded bg-muted-foreground px-1.5 py-0.5 font-mono text-[10px] normal-case tracking-normal text-background">
          04
        </span>
        Root cause — what we know now
        {undetermined ? (
          <Chip tone="warn">
            <AlertTriangle className="h-2.5 w-2.5" />
            RCA UNDETERMINED
          </Chip>
        ) : (
          <>
            {/* CodeVerdictBadge self-hides when no verdict was recorded, renders
                CODE ✓ for change_intersects and CODE ✗ for a contradiction. */}
            <CodeVerdictBadge verdict={rca.code_verdict} />
            <span
              className={cn(
                mono,
                'inline-flex items-center rounded-full border border-border px-2.5 py-0.5 text-[11px] normal-case tracking-normal text-muted-foreground'
              )}
            >
              {confidence}% ≥ gate {confidenceGate}
            </span>
            <span className={atlasChip}>ATLAS · deterministic</span>
          </>
        )}
      </h3>

      {/* Quiet is not resolved — the strip says so where the verdict is read, so
          "why it broke" is never mistaken for "it is fixed" (see 03). */}
      {isQuiet ? (
        <div className="mb-2.5 flex items-start gap-2 rounded-lg border border-amber-400/50 bg-amber-500/[0.07] px-3 py-2 text-[11.5px] text-amber-700 dark:text-amber-300">
          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="[&_b]:font-semibold">
            <b>QUIET{incident.quiet_at ? ` since ${hhmmss(incident.quiet_at)}` : ''}</b> — quiet is
            not resolved: recovery is still unproven (see 03).
          </span>
        </div>
      ) : null}

      {/* Verdict sentence — the recorded root cause, or the honest "no verified
          root cause" statement when the gate has not been cleared. */}
      {undetermined ? (
        <>
          <p className="text-[16px] font-semibold leading-snug text-foreground">
            No verified root cause yet — {undeterminedReason}
          </p>
          {rca?.root_cause ? (
            <p className="mt-1.5 text-xs text-muted-foreground">
              <span className="mr-1.5 inline-flex items-center rounded-full border border-amber-400/50 px-1.5 text-[9px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-300">
                unverified
              </span>
              Leading hypothesis: {rca.root_cause}
            </p>
          ) : null}
          <p className="mt-1.5 text-xs text-muted-foreground [&_b]:font-semibold [&_b]:text-foreground">
            {unlock}
          </p>
        </>
      ) : rca.root_cause ? (
        <p
          className={cn(
            'text-[16px] font-semibold leading-snug text-foreground',
            // CORROBORATED reads as the confirmed verdict — an emerald accent
            // sets it apart from a gate-cleared-but-uncorroborated one.
            corroborated && 'border-l-2 border-emerald-500/60 pl-2.5'
          )}
        >
          {rca.root_cause}
        </p>
      ) : null}

      {/* Change-anchor facts — each cell binds one anchor field; the lead-time
          phrase appears only when both timestamps are real. */}
      {anchor ? (
        <div
          className={cn(
            mono,
            'mt-2.5 flex flex-wrap items-baseline gap-x-3.5 gap-y-1 text-[11px] text-muted-foreground'
          )}
        >
          {anchor.kind ? (
            <span>
              kind <b className="font-semibold text-foreground">{anchor.kind}</b>
            </span>
          ) : null}
          {anchor.source ? (
            <span>
              source <b className="font-semibold text-foreground">{anchor.source}</b>
            </span>
          ) : null}
          {anchor.ref ? (
            <span>
              ref <b className="font-semibold text-foreground">{anchor.ref}</b>
            </span>
          ) : null}
          {anchor.commit_sha ? (
            <span>
              commit{' '}
              <b className="font-semibold text-foreground">
                {String(anchor.commit_sha).slice(0, 9)}
              </b>
            </span>
          ) : null}
          {anchor.at ? (
            <span>
              at <b className="font-semibold text-foreground">{hhmmss(anchor.at)}</b>
              {leadMins !== null ? (
                <span className="font-sans font-normal">
                  {' '}
                  — {leadMins}m before the first event ({hhmmss(incident.opened_at)})
                </span>
              ) : null}
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Cross-repo discovery provenance — forward-compatible; renders nothing
          unless code_context named a repo the catalog does not map. */}
      {crossRepoDiscovery ? (
        <div className="mt-2.5 rounded-lg border border-violet-400/50 bg-violet-500/[0.07] px-3 py-2.5">
          <p className={cn(micro, 'text-violet-600 dark:text-violet-400')}>
            Repo discovered by cross-repo search — no catalog mapping needed
          </p>
          <p className="mt-1 text-[12px] text-muted-foreground [&_b]:font-semibold [&_b]:text-foreground">
            {incident.service} has no catalog-mapped repository — Atlas resolved the failing code by
            cross-repo search and matched it to <b>{codeCtx.repo}</b>.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className={atlasChip}>repo {codeCtx.repo}</span>
            {codeCtx.snapshot_id ? (
              <span className={atlasChip}>snapshot {String(codeCtx.snapshot_id).slice(0, 8)}</span>
            ) : null}
            {codeCtx.citation_count != null ? (
              <span className={atlasChip}>{codeCtx.citation_count} citations</span>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Receipts — the relocated Atlas corroboration strip, then the full
          citation list from the code_context record when one exists. */}
      <AtlasCorroboration
        impact={incidentImpact}
        changeScan={changeScan}
        logSites={logSites}
        service={incident.service}
      />

      {citations.length ? (
        <details className="mt-2.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
          <summary className="cursor-pointer select-none text-[12px] font-semibold text-foreground">
            All {citations.length} citations
          </summary>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {codeCtx.citation_count != null ? (
              <span className={atlasChip}>{codeCtx.citation_count} cited spans</span>
            ) : null}
            {codeCtx.estimated_tokens != null ? (
              <span className={atlasChip}>~{codeCtx.estimated_tokens.toLocaleString()} tokens</span>
            ) : null}
            {codeCtx.snapshot_id ? (
              <span className={atlasChip}>snapshot {String(codeCtx.snapshot_id).slice(0, 8)}</span>
            ) : null}
          </div>
          <div className="mt-2 grid gap-1">
            {citations.map((citation) => (
              <div
                key={`${citation.path}:${citation.start_line}`}
                className="flex flex-wrap items-baseline gap-2"
              >
                <span className={cn(mono, 'text-[11px] text-violet-600 dark:text-violet-300')}>
                  {citation.path}:{citation.start_line}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  — {citation.symbol}
                  {citation.kind ? ` · ${citation.kind}` : ''}
                </span>
              </div>
            ))}
          </div>
        </details>
      ) : null}

      {/* The code verdict this synthesis consumed, with the stale-verdict guard
          when a newer Atlas verdict on the anchor disagrees. */}
      {rca?.code_verdict ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <CodeVerdictBadge verdict={rca.code_verdict} />
          <span className={micro}>
            consumed at synthesis
            {rca.synthesized_at ? ` · ${hhmmss(rca.synthesized_at)}` : ''}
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
        className="mt-2.5"
        factors={rca?.confidence_factors}
        confidence={rca?.confidence}
      />

      {/* RCA summary: the recorded advisory steps + blast radius, from the
          matched chain's runbook — rendered verbatim, never executed. */}
      {Array.isArray(rca?.remediation) && rca.remediation.length ? (
        <div className="mt-3 border-t border-border pt-2.5">
          <div className={micro}>advisory next steps — recorded runbook, never auto-executed</div>
          <ol className="mt-1.5 grid gap-1">
            {rca.remediation.map((step, index) => (
              <li key={step} className="flex gap-2 text-xs text-foreground/85">
                <span className={cn(mono, 'text-[10px] text-muted-foreground')}>
                  {String(index + 1).padStart(2, '0')}
                </span>
                {step}
              </li>
            ))}
          </ol>
          {rca.code_verdict === 'change_no_intersection' &&
          rca.remediation.some((step) => /rollback/i.test(step)) ? (
            <p className="mt-1.5 text-[10.5px] text-amber-700 dark:text-amber-400">
              Weigh the rollback step against the CODE ✗ receipt above — Atlas found no code path
              from the anchored change to this service.
            </p>
          ) : null}
          {rca.impacted_services?.length ? (
            <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              blast radius:
              {rca.impacted_services.map((impacted) => (
                <span
                  key={impacted}
                  className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-foreground/80"
                >
                  {impacted}
                </span>
              ))}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Provenance — deterministic reasoner, advisory only, with snapshot and
          graph-freshness chips drawn from real fields (the same freshness the
          left rail reports). */}
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border pt-2.5">
        <span className={cn(micro, 'font-medium normal-case tracking-normal')}>
          generated by signal · deterministic-incident-reasoner · advisory — never auto-executed
        </span>
        {codeCtx?.snapshot_id ? (
          <span className={atlasChip}>snapshot {String(codeCtx.snapshot_id).slice(0, 8)}</span>
        ) : null}
        {freshness ? (
          freshness.status === 'ok' ? (
            <span className={atlasChip}>graph reachable · {ago(freshness.observed_at)}</span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 px-1.5 py-0.5 font-mono text-[9px] tracking-wide text-amber-600 dark:text-amber-400">
              graph unreachable
            </span>
          )
        ) : null}
      </div>
    </>
  );
}
RootCauseSection.propTypes = {
  incident: PropTypes.object.isRequired,
  // The page's `derived` memo — incidentImpact, changeScan, logSites,
  // codeContext, freshness, confidence, unavailable are read from it.
  derived: PropTypes.object.isRequired,
  // The left-rail /codesites payload (catalog_configured / mapped / repo). Null
  // while it is still resolving; the panel degrades honestly until it lands.
  codeSites: PropTypes.object,
  confidenceGate: PropTypes.number,
};

export default RootCauseSection;
