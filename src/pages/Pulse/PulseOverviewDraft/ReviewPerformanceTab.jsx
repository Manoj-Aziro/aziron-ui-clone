import { Gauge } from 'lucide-react';

import { LineChart } from '@/components/pulse/dashboard/DraftCharts';
import { SectionCard, TileGrid, Tile } from './shared';
import { fmt, useMetric, useScopedPath } from './overviewDraftData';

export default function ReviewPerformanceTab({ filter }) {
  const { scoped } = useScopedPath(filter);

  const speed = useMetric('speed', scoped('/api/v1/pulse/metrics/speed'));
  const trends = useMetric('trends', scoped('/api/v1/pulse/metrics/trends'));

  const sp = speed.data || {};
  const ts = trends.data?.series ?? {};
  const tB = trends.data?.buckets ?? [];

  return (
    <SectionCard
      id="review-performance"
      title="Review Performance"
      icon={Gauge}
      blurb="Are PRs getting reviewed, and fast enough? (metrics/speed)"
    >
      <TileGrid>
        <Tile
          metric="prs_reviewed"
          label="PRs reviewed"
          value={fmt(sp.prs_reviewed)}
          loading={speed.isFetching}
          hint="reviews in window"
        />
        <Tile
          metric="ttfr_p90_minutes"
          label="TTFR p90"
          value={fmt(sp.ttfr_p90_minutes)}
          hint="— until reviews run in-window"
        />
        <Tile
          metric="re_review_cycles"
          label="Re-review cycles / PR"
          value={fmt(sp.re_review_cycles)}
          loading={speed.isFetching}
          hint="avg completed reviews per PR"
        />
      </TileGrid>
      <div data-graph="ttfr_p50_trend" className="mt-4">
        <LineChart
          title="Time to first review (p50) trend"
          sub={`daily · minutes · ${filter.range}`}
          labels={tB}
          series={[
            {
              name: 'TTFR p50',
              color: 'var(--s3,#eda100)',
              data: ts.ttfr_p50_minutes ?? [],
            },
          ]}
          unit="m"
        />
      </div>
    </SectionCard>
  );
}
