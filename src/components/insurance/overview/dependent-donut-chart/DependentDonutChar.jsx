import { useMemo } from 'react';
import DependentDonutLegend from './DependentDonutLegend';
import DonutChart from './DonutChat';

export default function DependentDonutChart({ data, filterMode, batch, fromDate, toDate }) {
  const subtitle = useMemo(() => {
    if (filterMode === 'batch' && batch) {
      return `${batch.label} · ${batch.dateRange}`;
    }
    return `${fromDate} – ${toDate}`;
  }, [filterMode, batch, fromDate, toDate]);

  const total = data.reduce((s, d) => s + d.value, 0);

  return (
    <div className="bg-card border border-border rounded-xl p-5">
      <div className="mb-5">
        <p className="text-sm font-semibold text-foreground">Dependents by type</p>
        <p className="text-xs text-muted-foreground mt-0.5">Enrolled only · {subtitle}</p>
      </div>

      <div className="flex items-center gap-8">
        <DonutChart data={data} />

        {data.length > 0 ? (
          <DependentDonutLegend data={data} total={total} />
        ) : (
          <p className="text-sm text-muted-foreground">
            No enrolled dependents in this {filterMode === 'batch' ? 'batch' : 'period'}.
          </p>
        )}
      </div>
    </div>
  );
}
