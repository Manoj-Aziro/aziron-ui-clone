// Per-stage + flow-total stats derived from a stage session's event feed: pipeline step count,
// files read/edited, commands, and token/cost totals (from FusionX's periodic
// {"tokensIn":N,"tokensOut":N,"cost":N} usage markers — the largest values are cumulative).
// Pure data helpers shared by the flow-run page (stage header meta, Workspace / Tokens / Context
// rail panels) and the per-stage conversation.

import { buildPipeline, partitionEventsByStageNode } from '@/lib/pulseTimeline';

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

// Per-stage usage stats for the Tokens & Context rail panels (feed flowTokenTotals /
// flowContextPeak). Canvas one-runner mode streams EVERY stage of a run on ONE pinned session, so
// session-keyed stats collapse a multi-stage flow into a single entry — the Usage panel read
// "1 stage" (and one context row) for an 8-stage build. Mirror the nested timeline's fix: when ≥2
// stage rows share a session_id, slice that session's events at the agent.flowStage boundaries and
// key each stage's stats by node_id (loopback repeats of a node merge into its slice, as in the
// timeline). Legacy one-session-per-stage runs keep session-keyed stats — totals are unchanged.
// Falls back to one whole-session entry when a shared session has no boundary events yet.
export function flowUsageStatsByStage(stages = [], eventsByStage = {}) {
  const rowsBySession = new Map(); // session_id -> stage rows in start order
  const sorted = [...stages]
    .filter((s) => s?.session_id)
    .sort((a, b) => {
      const ta = new Date(a.started_at || a.created_at || 0).getTime();
      const tb = new Date(b.started_at || b.created_at || 0).getTime();
      return ta - tb;
    });
  for (const s of sorted) {
    if (!rowsBySession.has(s.session_id)) rowsBySession.set(s.session_id, []);
    rowsBySession.get(s.session_id).push(s);
  }
  const out = {};
  for (const [sid, events] of Object.entries(eventsByStage)) {
    const rows = rowsBySession.get(sid) || [];
    if (rows.length >= 2) {
      const sliced = partitionEventsByStageNode(events, rows[0].node_id);
      for (const [nodeId, slice] of Object.entries(sliced)) out[nodeId] = computeStageStats(slice);
    } else {
      out[sid] = computeStageStats(events);
    }
  }
  return out;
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
