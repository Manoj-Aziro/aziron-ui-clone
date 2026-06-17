import { usePremiumMatrix } from './usePremiumMatrix';
import { AlertCircle, FileSpreadsheet } from 'lucide-react';
import { SectionCard } from '../SectionCard';
import CoverageColumnsBar from './CoverageColumnsBar';
import PremiumMatrixActions from './PremiumMatrixActions';
import PremiumMatrixTable from './PremiumMatrixTable';
import PremiumMatrixDialogs from './PremiumMatrixDialogs';
import { defaultNewAgeBand } from './utils';

export default function PremiumMatrixSection() {
  const pm = usePremiumMatrix();

  if (pm.isLoading) {
    return (
      <SectionCard
        id="section-premium"
        icon={FileSpreadsheet}
        title="Premium matrix"
        subtitle="Loading premium matrix..."
      >
        <p className="text-sm text-muted-foreground">
          Please wait while we load the premium matrix.
        </p>
      </SectionCard>
    );
  }

  if (pm.isError) {
    return (
      <SectionCard
        id="section-premium"
        icon={FileSpreadsheet}
        title="Premium matrix"
        subtitle="Failed to load premium matrix"
      >
        <div className="flex flex-col items-center justify-center py-10 gap-2">
          <p className="text-sm text-destructive">
            {pm.error?.message || 'Failed to load premium matrix.'}
          </p>
          <button
            type="button"
            onClick={() => pm.refetch()}
            className="h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
          >
            Retry
          </button>
        </div>
      </SectionCard>
    );
  }

  const handleBandChange = (patch) => {
    pm.setBandDraft((d) => {
      if (!d) return d;
      const next = { ...d, ...patch };
      if (patch.premiums && d.premiums) {
        next.premiums = { ...d.premiums, ...patch.premiums };
      }
      return next;
    });
  };

  const handleAgeBandStartEdit = (band) => {
    pm.setEditingAgeBandId(band.id);
    pm.setBandDraft({ ageFrom: band.ageFrom, ageTo: band.ageTo });
  };

  const handleAgeBandCancel = () => {
    pm.setEditingAgeBandId(null);
    pm.setBandDraft(null);
  };

  const handleGlobalPremiumChange = (bandId, colId, value) => {
    pm.setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        ageBands: prev.ageBands.map((b) =>
          b.id === bandId ? { ...b, premiums: { ...b.premiums, [colId]: value } } : b
        ),
      };
    });
  };

  const handleConfirmAddBand = () => {
    pm.addAgeBand();
  };

  const handleCancelAddBand = () => {
    pm.setAddBandMode(false);
    pm.setNewBand(defaultNewAgeBand(pm.ageBands, pm.coverageColumns));
    pm.setMatrixError('');
  };

  const handleNewBandChange = (patch) => {
    pm.setNewBand((d) => ({ ...d, ...patch }));
  };

  return (
    <>
      <SectionCard
        id="section-premium"
        icon={FileSpreadsheet}
        title="Premium matrix"
        subtitle="Step 1: Configure sum insured amounts. Step 2: Enter annual premiums (₹) for each age band. Ranges include both endpoints (e.g. 26–35 includes 26 and 35). Employee enrollment uses the saved matrix."
        action={
          <PremiumMatrixActions
            editing={pm.editing}
            onEdit={pm.startEdit}
            onSave={pm.handleSave}
            onCancel={pm.requestCancel}
            saveDisabled={!pm.dirty || pm.addBandMode || pm.addCoverageMode || pm.saving}
            saving={pm.saving}
            addBandMode={pm.addBandMode}
            addCoverageMode={pm.addCoverageMode}
            onImport={pm.openImport}
          />
        }
      >
        {pm.matrixError && (
          <p className="mb-3 text-xs text-destructive flex items-center gap-1.5" role="alert">
            <AlertCircle size={14} aria-hidden /> {pm.matrixError}
          </p>
        )}

        <CoverageColumnsBar
          columns={pm.coverageColumns}
          matrix={pm.matrix}
          editing={pm.editing}
          manageOpen={pm.manageCoveragesOpen}
          onManageOpenChange={pm.setManageCoveragesOpen}
          onChangeLakh={pm.changeColumnLakh}
          onAdd={pm.addCoverageColumn}
          onAddInline={pm.startAddCoverageMode}
          onAddBand={pm.startAddBandMode}
          onRemove={(col) => pm.setConfirmDeleteColumn({ id: col.id, label: `${col.lakh}L` })}
          canRemove={pm.coverageColumns.length > 1}
          isAddingColumn={pm.addCoverageColumnMutation.isPending}
          isDeletingColumn={pm.deleteSumInsuredMutation.isPending}
          addBandMode={pm.addBandMode}
          addCoverageMode={pm.addCoverageMode}
        />

        <p className="text-[11px] font-medium text-muted-foreground mb-2">
          <span className="text-foreground">Step 2 ·</span> Premium grid
        </p>

        <PremiumMatrixTable
          coverageColumns={pm.coverageColumns}
          ageBands={pm.ageBands}
          globalEditing={pm.editing}
          editingAgeBandId={pm.editingAgeBandId}
          bandDraft={pm.bandDraft}
          addBandMode={pm.addBandMode}
          newBand={pm.newBand}
          isAddingBand={pm.addAgeBandMutation.isPending}
          isDeletingBand={pm.deleteAgeBandMutation.isPending}
          onGlobalPremiumChange={handleGlobalPremiumChange}
          onBandChange={handleBandChange}
          onAgeBandStartEdit={handleAgeBandStartEdit}
          onAgeBandSave={pm.saveAgeBandEdit}
          onAgeBandCancel={handleAgeBandCancel}
          onConfirmDeleteBand={pm.setConfirmDeleteBand}
          onAddBand={handleConfirmAddBand}
          onCancelAddBand={handleCancelAddBand}
          onNewBandChange={handleNewBandChange}
          addCoverageMode={pm.addCoverageMode}
          newCoverage={pm.newCoverage}
          isAddingCoverage={pm.addCoverageColumnMutation.isPending}
          isDeletingCoverage={pm.deleteSumInsuredMutation.isPending}
          onConfirmDeleteCoverage={pm.setConfirmDeleteColumn}
          onAddCoverage={pm.saveNewCoverageColumn}
          onCancelAddCoverage={pm.cancelAddCoverageMode}
          onNewCoverageChange={pm.changeNewCoverage}
          onCoverageDraftChange={pm.onCoverageDraftChange}
        />

        <p className="mt-3 text-[11px] text-muted-foreground">
          All amounts are annual premiums in INR. The 0–35 band includes age 0 where your policy
          covers newborns. Overlapping age ranges are blocked when you add or change bands. Save to
          apply rates in employee enrollment.
        </p>
      </SectionCard>

      <PremiumMatrixDialogs
        confirmCancel={pm.confirmCancel}
        onConfirmCancel={pm.discardEdit}
        onDismissCancel={() => pm.setConfirmCancel(false)}
        confirmDeleteBand={pm.confirmDeleteBand}
        onConfirmDeleteBand={pm.removeAgeBand}
        onDismissDeleteBand={() => pm.setConfirmDeleteBand(null)}
        confirmDeleteColumn={pm.confirmDeleteColumn}
        onConfirmDeleteColumn={pm.removeCoverageColumn}
        onDismissDeleteColumn={() => pm.setConfirmDeleteColumn(null)}
        isDeletingColumn={pm.deleteSumInsuredMutation.isPending}
        importOpen={pm.importOpen}
        importText={pm.importText}
        importError={pm.importError}
        onImportTextChange={pm.setImportText}
        onImportErrorClear={() => pm.setImportError('')}
        onRunImport={pm.runImport}
        onCloseImport={() => pm.setImportOpen(false)}
      />
    </>
  );
}
