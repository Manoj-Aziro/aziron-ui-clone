import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

function PulseSkeleton({ className, ...props }) {
  return <Skeleton className={cn('pulse-skeleton bg-muted/70', className)} {...props} />;
}

export function FleetPulseSkeleton() {
  return (
    <section aria-label="Loading fleet pulse">
      <div className="grid overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="min-h-[9.5rem] border-b border-r border-border p-4 md:last:border-r-0 xl:border-b-0 xl:last:border-r-0"
          >
            <div className="flex items-center gap-2">
              <PulseSkeleton className="h-3.5 w-3.5 rounded" />
              <PulseSkeleton className="h-3 w-20" />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <PulseSkeleton className="h-8 w-16" />
              <PulseSkeleton className="h-3 w-14" />
            </div>
            <div className="mt-4 flex h-6 items-end gap-[3px]">
              {[35, 62, 48, 76, 54, 42].map((height, barIndex) => (
                <PulseSkeleton
                  key={barIndex}
                  className="w-full rounded-sm"
                  style={{ height: `${height}%` }}
                />
              ))}
            </div>
            <PulseSkeleton className="mt-3 h-3 w-28" />
          </div>
        ))}
      </div>
    </section>
  );
}

export function AttentionSkeleton() {
  return (
    <section
      aria-label="Loading needs attention"
      className="pulse-grid overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex items-center justify-between border-b border-border bg-card/60 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <PulseSkeleton className="h-4 w-4 rounded-full" />
          <PulseSkeleton className="h-4 w-32" />
          <PulseSkeleton className="h-5 w-7 rounded" />
        </div>
        <PulseSkeleton className="hidden h-6 w-16 sm:block" />
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="flex items-center gap-3 px-4 py-3">
            <PulseSkeleton className="h-12 w-1 rounded-full" />
            <PulseSkeleton className="h-8 w-8 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-2">
                <PulseSkeleton className="h-5 w-16" />
                <PulseSkeleton className="h-4 w-2/5" />
              </div>
              <PulseSkeleton className="h-3 w-3/5" />
            </div>
            <PulseSkeleton className="hidden h-8 w-24 rounded-lg sm:block" />
          </div>
        ))}
      </div>
    </section>
  );
}

export function InboxSkeleton() {
  return (
    <section
      aria-label="Loading Pulse inbox"
      className="flex min-h-[60vh] flex-col overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="shrink-0 space-y-3 border-b border-border px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <PulseSkeleton className="h-4 w-4 rounded" />
            <PulseSkeleton className="h-4 w-14" />
            <PulseSkeleton className="h-3 w-40" />
          </div>
          <div className="ml-auto hidden items-center gap-2 md:flex">
            <PulseSkeleton className="h-8 w-24 rounded-md" />
            <PulseSkeleton className="h-8 w-28 rounded-md" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PulseSkeleton className="h-8 w-40 rounded-lg" />
          <PulseSkeleton className="h-8 w-28 rounded-lg" />
          <PulseSkeleton className="h-8 w-24 rounded-lg" />
          <PulseSkeleton className="ml-auto h-8 w-32 rounded-lg" />
        </div>
      </div>
      <div className="grid gap-3 p-3 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="rounded-xl border border-border bg-card p-3">
            <div className="mb-3 flex items-center gap-2">
              <PulseSkeleton className="h-5 w-14 rounded-md" />
              <PulseSkeleton className="h-5 w-16 rounded-full" />
            </div>
            <PulseSkeleton className="h-4 w-4/5" />
            <PulseSkeleton className="mt-2 h-3 w-2/3" />
            <div className="mt-4 flex gap-2">
              <PulseSkeleton className="h-8 flex-1 rounded-md" />
              <PulseSkeleton className="h-8 flex-1 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function LiveStreamSkeleton() {
  return (
    <aside className="min-w-0" aria-label="Loading live stream">
      <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card xl:sticky xl:top-0 xl:h-[calc(100vh-6rem)]">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <PulseSkeleton className="h-4 w-4 rounded" />
            <PulseSkeleton className="h-4 w-24" />
          </div>
          <PulseSkeleton className="h-5 w-14 rounded-full" />
        </div>
        <div className="flex items-center gap-1 border-b border-border px-3 py-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <PulseSkeleton key={index} className="h-7 w-16 rounded-md" />
          ))}
        </div>
        <div className="flex-1 space-y-5 px-4 py-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="relative pl-6">
              <PulseSkeleton className="absolute left-0 top-1 h-4 w-4 rounded-full" />
              <div className="flex items-center gap-1.5">
                <PulseSkeleton className="h-5 w-16 rounded" />
                <PulseSkeleton className="h-5 w-14 rounded-full" />
              </div>
              <PulseSkeleton className="mt-2 h-4 w-4/5" />
              <PulseSkeleton className="mt-2 h-3 w-3/5" />
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}

export function PulseDashboardSkeleton() {
  return (
    <div
      className="pulse-grid flex-1 overflow-y-auto px-5 py-5"
      role="status"
      aria-label="Loading Pulse overview"
    >
      <div className="mx-auto grid w-full max-w-[1500px] grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <FleetPulseSkeleton />
          <AttentionSkeleton />
          <InboxSkeleton />
        </div>
        <LiveStreamSkeleton />
      </div>
    </div>
  );
}
