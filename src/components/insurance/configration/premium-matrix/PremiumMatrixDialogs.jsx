import { AlertCircle } from 'lucide-react';
import PropTypes from 'prop-types';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { DISCARD_CHANGES_DIALOG } from './utils';

const deleteTargetShape = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  label: PropTypes.string.isRequired,
});

export default function PremiumMatrixDialogs({
  confirmCancel,
  onConfirmCancel,
  onDismissCancel,
  confirmDeleteBand,
  onConfirmDeleteBand,
  onDismissDeleteBand,
  confirmDeleteColumn,
  onConfirmDeleteColumn,
  onDismissDeleteColumn,
  isDeletingColumn = false,
  importOpen,
  importText,
  importError,
  onImportTextChange,
  onImportErrorClear,
  onRunImport,
  onCloseImport,
}) {
  return (
    <>
      <ConfirmDialog
        open={!!confirmCancel}
        onClose={onDismissCancel}
        onConfirm={onConfirmCancel}
        {...DISCARD_CHANGES_DIALOG}
      />

      <ConfirmDialog
        open={!!confirmDeleteBand}
        onClose={onDismissDeleteBand}
        onConfirm={() => onConfirmDeleteBand(confirmDeleteBand?.id)}
        title="Delete age band?"
        description={
          confirmDeleteBand
            ? `Remove the age band ${confirmDeleteBand.label}? Employees in that range won't have a premium until you add a new band.`
            : ''
        }
        confirmText="Delete"
      />

      <ConfirmDialog
        open={!!confirmDeleteColumn}
        onClose={onDismissDeleteColumn}
        onConfirm={() => onConfirmDeleteColumn(confirmDeleteColumn?.id)}
        title="Remove coverage column?"
        description={
          confirmDeleteColumn
            ? `Remove ${confirmDeleteColumn.label} coverage from the matrix? Premiums in that column will be deleted.`
            : ''
        }
        confirmText="Remove"
        loading={isDeletingColumn}
      />

      <Dialog open={importOpen} onOpenChange={(open) => !open && onCloseImport()}>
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
                onImportTextChange(e.target.value);
                onImportErrorClear();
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
              onClick={onCloseImport}
              className="h-9 px-4 rounded-xl text-xs font-medium border border-border hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onRunImport}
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

PremiumMatrixDialogs.propTypes = {
  confirmCancel: PropTypes.oneOfType([PropTypes.bool, PropTypes.object]),
  confirmDeleteBand: deleteTargetShape,
  confirmDeleteColumn: deleteTargetShape,
  importError: PropTypes.string,
  importOpen: PropTypes.bool,
  importText: PropTypes.string,
  isDeletingColumn: PropTypes.bool,
  onCloseImport: PropTypes.func.isRequired,
  onConfirmCancel: PropTypes.func.isRequired,
  onConfirmDeleteBand: PropTypes.func.isRequired,
  onConfirmDeleteColumn: PropTypes.func.isRequired,
  onDismissCancel: PropTypes.func.isRequired,
  onDismissDeleteBand: PropTypes.func.isRequired,
  onDismissDeleteColumn: PropTypes.func.isRequired,
  onImportErrorClear: PropTypes.func.isRequired,
  onImportTextChange: PropTypes.func.isRequired,
  onRunImport: PropTypes.func.isRequired,
};
