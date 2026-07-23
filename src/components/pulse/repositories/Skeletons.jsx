import { Skeleton } from '@/components/ui/skeleton';

export function RepositoryCardSkeleton() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-lg border bg-card">
      <div className="border-b bg-muted/25 px-4 py-3">
        <div className="flex min-w-0 items-start gap-3">
          <Skeleton className="h-9 w-9 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-44" />
            <div className="flex gap-2">
              <Skeleton className="h-4 w-20 rounded-full" />
              <Skeleton className="h-4 w-16 rounded-md" />
            </div>
          </div>
          <Skeleton className="-mr-2 ml-auto h-8 w-8 rounded-md" />
        </div>
      </div>
      <div className="h-24 px-4 py-3">
        <div className="grid grid-cols-3 gap-2">
          <Skeleton className="h-12 rounded-md" />
          <Skeleton className="h-12 rounded-md" />
          <Skeleton className="h-12 rounded-md" />
        </div>
      </div>
      <div className="border-t bg-muted/15 px-4 py-2.5">
        <Skeleton className="h-7 w-40 rounded-md" />
      </div>
    </div>
  );
}

export function AddRepoRowSkeleton() {
  return (
    <div className="flex min-w-0 items-center gap-3 px-4 py-3">
      <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1">
        <Skeleton className="h-4 w-56 max-w-full" />
        <div className="mt-2 flex items-center gap-1.5">
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-3 w-1 rounded-full" />
          <Skeleton className="h-3 w-14" />
          <Skeleton className="h-3 w-1 rounded-full" />
          <Skeleton className="h-3 w-20" />
        </div>
      </div>
      <Skeleton className="ml-auto h-8 w-16 shrink-0 rounded-md" />
    </div>
  );
}
