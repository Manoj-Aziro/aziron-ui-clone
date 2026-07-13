import { RefreshCcw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import HygieneReport from '@/components/signal/HygieneReport';
import { useSignalHygiene } from '@/pages/Signal/hooks/useSignalHygiene';

// SignalHygiene — the Alert Hygiene view: weekly-review material computed live from
// the correlation record (noisiest signatures, dead alerts, flappers, alerts that
// never mattered). Pulse-pattern page: local polling hook + tri-state render.

function HygieneSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading alert hygiene">
      <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-5 w-5 rounded-full" />
            <Skeleton className="h-3 flex-1" />
          </div>
        ))}
      </div>
      <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 w-10" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    </div>
  );
}

export default function SignalHygiene() {
  const { hygiene, loading, error, reload } = useSignalHygiene();
  const initialLoading = loading && !hygiene;

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Alert hygiene</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Weekly-review material computed live from the correlation record — noisiest signatures,
            dead alerts, flappers, and alerts nobody would have acted on.
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={reload}>
          <RefreshCcw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {initialLoading ? (
        <HygieneSkeleton />
      ) : error && !hygiene ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-8 text-center">
          <p className="text-sm font-medium text-destructive">
            {error.message || 'Failed to load alert hygiene'}
          </p>
          <Button variant="outline" size="sm" className="mt-4" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : (
        <HygieneReport hygiene={hygiene} />
      )}
    </section>
  );
}
