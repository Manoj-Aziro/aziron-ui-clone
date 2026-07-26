import { CheckCircle2, ListChecks } from 'lucide-react';

import { cn } from '@/lib/utils';
import { SectionCard } from '../shared';
import { fmtAge, SEV, useMetric } from '../overviewDraftData';

export default function OverviewNeedsAttentionSection() {
  const attention = useMetric('attention', '/api/v1/pulse/attention');
  const at = attention.data || {};
  const atRows = Array.isArray(at.rows) ? at.rows : [];
  const atCounts = at.counts || {};

  return (
    <SectionCard
      id="needs-attention"
      title="Needs attention"
      icon={ListChecks}
      blurb="Severity-sorted triage — actionable now. Live; ignores the range/repo filter."
    >
      {/* per-severity header counts */}
      <div className="mb-3 flex flex-wrap gap-2 text-[11px]">
        {['critical', 'serious', 'warning', 'info'].map((k) =>
          (atCounts[k] ?? 0) > 0 ? (
            <span
              key={k}
              data-metric={`attention_count_${k}`}
              className={cn('rounded-full border px-2 py-0.5 font-medium', SEV[k].cls)}
            >
              {SEV[k].label} {atCounts[k]}
            </span>
          ) : null
        )}
        {(atCounts.total ?? 0) === 0 && !attention.isFetching && (
          <span className="text-muted-foreground">0 open</span>
        )}
      </div>

      {atRows.length > 0 ? (
        <div className="overflow-x-auto">
          <table data-table="attention-queue" className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Severity</th>
                <th className="py-2 pr-3 font-medium">Item</th>
                <th className="py-2 pr-3 font-medium">Repo</th>
                <th className="py-2 pr-3 font-medium">Age</th>
                <th className="py-2 pr-3 font-medium">Why</th>
                <th className="py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {atRows.map((row, i) => (
                <tr key={i} data-row-type={row.type} className="border-b align-top last:border-0">
                  <td className="py-2 pr-3">
                    <span
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[11px] font-medium',
                        SEV[row.severity]?.cls || ''
                      )}
                    >
                      {SEV[row.severity]?.label || row.severity}
                    </span>
                  </td>
                  <td className="py-2 pr-3 font-medium">{row.item}</td>
                  <td className="py-2 pr-3 text-muted-foreground">{row.repo || '—'}</td>
                  <td className="py-2 pr-3 tabular-nums text-muted-foreground">
                    {fmtAge(row.age_seconds)}
                  </td>
                  <td className="py-2 pr-3 text-muted-foreground">{row.why}</td>
                  <td className="whitespace-nowrap py-2">
                    <a className="text-primary hover:underline" href={row.href}>
                      {row.action} →
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {(atCounts.total ?? 0) > atRows.length && (
            <div className="mt-2 text-[11px] text-muted-foreground">
              Showing top {atRows.length} of {atCounts.total}.{' '}
              <a className="text-primary hover:underline" href="/pulse/runs">
                See all →
              </a>
            </div>
          )}
        </div>
      ) : (
        <div
          data-empty="attention-queue"
          className="flex items-center gap-2 rounded-md border border-dashed bg-muted/20 px-4 py-6 text-sm text-muted-foreground"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          All clear — nothing needs attention right now.
        </div>
      )}
    </SectionCard>
  );
}
