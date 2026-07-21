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
  google: 'bg-green-600',
  ollama: 'bg-violet-500',
  cohere: 'bg-orange-500',
};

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

export const formatDateTime = (value) => {
  const parsed = toDate(value);
  if (!parsed || Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString();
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
