// Pure helpers for the Harness console — no React imports so page components
// keep Fast Refresh compatibility (components live in HarnessShared.jsx).

// Status vocabulary from docs/HARNESS_GATEWAY_API.md — ok | fallback | error | blocked.
export const REQUEST_STATUSES = ['ok', 'fallback', 'error', 'blocked'];

// MCP tool lifecycle vocabulary — active | pending | suspended | disabled.
export const TOOL_STATUSES = ['active', 'pending', 'suspended', 'disabled'];

// The admin plane returns bare arrays; stay tolerant of a `{data: []}` envelope.
export const asList = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
};

export const getApiErrorMessage = (error, fallbackMessage) =>
  error?.response?.data?.error?.message ||
  error?.response?.data?.message ||
  error?.response?.data?.error ||
  fallbackMessage;

const numberFormatter = new Intl.NumberFormat('en-US');

// Provider → horizontal-bar fill class. Both API provider ids and CLI-transport ids
// map to a colour; literal Tailwind strings so the JIT keeps them in the build.
const PROVIDER_BAR_STYLES = {
  anthropic: 'bg-blue-500',
  'claude-cli': 'bg-blue-500',
  openai: 'bg-emerald-500',
  'codex-cli': 'bg-emerald-500',
  xai: 'bg-amber-500',
  grok: 'bg-amber-500',
  kimi: 'bg-cyan-500',
  opencode: 'bg-purple-500',
  google: 'bg-green-600',
  ollama: 'bg-violet-500',
  cohere: 'bg-orange-500',
};

// Seat transports: the credential is a host CLI login rather than an API key,
// so these are created without a secret and shown as seats rather than keys.
// opencode is CLI-ONLY by nature — a provider-agnostic gateway CLI with no HTTP
// API to fall back to.
//
// Single source of truth on purpose. This list was previously redeclared in
// four view files, and they drifted: the harness gained grok/kimi/opencode
// transports while every copy still listed two seats, so a provider the gateway
// could serve was unprovisionable and mis-rendered in the console.
export const CLI_PROVIDER_TYPES = new Set(['claude-cli', 'codex-cli', 'opencode']);

// Provider types the harness admin plane accepts for creation — mirrors
// gateway/admin.go AdminCreateProvider. Seat types are created by installing a
// CLI, not through this form, so they are not offered here.
export const API_PROVIDER_TYPES = ['anthropic', 'openai', 'grok', 'kimi', 'ollama', 'cohere'];

export const providerBarClass = (provider) =>
  PROVIDER_BAR_STYLES[String(provider || '').toLowerCase()] ?? 'bg-primary';

export const formatCount = (value) => {
  if (value === null || value === undefined) return '—';
  return numberFormatter.format(Number(value));
};

export const formatTokens = (value) => {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '—';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  return numberFormatter.format(n);
};

