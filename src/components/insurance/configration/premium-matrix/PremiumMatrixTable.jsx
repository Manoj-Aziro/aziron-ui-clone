import { cn } from '@/lib/utils';
import { useState } from 'react';
import PropTypes from 'prop-types';
import AgeBandCell from './AgeBandCell';
import MatrixPremiumInput from './MatrixPremiumInput';
import MatrixNumInput from './MatrixNumInput';
import { formatMatrixPremiumInr } from './utils';
import { Check, X, Loader2, Trash2 } from 'lucide-react';

const idPropType = PropTypes.oneOfType([PropTypes.string, PropTypes.number]);
const premiumsPropType = PropTypes.objectOf(
  PropTypes.oneOfType([PropTypes.string, PropTypes.number])
);
const coverageColumnPropType = PropTypes.shape({
  id: idPropType,
  lakh: PropTypes.number,
});
const ageBandPropType = PropTypes.shape({
  id: idPropType,
  ageFrom: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  ageTo: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  premiums: premiumsPropType,
});
const bandDraftPropType = PropTypes.shape({
  ageFrom: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  ageTo: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  premiums: premiumsPropType,
});
const newCoveragePropType = PropTypes.shape({
  lakh: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  premiums: premiumsPropType,
});

export default function PremiumMatrixTable({
  coverageColumns,
  ageBands,
  globalEditing,
  editingAgeBandId,
  bandDraft,
  addBandMode,
  newBand,
  isAddingBand,
  isDeletingBand,
  onGlobalPremiumChange,
  onBandChange,
  onAgeBandStartEdit,
  onAgeBandSave,
  onAgeBandCancel,
  onConfirmDeleteBand,
  onAddBand,
  onCancelAddBand,
  onNewBandChange,
  addCoverageMode,
  newCoverage,
  isAddingCoverage,
  isDeletingCoverage,
  onConfirmDeleteCoverage,
  onAddCoverage,
  onCancelAddCoverage,
  onNewCoverageChange,
  onCoverageDraftChange,
}) {
  const [headerValues, setHeaderValues] = useState({});

  const handleHeaderChange = (colId, value) => {
    setHeaderValues((prev) => ({ ...prev, [colId]: value }));
  };

  const handleHeaderBlur = (col) => {
    const val = headerValues[col.id];
    if (val == null || val === '') return;
    const newAmount = Number(val);
    if (Number.isNaN(newAmount) || newAmount <= 0) return;
    const newLakh = newAmount / 100000;
    if (newLakh !== col.lakh) {
      onCoverageDraftChange(col.id, val);
    }
  };

  return (
    <div
      className="overflow-x-auto rounded-xl border border-border max-h-[min(28rem,55vh)] overflow-y-auto"
      role="region"
      aria-label="Premium matrix by age band and coverage"
    >
      <table className="w-full text-sm border-collapse">
        <colgroup>
          <col className="w-[9.5rem]" />
          {coverageColumns.map((col) => (
            <col key={col.id} className="min-w-[9rem]" />
          ))}
          {addCoverageMode && <col className="min-w-[9rem]" />}
          <col className="w-10" />
        </colgroup>
        <thead className="sticky top-0 z-[3]">
          <tr className="border-b border-border/60 bg-card">
            <th
              rowSpan={2}
              scope="col"
              className="sticky left-0 z-[4] bg-card px-4 py-2 text-left text-[11px] font-semibold text-muted-foreground align-middle border-r border-border"
            >
              Age band
            </th>
            <th
              colSpan={coverageColumns.length + (addCoverageMode ? 1 : 0)}
              scope="colgroup"
              className="sticky top-0 bg-card px-3 py-1.5 text-center text-[10px] font-medium uppercase tracking-wide text-muted-foreground"
            >
              Annual premium (₹)
            </th>
            <th
              rowSpan={2}
              scope="col"
              className="sticky top-0 w-10 border-l border-border/60 bg-card"
              aria-label="Actions"
            />
          </tr>

          <tr className="border-b border-border bg-card">
            {coverageColumns.map((col, idx) => (
              <th
                key={col.id}
                scope="col"
                className={cn(
                  'sticky top-[1.625rem] bg-card px-2 py-2 text-center text-xs font-bold text-foreground tabular-nums',
                  'text-right px-4',
                  idx > 0 && 'border-l border-border/40',
                  idx % 2 === 1 && 'bg-card'
                )}
              >
                {globalEditing && !addCoverageMode ? (
                  <div className="flex items-center gap-1">
                    <MatrixNumInput
                      value={headerValues[col.id] ?? String(col.lakh * 100000)}
                      onChange={(v) => handleHeaderChange(col.id, v)}
                      onBlur={() => handleHeaderBlur(col)}
                      ariaLabel={`Edit sum insured ${col.lakh}L`}
                      align="left"
                    />
                    {coverageColumns.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          onConfirmDeleteCoverage({ id: col.id, label: `${col.lakh}L` })
                        }
                        disabled={isDeletingCoverage}
                        className="size-6 rounded bg-muted text-muted-foreground flex items-center justify-center hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                        aria-label={`Delete sum insured ${col.lakh}L`}
                        title="Delete column"
                      >
                        <Trash2 size={10} />
                      </button>
                    )}
                  </div>
                ) : (
                  <span>{`${col.lakh}L`}</span>
                )}
              </th>
            ))}
            {addCoverageMode && (
              <th
                scope="col"
                className={cn(
                  'sticky top-[1.625rem] bg-card px-2 py-2 text-center text-xs font-bold text-foreground tabular-nums',
                  'text-right px-4',
                  coverageColumns.length > 0 && 'border-l border-border/40',
                  coverageColumns.length % 2 === 1 && 'bg-card'
                )}
              >
                <div className="flex items-center gap-1">
                  <MatrixNumInput
                    value={newCoverage?.lakh ?? ''}
                    onChange={(v) => onNewCoverageChange({ lakh: v })}
                    ariaLabel="New sum insured amount"
                    placeholder="Amount"
                    className="w-20"
                    align="left"
                  />
                  <button
                    type="button"
                    onClick={onAddCoverage}
                    disabled={isAddingCoverage}
                    className="size-6 rounded bg-success/10 text-success flex items-center justify-center hover:bg-success/20 disabled:opacity-50"
                    aria-label="Save new sum insured"
                    title="Save"
                  >
                    {isAddingCoverage ? (
                      <Loader2 size={10} className="animate-spin" />
                    ) : (
                      <Check size={10} />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onCancelAddCoverage}
                    disabled={isAddingCoverage}
                    className="size-6 rounded bg-muted text-muted-foreground flex items-center justify-center hover:bg-border disabled:opacity-50"
                    aria-label="Cancel new sum insured"
                    title="Cancel"
                  >
                    <X size={10} />
                  </button>
                </div>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {ageBands.map((band) => {
            const ageBandActive = editingAgeBandId === band.id;
            const anyActive = editingAgeBandId != null;
            const rowDimmed = !globalEditing && anyActive && !ageBandActive;
            return (
              <tr
                key={band.id}
                className={cn(
                  'border-b border-border last:border-0 transition-colors group',
                  ageBandActive ? 'bg-primary/5' : 'hover:bg-muted/15',
                  rowDimmed && 'opacity-60'
                )}
              >
                <td className="sticky left-0 z-[1] bg-card group-hover:bg-card px-3 py-2.5 border-r border-border shadow-[4px_0_8px_-4px_rgba(0,0,0,0.08)]">
                  <AgeBandCell
                    band={ageBandActive && bandDraft ? { ...band, ...bandDraft } : band}
                    editing={ageBandActive}
                    dimmed={rowDimmed}
                    showEditButton={globalEditing && !ageBandActive && !addCoverageMode}
                    onStartEdit={() => onAgeBandStartEdit(band)}
                    onSave={onAgeBandSave}
                    onCancel={onAgeBandCancel}
                    onChange={onBandChange}
                  />
                </td>
                {coverageColumns.map((col, colIdx) => (
                  <td key={col.id} className={cn('px-3 py-2.5', colIdx % 2 === 1 && 'bg-muted/10')}>
                    {globalEditing ? (
                      <MatrixPremiumInput
                        value={band.premiums?.[col.id] ?? ''}
                        onChange={(v) => onGlobalPremiumChange(band.id, col.id, v)}
                        ariaLabel={`Premium for ages ${band.ageFrom}–${band.ageTo}, ${col.lakh}L`}
                      />
                    ) : (
                      <span className="text-xs text-right tabular-nums text-foreground block pr-1">
                        {formatMatrixPremiumInr(band.premiums?.[col.id]) || '—'}
                      </span>
                    )}
                  </td>
                ))}
                {addCoverageMode && (
                  <td
                    className={cn('px-3 py-2.5', coverageColumns.length % 2 === 1 && 'bg-muted/10')}
                  >
                    <MatrixPremiumInput
                      value={newCoverage?.premiums?.[band.id] ?? ''}
                      onChange={(v) =>
                        onNewCoverageChange({
                          premiums: { ...newCoverage?.premiums, [band.id]: v },
                        })
                      }
                      ariaLabel={`Premium for ages ${band.ageFrom}–${band.ageTo}, new coverage`}
                    />
                  </td>
                )}
                <td className="px-2 py-2.5 text-right">
                  {globalEditing && !ageBandActive && !addCoverageMode && (
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        disabled={isDeletingBand}
                        onClick={() =>
                          onConfirmDeleteBand({
                            id: band.id,
                            label: `${band.ageFrom}–${band.ageTo}`,
                          })
                        }
                        aria-label={`Delete age band ${band.ageFrom}–${band.ageTo}`}
                        title="Delete row"
                        className="size-8 rounded-lg bg-muted text-muted-foreground flex items-center justify-center hover:bg-destructive/10 hover:text-destructive transition-colors disabled:opacity-50"
                      >
                        {isDeletingBand ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <Trash2 size={12} />
                        )}
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}

          {addBandMode && (
            <tr className="border-b border-primary/20 bg-primary/5">
              <td className="sticky left-0 z-[1] bg-card px-4 py-2.5 border-r border-border">
                <div className="flex items-center gap-1.5">
                  <MatrixNumInput
                    value={newBand.ageFrom}
                    onChange={(v) => onNewBandChange({ ageFrom: v })}
                    ariaLabel="Minimum age for new band"
                    placeholder="Min"
                    align="left"
                    className="w-14 min-w-0"
                  />
                  <span className="text-xs text-muted-foreground" aria-hidden>
                    –
                  </span>
                  <MatrixNumInput
                    value={newBand.ageTo}
                    onChange={(v) => onNewBandChange({ ageTo: v })}
                    ariaLabel="Maximum age for new band"
                    placeholder="Max"
                    align="left"
                    className="w-14 min-w-0"
                  />
                  <span className="text-[10px] text-muted-foreground">yrs</span>
                </div>
              </td>
              {coverageColumns.map((col, colIdx) => (
                <td key={col.id} className={cn('px-3 py-2.5', colIdx % 2 === 1 && 'bg-primary/5')}>
                  <MatrixPremiumInput
                    value={newBand.premiums[col.id] ?? ''}
                    onChange={(v) =>
                      onNewBandChange({
                        premiums: { ...newBand.premiums, [col.id]: v },
                      })
                    }
                    ariaLabel={`Premium for new band, ${col.lakh}L`}
                  />
                </td>
              ))}
              {addCoverageMode && (
                <td
                  className={cn('px-3 py-2.5', coverageColumns.length % 2 === 1 && 'bg-primary/5')}
                >
                  <MatrixPremiumInput
                    value={newBand.premiums?.['__new__'] ?? ''}
                    onChange={(v) =>
                      onNewBandChange({
                        premiums: { ...newBand.premiums, __new__: v },
                      })
                    }
                    ariaLabel="Premium for new band, new coverage"
                  />
                </td>
              )}
              <td className="px-2 py-2.5 text-right">
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={onAddBand}
                    disabled={isAddingBand || addCoverageMode}
                    aria-label="Save new age band"
                    className="size-8 rounded-lg bg-success/10 text-success flex items-center justify-center hover:bg-success/20 disabled:opacity-50"
                  >
                    {isAddingBand ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Check size={12} />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onCancelAddBand}
                    disabled={isAddingBand}
                    aria-label="Cancel new age band"
                    className="size-8 rounded-lg bg-muted text-muted-foreground flex items-center justify-center hover:bg-border disabled:opacity-50"
                  >
                    <X size={12} />
                  </button>
                </div>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

PremiumMatrixTable.propTypes = {
  coverageColumns: PropTypes.arrayOf(coverageColumnPropType),
  ageBands: PropTypes.arrayOf(ageBandPropType),
  globalEditing: PropTypes.bool,
  editingAgeBandId: idPropType,
  bandDraft: bandDraftPropType,
  addBandMode: PropTypes.bool,
  newBand: bandDraftPropType,
  isAddingBand: PropTypes.bool,
  isDeletingBand: PropTypes.bool,
  onGlobalPremiumChange: PropTypes.func,
  onBandChange: PropTypes.func,
  onAgeBandStartEdit: PropTypes.func,
  onAgeBandSave: PropTypes.func,
  onAgeBandCancel: PropTypes.func,
  onConfirmDeleteBand: PropTypes.func,
  onAddBand: PropTypes.func,
  onCancelAddBand: PropTypes.func,
  onNewBandChange: PropTypes.func,
  addCoverageMode: PropTypes.bool,
  newCoverage: newCoveragePropType,
  isAddingCoverage: PropTypes.bool,
  isDeletingCoverage: PropTypes.bool,
  onConfirmDeleteCoverage: PropTypes.func,
  onAddCoverage: PropTypes.func,
  onCancelAddCoverage: PropTypes.func,
  onNewCoverageChange: PropTypes.func,
  onCoverageDraftChange: PropTypes.func,
};
