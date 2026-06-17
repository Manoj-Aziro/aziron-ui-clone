// Per-stage + flow-total stats derived from a stage session's event feed: pipeline step count,
// files read/edited, commands, and token/cost totals (from FusionX's periodic
// {"tokensIn":N,"tokensOut":N,"cost":N} usage markers — the largest values are cumulative).
// Pure data helpers shared by the flow-run page (stage header meta, Workspace / Tokens / Context
// rail panels) and the per-stage conversation.

import { buildPipeline } from '@/lib/pulseTimeline';

export function computeStageStats(events = []) {
  const { steps, filesRead, filesEdited, commands } = buildPipeline(events);
  let tokensIn = 0;
  let tokensOut = 0;
  let cost = 0;
  // Usage markers are PER LLM REQUEST, so the stage total is their SUM — taking the max picked one
  // request and materially undercounted. Sum DISTINCT payload texts only: the relay re-emits the
  // same frame several times (dedup is deploy-gated), and double-counting those would overcount.
  // peakContext = the LARGEST single-request input (the high-water mark of the prompt actually sent
  // to the model). Unlike tokensIn (the SUM across requests), this is the "context consumed" size —
  // how full the model's context window got, which is what context-compression/condensing targets.
  let peakContext = 0;
  const seen = new Set();
  for (const e of events) {
    const m = (e.message || '').trim();
    if (m.startsWith('{') && m.includes('tokens') && !seen.has(m)) {
      try {
        const o = JSON.parse(m);
        seen.add(m);
        if (typeof o.tokensIn === 'number') {
          tokensIn += o.tokensIn;
          if (o.tokensIn > peakContext) peakContext = o.tokensIn;
        }
        if (typeof o.tokensOut === 'number') tokensOut += o.tokensOut;
        if (typeof o.cost === 'number') cost += o.cost;
      } catch {
        /* not a usage marker */
      }
    }
  }
  return {
    steps: steps.length,
    filesRead,
    filesEdited,
    commands,
    tokensIn,
    tokensOut,
    cost,
    peakContext,
  };
}

// Sum the per-stage maxima into the flow totals for the Tokens & Cost rail panel.
export function flowTokenTotals(statsByStage = {}) {
  let tokensIn = 0;
  let tokensOut = 0;
  let cost = 0;
  let stages = 0;
  for (const s of Object.values(statsByStage)) {
    if (!s) continue;
    if (s.tokensIn || s.tokensOut || s.cost) stages += 1;
    tokensIn += s.tokensIn || 0;
    tokensOut += s.tokensOut || 0;
    cost += s.cost || 0;
  }
  return { tokensIn, tokensOut, cost, stages };
}

// Per-stage peak context (high-water prompt size) + the flow-wide max, for the Context rail panel.
// `windowTokens` is the assumed model context window (for the "% of window" fill); default 200K.
export function flowContextPeak(statsByStage = {}, windowTokens = 200000) {
  const perStage = [];
  let maxPeak = 0;
  for (const [stage, s] of Object.entries(statsByStage)) {
    if (!s || !s.peakContext) continue;
    perStage.push({ stage, peakContext: s.peakContext });
    if (s.peakContext > maxPeak) maxPeak = s.peakContext;
  }
  return {
    perStage,
    maxPeak,
    windowTokens,
    pctOfWindow: windowTokens ? maxPeak / windowTokens : 0,
  };
}

// "38s" / "1m 09s" / "1h 04m" — stage duration label. Open-ended stages tick against `now`.
export function formatDuration(startISO, endISO, now = Date.now()) {
  if (!startISO) return '';
  const start = new Date(startISO).getTime();
  const end = endISO ? new Date(endISO).getTime() : now;
  const s = Math.max(0, Math.round((end - start) / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

// Pull `path:line` / bare-path evidence references out of the RCA memory section for the
// RCA-evidence rail panel. Returns [{ref, kind}] — file:line refs are 'symbol', paths 'file'.
export function rcaEvidenceRefs(rcaSection = '', max = 5) {
  const out = [];
  const seen = new Set();
  const re = /([\w./-]+\.(?:go|js|jsx|ts|tsx|py|yaml|yml|json|sql|md))(?::(\d+))?/g;
  let m;
  while ((m = re.exec(rcaSection)) && out.length < max) {
    const ref = m[2] ? `${m[1]}:${m[2]}` : m[1];
    if (seen.has(ref)) continue;
    seen.add(ref);
    out.push({ ref, kind: m[2] ? 'symbol' : 'file' });
  }
  return out;
}
