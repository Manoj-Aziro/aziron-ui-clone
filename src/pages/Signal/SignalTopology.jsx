import { useNavigate } from 'react-router-dom';
import { Network, Plus, RefreshCcw } from 'lucide-react';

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
import { useSignalTopology } from '@/pages/Signal/hooks/useSignalTopology';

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

export default function SignalTopology() {
  const navigate = useNavigate();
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
            Configured in <span className="font-mono">config/topology.yaml</span> (pinned edges) —
            health is computed live from open incidents. Add edges at runtime below.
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
                <div className="mt-3 border-t border-border pt-3 text-[11px] text-muted-foreground">
                  <span className="font-mono">{stats.services ?? nodes.length}</span> services ·{' '}
                  <span className="font-mono">{stats.edges ?? edges.length}</span> edges ·{' '}
                  <span className="font-mono font-bold text-foreground">
                    {stats.topology_suppressions ?? 0}
                  </span>{' '}
                  suppressions on open incidents
                </div>
              ) : null}
            </div>
          </div>

          {/* add-edge panel */}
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
        </>
      )}
    </section>
  );
}
