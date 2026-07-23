import { Scale } from 'lucide-react';

import { SectionCard, TileGrid, Tile } from './shared';
import { fmt, useMetric, useScopedPath } from './overviewDraftData';

export default function GovernanceTab({ filter }) {
  const { scoped } = useScopedPath(filter);
  const traceability = useMetric('traceability', scoped('/api/v1/pulse/metrics/traceability'));
  const tr = traceability.data || {};

  return (
    <SectionCard
      id="governance"
      title="Governance"
      icon={Scale}
      blurb="Is the process governed and auditable? (metrics/traceability)"
    >
      <TileGrid>
        <Tile
          metric="jira_linked_pct"
          label="Issue-linked PRs"
          value={fmt(tr.jira_linked_pct, '%')}
          loading={traceability.isFetching}
          hint="pr_issue_links ÷ reviewed PRs (0/0 → —)"
        />
        <Tile
          metric="gate_blocks"
          label="Gate blocks"
          value={fmt(tr.gate_blocks)}
          loading={traceability.isFetching}
          hint="request-changes verdict (proxy)"
        />
        <Tile
          metric="exemptions"
          label="Exemptions"
          value={fmt(tr.exemptions)}
          loading={traceability.isFetching}
          hint="no exemption ledger yet"
        />
        <Tile
          metric="block_clearance_ratio"
          label="Block clearance ratio"
          value={fmt(tr.block_clearance_ratio)}
          loading={traceability.isFetching}
          hint="cleared ÷ (cleared+blocked); — until a PR is blocked"
        />
      </TileGrid>
      <div
        data-table="exemption-ledger"
        className="mt-4 rounded-lg border border-dashed bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground"
      >
        Exemption ledger (append-only, tenant-scoped) — 0 exemptions. CSV export lands with the
        gate.
      </div>
    </SectionCard>
  );
}
