import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { AlertTriangle, FlaskConical, Server, ShieldCheck } from 'lucide-react';

import { cn } from '@/lib/utils';
import { ago } from '@/lib/signal/format';
import {
  SignalRuntimeProvider,
  signalScenariosEnabled,
  useSignalRuntime,
} from '@/pages/Signal/SignalRuntimeContext';

function RuntimeStatus() {
  const { meta, role, loading, error } = useSignalRuntime();
  const profile = meta?.profile || meta?.active_profile || 'unknown';
  const environment = meta?.environment || meta?.env || 'unknown environment';
  const instance = meta?.instance_id || meta?.instance || 'unknown instance';
  const build = meta?.build_version || meta?.build_commit || 'unknown build';
  const persistence = meta?.persistence_backend || 'unknown persistence';
  const scenariosEnabled = signalScenariosEnabled(meta);

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border bg-muted/40 px-4 py-2 text-[11px] text-muted-foreground lg:px-8',
        error && 'border-amber-500/30 bg-amber-500/5'
      )}
      aria-live="polite"
      data-testid="signal-runtime-status"
    >
      <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
        {error ? (
          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
        ) : (
          <ShieldCheck className="h-3.5 w-3.5 text-success" />
        )}
        {error
          ? 'Signal identity degraded'
          : loading && !meta
            ? 'Identifying Signal…'
            : 'Signal connected'}
      </span>
      <span className="inline-flex items-center gap-1 font-mono">
        <Server className="h-3 w-3" />
        {instance} · {environment}
      </span>
      <span>
        {meta?.last_event_at ? `last event ${ago(meta.last_event_at)}` : 'no live events yet'}
      </span>
      {/* build/persistence/profile/role are operator-debug facts, not triage
          facts — keep them out of every pageview but one hover away. */}
      <span
        className="cursor-help font-mono text-muted-foreground/60"
        title={`profile ${profile} · access ${role || 'none'} · build ${build} · persistence ${persistence}`}
      >
        runtime
      </span>
      <span
        className={cn(
          'inline-flex items-center gap-1',
          scenariosEnabled ? 'text-amber-600 dark:text-amber-400' : 'text-success'
        )}
      >
        <FlaskConical className="h-3 w-3" />
        demo lab {scenariosEnabled ? 'enabled' : 'disabled'}
      </span>
      {error ? (
        <span className="ml-auto">
          {meta ? 'Showing the last known runtime identity.' : 'Runtime identity is unavailable.'}
        </span>
      ) : null}
    </div>
  );
}

// Shared Signal shell: keeps child pages mounted under a Suspense boundary while
// they lazy-load. Navigation between Signal views is handled by the global
// left sidebar, so no in-page nav strip is rendered here. Mirrors PulseLayout.
export default function SignalLayout() {
  return (
    <SignalRuntimeProvider>
      <div className="flex min-h-full flex-col">
        <RuntimeStatus />
        <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading…</div>}>
          <Outlet />
        </Suspense>
      </div>
    </SignalRuntimeProvider>
  );
}
