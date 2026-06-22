import { Skeleton } from '@/components/ui/skeleton';

export function FlowStatsSkeleton() {
  return (
    <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-muted/60 p-1">
      <Skeleton className="h-7 w-20 rounded-lg bg-secondary" />
      <Skeleton className="h-7 w-20 rounded-lg bg-secondary" />
      <Skeleton className="h-7 w-20 rounded-lg bg-secondary" />
      <Skeleton className="h-7 w-16 rounded-lg bg-secondary" />
    </div>
  );
}
