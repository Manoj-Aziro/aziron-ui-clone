import { useMemo, useState } from 'react';
import { Scale, GitMerge, SlidersHorizontal, Plus, RefreshCcw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import DimensionCards from '@/components/signal/DimensionCards';
import ChainList from '@/components/signal/ChainList';
import ChainDesigner from '@/components/signal/ChainDesigner';
import ThresholdTuner from '@/components/signal/ThresholdTuner';
import RuleProposalQueue from '@/components/signal/RuleProposalQueue';
import { useSignalCorrelation } from '@/pages/Signal/hooks/useSignalCorrelation';

// SignalCorrelation — the Correlation Engine view from the prototype: five
// weighted dimensions + causal chains, all live config. An edit here applies to
// the very next event the engine processes. Renders the DimensionCards (live
// weights), a ThresholdTuner (weights sum-to-1.0 validated), and the ChainList
// with enable toggles, delete (custom only), and a ChainDesigner drawer for
// create/edit. Data polls every 2500ms.

function CorrelationSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading correlation engine">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-2">
              <Skeleton className="h-7 w-7 rounded-lg" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-1.5 w-full rounded-full" />
            <Skeleton className="h-3 w-full" />
          </div>
        ))}
      </div>
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="space-y-3 rounded-xl border border-border bg-card p-4">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-6 w-64" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SignalCorrelation() {
  const {
    config,
    chains,
    incidents,
    loading,
    error,
    saving,
    putConfig,
    upsertChain,
    toggleChain,
    deleteChain,
    reload,
  } = useSignalCorrelation();

  const [tuneOpen, setTuneOpen] = useState(false);
  const [designerOpen, setDesignerOpen] = useState(false);
  const [editChain, setEditChain] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const chainRules = chains?.chains || [];
  const classes = chains?.classes || [];
  const attachThreshold = Number(config?.attach_threshold);
  const initialLoading = loading && !config;

  // Count how many incidents each chain currently drives (chain_name on incident).
  const useCounts = useMemo(() => {
    const counts = {};
    (incidents || []).forEach((incident) => {
      if (incident.chain_name) {
        counts[incident.chain_name] = (counts[incident.chain_name] || 0) + 1;
      }
    });
    return counts;
  }, [incidents]);

  const enabledCount = chainRules.filter((c) => c.enabled).length;

  const openNewChain = () => {
    setEditChain(null);
    setDesignerOpen(true);
  };

  const openEditChain = (name) => {
    setEditChain(chainRules.find((c) => c.name === name) || null);
    setDesignerOpen(true);
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmDelete) return;
    await deleteChain(confirmDelete);
    setConfirmDelete(null);
  };

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Correlation engine</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Five weighted dimensions + causal chains — everything on this page is live config: an
            edit applies to the very next event the engine processes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={reload}>
            <RefreshCcw className="h-4 w-4" />
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => setTuneOpen((v) => !v)}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Tune thresholds
          </Button>
          <Button size="sm" className="gap-1.5" onClick={openNewChain}>
            <Plus className="h-4 w-4" />
            New causal chain
          </Button>
        </div>
      </div>

      {initialLoading ? (
        <CorrelationSkeleton />
      ) : error && !config ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-8 text-center">
          <p className="text-sm font-medium text-destructive">
            {error.message || 'Failed to load correlation engine'}
          </p>
          <Button variant="outline" size="sm" className="mt-4" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          <ThresholdTuner open={tuneOpen} config={config} onApply={putConfig} saving={saving} />

          <RuleProposalQueue />

          {/* the five dimensions */}
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
              <Scale className="h-4 w-4" />
              The five dimensions
              <span className="text-[11px] font-medium text-muted-foreground">
                · weighted sum → attach ≥{' '}
                <b className="font-mono">
                  {Number.isFinite(attachThreshold) ? attachThreshold.toFixed(2) : '—'}
                </b>{' '}
                · an exact signature match attaches regardless of score
              </span>
            </div>
            <DimensionCards config={config} />
          </div>

          {/* causal chains */}
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
              <GitMerge className="h-4 w-4" />
              Causal chains
              <span className="text-[11px] font-medium text-muted-foreground">
                · {chainRules.length} rules ({enabledCount} enabled) · partial match ≥2 distinct
                steps within the chain window
              </span>
            </div>
            <ChainList
              chains={chainRules}
              useCounts={useCounts}
              onEdit={openEditChain}
              onToggle={toggleChain}
              onDelete={(name) => setConfirmDelete(name)}
            />
          </div>
        </>
      )}

      <ChainDesigner
        open={designerOpen}
        onOpenChange={setDesignerOpen}
        chain={editChain}
        classes={classes}
        onSave={upsertChain}
        saving={saving}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title={`Delete custom chain "${confirmDelete || ''}"?`}
        description="This removes the chain rule. Incidents already correlated by it are unaffected."
        confirmText="Delete"
        variant="destructive"
        onConfirm={handleDeleteConfirmed}
      />
    </section>
  );
}
