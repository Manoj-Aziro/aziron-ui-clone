// Shared helpers for the LLM provider admin screens.

export const errMsg = (err, fallback = 'Something went wrong') =>
  err?.response?.data?.message || err?.response?.data?.error || err?.message || fallback;

// Format an ISO timestamp into a short local string; '' when absent.
export const fmtTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString();
};

// Reports whether an ISO timestamp is a real, meaningful time (not absent and not
// a zero/year-0001 value, which a Go time.Time zero serializes to). Used to avoid
// rendering "1/1/1, 5:53 a.m." for fields that should be empty.
export const isRealTime = (iso) => {
  if (!iso) return false;
  const d = new Date(iso);
  return !Number.isNaN(d.getTime()) && d.getFullYear() > 1970;
};

// Human countdown until a future ISO time, e.g. "in 12m" / "in 3h 4m"; '' if past/absent.
export const countdown = (iso) => {
  if (!iso) return '';
  const ms = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return '';
  const mins = Math.floor(ms / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0) return `in ${h}h ${m}m`;
  if (m > 0) return `in ${m}m`;
  return 'in <1m';
};

// Parse a comma/space/newline separated model list into a clean string array.
export const parseModels = (raw) =>
  String(raw || '')
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
