import { useNavigate } from 'react-router-dom';
import { Eye, Network, Pin, Plus, RefreshCcw, Waypoints } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import TopologyGraph from '@/components/signal/TopologyGraph';
import AddEdgeForm from '@/components/signal/AddEdgeForm';
import { ago } from '@/lib/signal/format';
import { useSignalTopology } from '@/pages/Signal/hooks/useSignalTopology';
import { useSignalRuntime } from '@/pages/Signal/SignalRuntimeContext';

// SignalTopology — the Service topology view from the prototype: the dependency
// graph is seeded from config/topology.yaml (pinned edges) plus runtime edges, and
// health is computed live from open incidents. Clicking a root/impacted node
// deep-links to its incident. The add-edge form POSTs a new dependency at runtime.
// Data polls every 2500ms (Signal is a live dashboard).

function TopologySkeleton() {
  return (
    <div
      className="space-y-4 rounded-xl border border-border bg-card p-4"
      aria-label="Loading topology"
    >
      <div className="flex items-center gap-2">
        <Skeleton className="h-4 w-4 rounded" />
        <Skeleton className="h-4 w-48" />
      </div>
      <Skeleton className="h-[420px] w-full rounded-lg" />
    </div>
  );
}

function confidenceLabel(value) {
  const number = Number(value);
  return Number.isFinite(number) ? `${Math.round(Math.max(0, Math.min(1, number)) * 100)}%` : '—';
}

function EdgeProvenance({ edges }) {
  if (!edges.length) return null;

  return (
    <div className="mt-4 border-t border-border pt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-xs font-semibold text-foreground">Edge provenance</h3>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Provenance is evidence about an edge, not proof of current health.
          </p>
        </div>
        <div
          className="flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground"
          aria-label="Topology provenance legend"
        >
          <span className="inline-flex items-center gap-1">
            <Eye className="h-3 w-3 text-emerald-600" /> Observed = provider evidence
          </span>
          <span className="inline-flex items-center gap-1">
            <Pin className="h-3 w-3 text-blue-600" /> Pinned = config or operator confirmed
          </span>
          <span className="inline-flex items-center gap-1">
            <Waypoints className="h-3 w-3 text-amber-600" /> Inferred = advisory only
          </span>
        </div>
      </div>
      <ul
        className="mt-3 divide-y divide-border rounded-lg border border-border"
        aria-label="Topology edge provenance"
      >
        {edges.map((edge, index) => {
          const inferred = !edge.observed && !edge.pinned;
          return (
            <li
              key={`${edge.service}->${edge.depends_on}-${index}`}
              className="grid gap-2 px-3 py-2.5 text-xs sm:grid-cols-[minmax(180px,1fr)_auto_auto_auto_auto] sm:items-center"
            >
              <div className="min-w-0">
                <div className="truncate font-mono font-semibold text-foreground">
                  {edge.service} → {edge.depends_on}
                </div>
                <div className="mt-0.5 text-[10px] text-muted-foreground">
                  {edge.environment || 'environment unknown'} · source {edge.source || 'unknown'}
                  {edge.last_seen ? ` · last seen ${ago(edge.last_seen)}` : ''}
                </div>
              </div>
              <span
                className={
                  edge.observed
                    ? 'font-semibold text-emerald-700 dark:text-emerald-300'
                    : 'text-muted-foreground'
                }
              >
                observed {edge.observed ? 'yes' : 'no'}
              </span>
              <span
                className={
                  edge.pinned
                    ? 'font-semibold text-blue-700 dark:text-blue-300'
                    : 'text-muted-foreground'
                }
              >
                pinned {edge.pinned ? 'yes' : 'no'}
              </span>
              <span
                className={
                  inferred
                    ? 'font-semibold text-amber-700 dark:text-amber-300'
                    : 'font-mono text-muted-foreground'
                }
              >
                {inferred ? 'inferred · ' : ''}confidence {confidenceLabel(edge.confidence)}
              </span>
              {/* Freshness decays toward zero over the edge TTL half-life.
                  Rendered only when the engine serializes it — an absent field
                  renders nothing, never an invented number. */}
              {Number.isFinite(Number(edge.freshness)) ? (
                <span
                  className={
                    Number(edge.freshness) < 0.5
                      ? 'font-mono font-semibold text-amber-700 dark:text-amber-300'
                      : 'font-mono text-muted-foreground'
                  }
                >
                  freshness {Math.round(Number(edge.freshness) * 100)}%
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function SignalTopology() {
  const navigate = useNavigate();
  const { role } = useSignalRuntime();
  const { topology, loading, error, addingEdge, addEdge, reload } = useSignalTopology();

  const nodes = topology?.nodes || [];
  const edges = topology?.edges || [];
  const stats = topology?.stats || {};
  const initialLoading = loading && !topology;

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Service topology</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Observed and pinned dependencies with live incident health. Edge provenance must be
            visible before it can influence suppression.
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={reload}>
          <RefreshCcw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {initialLoading ? (
        <TopologySkeleton />
      ) : error && !topology ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-8 text-center">
          <p className="text-sm font-medium text-destructive">
            {error.message || 'Failed to load Signal topology'}
          </p>
          <Button variant="outline" size="sm" className="mt-4" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          {/* graph panel */}
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
              <Network className="h-4 w-4 text-primary" />
              <span className="text-sm font-semibold text-foreground">
                {topology?.environment || 'topology'}
              </span>
              <span className="text-[11px] text-muted-foreground">
                · live from config/topology.yaml + runtime edges
              </span>
              <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                live health
              </span>
            </div>
            <div className="p-4">
              {nodes.length ? (
                <TopologyGraph
                  nodes={nodes}
                  edges={edges}
                  onNodeClick={(incidentId) => navigate(`/signal/incidents/${incidentId}`)}
                />
              ) : (
                <Empty>
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Network />
                    </EmptyMedia>
                    <EmptyTitle>No services in the graph yet</EmptyTitle>
                    <EmptyDescription>
                      Seed config/topology.yaml or add a dependency edge below — discovery workers
                      also write into this graph.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
              {nodes.length ? (
                <>
                  <div className="mt-3 border-t border-border pt-3 text-[11px] text-muted-foreground">
                    <span className="font-mono">{stats.services ?? nodes.length}</span> services ·{' '}
                    <span className="font-mono">{stats.edges ?? edges.length}</span> edges ·{' '}
                    <span className="font-mono font-bold text-foreground">
                      {stats.topology_suppressions ?? 0}
                    </span>{' '}
                    suppressions on open incidents
                  </div>
                  <EdgeProvenance edges={edges} />
                </>
              ) : null}
            </div>
          </div>

          {/* pinned-edge editing is an admin operation */}
          {role === 'admin' ? (
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
                <Plus className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold text-foreground">Add dependency edge</span>
                <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                  POST /api/v1/signal/topology/edges
                </span>
              </div>
              <div className="p-4">
                <AddEdgeForm onSubmit={addEdge} submitting={addingEdge} />
              </div>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
