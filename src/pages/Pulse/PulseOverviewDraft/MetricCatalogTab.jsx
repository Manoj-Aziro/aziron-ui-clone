import { BookOpen } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { SectionCard } from './shared';

const METRIC_CATALOG_ROWS = [
  ['Review coverage %', 'pr.opened + review.completed', 'pending'],
  ['Findings per reviewed PR', 'pr_review_sessions.findings', 'live'],
  ['Review success', 'sessions (completed ÷ attempts)', 'live'],
  ['Runs today / standing red', 'sessions · test_runs', 'live'],
  ['Quality Index', 'test_run.completed', 'pending'],
  ['Cost per review', 'sessions.llm_usage.cost_usd', 'live'],
  ['Exemption ledger', 'gate.exemption_granted', 'pending'],
];

export default function MetricCatalogTab() {
  return (
    <SectionCard
      id="metric-catalog"
      title="Metric Catalog"
      icon={BookOpen}
      blurb="The glossary that keeps every tab honest — definition, source, tier."
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2">Metric</th>
              <th className="py-2">Source</th>
              <th className="py-2">Status</th>
            </tr>
          </thead>
          <tbody data-table="metric-catalog">
            {METRIC_CATALOG_ROWS.map(([name, src, status]) => (
              <tr key={name} className="border-b">
                <td className="py-2 font-medium">{name}</td>
                <td className="py-2 text-muted-foreground">{src}</td>
                <td className="py-2">
                  <Badge
                    variant="outline"
                    className={
                      status === 'live'
                        ? 'border-emerald-500/40 text-emerald-600'
                        : 'border-muted-foreground/30 text-muted-foreground'
                    }
                  >
                    {status}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}
