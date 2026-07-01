import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Trash2 } from 'lucide-react';
import PropTypes from 'prop-types';
import { coverageColumnLabel, rupeesToLakh } from './utils';

const coverageColumnPropType = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  lakh: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
});

export default function ManageCoveragesDialog({
  open,
  columns,
  canRemove,
  onClose,
  onAdd,
  onChangeLakh,
  onRemove,
  isAdding = false,
  isDeleting = false,
}) {
  const [draftRupees, setDraftRupees] = useState({});
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (open) {
      setDraftRupees(
        Object.fromEntries(columns.map((c) => [c.id, String(Math.round(Number(c.lakh) * 100000))]))
      );
      setLocalError('');
    }
  }, [open, columns]);

  const applyRupees = (colId) => {
    const lakh = rupeesToLakh(draftRupees[colId]);
    if (!lakh || Number.isNaN(lakh) || lakh <= 0) {
      setLocalError('Enter a valid sum insured (e.g. 100000 or 1000000).');
      return;
    }
    const seen = new Set();
    for (const c of columns) {
      const val = c.id === colId ? lakh : rupeesToLakh(draftRupees[c.id] ?? c.lakh * 100000);
      if (seen.has(val)) {
        setLocalError(`${coverageColumnLabel(lakh)} is already used.`);
        return;
      }
      seen.add(val);
    }
    setLocalError('');
    onChangeLakh(colId, lakh);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md gap-0 p-0 sm:max-w-lg" showCloseButton>
        <div className="border-b border-border px-6 py-4">
          <DialogTitle className="text-sm font-semibold">Edit sum insured columns</DialogTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Enter sum insured in rupees. The premium grid columns update to match.
          </p>
        </div>
        <div className="px-6 py-4 max-h-[min(24rem,60vh)] overflow-y-auto">
          {localError && (
            <p className="mb-3 text-xs text-destructive" role="alert">
              {localError}
            </p>
          )}
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-[11px] text-muted-foreground">
                <th className="pb-2 text-left font-semibold">Sum insured (Γé╣)</th>
                <th className="pb-2 text-left font-semibold">Label</th>
                <th className="pb-2 w-16">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {columns.map((col) => (
                <tr key={col.id} className="border-b border-border/60 last:border-0">
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      min={100000}
                      step={100000}
                      value={draftRupees[col.id] ?? ''}
                      onChange={(e) => setDraftRupees((d) => ({ ...d, [col.id]: e.target.value }))}
                      onBlur={() => applyRupees(col.id)}
                      onKeyDown={(e) => e.key === 'Enter' && applyRupees(col.id)}
                      className="h-8 w-28 px-2 rounded-lg border border-border bg-background text-xs"
                      aria-label={`Sum insured in rupees for column ${col.id}`}
                    />
                  </td>
                  <td className="py-2 text-xs text-muted-foreground">
                    {coverageColumnLabel(
                      rupeesToLakh(draftRupees[col.id] ?? col.lakh * 100000) || col.lakh
                    )}
                  </td>
                  <td className="py-2 text-right">
                    {canRemove && (
                      <button
                        type="button"
                        onClick={() => onRemove(col)}
                        disabled={isDeleting}
                        className="size-8 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive inline-flex items-center justify-center disabled:opacity-50"
                        aria-label={`Remove ${coverageColumnLabel(col.lakh)}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex justify-between gap-2 border-t border-border px-6 py-4">
          <div></div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90"
          >
            Done
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

ManageCoveragesDialog.propTypes = {
  open: PropTypes.bool,
  columns: PropTypes.arrayOf(coverageColumnPropType),
  canRemove: PropTypes.bool,
  onClose: PropTypes.func,
  onAdd: PropTypes.func,
  onChangeLakh: PropTypes.func,
  onRemove: PropTypes.func,
  isAdding: PropTypes.bool,
  isDeleting: PropTypes.bool,
};
