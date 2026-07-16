import { Skeleton } from '@/components/ui/skeleton';

export function StatCluster({ counts }) {
  const items = [
    ['Linked', counts.linked],
    ['Indexed', counts.indexed],
    ['Available', counts.available],
    ['Signals', counts.pending],
  ];
  return (
    <div className="grid w-full grid-cols-2 divide-x divide-y overflow-hidden rounded-lg border bg-card sm:w-auto sm:grid-cols-4 sm:divide-y-0">
      {items.map(([label, value]) => (
        <div key={label} className="px-3 py-2 text-center sm:py-1.5">
          <div className="text-sm font-semibold tabular-nums leading-none">{value}</div>
          <div className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
            {label}
          </div>
        </div>
      ))}
    </div>
  );
}

export function StatClusterSkeleton() {
  return (
    <div className="grid w-full grid-cols-2 divide-x divide-y overflow-hidden rounded-lg border bg-card sm:w-auto sm:grid-cols-4 sm:divide-y-0">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="px-3 py-2 text-center sm:py-1.5">
          <Skeleton className="mx-auto h-4 w-8" />
          <Skeleton className="mx-auto mt-2 h-3 w-14" />
        </div>
      ))}
    </div>
  );
}
