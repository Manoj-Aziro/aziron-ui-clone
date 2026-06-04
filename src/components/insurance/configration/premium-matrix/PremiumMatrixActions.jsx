import { Upload, Plus } from 'lucide-react';
import EditSaveActions from './EditSaveActions';

export default function PremiumMatrixActions({
  editing,
  dirty,
  savedFlash,
  addBandMode,
  saveDisabled,
  onEdit,
  onCancel,
  onSave,
  onImport,
  onManageCoverages,
  onAddBand,
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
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
      </>
    </div>
  );
}
