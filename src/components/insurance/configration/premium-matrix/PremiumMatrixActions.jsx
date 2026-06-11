import { Upload, Plus, Save, X } from 'lucide-react';

export default function PremiumMatrixActions({
  editing,
  onEdit,
  onSave,
  onCancel,
  saveDisabled,
  addBandMode,
  onImport,
  onAddBand,
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {!editing && (
        <button
          type="button"
          onClick={onEdit}
          className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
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
            onClick={onAddBand}
            disabled={addBandMode}
            className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold bg-primary/10 text-primary border border-primary/25 hover:bg-primary/20 transition-colors disabled:opacity-40"
          >
            <Plus size={13} aria-hidden /> Add age band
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
