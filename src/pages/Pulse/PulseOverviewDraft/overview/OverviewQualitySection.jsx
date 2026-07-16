import { ShieldCheck } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { SectionCard, Tile } from '../shared';
import { fmt, qualityTrendsPath, useMetric, useScopedPath } from '../overviewDraftData';

export default function OverviewQualitySection({ filter }) {
  const { scoped, rangeDays } = useScopedPath(filter);
  // Same queryKeys as sibling sections' fetches — React Query dedupes across all
  // simultaneously-mounted subscribers, so these aren't duplicate network calls:
  // `summary` also fetched by OverviewReviewMetricsSection, `quality`/`qtrends` also by
  // OverviewQualityBreakdownSection.
  const summary = useMetric('summary', scoped('/api/v1/pulse/metrics/summary'));
  const quality = useMetric('quality', scoped('/api/v1/pulse/metrics/quality'));
  const qtrends = useMetric('quality-trends', qualityTrendsPath(rangeDays, filter.repo));
  const s = summary.data || {};
  const q = quality.data || {};
  const qt = qtrends.data || {};
  const verdicts = s.verdicts || q.verdicts || {};

  return (
    <SectionCard
      id="quality"
      title="Quality"
      icon={ShieldCheck}
      blurb="Are reviews catching real issues (metrics/quality)."
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile
            metric="findings_per_pr_q"
            label="Findings / PR"
            value={fmt(q.findings_per_pr)}
            loading={quality.isFetching}
            hint={`${q.total_findings ?? 0} findings across ${q.reviews_with_findings ?? 0}/${q.reviews ?? 0} PRs`}
          />
          <Tile
            metric="false_positive_pct"
            label="False-positive rate"
            value={fmt(q.false_positive_pct, '%')}
            hint="pending: dismissal reasons"
          />
          <Tile
            metric="acceptance_pct"
            label="Acceptance rate"
            value={fmt(q.acceptance_pct, '%')}
            hint="pending: dismissal reasons"
          />
          <Tile
            metric="recurring_findings"
            label="Recurring findings"
            value={qt.recurring ?? null}
            hint="categories seen across ≥2 PRs"
          />
        </div>
        <div>
          <div className="mb-1 text-xs text-muted-foreground">Verdicts</div>
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge variant="outline" className="border-emerald-500/40 text-emerald-600">
              approve {verdicts.approve ?? 0}
            </Badge>
            <Badge variant="outline" className="border-sky-500/40 text-sky-600">
              comment {verdicts.comment ?? 0}
            </Badge>
            <Badge variant="outline" className="border-amber-500/40 text-amber-600">
              request changes {verdicts.request_changes ?? 0}
            </Badge>
          </div>
        </div>
      </div>
    </SectionCard>
  );
}
