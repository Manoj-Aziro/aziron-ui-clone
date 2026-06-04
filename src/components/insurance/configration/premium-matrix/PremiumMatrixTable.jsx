import { cn } from '@/lib/utils';
import AgeBandCell from './AgeBandCell';
import MatrixPremiumInput from './MatrixPremiumInput';
import MatrixNumInput from './MatrixNumInput';
import { formatMatrixPremiumInr } from './utils';
import { Check, X, Loader2, Edit2, Trash2 } from 'lucide-react';

export default function PremiumMatrixTable({
  coverageColumns,
  ageBands,
  editingBandId,
  editingAgeBandId,
  bandDraft,
  addBandMode,
  newBand,
  isAddingBand,
  isDeletingBand,
  onBandStartEdit,
  onBandCancel,
  onBandSave,
  onBandChange,
  onAgeBandStartEdit,
  onAgeBandSave,
  onAgeBandCancel,
  onConfirmDeleteBand,
  onAddBand,
  onCancelAddBand,
  onNewBandChange,
}) {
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
          <col className="w-10" />
        </colgroup>
        <thead className="sticky top-0 z-[3]">
          <tr className="border-b border-border/60 bg-muted/20">
            <th
              rowSpan={2}
              scope="col"
              className="sticky left-0 z-[4] bg-muted/30 px-4 py-2 text-left text-[11px] font-semibold text-muted-foreground align-middle border-r border-border"
            >
              Age band
            </th>
            <th
              colSpan={coverageColumns.length}
              scope="colgroup"
              className="sticky top-0 bg-muted/20 px-3 py-1.5 text-center text-[10px] font-medium uppercase tracking-wide text-muted-foreground"
            >
              Annual premium (₹)
            </th>
            <th
              rowSpan={2}
              scope="col"
              className="sticky top-0 w-10 border-l border-border/60 bg-muted/20"
              aria-hidden
            />
          </tr>

          <tr className="border-b border-border bg-muted/30">
            {coverageColumns.map((col, idx) => (
              <th
                key={col.id}
                scope="col"
                className={cn(
                  'sticky top-[1.625rem] bg-muted/30 px-2 py-2 text-center text-xs font-bold text-foreground tabular-nums',
                  'text-right px-4',
                  idx > 0 && 'border-l border-border/40',
                  idx % 2 === 1 && 'bg-muted/50'
                )}
              >
                {`${col.lakh}L`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ageBands.map((band) => {
            const rowActive = editingBandId === band.id;
            const ageBandActive = editingAgeBandId === band.id;
            const anyActive = editingBandId != null || editingAgeBandId != null;
            const rowDimmed = anyActive && !rowActive && !ageBandActive;
            return (
              <tr
                key={band.id}
                className={cn(
                  'border-b border-border last:border-0 transition-colors group',
                  (rowActive || ageBandActive) ? 'bg-primary/5' : 'hover:bg-muted/15',
                  rowDimmed && 'opacity-60'
                )}
              >
                <td className="sticky left-0 z-[1] bg-card group-hover:bg-muted/15 px-3 py-2.5 border-r border-border shadow-[4px_0_8px_-4px_rgba(0,0,0,0.08)]">
                  <AgeBandCell
                    band={ageBandActive && bandDraft ? { ...band, ...bandDraft } : band}
                    editing={ageBandActive}
                    dimmed={rowDimmed}
                    showEditButton={!anyActive}
                    onStartEdit={() => onAgeBandStartEdit(band)}
                    onSave={onAgeBandSave}
                    onCancel={onAgeBandCancel}
                    onChange={onBandChange}
                  />
                </td>
                {coverageColumns.map((col, colIdx) => (
                  <td key={col.id} className={cn('px-3 py-2.5', colIdx % 2 === 1 && 'bg-muted/10')}>
                    {rowActive ? (
                      <MatrixPremiumInput
                        value={bandDraft?.premiums?.[col.id] ?? band.premiums?.[col.id] ?? ''}
                        onChange={(v) =>
                          onBandChange({
                            premiums: { [col.id]: v },
                          })
                        }
                        ariaLabel={`Premium for ages ${band.ageFrom}–${band.ageTo}, ${col.lakh}L`}
                      />
                    ) : (
                      <span className="text-xs text-right tabular-nums text-foreground block pr-1">
                        {formatMatrixPremiumInr(band.premiums?.[col.id]) || '—'}
                      </span>
                    )}
                  </td>
                ))}
                <td className="px-2 py-2.5 text-right">
                  {rowActive ? (
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={onBandSave}
                        className="size-8 rounded-lg bg-success/10 text-success flex items-center justify-center hover:bg-success/20"
                        aria-label="Save row"
                        title="Save row"
                      >
                        <Check size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={onBandCancel}
                        className="size-8 rounded-lg bg-muted text-muted-foreground flex items-center justify-center hover:bg-border"
                        aria-label="Cancel"
                        title="Cancel"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        disabled={anyActive}
                        onClick={() => onBandStartEdit(band)}
                        aria-label={`Edit age band ${band.ageFrom}–${band.ageTo}`}
                        title="Edit row"
                        className="size-8 rounded-lg bg-muted text-muted-foreground flex items-center justify-center hover:bg-primary/10 hover:text-primary transition-colors disabled:opacity-50"
                      >
                        <Edit2 size={12} />
                      </button>
                      <button
                        type="button"
                        disabled={isDeletingBand || anyActive}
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
              <td className="sticky left-0 z-[1] bg-primary/5 px-4 py-2.5 border-r border-border">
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
              <td className="px-2 py-2.5 text-right">
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={onAddBand}
                    disabled={isAddingBand}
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
