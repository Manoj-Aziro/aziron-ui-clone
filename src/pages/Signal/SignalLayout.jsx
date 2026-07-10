import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';

// Shared Signal shell: keeps child pages mounted under a Suspense boundary while
// they lazy-load. Navigation between Signal views is handled by the global
// left sidebar, so no in-page nav strip is rendered here. Mirrors PulseLayout.
export default function SignalLayout() {
  return (
    <div className="flex min-h-full flex-col">
      <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading…</div>}>
        <Outlet />
      </Suspense>
    </div>
  );
}
