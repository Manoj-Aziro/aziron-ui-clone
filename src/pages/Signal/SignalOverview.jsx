import { useNavigate } from 'react-router-dom';
import {
  Activity,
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
import ScenarioGrid from '@/components/signal/ScenarioGrid';
import SourceHealth from '@/components/signal/SourceHealth';
import { useSignalOverview } from '@/pages/Signal/hooks/useSignalOverview';

// SignalOverview — the Overview view from the prototype web/index.html: KPI row,
// scenario fixtures, the live noise-reduction funnel, engine activity, and source
// health. Data comes from useSignalOverview (overview + scenarios, polled 2500ms).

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
        No engine activity yet — run a scenario.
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
  const { overview, scenarios, loading, error, busyName, reload, runScenario } =
    useSignalOverview();

  const initialLoading = loading && !overview;
  const openIncident = (id) => navigate(`/signal/incidents/${id}`);

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Signal — AIOps</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live correlation service
            {overview?.active_profile ? (
              <>
                {' · '}
                <span className="font-mono">{overview.active_profile}</span> profile
              </>
            ) : null}
            {' · every number below is computed by the engine.'}
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={reload}>
          <RefreshCcw className="h-4 w-4" />
          Refresh
        </Button>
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
          <KpiRow overview={overview} />

          <ScenarioGrid scenarios={scenarios} onRun={runScenario} busyName={busyName} />

          <Panel icon={Filter} title="Noise-reduction pipeline" live>
            <div className="p-4">
              <NoiseFunnel overview={overview} />
            </div>
          </Panel>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel icon={History} title="Engine activity">
              <ActivityList activity={overview?.activity} onOpen={openIncident} />
            </Panel>
            <Panel icon={SatelliteDish} title="Source health">
              <SourceHealth sources={overview?.sources} />
            </Panel>
          </div>
        </>
      )}
    </section>
  );
}
