import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchDefaultCoverage } from './api-default-coverage';

const COVERAGE_QUERY_KEY = ['default-coverage'];

function formatCoverageAmount(amount) {
  return `\u20B9${Number(amount || 0).toLocaleString('en-IN')}`;
}

export function DefaultCoverageSection() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: COVERAGE_QUERY_KEY,
    queryFn: fetchDefaultCoverage,
  });

  return (
    <div className="flex flex-col md:flex-row md:items-center gap-4 md:gap-6 p-5 rounded-2xl bg-card border border-border">
      {/* Left: icon + title + description */}
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <div className="size-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
          <ShieldCheck size={18} className="text-primary" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">
            Default coverage for missed enrollments
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Auto-applied when an employee doesn&apos;t enroll before the window plus grace period
            closes. Individual coverage, employer-paid.
          </p>
        </div>
      </div>

      {/* Right: value display */}
      <div className="flex items-center gap-2 flex-shrink-0 md:w-[360px]">
        <div className="flex-1">
          <label className="block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">
            Sum insured
          </label>

          {isLoading && <Skeleton className="h-9 w-full rounded-xl bg-secondary" />}

          {isError && (
            <div className="flex items-center gap-2">
              <p className="text-xs text-destructive">Failed to load</p>
              <button
                type="button"
                onClick={() => refetch()}
                className="text-xs text-muted-foreground hover:text-foreground underline"
              >
                Retry
              </button>
            </div>
          )}

          {data && (
            <div className="flex items-center h-9 px-3 rounded-xl border border-border bg-muted text-sm font-medium text-foreground">
              {formatCoverageAmount(data.amount)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
