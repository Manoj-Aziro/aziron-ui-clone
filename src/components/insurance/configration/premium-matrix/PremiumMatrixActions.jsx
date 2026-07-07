import { Upload, Save, X, Loader2 } from 'lucide-react';
import PropTypes from 'prop-types';

export default function PremiumMatrixActions({
  editing,
  onEdit,
  onSave,
  onCancel,
  saveDisabled,
  saving,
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
            disabled={saving}
            className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors disabled:opacity-50"
          >
            <Upload size={13} aria-hidden /> Import spreadsheet
          </button>

          <button
            type="button"
            onClick={onSave}
            disabled={saveDisabled}
            className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {saving ? (
              <Loader2 size={13} aria-hidden className="animate-spin" />
            ) : (
              <Save size={13} aria-hidden />
            )}
            Save
          </button>

          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors disabled:opacity-50"
          >
            <X size={13} aria-hidden /> Cancel
          </button>
        </>
      )}
    </div>
  );
}

PremiumMatrixActions.propTypes = {
  addBandMode: PropTypes.bool,
  addCoverageMode: PropTypes.bool,
  editing: PropTypes.bool,
  onCancel: PropTypes.func,
  onEdit: PropTypes.func,
  onImport: PropTypes.func,
  onSave: PropTypes.func,
  saveDisabled: PropTypes.bool,
  saving: PropTypes.bool,
};
