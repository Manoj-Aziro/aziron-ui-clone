import { Skeleton } from '@/components/ui/skeleton';

export function FlowStatsSkeleton() {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm h-6">
      <Skeleton className="h-5 w-20 rounded-md bg-secondary" />
      <span className="text-border select-none">·</span>
      <div className="flex items-center gap-2">
        <Skeleton className="size-2 rounded-full bg-secondary" />
        <Skeleton className="h-5 w-10 rounded-md bg-secondary" />
      </div>
      <span className="text-border select-none">·</span>
      <div className="flex items-center gap-2">
        <Skeleton className="size-2 rounded-full bg-secondary" />
        <Skeleton className="h-5 w-12 rounded-md bg-secondary" />
      </div>
      <span className="text-border select-none">·</span>
      <div className="flex items-center gap-2">
        <Skeleton className="size-2 rounded-full bg-secondary" />
        <Skeleton className="h-5 w-10 rounded-md bg-secondary" />
      </div>
    </div>
  );
}
