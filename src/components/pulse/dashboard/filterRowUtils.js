/**
 * URL filter utilities for the Pulse Overview [draft] dashboard.
 *
 * Kept separate from the FilterRow component so the component file exports only
 * the React component, which keeps React Fast Refresh reliable.
 */

const VALID_RANGES = ['7d', '14d', '30d'];

// Read the current filter from the URL hash query (#tab?range=30d&repo=Foo).
// Falls back to range='30d', repo='' (all repositories).
export function readFilterFromUrl() {
  const hash = window.location.hash.replace(/^#/, '');
  const qIdx = hash.indexOf('?');
  const params = new URLSearchParams(qIdx >= 0 ? hash.slice(qIdx + 1) : '');
  const range = VALID_RANGES.includes(params.get('range')) ? params.get('range') : '30d';
  return { range, repo: params.get('repo') || '' };
}

// Preserve the active tab (before '?') and write range/repo into the query.
// The default range (30d) is omitted from the URL. `tab` defaults to the tab
// already in the hash, so callers can also use this to switch tabs while keeping
// the current filter.
export function writeFilterToUrl({ range, repo, tab } = {}) {
  const hash = window.location.hash.replace(/^#/, '');
  const qIdx = hash.indexOf('?');
  const currentTab = qIdx >= 0 ? hash.slice(0, qIdx) : hash;
  const targetTab = tab ?? currentTab;
  const params = new URLSearchParams();
  if (range && range !== '30d') params.set('range', range);
  if (repo) params.set('repo', repo);
  const qs = params.toString();
  window.location.hash = qs ? `${targetTab}?${qs}` : targetTab;
}

// Turn range -> from/to RFC3339 for the API (to = now, from = now - Nd).
// `to` is snapped to the current minute so repeated calls within a minute produce
// byte-identical strings — keeps React Query keys stable.
export function rangeToWindow(range) {
  const days = range === '7d' ? 7 : range === '14d' ? 14 : 30;
  const nowMs = Math.floor(Date.now() / 60000) * 60000;
  const to = new Date(nowMs);
  const from = new Date(nowMs - days * 86400_000);
  return { from: from.toISOString(), to: to.toISOString(), days };
}
