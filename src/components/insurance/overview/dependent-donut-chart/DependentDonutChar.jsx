import { useMemo } from 'react';
import PropTypes from 'prop-types';
import { Skeleton } from '@/components/ui/skeleton';
import DependentDonutLegend from './DependentDonutLegend';
import DonutChart from './DonutChat';

const LEGEND_SKELETON_KEYS = [
  'dependent-legend-skeleton-1',
  'dependent-legend-skeleton-2',
  'dependent-legend-skeleton-3',
  'dependent-legend-skeleton-4',
];

function formatMonthYear(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

export default function DependentDonutChart({
  data,
  filterMode,
  batch,
  fromDate,
  toDate,
  isLoading,
}) {
  const subtitle = useMemo(() => {
    if (filterMode === 'batch' && batch) {
      return `${batch.label} · ${formatMonthYear(batch.batchMonth)}`;
    }
    return `${fromDate} – ${toDate}`;
  }, [filterMode, batch, fromDate, toDate]);

  const total = data.reduce((s, d) => s + d.value, 0);

  if (isLoading) {
    return (
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="mb-5 space-y-2">
          <Skeleton className="h-4 w-32 bg-secondary" />
          <Skeleton className="h-3 w-48 bg-secondary" />
        </div>
        <div className="flex items-center gap-8">
          <Skeleton className="size-[160px] rounded-full bg-secondary flex-shrink-0" />
          <div className="space-y-3">
            {LEGEND_SKELETON_KEYS.map((skeletonKey) => (
              <div key={skeletonKey} className="flex items-center gap-2">
                <Skeleton className="size-2 rounded-sm bg-secondary" />
                <Skeleton className="h-3 w-24 bg-secondary" />
                <Skeleton className="h-3 w-8 bg-secondary" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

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

DependentDonutChart.propTypes = {
  batch: PropTypes.shape({
    batchMonth: PropTypes.string,
    label: PropTypes.string,
  }),
  data: PropTypes.arrayOf(
    PropTypes.shape({
      color: PropTypes.string,
      label: PropTypes.string,
      name: PropTypes.string,
      value: PropTypes.number.isRequired,
    })
  ).isRequired,
  filterMode: PropTypes.string,
  fromDate: PropTypes.string,
  isLoading: PropTypes.bool,
  toDate: PropTypes.string,
};
