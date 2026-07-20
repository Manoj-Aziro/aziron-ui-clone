import { ListChecks } from 'lucide-react';

import { StackedBar } from '@/components/pulse/dashboard/DraftCharts';
import { Skeleton } from '@/components/ui/skeleton';
import { SectionCard } from '../shared';
import { qualityTrendsPath, useMetric, useScopedPath } from '../overviewDraftData';

function StackedBarSkeleton() {
  return (
    <div
      className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4"
      style={{ minHeight: '300px' }}
    >
      <div className="flex flex-1 items-stretch justify-between gap-1">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="flex-1 rounded-sm" />
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 pt-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-20" />
      </div>
    </div>
  );
}

function DistributionBarSkeleton() {
  return (
    <div className="flex flex-col justify-between gap-1" style={{ minHeight: '300px' }}>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="flex items-center gap-2 text-xs">
          <Skeleton className="h-4 w-20 rounded" />
          <div className="h-2 flex-1 rounded bg-muted">
            <Skeleton className="h-2 w-3/5 rounded" />
          </div>
          <Skeleton className="h-4 w-6 rounded" />
        </div>
      ))}
    </div>
  );
}

function DistributionBar({ rows, colorClass, max }) {
  if (rows.length === 0) {
    return <div className="text-xs text-muted-foreground/60">No findings yet.</div>;
  }
  return (
    <div className="space-y-1">
      {rows.map((row) => (
        <div key={row.key} className="flex items-center gap-2 text-xs">
          <span className="w-20 capitalize text-muted-foreground">{row.key}</span>
          <div className="h-2 flex-1 rounded bg-muted">
            <div
              className={`h-2 rounded ${colorClass}`}
              style={{ width: `${Math.round(((row.count || 0) / max) * 100)}%` }}
            />
          </div>
          <span className="w-6 text-right tabular-nums">{row.count}</span>
        </div>
      ))}
    </div>
  );
}

export default function OverviewQualityBreakdownSection({ filter }) {
  const { scoped, rangeDays } = useScopedPath(filter);
  // Same queryKeys as OverviewQualitySection's fetches — React Query dedupes across
  // simultaneously-mounted subscribers, so these aren't duplicate network calls.
  const quality = useMetric('quality', scoped('/api/v1/pulse/metrics/quality'));
  const qtrends = useMetric('quality-trends', qualityTrendsPath(rangeDays, filter.repo));
  const q = quality.data || {};
  const qt = qtrends.data || {};

  const severities = Array.isArray(q.by_severity) ? q.by_severity : [];
  const categories = Array.isArray(q.by_category) ? q.by_category : [];
  const priorities = Array.isArray(q.by_priority) ? q.by_priority : [];
  const maxSev = severities.reduce((m, x) => Math.max(m, x.count || 0), 0) || 1;
  const maxCat = categories.reduce((m, x) => Math.max(m, x.count || 0), 0) || 1;
  const maxPri = priorities.reduce((m, x) => Math.max(m, x.count || 0), 0) || 1;

  return (
    <SectionCard
      id="quality-breakdown"
      title="Findings breakdown"
      icon={ListChecks}
      blurb="How findings are distributed by severity, category and priority over time."
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div>
          <div className="mb-1 text-xs font-medium text-muted-foreground">Severity over time</div>
          {qtrends.isFetching ? (
            <StackedBarSkeleton />
          ) : (
            <StackedBar buckets={qt.buckets || []} seriesKeys={qt.severity_keys} />
          )}
        </div>
        <div data-graph="category-mix">
          <div className="mb-1 text-xs font-medium text-muted-foreground">Findings by category</div>
          {quality.isFetching ? (
            <DistributionBarSkeleton />
          ) : (
            <DistributionBar
              rows={categories.map((row) => ({ key: row.category, count: row.count }))}
              colorClass="bg-sky-500/70"
              max={maxCat}
            />
          )}
        </div>
        <div data-graph="severity-mix">
          <div className="mb-1 text-xs font-medium text-muted-foreground">Findings by severity</div>
          {quality.isFetching ? (
            <DistributionBarSkeleton />
          ) : (
            <DistributionBar
              rows={severities.map((row) => ({ key: row.severity, count: row.count }))}
              colorClass="bg-amber-500/70"
              max={maxSev}
            />
          )}
        </div>
        <div data-graph="priority-mix">
          <div className="mb-1 text-xs font-medium text-muted-foreground">Findings by priority</div>
          {quality.isFetching ? (
            <DistributionBarSkeleton />
          ) : (
            <DistributionBar
              rows={priorities.map((row) => ({ key: row.priority, count: row.count }))}
              colorClass="bg-violet-500/70"
              max={maxPri}
            />
          )}
        </div>
      </div>
    </SectionCard>
  );
}
