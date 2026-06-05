// Cross-widget region filter — the contract that lets a "map" widget filter the rest of the
// dashboard. MIRRORED in the aziron-canvas starter at src/lib/regionFilter.js; keep both in sync.
//
// A map widget's config.regionKey is the dashboard's filter dimension. When a region is selected,
// every OTHER widget whose rows carry that field is filtered to it; widgets that lack the field
// pass through unchanged (so global KPI stats and time-only charts stay global). Returns the input
// array reference untouched when no filtering applies, so callers can cheaply skip a re-render.
export function applyRegionFilter(rows, filterKey, selectedRegion) {
  if (!filterKey || selectedRegion == null) return rows;
  if (!Array.isArray(rows) || rows.length === 0) return rows;
  if (!(filterKey in (rows[0] || {}))) return rows; // this widget doesn't carry the filter dimension
  return rows.filter((r) => String(r[filterKey]) === String(selectedRegion));
}
