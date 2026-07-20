import { Microscope } from 'lucide-react';

import { SectionCard, Tile, TileGrid } from '../shared';
import { fmt, useMetric, useScopedPath } from '../overviewDraftData';

export default function OverviewRootCauseAnalysisSection({ filter }) {
  const { scoped } = useScopedPath(filter);
  const rca = useMetric('rca', scoped('/api/v1/pulse/metrics/rca'));
  const rc = rca.data || {};

  return (
    <SectionCard
      id="root-cause-analysis"
      title="Root-cause analysis"
      icon={Microscope}
      blurb="Incident RCA throughput (metrics/rca) — completed RCAs, success, triaged issues, evidence depth."
    >
      <TileGrid>
        <Tile
          metric="rcas_completed"
          label="RCAs completed"
          value={fmt(rc.rcas_completed)}
          loading={rca.isFetching}
          hint={`${rc.approval?.pending ?? 0} pending approval`}
        />
        <Tile
          metric="rca_success_rate"
          label="RCA success rate"
          value={fmt(rc.rca_success_rate, '%')}
          loading={rca.isFetching}
          hint="completed ÷ attempts"
        />
        <Tile
          metric="issues_triaged"
          label="Issues triaged"
          value={fmt(rc.issues_triaged)}
          loading={rca.isFetching}
          hint="inbox issues synced"
        />
        <Tile
          metric="evidence_per_rca"
          label="Evidence / RCA"
          value={fmt(rc.evidence_per_rca)}
          loading={rca.isFetching}
          hint="avg evidence items per RCA"
        />
      </TileGrid>
    </SectionCard>
  );
}
