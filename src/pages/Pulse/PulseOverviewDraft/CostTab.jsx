import { DollarSign } from 'lucide-react';

import { SectionCard, TileGrid, Tile } from './shared';
import { useMetric } from './overviewDraftData';

export default function CostTab() {
  const cost = useMetric('cost', '/api/v1/pulse/metrics/cost');
  const co = cost.data || {};

  return (
    <SectionCard
      id="cost"
      title="Cost"
      icon={DollarSign}
      blurb="What is this costing, and is it efficient? (metrics/cost)"
    >
      <TileGrid>
        <Tile
          metric="total_spend_usd"
          label="Total spend"
          value={co.total_spend_usd != null ? `$${co.total_spend_usd}` : null}
          hint="LLM spend this period"
          loading={cost.isFetching}
        />
        <Tile
          metric="cost_per_review_usd"
          label="Cost / review"
          value={co.cost_per_review_usd != null ? `$${co.cost_per_review_usd}` : null}
          hint="total spend ÷ priced reviews"
          loading={cost.isFetching}
        />
      </TileGrid>
      <p className="mt-3 text-xs text-muted-foreground/70">
        Reviews currently run via the Codex CLI transport (subscription auth), which carries no
        per-call cost — spend lights up when metered <code>llm.call</code> providers are used.
      </p>
    </SectionCard>
  );
}
