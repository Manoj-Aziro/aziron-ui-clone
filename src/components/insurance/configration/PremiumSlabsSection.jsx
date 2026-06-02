import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@/lib/react-query-shim';
import { FileSpreadsheet, Plus, Edit2, Trash2, X, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { SectionCard } from './SectionCard';
import { defaultNewSlab, fmtINR } from './utils';
import { fetchPremiumSlabs, updatePremiumSlabs } from './api-premium-slabs';

const SLABS_QUERY_KEY = ['premium-slabs'];

function numInput(val, onChange, { placeholder, align = 'right' } = {}) {
  return (
    <input
      type="number"
      value={val}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={cn(
        'w-full h-8 px-2 rounded-lg border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30',
        align === 'right' ? 'text-right' : 'text-left'
      )}
    />
  );
}

function getNextId(slabs) {
  if (!slabs || slabs.length === 0) return 1;
  return Math.max(...slabs.map((s) => s.id)) + 1;
}

export function PremiumSlabsSection() {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState({});
  const [addMode, setAddMode] = useState(false);
  const [newSlab, setNewSlab] = useState({ ageFrom: '', ageTo: '', premium: '' });

  const {
    data: slabs,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: SLABS_QUERY_KEY,
    queryFn: fetchPremiumSlabs,
  });

  const mutation = useMutation({
    mutationFn: updatePremiumSlabs,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SLABS_QUERY_KEY });
    },
  });

  const startEdit = (slab) => {
    setEditingId(slab.id);
    setDraft({ ...slab });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft({});
  };

  const saveEdit = () => {
    if (!slabs) return;
    const updated = slabs.map((r) => (r.id === editingId ? { ...draft, id: editingId } : r));
    mutation.mutate(updated);
    setEditingId(null);
  };

  const deleteSlab = (id) => {
    if (!slabs) return;
    const updated = slabs.filter((r) => r.id !== id);
    mutation.mutate(updated);
  };

  const addSlab = () => {
    if (!slabs) return;
    const updated = [
      ...slabs,
      {
        ...newSlab,
        id: getNextId(slabs),
        ageFrom: +newSlab.ageFrom,
        ageTo: +newSlab.ageTo,
        premium: +newSlab.premium,
      },
    ];
    mutation.mutate(updated);
    setNewSlab(defaultNewSlab(updated));
    setAddMode(false);
  };

  const openAddSlab = () => {
    setNewSlab(defaultNewSlab(slabs ?? []));
    setAddMode(true);
  };

  const cancelAdd = () => {
    setAddMode(false);
    setNewSlab(defaultNewSlab(slabs ?? []));
  };

  const isMutating = mutation.isPending;

  return (
    <SectionCard
      icon={FileSpreadsheet}
      title="Premium by age"
      subtitle="Annual employee premium (₹) for each age band. Ages at range ends are included."
      action={
        !isLoading && !isError ? (
          <button
            onClick={openAddSlab}
            disabled={addMode || isMutating}
            className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold bg-primary/10 text-primary border border-primary/25 hover:bg-primary/20 transition-colors disabled:opacity-40"
          >
            <Plus size={13} /> Add age band
          </button>
        ) : null
      }
    >
      {isError && (
        <div className="flex flex-col items-center justify-center py-10 gap-2">
          <p className="text-sm text-destructive">
            {error?.message || 'Failed to load premium slabs.'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {!isError && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  {['Age band', 'Annual premium (₹)', ''].map((h, i) => (
                    <th
                      key={i}
                      scope="col"
                      className={cn(
                        'px-4 py-2.5 text-[11px] font-semibold text-muted-foreground whitespace-nowrap',
                        i === 2 ? 'text-right pr-4' : i === 0 ? 'text-left' : 'text-right'
                      )}
                    >
                      {i === 2 ? <span className="sr-only">Actions</span> : h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {isLoading &&
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b border-border last:border-0">
                      <td className="px-4 py-3">
                        <Skeleton className="h-4 w-24 rounded-md bg-secondary" />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Skeleton className="h-4 w-20 rounded-md bg-secondary ml-auto" />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Skeleton className="h-4 w-16 rounded-md bg-secondary ml-auto" />
                      </td>
                    </tr>
                  ))}

                {slabs?.map((slab) => {
                  const isEditing = editingId === slab.id;
                  return (
                    <tr
                      key={slab.id}
                      className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors"
                    >
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            {numInput(
                              draft.ageFrom,
                              (v) => setDraft((d) => ({ ...d, ageFrom: v })),
                              { placeholder: 'Min age', align: 'left' }
                            )}
                            <span className="text-xs text-muted-foreground">–</span>
                            {numInput(draft.ageTo, (v) => setDraft((d) => ({ ...d, ageTo: v })), {
                              placeholder: 'Max age',
                              align: 'left',
                            })}
                            <span className="text-xs text-muted-foreground">yrs</span>
                          </div>
                        ) : (
                          <span className="text-xs font-semibold text-foreground">
                            {slab.ageFrom}–{slab.ageTo} yrs
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isEditing ? (
                          numInput(draft.premium, (v) => setDraft((d) => ({ ...d, premium: v })), {
                            placeholder: 'Amount',
                          })
                        ) : (
                          <span className="text-xs text-foreground">{fmtINR(slab.premium)}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isEditing ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={saveEdit}
                              aria-label="Save age band"
                              className="size-7 rounded-lg bg-success/10 text-success flex items-center justify-center hover:bg-success/20 transition-colors"
                            >
                              <Check size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              aria-label="Cancel editing"
                              className="size-7 rounded-lg bg-muted text-muted-foreground flex items-center justify-center hover:bg-border transition-colors"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEdit(slab)}
                              aria-label={`Edit age band ${slab.ageFrom}–${slab.ageTo}`}
                              className="size-7 rounded-lg bg-muted text-muted-foreground flex items-center justify-center hover:bg-primary/10 hover:text-primary transition-colors"
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteSlab(slab.id)}
                              aria-label={`Delete age band ${slab.ageFrom}–${slab.ageTo}`}
                              className="size-7 rounded-lg bg-muted text-muted-foreground flex items-center justify-center hover:bg-destructive/10 hover:text-destructive transition-colors"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {/* Add row */}
                {addMode && (
                  <tr className="border-b border-primary/20 bg-primary/5">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {numInput(
                          newSlab.ageFrom,
                          (v) => setNewSlab((d) => ({ ...d, ageFrom: v })),
                          { placeholder: 'Min age', align: 'left' }
                        )}
                        <span className="text-xs text-muted-foreground">–</span>
                        {numInput(newSlab.ageTo, (v) => setNewSlab((d) => ({ ...d, ageTo: v })), {
                          placeholder: 'Max age',
                          align: 'left',
                        })}
                        <span className="text-xs text-muted-foreground">yrs</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {numInput(newSlab.premium, (v) => setNewSlab((d) => ({ ...d, premium: v })), {
                        placeholder: 'e.g. 45000',
                      })}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={addSlab}
                          aria-label="Save new age band"
                          className="size-7 rounded-lg bg-success/10 text-success flex items-center justify-center hover:bg-success/20 transition-colors"
                        >
                          <Check size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={cancelAdd}
                          aria-label="Cancel new age band"
                          className="size-7 rounded-lg bg-muted text-muted-foreground flex items-center justify-center hover:bg-border transition-colors"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-muted-foreground mt-3">
            All amounts are annual premiums in Indian rupees (INR).
          </p>
        </>
      )}
    </SectionCard>
  );
}
