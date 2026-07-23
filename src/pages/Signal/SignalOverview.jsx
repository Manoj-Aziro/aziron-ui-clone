import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CircleDot,
  Filter,
  History,
  Network,
  RefreshCcw,
  RotateCcw,
  SatelliteDish,
  Siren,
  VolumeX,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { ago } from '@/lib/signal/format';
import KpiRow from '@/components/signal/KpiRow';
import NoiseFunnel from '@/components/signal/NoiseFunnel';
import SourceHealth from '@/components/signal/SourceHealth';
import { useSignalOverview } from '@/pages/Signal/hooks/useSignalOverview';

// SignalOverview — the Overview view from the prototype web/index.html: KPI row,
// live noise-reduction funnel, engine activity, and truthful source health.

const RANGE_OPTIONS = ['1h', '6h', '24h', '7d'];

const ACTIVITY_ICON = {
  incident: Siren,
  dedup: VolumeX,
  reopen: RotateCcw,
  lifecycle: CircleDot,
  topology: Network,
};

function Panel({ icon: Icon, title, live, children, className }) {
  return (
    <section className={cn('overflow-hidden rounded-xl border border-border bg-card', className)}>
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <Icon className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {live ? (
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2 py-0.5 text-[10px] font-semibold text-success">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            live
          </span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function ActivityList({ activity, onOpen }) {
  const rows = activity || [];
  if (!rows.length) {
    return (
      <div className="px-4 py-6 text-sm text-muted-foreground">
        No engine activity in this window.
      </div>
    );
  }
  return (
    <ul className="max-h-[360px] divide-y divide-border overflow-y-auto">
      {rows.map((a, index) => {
        const Icon = ACTIVITY_ICON[a.kind] || Activity;
        const clickable = Boolean(a.detail);
        return (
          <li
            key={`${a.at}-${index}`}
            className={cn(
              'flex items-center gap-3 px-4 py-3',
              clickable && 'cursor-pointer hover:bg-accent/40'
            )}
            onClick={clickable ? () => onOpen(a.detail) : undefined}
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] text-foreground">{a.message}</div>
              <div className="font-mono text-[10.5px] text-muted-foreground">
                {a.kind} · {ago(a.at)}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function ServiceCoverageList({ services }) {
  const rows = services || [];
  if (!rows.length) {
    return (
      <div className="px-4 py-6 text-sm text-muted-foreground">
        No catalog services are registered for this environment.
      </div>
    );
  }
  return (
    <ul className="max-h-[360px] divide-y divide-border overflow-y-auto">
      {rows.map((service) => {
        const state = service.state || 'never_seen';
        return (
          <li key={service.service || service.name} className="flex items-center gap-3 px-4 py-3">
            <span
              className={cn(
                'h-2 w-2 shrink-0 rounded-full',
                state === 'receiving'
                  ? 'bg-success'
                  : state === 'stale' || state === 'degraded'
                    ? 'bg-destructive'
                    : 'bg-amber-500'
              )}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate font-mono text-[12px] font-semibold text-foreground">
                {service.service || service.name}
              </div>
              <div className="text-[10.5px] text-muted-foreground">
                {service.owner || 'owner not assigned'}
                {service.last_event_at
                  ? ` · last ${ago(service.last_event_at)}`
                  : ' · no live event'}
              </div>
            </div>
            <span className="text-[10px] font-semibold text-muted-foreground">
              {state.replaceAll('_', ' ')}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading Signal overview">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-40 rounded-xl" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  );
}

export default function SignalOverview() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const range = RANGE_OPTIONS.includes(searchParams.get('range'))
    ? searchParams.get('range')
    : '24h';
  const filters = useMemo(
    () => ({
      range,
      environment: searchParams.get('environment') || '',
      service: searchParams.get('service') || '',
      severity: searchParams.get('severity') || '',
      source: searchParams.get('source') || '',
    }),
    [range, searchParams]
  );
  const { overview, sourceHealth, serviceCoverage, loading, error, sourceHealthError, reload } =
    useSignalOverview(filters);

  const initialLoading = loading && !overview;
  const openIncident = (id) => navigate(`/signal/incidents/${id}`);

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Signal incident control</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live incidents, evidence, ownership, and alert quality
            {overview?.active_profile ? (
              <>
                {' · '}
                <span className="font-mono">{overview.active_profile}</span> profile
              </>
            ) : null}
            {` · ${range} operational window · synthetic data excluded.`}
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={reload}>
          <RefreshCcw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2" aria-label="Overview time range">
        <span className="mr-1 text-xs font-medium text-muted-foreground">Window</span>
        {RANGE_OPTIONS.map((option) => (
          <Button
            key={option}
            type="button"
            size="sm"
            variant={range === option ? 'default' : 'outline'}
            aria-pressed={range === option}
            onClick={() => {
              const next = new URLSearchParams(searchParams);
              if (option === '24h') next.delete('range');
              else next.set('range', option);
              setSearchParams(next, { replace: true });
            }}
          >
            {option}
          </Button>
        ))}
        <span className="ml-auto rounded-full border border-success/30 bg-success/10 px-2 py-1 text-[10px] font-semibold text-success">
          live origin only
        </span>
      </div>

      {initialLoading ? (
        <OverviewSkeleton />
      ) : error && !overview ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-8 text-center">
          <p className="text-sm font-medium text-destructive">
            {error.message || 'Failed to load Signal overview'}
          </p>
          <Button variant="outline" size="sm" className="mt-4" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          {error ? (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4" />
              Live refresh is degraded. Showing the last successful overview snapshot.
            </div>
          ) : null}

          <KpiRow overview={overview} />

          <Panel icon={Filter} title="Noise-reduction pipeline" live>
            <div className="p-4">
              <NoiseFunnel overview={overview} />
            </div>
          </Panel>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <Panel icon={History} title="Engine activity">
              <ActivityList activity={overview?.activity} onOpen={openIncident} />
            </Panel>
            <Panel icon={SatelliteDish} title="Source health">
              {sourceHealthError ? (
                <div className="flex items-center gap-2 border-b border-amber-500/20 bg-amber-500/5 px-4 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Source-health endpoint is degraded; showing the last known or legacy snapshot.
                </div>
              ) : null}
              <SourceHealth sources={sourceHealth || overview?.sources} />
            </Panel>
            <Panel icon={Network} title="Service coverage">
              <ServiceCoverageList services={serviceCoverage} />
            </Panel>
          </div>
        </>
      )}
    </section>
  );
}
