import { Wrench } from 'lucide-react';

import { SectionCard, TileGrid, Tile } from './shared';
import { fmt, useMetric, useScopedPath } from './overviewDraftData';

export default function FixesTab({ filter }) {
  const { scoped } = useScopedPath(filter);
  const remediation = useMetric('remediation', scoped('/api/v1/pulse/metrics/remediation'));
  const rem = remediation.data || {};

  return (
    <SectionCard
      id="fixes"
      title="Fixes"
      icon={Wrench}
      blurb="Are findings actually getting fixed? (metrics/remediation)"
    >
      <TileGrid>
        <Tile
          metric="fix_rate_pct"
          label="Finding fix rate"
          value={fmt(rem.fix_rate_pct, '%')}
          loading={remediation.isFetching}
          hint="attempt-based (landed/attempts)"
        />
        <Tile
          metric="time_to_fix_p50_hours"
          label="Median time to fix"
          value={fmt(rem.time_to_fix_p50_hours)}
          hint="pending: fix sessions"
        />
        <Tile
          metric="ai_fix_success_pct"
          label="AI fix success rate"
          value={fmt(rem.ai_fix_success_pct, '%')}
          hint="pending: fix_session tests"
        />
      </TileGrid>
    </SectionCard>
  );
}
