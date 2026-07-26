// Pure formatting helpers for the Signal (AIOps) module. Reimplemented from the
// working prototype's inline helpers (aziron-signal/web/index.html) so the React
// views render identical time/duration/severity strings.

const SEV_TO_P = { critical: 'P1', error: 'P2', warning: 'P3', info: 'P4' };

const toMillis = (t) => {
  if (t == null) return NaN;
  if (t instanceof Date) return t.getTime();
  if (typeof t === 'number') return t < 1e12 ? t * 1000 : t; // treat 10-digit as epoch seconds
  const parsed = Date.parse(t);
  return Number.isNaN(parsed) ? NaN : parsed;
};

// hhmmss('2026-07-03T09:15:30Z') -> '09:15:30Z' — UTC wall-clock, matching the prototype.
export function hhmmss(t) {
  const ms = toMillis(t);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toISOString().slice(11, 19) + 'Z';
}

// ago(t) -> compact relative age: '42s ago' | '7m ago' | '3h ago'.
export function ago(t) {
  const ms = toMillis(t);
  if (Number.isNaN(ms)) return '—';
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return `${Math.floor(s)}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

// fmtDur(seconds) -> '45s' | '12m' | '3h' | '2d' — largest single unit, like the prototype.
export function fmtDur(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s < 0) return '—';
  if (s >= 86400) return `${Math.round(s / 86400)}d`;
  if (s >= 3600) return `${Math.round(s / 3600)}h`;
  if (s >= 60) return `${Math.round(s / 60)}m`;
  return `${Math.round(s)}s`;
}

// sevToP('critical') -> 'P1'. Unknown severities fall back to 'P4'.
export function sevToP(severity) {
  return SEV_TO_P[String(severity || '').toLowerCase()] || 'P4';
}

// pct(87.4) -> '87.4%'. Clamps to [0,100] and fixes one decimal.
export function pct(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return `${Math.min(100, Math.max(0, v)).toFixed(1)}%`;
}
