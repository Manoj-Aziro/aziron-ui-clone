import { useQuery } from '@tanstack/react-query';

import apiClient from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/**
 * FilterRow — Range + Repository filter for the Pulse Overview [draft] dashboard.
 * URL-persisted as #<tab>?range=&repo= (the dashboard is hash-routed). Scopes the
 * rollup-fed panels only (from/to/repo threaded into the 7 metrics/* rollups + trends
 * + quality-trends). Live-ops and realtime panels ignore it by design.
 */

// Default is 30d. 7d/14d are opt-in narrowing; 30d gives enough real GH PR-open
// day coverage without collapsing metrics to 0.
const RANGES = [
  { id: '7d', label: '7d' },
  { id: '14d', label: '14d' },
  { id: '30d', label: '30d' },
];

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
      <Select value={filter.repo} onValueChange={(repo) => onChange({ ...filter, repo })}>
        <SelectTrigger data-filter="repo" className="h-8 w-[420px] text-xs" showChevron>
          <SelectValue placeholder="All repositories" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="">All repositories</SelectItem>
          {repoList.map((r) => (
            <SelectItem key={r.repo_full_name} value={r.repo_full_name}>
              {r.repo_full_name} ({r.activity})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <span className="ml-auto text-[11px] text-muted-foreground/60">
        Scopes rollup panels · live-ops panels stay “now”.
      </span>
    </div>
  );
}