export const formatUsd = (value, { precise = false } = {}) => {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '—';
  if (precise) return `$${n.toFixed(4)}`;
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

// Adaptive USD — a real sub-cent figure ($0.0018) keeps four decimals instead of
// collapsing to "$0.00"; anything ≥ 1¢ (or exactly 0) uses standard two-decimal,
// thousands-separated money. Used for headline spend + per-provider bars where a
// tiny-but-real number must stay legible (contract fix: the "$0.00" nit).
export const formatUsdAdaptive = (value) => {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '—';
  if (n !== 0 && Math.abs(n) < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const formatPercent = (ratio) => {
  const n = Number(ratio ?? 0);
  if (!Number.isFinite(n)) return '—';
  return `${(n * 100).toFixed(1)}%`;
};

export const formatLatency = (ms) => {
  const n = Number(ms ?? 0);
  if (!Number.isFinite(n) || n <= 0) return '—';
  if (n >= 10_000) return `${(n / 1000).toFixed(1)} s`;
  return `${numberFormatter.format(Math.round(n))} ms`;
};

// Timestamps are stored as epoch ms at rest (contract §7) but serialise to ISO on
// the wire; accept both a numeric epoch, an all-digit string, and an ISO string.
const toDate = (value) => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return new Date(value);
  if (typeof value === 'string' && /^\d{10,}$/.test(value.trim())) {
    return new Date(Number(value.trim()));
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

// Epoch-ms accessor used by the aggregation helpers below (never fabricates a
// time — returns null when the value is unparseable).
export const toMillis = (value) => {
  const parsed = toDate(value);
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed.getTime() : null;
};

export const formatDateTime = (value) => {
  const parsed = toDate(value);
  if (!parsed || Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString();
};

// Compact "last used" style relative time. Returns 'never' for a null timestamp
// (an honest empty, not a fabricated recent time) and falls back to an absolute
// date past 30 days.
export const formatRelative = (value) => {
  const ms = toMillis(value);
  if (ms == null) return 'never';
  const diff = Date.now() - ms;
  if (diff < 45_000) return 'just now';
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDateTime(value);
};

export const formatTime = (value) => {
  const parsed = toDate(value);
  if (!parsed || Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleTimeString();
};

// Period-over-period delta for count-like metrics (requests, tokens, spend). Returns
// a direction + a compact "▲ 12%" / "▼ 4%" label, or a null-comparison sentinel when
// there is no prior to compare against — callers hide the chip in that case rather
// than inventing a percentage.
export const deltaInfo = (current, previous) => {
  const cur = Number(current ?? 0);
  const prev = Number(previous ?? 0);
  if (!Number.isFinite(cur) || !Number.isFinite(prev)) {
    return { dir: 'flat', pct: null, text: '' };
  }
  if (prev === 0) {
    if (cur === 0) return { dir: 'flat', pct: null, text: '' };
    return { dir: 'up', pct: null, text: 'new' };
  }
  const rounded = Math.round(((cur - prev) / Math.abs(prev)) * 100);
  if (rounded === 0) return { dir: 'flat', pct: 0, text: '±0%' };
  return {
    dir: rounded > 0 ? 'up' : 'down',
    pct: rounded,
    text: `${rounded > 0 ? '▲' : '▼'} ${Math.abs(rounded)}%`,
  };
};

// Delta for rate metrics (error/fallback rates, expressed as 0..1 ratios) — a
// percentage-point difference reads more honestly than a ratio-of-ratios. Sub-0.05pp
// moves are treated as flat (no chip).
export const deltaPoints = (current, previous) => {
  const cur = Number(current ?? 0) * 100;
  const prev = Number(previous ?? 0) * 100;
  if (!Number.isFinite(cur) || !Number.isFinite(prev)) return { dir: 'flat', text: '' };
  const diff = cur - prev;
  if (Math.abs(diff) < 0.05) return { dir: 'flat', text: '' };
  return {
    dir: diff > 0 ? 'up' : 'down',
    text: `${diff > 0 ? '▲' : '▼'} ${Math.abs(diff).toFixed(1)}pp`,
  };
};

// A budget bar's colour follows how much of the cap is spent: green under 75%,
// amber approaching the cap, red at/over it. `null` (no cap configured) is a
// muted, honest "not-a-percentage" state.
export const budgetTone = (pct) =>
  pct == null ? 'muted' : pct >= 100 ? 'bad' : pct >= 75 ? 'warn' : 'good';

export const median = (nums) => {
  const arr = (nums ?? []).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (arr.length === 0) return null;
  const mid = Math.floor(arr.length / 2);
  return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
};

// A ladder attempt "succeeded" when the gateway recorded result "ok" or an HTTP
// 2xx. Everything else (transport_error, 429, 5xx, timeout, blocked) is a miss.
export const isOkResult = (result) => {
  const s = String(result ?? '')
    .trim()
    .toLowerCase();
  return s === 'ok' || /^2\d\d/.test(s);
};

// ---- Ledger aggregations --------------------------------------------------
// The gateway has no per-provider / per-key / per-step rollup endpoint, so the
// console derives these from the raw usage ledger client-side. Every number
// below traces to a real ledger row; where a group has no rows the caller shows
// an honest dash rather than a zero-dressed-as-data.

// provider(type) -> { requests, ok, error, fallback, blocked, spend, latencies[] }
export const aggregateProviders = (rows) => {
  const map = new Map();
  for (const r of rows ?? []) {
    const key = r.provider;
    if (!key) continue; // blocked/exhausted rows carry no served provider
    const e = map.get(key) || {
      requests: 0,
      ok: 0,
      error: 0,
      fallback: 0,
      blocked: 0,
      spend: 0,
      latencies: [],
    };
    e.requests += 1;
    if (r.status && e[r.status] !== undefined) e[r.status] += 1;
    e.spend += Number(r.cost_usd) || 0;
    const ms = Number(r.latency_ms);
    if (Number.isFinite(ms) && ms > 0) e.latencies.push(ms);
    map.set(key, e);
  }
  return map;
};

// key_id -> { spend, requests, buckets[days] } over the trailing window. Buckets
// are oldest→newest daily cost, feeding a per-key sparkline.
export const aggregateKeys = (rows, { days = 7, now = Date.now() } = {}) => {
  const map = new Map();
  const dayMs = 86_400_000;
  const start = now - days * dayMs;
  for (const r of rows ?? []) {
    const kid = r.key_id;
    if (!kid) continue;
    const e = map.get(kid) || { spend: 0, requests: 0, buckets: new Array(days).fill(0) };
    const t = toMillis(r.ts);
    if (t != null && t >= start) {
      const cost = Number(r.cost_usd) || 0;
      e.spend += cost;
      e.requests += 1;
      const idx = Math.min(days - 1, Math.max(0, Math.floor((t - start) / dayMs)));
      e.buckets[idx] += cost;
    }
    map.set(kid, e);
  }
  return map;
};

// planId -> Map(stepOrder -> { served, ok }). Each ladder attempt records
// "…· plan step N" in its detail; that N maps back to the plan's step order.
export const aggregatePlanSteps = (rows, keysById) => {
  const byPlan = new Map();
  for (const r of rows ?? []) {
    const planId = keysById?.get?.(r.key_id)?.plan_id;
    if (!planId) continue;
    const stepMap = byPlan.get(planId) || new Map();
    for (const att of r.trace ?? []) {
      const m = /plan step (\d+)/i.exec(att.detail || '');
      if (!m) continue;
      const order = Number(m[1]);
      const s = stepMap.get(order) || { served: 0, ok: 0 };
      s.served += 1;
      if (isOkResult(att.result)) s.ok += 1;
      stepMap.set(order, s);
    }
    byPlan.set(planId, stepMap);
  }
  return byPlan;
};

export const toMap = (list, keyField = 'id') => {
  const map = new Map();
  for (const item of list ?? []) if (item?.[keyField] != null) map.set(item[keyField], item);
  return map;
};

// One-pass usage rollup consumed by the console cards: given the raw /usage
// ledger rows it derives, per provider, {served, ok, successPct, successRatio,
// p50ms, spend}, and — when a key_id→plan_id map is supplied — per plan step the
// {served, ok, successPct} parsed from the ladder trace attempts. Every figure
// traces to a real row; a group with no served rows reports successPct/p50ms as
// null so the caller renders an honest dash instead of a fabricated 0%.
export const aggregateUsage = (rows, { keysById } = {}) => {
  const provAgg = aggregateProviders(rows);
  const providers = [];
  for (const [provider, e] of provAgg) {
    const p50 = median(e.latencies);
    providers.push({
      provider,
      served: e.requests,
      ok: e.ok,
      // successPct as a 0..100 number (one decimal) for display; successRatio as
      // a 0..1 value for formatPercent(). null when nothing was served.
      successPct: e.requests > 0 ? Math.round((e.ok / e.requests) * 1000) / 10 : null,
      successRatio: e.requests > 0 ? e.ok / e.requests : null,
      p50ms: p50 == null ? null : Math.round(p50),
      spend: e.spend,
    });
  }
  providers.sort((a, b) => b.served - a.served);

  // planId -> [{ order, served, ok, successPct }] sorted by ladder order.
  const stepMap = aggregatePlanSteps(rows, keysById);
  const planSteps = new Map();
  for (const [planId, steps] of stepMap) {
    const list = [];
    for (const [order, s] of steps) {
      list.push({
        order,
        served: s.served,
        ok: s.ok,
        successPct: s.served > 0 ? Math.round((s.ok / s.served) * 1000) / 10 : null,
        successRatio: s.served > 0 ? s.ok / s.served : null,
      });
    }
    list.sort((a, b) => a.order - b.order);
    planSteps.set(planId, list);
  }

  return { providers, planSteps };
};
