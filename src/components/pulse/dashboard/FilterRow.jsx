import { useQuery } from '@tanstack/react-query';

import apiClient from '@/lib/apiClient';
import { cn } from '@/lib/utils';

/**
 * FilterRow — Range + Repository filter for the Pulse Overview [draft] dashboard.
 * URL-persisted as #<tab>?range=&repo= (the dashboard is hash-routed). Scopes the
 * rollup-fed panels only (from/to/repo threaded into the 7 metrics/* rollups + trends
 * + quality-trends). Live-ops and realtime panels ignore it by design.
 */

// Default is 'all' (open bounds) so the rollups stay byte-identical to their
// unfiltered baseline — the 20 already-green metrics keep their real values. 7d/14d/30d
// are opt-in narrowing. (Real GH PR-open days are backfilled across ~1 year, so a
// short default window would honestly collapse coverage etc. to 0.)
const RANGES = [
  { id: 'all', label: 'All' },
  { id: '7d', label: '7d' },
  { id: '14d', label: '14d' },
  { id: '30d', label: '30d' },
];

const VALID_RANGES = ['all', '7d', '14d', '30d'];

// Read the current filter from the URL hash query (#tab?range=30d&repo=Foo).
// Falls back to range='all', repo='' (all).
export function readFilterFromUrl() {
  const hash = window.location.hash.replace(/^#/, '');
  const qIdx = hash.indexOf('?');
  const params = new URLSearchParams(qIdx >= 0 ? hash.slice(qIdx + 1) : '');
  const range = VALID_RANGES.includes(params.get('range')) ? params.get('range') : 'all';
  return { range, repo: params.get('repo') || '' };
}

// Preserve the active tab (before '?') and write range/repo into the query.
export function writeFilterToUrl({ range, repo }) {
  const hash = window.location.hash.replace(/^#/, '');
  const qIdx = hash.indexOf('?');
  const tab = qIdx >= 0 ? hash.slice(0, qIdx) : hash;
  const params = new URLSearchParams();
  if (range && range !== 'all') params.set('range', range);
  if (repo) params.set('repo', repo);
  const qs = params.toString();
  window.location.hash = qs ? `${tab}?${qs}` : tab;
}

// Turn range -> from/to RFC3339 for the API (to = now, from = now - Nd). 'all' returns
// null bounds (open window). `to` is snapped to the current minute so repeated calls
// within a minute produce byte-identical strings — keeps React Query keys stable.
export function rangeToWindow(range) {
  if (range === 'all') return { from: null, to: null, days: null };
  const days = range === '7d' ? 7 : range === '14d' ? 14 : 30;
  const nowMs = Math.floor(Date.now() / 60000) * 60000;
  const to = new Date(nowMs);
  const from = new Date(nowMs - days * 86400_000);
  return { from: from.toISOString(), to: to.toISOString(), days };
}

export default function FilterRow({ filter, onChange }) {
  const repos = useQuery({
    queryKey: ['pulse-overview-draft', 'repos'],
    queryFn: () => apiClient.get('/api/v1/pulse/metrics/repos').then((r) => r.data),
    staleTime: 60_000,
  });
  const repoList = repos.data?.repos || [];

  return (
    <div
      data-filter-row
      className="flex flex-wrap items-center gap-2 rounded-lg border bg-card/40 px-3 py-2"
    >
      <span className="text-xs text-muted-foreground">Range</span>
      <div
        className="inline-flex overflow-hidden rounded-md border"
        role="group"
        aria-label="Date range"
      >
        {RANGES.map((rg) => (
          <button
            key={rg.id}
            type="button"
            data-range={rg.id}
            aria-pressed={filter.range === rg.id}
            onClick={() => onChange({ ...filter, range: rg.id })}
            className={cn(
              'px-3 py-1 text-xs font-medium transition-colors',
              filter.range === rg.id
                ? 'bg-primary/10 text-primary'
                : 'text-muted-foreground hover:bg-muted'
            )}
          >
            {rg.label}
          </button>
        ))}
      </div>

      <span className="ml-2 text-xs text-muted-foreground">Repository</span>
      <select
        data-filter="repo"
        value={filter.repo}
        onChange={(e) => onChange({ ...filter, repo: e.target.value })}
        className="rounded-md border bg-background px-2 py-1 text-xs text-foreground"
      >
        <option value="">All repositories</option>
        {repoList.map((r) => (
          <option key={r.repo_full_name} value={r.repo_full_name}>
            {r.repo_full_name} ({r.activity})
          </option>
        ))}
      </select>

      <span className="ml-auto text-[11px] text-muted-foreground/60">
        Scopes rollup panels · live-ops panels stay “now”.
      </span>
    </div>
  );
}
