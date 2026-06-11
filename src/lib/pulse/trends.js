// Build a per-day count series for the last `days` days from a list's date field, for KPI
// sparklines. Honest real data derived client-side from already-loaded rows — no backend.
export function deriveSparkline(items, { days = 14, dateKey = 'created_at' } = {}) {
  const buckets = new Array(days).fill(0);
  const now = Date.now();
  const dayMs = 86400000;
  (items || []).forEach((item) => {
    const raw = item?.[dateKey];
    const time = raw ? new Date(raw).getTime() : NaN;
    if (Number.isNaN(time)) return;
    const ageDays = Math.floor((now - time) / dayMs);
    if (ageDays < 0 || ageDays >= days) return;
    buckets[days - 1 - ageDays] += 1; // oldest -> newest (left -> right)
  });
  return buckets.map((count, i) => ({ i, count }));
}
