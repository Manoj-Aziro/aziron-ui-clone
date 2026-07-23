import { ServerCog } from 'lucide-react';

import { SectionCard, TileGrid, Tile } from './shared';
import { fmt, useMetric, useScopedPath } from './overviewDraftData';

export default function OperationsTab({ filter }) {
  const { scoped } = useScopedPath(filter);
  const operations = useMetric('operations', scoped('/api/v1/pulse/metrics/operations'));
  const op = operations.data || {};

  return (
    <SectionCard
      id="operations"
      title="Operations"
      icon={ServerCog}
      blurb="Is the review pipeline itself healthy? (metrics/operations, hourly)"
    >
      <TileGrid>
        <Tile
          metric="job_success_rate_pct"
          label="Job success rate"
          value={fmt(op.job_success_rate_pct, '%')}
          loading={operations.isFetching}
          hint="completed ÷ attempts"
        />
        <Tile
          metric="queue_wait_p50_minutes"
          label="Queue wait p50"
          value={op.queue_wait_p50_minutes != null ? `${op.queue_wait_p50_minutes}m` : null}
          hint="created → first work-event"
          loading={operations.isFetching}
        />
        <Tile
          metric="llm_latency_p95_ms"
          label="Model latency p95"
          value={
            op.llm_latency_p95_ms != null ? `${(op.llm_latency_p95_ms / 1000).toFixed(1)}s` : null
          }
          hint="llm.started → llm.completed"
          loading={operations.isFetching}
        />
        <Tile
          metric="webhook_delivery_pct"
          label="Webhook delivery"
          value={fmt(op.webhook_delivery_pct, '%')}
          hint="pending: webhook telemetry"
        />
      </TileGrid>
    </SectionCard>
  );
}
