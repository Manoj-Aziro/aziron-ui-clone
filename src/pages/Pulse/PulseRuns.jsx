import PulseRunsHeader from '@/components/pulse/runs/PulseRunsHeader';
import PulseRunsMetrics from '@/components/pulse/runs/PulseRunsMetrics';
import PulseRunsTable from '@/components/pulse/runs/PulseRunsTable';
import { RUNS_EMPTY_NOTE, RUNS_LENS_NOTE } from '@/components/pulse/runs/pulseRunsData';
import { PulseStartRunDialog } from '@/pages/Pulse/PulseStartRun';
import { usePulseRunsData } from '@/pages/Pulse/hooks/usePulseRunsData';

export default function PulseRuns() {
  const {
    clearFilters,
    counts,
    expanded,
    filter,
    filteredRows,
    isEmpty,
    kpis,
    latestRun,
    loading,
    onRunCreated,
    query,
    refresh,
    refreshing,
    rows,
    setFilter,
    setQuery,
    setStartRunOpen,
    startRunOpen,
    toggleExpanded,
  } = usePulseRunsData();

  return (
    <div className="flex min-h-full flex-col bg-muted/20">
      <main className="mx-auto flex w-full max-w-[1500px] flex-col gap-5 p-6">
        <PulseRunsHeader
          latestRun={latestRun}
          loading={loading}
          onRefresh={refresh}
          onStartRun={() => setStartRunOpen(true)}
          refreshing={refreshing}
        />

        {isEmpty ? (
          <div className="rounded-lg border border-dashed bg-card px-4 py-3 text-sm text-muted-foreground">
            {RUNS_EMPTY_NOTE}
          </div>
        ) : null}

        <PulseRunsMetrics kpis={kpis} />

        <PulseRunsTable
          counts={counts}
          expanded={expanded}
          filter={filter}
          filteredRows={filteredRows}
          loading={loading}
          onClearFilters={clearFilters}
          onFilterChange={setFilter}
          onQueryChange={setQuery}
          onStartRun={() => setStartRunOpen(true)}
          onToggleExpanded={toggleExpanded}
          query={query}
          rows={rows}
        />

        <div className="rounded-lg border bg-card p-3 text-xs text-muted-foreground">
          {RUNS_LENS_NOTE}
        </div>
      </main>
      <PulseStartRunDialog
        open={startRunOpen}
        onOpenChange={setStartRunOpen}
        onCreated={onRunCreated}
      />
    </div>
  );
}
