import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

// Only the value slot (the middle portion showing the actual API response) shimmers while a
// metric's first fetch is in flight — the label/hint around it never do, since they're static
// chrome, not data waiting on a response. Once real data (or a permanent "—") has rendered once,
// a later background refetch just dims the tile (existing `loading` treatment) instead of
// re-shimmering over visible data.
export function Tile({ metric, label, value, hint, loading }) {
  const pending = value === null || value === undefined;
  const showValueSkeleton = loading && pending;
  return (
    <div
      data-metric={metric}
      className={cn(
        'rounded-lg border p-3',
        pending ? 'border-dashed bg-muted/20' : 'bg-card',
        loading && !showValueSkeleton && 'opacity-60'
      )}
    >
      <div className="text-xs text-muted-foreground">{label}</div>
      {showValueSkeleton ? (
        <Skeleton className="value mt-1 h-8 w-full" />
      ) : (
        <div
          className={cn(
            'value mt-1 text-2xl font-semibold tabular-nums',
            pending && 'text-muted-foreground/50'
          )}
        >
          {pending ? '—' : value}
        </div>
      )}
      <div className="mt-0.5 text-[11px] text-muted-foreground/70">
        {pending ? hint || 'awaiting telemetry' : hint}
      </div>
    </div>
  );
}

export function SectionCard({ id, title, icon: Icon, blurb, children, hoverable = false }) {
  return (
    <Card data-section={id} hoverable={hoverable}>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <CardTitle className="text-base">{title}</CardTitle>
        </div>
        {blurb && <CardDescription>{blurb}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export const TileGrid = ({ children }) => (
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{children}</div>
);
