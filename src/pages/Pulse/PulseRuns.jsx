import PulseRunsHeader from '@/components/pulse/runs/PulseRunsHeader';
import PulseRunsTable from '@/components/pulse/runs/PulseRunsTable';
import { PulseStartRunDialog } from '@/pages/Pulse/PulseStartRun';
import { usePulseRunsData } from '@/pages/Pulse/hooks/usePulseRunsData';

export default function PulseRuns() {
  const {
    clearFilters,
    counts,
    filter,
    filteredRows,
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
  } = usePulseRunsData();

  return (
    <div className="flex h-[calc(100svh-4rem)] max-h-[calc(100svh-4rem)] min-h-0 flex-col overflow-hidden bg-background">
      <main className="flex min-h-0 flex-1 flex-col">
        <PulseRunsHeader
          latestRun={latestRun}
          loading={loading}
          onQueryChange={setQuery}
          onRefresh={refresh}
          onStartRun={() => setStartRunOpen(true)}
          query={query}
          refreshing={refreshing}
        />

        <PulseRunsTable
          counts={counts}
          filter={filter}
          filteredRows={filteredRows}
          loading={loading}
          onClearFilters={clearFilters}
          onFilterChange={setFilter}
          onStartRun={() => setStartRunOpen(true)}
          rows={rows}
        />
      </main>
      <PulseStartRunDialog
        open={startRunOpen}
        onOpenChange={setStartRunOpen}
        onCreated={onRunCreated}
      />
    </div>
  );
}
