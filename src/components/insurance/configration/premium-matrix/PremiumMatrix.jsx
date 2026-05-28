import { useEffect, useState, useRef } from 'react';
import {
  ageBandsValidationError,
  clonePremiumMatrix,
  coverageColumnLabel,
  coverageSumInsuredInr,
  defaultNewAgeBand,
  DISCARD_CHANGES_DIALOG,
  nextCoverageLakh,
  parsePremiumMatrixCsv,
  premiumMatricesEqual,
  premiumMatrixCsvTemplate,
  premiumMatrixValidationError,
} from './utils';
import { cn } from '@/lib/utils';
import { AlertCircle, Check, FileSpreadsheet, Plus, Trash2, Upload, X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { SectionCard } from '../SectionCard';
import EditSaveActions from './EditSaveActions';
import CoverageColumnsBar from './CoverageColumnsBar';
import AgeBandCell from './AgeBandCell';
import MatrixPremiumInput from './MatrixPremiumInput';
import MatrixNumInput from './MatrixNumInput';
import PremiumCell from './PremiumCell';
import { useQuery } from '@tanstack/react-query';
import apiClient from '@/lib/apiClient';
import { CONFIG_ENDPOINTS } from '../../common/api-contsants';

const showToast = () => console.log('Toast: action successful');

const { PREMIUM_GRID } = CONFIG_ENDPOINTS;

async function getPremiumMatrix() {
  try {
    const { data } = await apiClient.get(PREMIUM_GRID);
    const { premiums } = data || {};
    if (!premiums?.length) return { coverageColumns: [], ageBands: [] };

    const sumInsuredMap = new Map();
    const bandsMap = new Map();

    premiums.forEach((pre) => {
      const { premium_amount, sum_insured, age_group, age_group_id, sum_insured_id } = pre;
      const { amount } = sum_insured || {};
      const { min_age, max_age } = age_group || {};

      if (!sumInsuredMap.has(sum_insured_id)) {
        sumInsuredMap.set(sum_insured_id, {
          id: sum_insured_id,
          lakh: amount / 100000,
        });
      }

      if (!bandsMap.has(age_group_id)) {
        bandsMap.set(age_group_id, {
          id: age_group_id,
          ageFrom: min_age,
          ageTo: max_age,
          premiums: {},
        });
      }
      const band = bandsMap.get(age_group_id);
      band.premiums[sum_insured_id] = premium_amount;
    });

    const coverageColumns = Array.from(sumInsuredMap.values()).sort((a, b) => a.lakh - b.lakh);
    const ageBands = Array.from(bandsMap.values()).sort((a, b) => a.ageFrom - b.ageFrom);

    return { coverageColumns, ageBands };
  } catch (error) {
    console.error(error);
    throw error;
  }
}

export default function PremiumMatrixSection() {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [matrixError, setMatrixError] = useState('');
  const [addBandMode, setAddBandMode] = useState(false);
  const [newBand, setNewBand] = useState(() => defaultNewAgeBand([], []));
  const [confirmDeleteBand, setConfirmDeleteBand] = useState(null);
  const [confirmDeleteColumn, setConfirmDeleteColumn] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const [editingBandId, setEditingBandId] = useState(null);
  const [bandDraft, setBandDraft] = useState(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const [manageCoveragesOpen, setManageCoveragesOpen] = useState(false);
  const nextBandId = useRef(1);
  const nextColId = useRef(1);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['premiumMatrix'],
    queryFn: getPremiumMatrix,
  });

  const apiMatrix = data || { coverageColumns: [], ageBands: [] };
  const matrix = editing && draft ? draft : apiMatrix;
  const { coverageColumns, ageBands } = matrix;
  const dirty = editing && draft && !premiumMatricesEqual(draft, apiMatrix);

  useEffect(() => {
    if (!editing) return;
    const t = setTimeout(() => {
      const err = premiumMatrixValidationError(draft);
      setMatrixError(err ?? '');
    }, 300);
    return () => clearTimeout(t);
  }, [draft, editing]);

  const setDraftMatrix = (updater) => {
    setDraft((m) => (typeof updater === 'function' ? updater(m) : updater));
  };

  const applyMatrix = (next, toastMsg) => {
    const err = premiumMatrixValidationError(next);
    if (err) {
      setMatrixError(err);
      return false;
    }
    setDraftMatrix(next);
    setMatrixError('');
    if (toastMsg) showToast?.(toastMsg);
    return true;
  };

  const startEdit = () => {
    setDraft(clonePremiumMatrix(apiMatrix));
    setMatrixError('');
    setEditing(true);
  };

  const discardEdit = () => {
    setDraft(null);
    setEditing(false);
    setAddBandMode(false);
    setEditingBandId(null);
    setBandDraft(null);
    setMatrixError('');
    setConfirmCancel(false);
  };

  const requestCancel = () => {
    if (dirty) {
      setConfirmCancel(true);
      return;
    }
    discardEdit();
  };

  const handleSave = () => {
    const err = premiumMatrixValidationError(draft);
    if (err) {
      setMatrixError(err);
      return;
    }
    setEditing(false);
    setAddBandMode(false);
    setEditingBandId(null);
    setBandDraft(null);
    setMatrixError('');
    setSavedFlash(true);
    showToast?.('Saved: premium matrix');
    setTimeout(() => setSavedFlash(false), 2500);
  };

  const updatePremium = (bandId, colId, raw) => {
    if (!editing) return;
    const val = raw === '' ? '' : Number(raw);
    setDraftMatrix((m) => ({
      ...m,
      ageBands: m.ageBands.map((b) =>
        b.id === bandId ? { ...b, premiums: { ...b.premiums, [colId]: val === '' ? '' : val } } : b
      ),
    }));
  };

  const changeColumnLakh = (colId, lakh) => {
    if (!editing) return;
    const next = {
      ...draft,
      coverageColumns: coverageColumns.map((c) =>
        c.id === colId ? { ...c, lakh: Number(lakh) } : c
      ),
    };
    if (next.coverageColumns.filter((c) => Number(c.lakh) === Number(lakh)).length > 1) {
      setMatrixError(`Duplicate coverage column: ${coverageColumnLabel(lakh)}.`);
      return;
    }
    setDraftMatrix(next);
    setMatrixError('');
    showToast?.('Sum insured updated');
  };

  const addCoverageColumn = () => {
    const lakh = nextCoverageLakh(coverageColumns);
    const id = nextColId.current;
    nextColId.current += 1;
    const lastColId = coverageColumns[coverageColumns.length - 1]?.id;
    const next = {
      coverageColumns: [...coverageColumns, { id, lakh }],
      ageBands: ageBands.map((b) => ({
        ...b,
        premiums: {
          ...b.premiums,
          [id]:
            lastColId != null && b.premiums[lastColId] != null && b.premiums[lastColId] !== ''
              ? b.premiums[lastColId]
              : 5000,
        },
      })),
    };
    setDraftMatrix(next);
    setMatrixError('');
    showToast?.('Sum insured column added');
  };

  const saveBandEdit = () => {
    if (editingBandId == null || !bandDraft) return;
    const next = {
      ...draft,
      ageBands: ageBands.map((b) =>
        b.id === editingBandId ? { ...b, ageFrom: +bandDraft.ageFrom, ageTo: +bandDraft.ageTo } : b
      ),
    };
    const ageErr = ageBandsValidationError(next.ageBands);
    if (ageErr) {
      setMatrixError(ageErr);
      return;
    }
    setDraftMatrix(next);
    setEditingBandId(null);
    setBandDraft(null);
    setMatrixError('');
    showToast?.('Age band updated');
  };

  const removeCoverageColumn = (colId) => {
    if (coverageColumns.length <= 1) return;
    const next = {
      coverageColumns: coverageColumns.filter((c) => c.id !== colId),
      ageBands: ageBands.map((b) => {
        const premiums = { ...b.premiums };
        delete premiums[colId];
        return { ...b, premiums };
      }),
    };
    applyMatrix(next, 'Coverage column removed');
    setConfirmDeleteColumn(null);
  };

  const addAgeBand = () => {
    const id = nextBandId.current + 1;
    const premiums = {};
    for (const col of coverageColumns) {
      premiums[col.id] = newBand.premiums[col.id] === '' ? '' : +newBand.premiums[col.id];
    }
    const candidate = {
      id,
      ageFrom: +newBand.ageFrom,
      ageTo: +newBand.ageTo,
      premiums,
    };
    const next = { ...draft, ageBands: [...ageBands, candidate] };
    const ageErr = ageBandsValidationError(next.ageBands);
    if (ageErr) {
      setMatrixError(ageErr);
      return;
    }
    const fullErr = premiumMatrixValidationError(next);
    if (fullErr) {
      setMatrixError(fullErr);
      return;
    }
    nextBandId.current = id;
    setDraftMatrix(next);
    setNewBand(defaultNewAgeBand(next.ageBands, coverageColumns));
    setAddBandMode(false);
    setMatrixError('');
    showToast?.('Age band added');
  };

  const removeAgeBand = (id) => {
    const next = { ...draft, ageBands: ageBands.filter((b) => b.id !== id) };
    applyMatrix(next, 'Age band removed');
    setConfirmDeleteBand(null);
  };

  const openImport = () => {
    if (!editing) startEdit();
    setImportText(premiumMatrixCsvTemplate(editing && draft ? draft : apiMatrix));
    setImportError('');
    setImportOpen(true);
  };

  const runImport = () => {
    const existingIds = coverageColumns.map((c) => c.id);
    const result = parsePremiumMatrixCsv(importText, existingIds);
    if (result.error) {
      setImportError(result.error);
      return;
    }
    const maxBand = Math.max(0, ...result.matrix.ageBands.map((b) => b.id));
    const maxCol = Math.max(0, ...result.matrix.coverageColumns.map((c) => c.id));
    nextBandId.current = maxBand;
    nextColId.current = maxCol + 1;
    setDraftMatrix(result.matrix);
    if (!editing) setEditing(true);
    setMatrixError('');
    setImportOpen(false);
    showToast?.('Premium matrix imported — save to apply');
  };

  if (isLoading) {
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

  if (isError) {
    return (
      <SectionCard
        id="section-premium"
        icon={FileSpreadsheet}
        title="Premium matrix"
        subtitle="Failed to load premium matrix"
      >
        <div className="flex flex-col items-center justify-center py-10 gap-2">
          <p className="text-sm text-destructive">
            {error?.message || 'Failed to load premium matrix.'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
          >
            Retry
          </button>
        </div>
      </SectionCard>
    );
  }

  return (
    <>
      <SectionCard
        id="section-premium"
        icon={FileSpreadsheet}
        title="Premium matrix"
        subtitle="Step 1: Configure sum insured amounts. Step 2: Enter annual premiums (₹) for each age band. Ranges include both endpoints (e.g. 26–35 includes 26 and 35). Employee enrollment uses the saved matrix."
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {editing && (
              <>
                <button
                  type="button"
                  onClick={openImport}
                  className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
                >
                  <Upload size={13} aria-hidden /> Import spreadsheet
                </button>
                <button
                  type="button"
                  onClick={() => setManageCoveragesOpen(true)}
                  className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
                >
                  Edit sum insured
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewBand(defaultNewAgeBand(ageBands, coverageColumns));
                    setMatrixError('');
                    setAddBandMode(true);
                  }}
                  disabled={addBandMode}
                  className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold bg-primary/10 text-primary border border-primary/25 hover:bg-primary/20 transition-colors disabled:opacity-40"
                >
                  <Plus size={13} aria-hidden /> Add age band
                </button>
              </>
            )}
            {dirty && (
              <span className="text-[10px] font-medium text-warning px-2 py-0.5 rounded-full bg-warning/10 border border-warning/25">
                Unsaved changes
              </span>
            )}
            <EditSaveActions
              editing={editing}
              saved={savedFlash}
              onEdit={startEdit}
              onCancel={requestCancel}
              onSave={handleSave}
              saveDisabled={!!premiumMatrixValidationError(draft)}
            />
          </div>
        }
      >
        {matrixError && editing && (
          <p className="mb-3 text-xs text-destructive flex items-center gap-1.5" role="alert">
            <AlertCircle size={14} aria-hidden /> {matrixError}
          </p>
        )}

        <CoverageColumnsBar
          columns={coverageColumns}
          matrix={matrix}
          editing={editing}
          manageOpen={manageCoveragesOpen}
          onManageOpenChange={setManageCoveragesOpen}
          onChangeLakh={changeColumnLakh}
          onAdd={addCoverageColumn}
          onRemove={(col) =>
            setConfirmDeleteColumn({ id: col.id, label: coverageColumnLabel(col.lakh) })
          }
          canRemove={coverageColumns.length > 1}
        />

        <p className="text-[11px] font-medium text-muted-foreground mb-2">
          <span className="text-foreground">Step 2 ·</span> Premium grid
        </p>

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
                    title={`${coverageSumInsuredInr(col.lakh)} sum insured`}
                    className={cn(
                      'sticky top-[1.625rem] bg-muted/30 px-2 py-2 text-center text-xs font-bold text-foreground tabular-nums',
                      idx > 0 && 'border-l border-border/40',
                      idx % 2 === 1 && 'bg-muted/50'
                    )}
                  >
                    {coverageColumnLabel(col.lakh)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ageBands.map((band) => {
                const rowActive = editingBandId === band.id;
                const rowDimmed = editingBandId != null && !rowActive;
                return (
                  <tr
                    key={band.id}
                    className={cn(
                      'border-b border-border last:border-0 transition-colors group',
                      rowActive ? 'bg-primary/5' : 'hover:bg-muted/15',
                      rowDimmed && 'opacity-60'
                    )}
                  >
                    <td className="sticky left-0 z-[1] bg-card group-hover:bg-muted/15 px-3 py-2.5 border-r border-border shadow-[4px_0_8px_-4px_rgba(0,0,0,0.08)]">
                      <AgeBandCell
                        band={rowActive && bandDraft ? { ...band, ...bandDraft } : band}
                        editing={rowActive}
                        readOnly={!editing}
                        dimmed={rowDimmed}
                        onStartEdit={() => {
                          setEditingBandId(band.id);
                          setBandDraft({ ageFrom: band.ageFrom, ageTo: band.ageTo });
                        }}
                        onDoubleClick={() => {
                          if (!editing) return;
                          setEditingBandId(band.id);
                          setBandDraft({ ageFrom: band.ageFrom, ageTo: band.ageTo });
                        }}
                        onCancel={() => {
                          setEditingBandId(null);
                          setBandDraft(null);
                        }}
                        onSave={saveBandEdit}
                        onChange={(patch) => setBandDraft((d) => ({ ...d, ...patch }))}
                      />
                    </td>
                    {coverageColumns.map((col, colIdx) => (
                      <td
                        key={col.id}
                        className={cn('px-3 py-2.5', colIdx % 2 === 1 && 'bg-muted/10')}
                      >
                        <PremiumCell
                          key={`${band.id}-${col.id}-${editing}`}
                          value={band.premiums?.[col.id]}
                          readOnly={!editing}
                          onSave={(v) => updatePremium(band.id, col.id, v)}
                          ariaLabel={`Premium for ages ${band.ageFrom}–${band.ageTo}, ${coverageColumnLabel(col.lakh)}`}
                        />
                      </td>
                    ))}
                    <td className="px-2 py-2.5 text-right">
                      {editing && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteBand({
                              id: band.id,
                              label: `${band.ageFrom}–${band.ageTo}`,
                            })
                          }
                          aria-label={`Delete age band ${band.ageFrom}–${band.ageTo}`}
                          title="Delete row"
                          className="size-8 rounded-lg bg-muted text-muted-foreground flex items-center justify-center hover:bg-destructive/10 hover:text-destructive transition-colors"
                        >
                          <Trash2 size={12} />
                        </button>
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
                        onChange={(v) => setNewBand((d) => ({ ...d, ageFrom: v }))}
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
                        onChange={(v) => setNewBand((d) => ({ ...d, ageTo: v }))}
                        ariaLabel="Maximum age for new band"
                        placeholder="Max"
                        align="left"
                        className="w-14 min-w-0"
                      />
                      <span className="text-[10px] text-muted-foreground">yrs</span>
                    </div>
                  </td>
                  {coverageColumns.map((col, colIdx) => (
                    <td
                      key={col.id}
                      className={cn('px-3 py-2.5', colIdx % 2 === 1 && 'bg-primary/5')}
                    >
                      <MatrixPremiumInput
                        value={newBand.premiums[col.id] ?? ''}
                        onChange={(v) =>
                          setNewBand((d) => ({
                            ...d,
                            premiums: { ...d.premiums, [col.id]: v },
                          }))
                        }
                        ariaLabel={`Premium for new band, ${coverageColumnLabel(col.lakh)}`}
                      />
                    </td>
                  ))}
                  <td className="px-2 py-2.5 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={addAgeBand}
                        aria-label="Save new age band"
                        className="size-8 rounded-lg bg-success/10 text-success flex items-center justify-center hover:bg-success/20"
                      >
                        <Check size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAddBandMode(false);
                          setNewBand(defaultNewAgeBand(ageBands, coverageColumns));
                          setMatrixError('');
                        }}
                        aria-label="Cancel new age band"
                        className="size-8 rounded-lg bg-muted text-muted-foreground flex items-center justify-center hover:bg-border"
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

        <p className="mt-3 text-[11px] text-muted-foreground">
          All amounts are annual premiums in INR. The 0–35 band includes age 0 where your policy
          covers newborns. Overlapping age ranges are blocked when you add or change bands. Save to
          apply rates in employee enrollment.
        </p>
      </SectionCard>

      {confirmCancel && (
        <ConfirmDialog
          {...DISCARD_CHANGES_DIALOG}
          confirmClass="flex-1 h-10 rounded-lg bg-destructive hover:bg-destructive/90 text-destructive-foreground text-sm font-medium transition-colors"
          onConfirm={discardEdit}
          onCancel={() => setConfirmCancel(false)}
        />
      )}

      {confirmDeleteBand && (
        <ConfirmDialog
          title="Delete age band?"
          message={`Remove the age band ${confirmDeleteBand.label}? Employees in that range won't have a premium until you add a new band.`}
          confirmLabel="Delete"
          onConfirm={() => removeAgeBand(confirmDeleteBand.id)}
          onCancel={() => setConfirmDeleteBand(null)}
        />
      )}

      {confirmDeleteColumn && (
        <ConfirmDialog
          title="Remove coverage column?"
          message={`Remove ${confirmDeleteColumn.label} coverage from the matrix? Premiums in that column will be deleted.`}
          confirmLabel="Remove"
          onConfirm={() => removeCoverageColumn(confirmDeleteColumn.id)}
          onCancel={() => setConfirmDeleteColumn(null)}
        />
      )}

      <Dialog open={importOpen} onOpenChange={(open) => !open && setImportOpen(false)}>
        <DialogContent className="max-w-lg gap-0 p-0 sm:max-w-xl" showCloseButton>
          <div className="border-b border-border px-6 py-4">
            <DialogTitle className="text-sm font-semibold">Import premium matrix</DialogTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Paste CSV or tab-separated values. Use Age Band (e.g. 0-35) or Age From / Age To, then
              sum insured in rupees (100000, 200000) or lakhs (1, 2).
            </p>
          </div>

          <div className="px-6 py-4 space-y-3">
            {importError && (
              <p className="text-xs text-destructive flex items-center gap-1.5" role="alert">
                <AlertCircle size={14} aria-hidden /> {importError}
              </p>
            )}
            <textarea
              value={importText}
              onChange={(e) => {
                setImportText(e.target.value);
                setImportError('');
              }}
              rows={10}
              spellCheck={false}
              className="w-full font-mono text-xs px-3 py-2.5 rounded-xl border border-border bg-muted/30 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 resize-y"
              aria-label="Premium matrix CSV"
            />
            <p className="text-[11px] text-muted-foreground">
              Example: <code className="text-foreground">0-35,4852,9145,12758</code> for ages 0–35
              at ₹1L / ₹2L / ₹3L.
            </p>
          </div>
          <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="h-9 px-4 rounded-xl text-xs font-medium border border-border hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={runImport}
              className="h-9 px-4 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Import matrix
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
