import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';

import PulseSubNav from '@/components/pulse/PulseSubNav';

// Shared Pulse shell: renders the horizontal sub-nav once and keeps it mounted
// while lazy child pages load (inner Suspense so the strip never flashes away).
export default function PulseLayout() {
  return (
    <div className="flex min-h-full flex-col">
      <PulseSubNav />
      <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading…</div>}>
        <Outlet />
      </Suspense>
    </div>
  );
}
