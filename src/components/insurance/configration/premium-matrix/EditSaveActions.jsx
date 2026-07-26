import { CheckCircle2, Edit2, Save, X } from 'lucide-react';
import PropTypes from 'prop-types';

export default function EditSaveActions({
  editing,
  saved,
  onEdit,
  onCancel,
  onSave,
  saveDisabled,
}) {
  if (editing) {
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
        >
          <X size={13} aria-hidden /> Cancel
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saveDisabled}
          className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          <Save size={13} aria-hidden /> Save
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      {saved && (
        <span className="flex items-center gap-1 text-xs text-success">
          <CheckCircle2 size={13} aria-hidden /> Changes saved
        </span>
      )}
      <button
        type="button"
        onClick={onEdit}
        className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
      >
        <Edit2 size={13} aria-hidden /> Edit
      </button>
    </div>
  );
}

EditSaveActions.propTypes = {
  editing: PropTypes.bool,
  saved: PropTypes.bool,
  onEdit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  saveDisabled: PropTypes.bool,
};
