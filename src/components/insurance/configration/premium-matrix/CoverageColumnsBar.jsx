import { Plus } from 'lucide-react';
import CoverageColumnChip from './CoverageColumnChip';
import ManageCoveragesDialog from './ManageCoverageDialog';
import MatrixStatusChip from './MatrixStatusChip';
import { coverageColumnLabel, coverageColumnsSummary, coverageSumInsuredInr } from './utils';

const COVERAGE_CHIP_INLINE_MAX = 3;

export default function CoverageColumnsBar({
  columns,
  matrix,
  editing,
  manageOpen,
  onManageOpenChange,
  onChangeLakh,
  onRemove,
  onAdd,
  canRemove,
}) {
  const usedLakhs = new Set(columns.map((c) => Number(c.lakh)));
  const useCompact = columns.length > COVERAGE_CHIP_INLINE_MAX;

  return (
    <>
      <div className="mb-4 rounded-xl border border-border bg-muted/20 px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold text-foreground">
                <span className="text-muted-foreground font-medium">Step 1 ·</span> {columns.length}{' '}
                sum insured {columns.length === 1 ? 'amount' : 'amounts'}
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
          {editing && (
            <div className="flex items-center gap-2 shrink-0">
              {useCompact && (
                <>
                  <button
                    type="button"
                    onClick={() => onManageOpenChange(true)}
                    className="h-8 px-3 rounded-xl text-xs font-medium border border-border bg-card hover:bg-muted transition-colors"
                  >
                    Edit sum insured
                  </button>
                  <button
                    type="button"
                    onClick={onAdd}
                    className="flex items-center gap-1 h-8 px-2.5 rounded-xl text-[11px] font-medium text-primary bg-primary/10 border border-primary/20 hover:bg-primary/15"
                  >
                    <Plus size={12} aria-hidden /> Add amount
                  </button>
                </>
              )}
              {!useCompact && (
                <button
                  type="button"
                  onClick={onAdd}
                  className="flex items-center gap-1 h-8 px-2.5 rounded-xl text-[11px] font-medium text-primary bg-primary/10 border border-primary/20 hover:bg-primary/15"
                >
                  <Plus size={12} aria-hidden /> Add amount
                </button>
              )}
            </div>
          )}
        </div>

        {useCompact ? (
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
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {columns.map((col) => (
              <CoverageColumnChip
                key={col.id}
                col={col}
                usedLakhs={usedLakhs}
                canRemove={canRemove && editing}
                editing={editing}
                onChangeLakh={onChangeLakh}
                onRemove={onRemove}
              />
            ))}
          </div>
        )}
      </div>

      <ManageCoveragesDialog
        open={manageOpen}
        columns={columns}
        canRemove={canRemove}
        onClose={() => onManageOpenChange(false)}
        onAdd={onAdd}
        onChangeLakh={onChangeLakh}
        onRemove={(col) => {
          onRemove(col);
          if (columns.length <= 2) onManageOpenChange(false);
        }}
      />
    </>
  );
}
