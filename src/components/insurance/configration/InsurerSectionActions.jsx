import PropTypes from 'prop-types';
import { X, Save, Edit2, CheckCircle2, Loader2 } from 'lucide-react';

export default function InsurerSectionActions({
  editing,
  saved,
  isSaving,
  onStartEdit,
  onCancelEdit,
  onSave,
}) {
  if (editing) {
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={isSaving}
          onClick={onCancelEdit}
          className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <X size={13} />
          <span>Cancel</span>
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={onSave}
          className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSaving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
          <span>{isSaving ? 'Saving…' : 'Save'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {saved && (
        <span className="flex items-center gap-1 text-xs text-success">
          <CheckCircle2 size={13} />
          <span>Changes saved</span>
        </span>
      )}
      <button
        type="button"
        onClick={onStartEdit}
        className="flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
      >
        <Edit2 size={13} />
        <span>Edit</span>
      </button>
    </div>
  );
}

InsurerSectionActions.propTypes = {
  editing: PropTypes.bool,
  isSaving: PropTypes.bool,
  onCancelEdit: PropTypes.func,
  onSave: PropTypes.func,
  onStartEdit: PropTypes.func,
  saved: PropTypes.bool,
};
