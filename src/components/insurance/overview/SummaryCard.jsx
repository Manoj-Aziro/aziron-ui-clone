import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { fmtCurrency } from '../common/utils.js';

function formatBatchMonthYear(batchMonth) {
  if (!batchMonth) return '';
  const date = new Date(batchMonth);
  if (Number.isNaN(date.getTime())) return String(batchMonth);
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

// TODO: custom range dead code maybe remove
export default function SummaryCard({
  filterMode,
  batch,
  fromDate,
  toDate,
  rangePremium,
  perfPct,
  isLoading,
}) {
  if (isLoading) {
    return (
      <Card
        hoverable={false}
        className="rounded-xl border border-border border-l-4 border-l-primary bg-card p-5 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-3 w-28 bg-secondary" />
          <Skeleton className="h-5 w-16 rounded-full bg-secondary" />
        </div>
        <Skeleton className="h-5 w-32 bg-secondary" />
        <Skeleton className="h-3 w-40 bg-secondary" />
        <div className="space-y-3">
          <div className="rounded-xl bg-muted/50 p-4 space-y-2">
            <Skeleton className="h-3 w-20 bg-secondary" />
            <Skeleton className="h-8 w-24 bg-secondary" />
          </div>
          <div className="rounded-xl bg-muted/50 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3 w-28 bg-secondary" />
              <Skeleton className="h-4 w-10 bg-secondary" />
            </div>
            <Skeleton className="h-2 w-full rounded-full bg-secondary" />
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card
      hoverable={false}
      className="rounded-xl border border-border border-l-4 border-l-primary bg-card p-5 shadow-sm"
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          {filterMode === 'batch' ? 'Batch summary' : 'Date range summary'}
        </p>

        {filterMode === 'batch' ? (
          <span
            className={cn(
              'h-auto shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase',
              batch?.status === 'active' && 'border-primary/30 bg-primary/10 text-primary',
              batch?.status === 'completed' && 'border-border bg-muted text-muted-foreground',
              batch?.status !== 'active' &&
                batch?.status !== 'completed' &&
                'border-border bg-muted text-muted-foreground'
            )}
          >
            {batch?.status === 'active'
              ? 'Active'
              : batch?.status === 'completed'
                ? 'Completed'
                : 'Upcoming'}
          </span>
        ) : (
          <span className="h-auto shrink-0 rounded-full border-primary/30 bg-primary/10 px-2 py-0.5 text-[9px] font-bold uppercase text-primary">
            Custom range
          </span>
        )}
      </div>

      <h3 className="mt-1 mb-0.5 text-base font-bold text-foreground">
        {filterMode === 'batch' ? batch?.label || 'Batch' : 'Custom date range'}
      </h3>

      <p className="mb-5 text-xs text-muted-foreground">
        {filterMode === 'batch'
          ? formatBatchMonthYear(batch?.batchMonth) || '-'
          : `${fromDate} – ${toDate}`}
      </p>

      <div className="space-y-3">
        <div className="rounded-xl bg-muted/50 p-4">
          <p className="mb-1 text-[10px] font-medium text-muted-foreground">Total premium</p>

          <p className="text-2xl font-bold text-primary">
            {fmtCurrency(filterMode === 'batch' ? batch?.totalPremium || 0 : rangePremium, { exact: true })}
          </p>
        </div>

        <div className="rounded-xl bg-muted/50 p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-[10px] font-medium text-muted-foreground">Enrollment completion</p>
            <p className="text-sm font-bold text-foreground">{perfPct}% complete</p>
          </div>

          <div className="h-2 rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-700"
              style={{ width: `${perfPct}%` }}
            />
          </div>
        </div>
      </div>
    </Card>
  );
}
