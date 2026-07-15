import { useViewportGate } from '@/components/pulse/dashboard/useViewportGate';
import { Skeleton } from '@/components/ui/skeleton';

import { SectionCard } from '../shared';

function DefaultSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-8 w-3/4" />
    </div>
  );
}

// Renders a lightweight SectionCard shell until the wrapped section scrolls
// into (or near) the viewport. Once active, the real section mounts and fetches
// its own data. Sections that share queryKeys will still dedupe via React Query
// once they become simultaneously active.
export default function OverviewViewportSection({
  id,
  title,
  icon,
  blurb,
  children,
  skeleton = <DefaultSkeleton />,
}) {
  const { ref, isActive } = useViewportGate();

  return (
    <div ref={ref}>
      {isActive ? (
        children
      ) : (
        <SectionCard id={id} title={title} icon={icon} blurb={blurb}>
          {skeleton}
        </SectionCard>
      )}
    </div>
  );
}
