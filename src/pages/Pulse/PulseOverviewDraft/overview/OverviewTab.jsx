import { Activity, GaugeCircle, ListChecks, Microscope, ShieldCheck } from 'lucide-react';

import { Skeleton } from '@/components/ui/skeleton';

import LiveOperationsSection from './OverviewLiveOperationsSection';
import NeedsAttentionSection from './OverviewNeedsAttentionSection';
import ReviewMetricsSection from './OverviewReviewMetricsSection';
import QualitySection from './OverviewQualitySection';
import QualityBreakdownSection from './OverviewQualityBreakdownSection';
import RootCauseAnalysisSection from './OverviewRootCauseAnalysisSection';
import LiveStreamSection from './OverviewLiveStreamSection';
import OverviewViewportSection from './OverviewViewportSection';

function TileGridSkeleton({ count = 4 }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-lg border border-dashed bg-muted/20 p-3">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="value mt-1 h-8 w-16" />
          <Skeleton className="mt-0.5 h-2 w-24" />
        </div>
      ))}
    </div>
  );
}

function ChartGridSkeleton({ count = 4, height = 300 }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="rounded-lg" style={{ height }} />
      ))}
    </div>
  );
}

function ReviewMetricsSkeleton() {
  return (
    <div className="space-y-4">
      <TileGridSkeleton count={10} />
      <ChartGridSkeleton count={4} height={300} />
    </div>
  );
}

function QualityBreakdownSkeleton() {
  return <ChartGridSkeleton count={4} height={300} />;
}

// Pure composition — no fetching here. Each section owns the metric(s) only it needs
// (Live operations, Needs attention, Live stream take no filter — their endpoints are
// unscoped). Sections that share a metric (summary/quality/quality-trends) each call
// useMetric themselves too; React Query dedupes identical queryKeys across all
// simultaneously-mounted subscribers, so this doesn't cause duplicate network calls.
//
// Sections below the fold are wrapped in OverviewViewportSection so they only mount
// (and therefore only fetch) once they approach the viewport.
export default function OverviewTab({ filter }) {
  return (
    <>
      <LiveOperationsSection />
      <NeedsAttentionSection />

      <OverviewViewportSection
        id="review-metrics"
        title="Review metrics"
        icon={GaugeCircle}
        blurb="Review KPIs (metrics/summary). Coverage/TTFR/fix/Jira/cost land with their telemetry."
        skeleton={<ReviewMetricsSkeleton />}
      >
        <ReviewMetricsSection filter={filter} />
      </OverviewViewportSection>

      <OverviewViewportSection
        id="quality"
        title="Quality"
        icon={ShieldCheck}
        blurb="Are reviews catching real issues (metrics/quality)."
        skeleton={<TileGridSkeleton count={4} />}
      >
        <QualitySection filter={filter} />
      </OverviewViewportSection>

      <OverviewViewportSection
        id="quality-breakdown"
        title="Findings breakdown"
        icon={ListChecks}
        blurb="How findings are distributed by severity, category and priority over time."
        skeleton={<QualityBreakdownSkeleton />}
      >
        <QualityBreakdownSection filter={filter} />
      </OverviewViewportSection>

      <OverviewViewportSection
        id="root-cause-analysis"
        title="Root-cause analysis"
        icon={Microscope}
        blurb="Incident RCA throughput (metrics/rca) — completed RCAs, success, triaged issues, evidence depth."
        skeleton={<TileGridSkeleton count={4} />}
      >
        <RootCauseAnalysisSection filter={filter} />
      </OverviewViewportSection>

      <OverviewViewportSection
        id="live-stream"
        title="Live stream"
        icon={Activity}
        blurb="Recent session events (realtime) + estate risk-model recall. Ignores the range/repo filter."
      >
        <LiveStreamSection />
      </OverviewViewportSection>
    </>
  );
}
