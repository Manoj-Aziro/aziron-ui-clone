// Pure helpers for the Harness console — no React imports so page components
// keep Fast Refresh compatibility (components live in HarnessShared.jsx).

// Status vocabulary from docs/HARNESS_GATEWAY_API.md — ok | fallback | error | blocked.
export const REQUEST_STATUSES = ['ok', 'fallback', 'error', 'blocked'];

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

export const formatDateTime = (value) => {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString();
};

export const formatTime = (value) => {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleTimeString();
};
