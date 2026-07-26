import { GaugeCircle } from 'lucide-react';

import { LineChart } from '@/components/pulse/dashboard/DraftCharts';
import { Skeleton } from '@/components/ui/skeleton';
import { SectionCard, Tile, TileGrid } from '../shared';
import { fmt, useMetric, useScopedPath } from '../overviewDraftData';

function LineChartSkeleton() {
  return (
    <div
      className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4"
      style={{ minHeight: '300px' }}
    >
      <div className="space-y-1.5">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3 w-60" />
      </div>
      <div className="flex flex-1 items-stretch gap-1">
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

export default function OverviewReviewMetricsSection({ filter }) {
  const { scoped } = useScopedPath(filter);
  // Same queryKey as OverviewQualitySection's `summary` fetch — React Query dedupes both
  // sibling subscribers into one request/cache entry, so this isn't a duplicate network call.
  const summary = useMetric('summary', scoped('/api/v1/pulse/metrics/summary'));
  const trends = useMetric('trends', scoped('/api/v1/pulse/metrics/trends'));
  const range = filter.range;
  const s = summary.data || {};
  const ts = trends.data?.series ?? {};
  const tB = trends.data?.buckets ?? [];

  return (
    <SectionCard
      id="review-metrics"
      title="Review metrics"
      icon={GaugeCircle}
      blurb="Review KPIs (metrics/summary). Coverage/TTFR/fix/Jira/cost land with their telemetry."
    >
      <TileGrid>
        <Tile
          metric="prs_reviewed"
          label="PRs reviewed"
          value={fmt(s.prs_reviewed)}
          loading={summary.isFetching}
          hint={`${s.repos_reviewed ?? 0} repo(s)`}
        />
        <Tile
          metric="findings_per_pr"
          label="Findings / reviewed PR"
          value={fmt(s.findings_per_pr)}
          loading={summary.isFetching}
          hint="avg comments per review"
        />
        <Tile
          metric="review_success_pct"
          label="Review success"
          value={fmt(s.review_success_pct, '%')}
          loading={summary.isFetching}
          hint="completed ÷ attempts"
        />
        <Tile
          metric="review_coverage_pct"
          label="Review coverage"
          value={fmt(s.review_coverage_pct, '%')}
          loading={summary.isFetching}
          hint="reviewed PRs ÷ opened PRs"
        />
        <Tile
          metric="ttfr_p50_minutes"
          label="Median TTFR"
          value={fmt(s.ttfr_p50_minutes)}
          hint="— until reviews run in-window"
        />
        <Tile
          metric="fix_rate_pct"
          label="Fix rate"
          value={fmt(s.fix_rate_pct, '%')}
          hint="pending: fix sessions"
        />
        <Tile
          metric="jira_linked_pct"
          label="Jira-linked"
          value={fmt(s.jira_linked_pct, '%')}
          loading={summary.isFetching}
          hint="pr_issue_links ÷ reviewed PRs"
        />
        <Tile
          metric="cost_per_review_usd"
          label="Cost / review"
          value={s.cost_per_review_usd != null ? `$${s.cost_per_review_usd}` : null}
          hint="avg over priced reviews"
        />
        <Tile
          metric="gate_blocks"
          label="Gate blocks"
          value={fmt(s.gate_blocks)}
          loading={summary.isFetching}
          hint="request-changes verdict (proxy)"
        />
        <Tile
          metric="exemptions"
          label="Exemptions"
          value={fmt(s.exemptions)}
          loading={summary.isFetching}
          hint="gate overrides"
        />
      </TileGrid>

      {/* Trend line charts — rollup-fed, obey the range/repo filter. */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div data-graph="review_coverage_trend">
          {trends.isFetching ? (
            <LineChartSkeleton />
          ) : (
            <LineChart
              title="Review coverage trend"
              sub={`daily · reviewed ÷ opened · ${range}`}
              labels={tB}
              series={[
                {
                  name: 'Coverage',
                  color: 'var(--s1,#2a78d6)',
                  data: ts.review_coverage_pct ?? [],
                },
              ]}
              unit="%"
              dp={1}
            />
          )}
        </div>
        <div data-graph="prs_opened_vs_reviewed_trend">
          {trends.isFetching ? (
            <LineChartSkeleton />
          ) : (
            <LineChart
              title="PRs opened vs reviewed"
              sub={`daily · ${range}`}
              labels={tB}
              series={[
                { name: 'Opened', color: 'var(--s1,#2a78d6)', data: ts.prs_opened ?? [] },
                {
                  name: 'Reviewed',
                  color: 'var(--s2,#1baf7a)',
                  data: ts.prs_reviewed ?? [],
                },
              ]}
            />
          )}
        </div>
        <div data-graph="findings_total_trend">
          {trends.isFetching ? (
            <LineChartSkeleton />
          ) : (
            <LineChart
              title="Findings raised trend"
              sub={`daily · ${range}`}
              labels={tB}
              series={[
                {
                  name: 'Findings',
                  color: 'var(--s3,#eda100)',
                  data: ts.findings_total ?? [],
                },
              ]}
            />
          )}
        </div>
        <div data-graph="spend_trend">
          {trends.isFetching ? (
            <LineChartSkeleton />
          ) : (
            <LineChart
              title="Spend trend"
              sub={`daily · USD · ${range}`}
              labels={tB}
              series={[{ name: 'Spend', color: 'var(--s4,#8b5cf6)', data: ts.spend_usd ?? [] }]}
              unit="$"
              dp={2}
            />
          )}
        </div>
      </div>
    </SectionCard>
  );
}
