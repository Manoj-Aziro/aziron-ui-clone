import { Plus } from 'lucide-react';
import ManageCoveragesDialog from './ManageCoverageDialog';
import MatrixStatusChip from './MatrixStatusChip';
import { coverageColumnLabel, coverageColumnsSummary, coverageSumInsuredInr } from './utils';

export default function CoverageColumnsBar({
  columns,
  matrix,
  editing,
  manageOpen,
  onManageOpenChange,
  onChangeLakh,
  onRemove,
  onAdd,
  onAddInline,
  canRemove,
  isAddingColumn = false,
  isDeletingColumn = false,
  addBandMode = false,
  addCoverageMode = false,
  onAddBand,
}) {
  return (
    <>
      <div className="mb-4 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold text-foreground">
                <span className="text-muted-foreground font-medium">Step 1 ·</span>

                <span>{columns.length}&nbsp;</span>

                <span>sum insured {columns.length === 1 ? 'amount' : 'amounts'}</span>
              </p>

              <MatrixStatusChip matrix={matrix} />
            </div>
            <p
              className="text-[11px] text-muted-foreground mt-0.5 truncate"
              title={coverageColumnsSummary(columns)}
            >
              {coverageColumnsSummary(columns)}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onManageOpenChange(true)}
              className="h-8 px-3 rounded-xl text-xs font-medium border border-border bg-card hover:bg-muted transition-colors"
            >
              Edit sum insured
            </button>

            <button
              type="button"
              onClick={onAddInline ?? onAdd}
              disabled={editing || isAddingColumn || addBandMode || addCoverageMode}
              className="flex items-center gap-1 h-8 px-2.5 rounded-xl text-[11px] font-medium text-primary bg-primary/10 border border-primary/20 hover:bg-primary/15 disabled:opacity-50"
            >
              <Plus size={12} aria-hidden /> Add amount
            </button>

            <button
              type="button"
              onClick={onAddBand}
              disabled={editing || isAddingColumn || addBandMode || addCoverageMode}
              className="flex items-center gap-1 h-8 px-2.5 rounded-xl text-[11px] font-medium text-primary bg-primary/10 border border-primary/20 hover:bg-primary/15 disabled:opacity-50"
            >
              <Plus size={12} aria-hidden /> Add age band
            </button>
          </div>
        </div>

        <div
          className="mt-3 flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
          role="list"
          aria-label="Sum insured amounts"
        >
          {columns.map((col) => (
            <span
              key={col.id}
              role="listitem"
              className="shrink-0 px-2.5 py-1 rounded-md border border-border bg-card text-[11px] font-semibold tabular-nums text-foreground"
              title={coverageSumInsuredInr(col.lakh)}
            >
              {coverageColumnLabel(col.lakh)}
            </span>
          ))}
        </div>
      </div>

      <ManageCoveragesDialog
        open={manageOpen}
        columns={columns}
        canRemove={canRemove}
        onClose={() => onManageOpenChange(false)}
        onAdd={onAdd}
        onChangeLakh={onChangeLakh}
        isAdding={isAddingColumn}
        isDeleting={isDeletingColumn}
        onRemove={(col) => {
          onRemove(col);
          if (columns.length <= 2) onManageOpenChange(false);
        }}
      />
    </>
  );
}
