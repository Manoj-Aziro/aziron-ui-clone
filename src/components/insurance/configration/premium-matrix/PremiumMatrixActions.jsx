import { Upload, Save, X } from 'lucide-react';

export default function PremiumMatrixActions({
  editing,
  onEdit,
  onSave,
  onCancel,
  saveDisabled,
  addBandMode,
  addCoverageMode,
  onImport,
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {!editing && (
        <button
          type="button"
          onClick={onEdit}
          disabled={addBandMode || addCoverageMode}
          className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors disabled:opacity-40"
        >
          Edit
        </button>
      )}

      {editing && (
        <>
          <button
            type="button"
            onClick={onImport}
            className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
          >
            <Upload size={13} aria-hidden /> Import spreadsheet
          </button>

          <button
            type="button"
            onClick={onSave}
            disabled={saveDisabled}
            className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            <Save size={13} aria-hidden /> Save
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
          >
            <X size={13} aria-hidden /> Cancel
          </button>
        </>
      )}
    </div>
  );
}
