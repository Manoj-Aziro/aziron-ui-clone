import { Check, Edit2, X } from 'lucide-react';
import PropTypes from 'prop-types';
import MatrixNumInput from './MatrixNumInput';
import { cn } from '@/lib/utils';

export default function AgeBandCell({
  band,
  editing = false,
  dimmed = false,
  showEditButton = true,
  onStartEdit = () => {},
  onSave = () => {},
  onCancel = () => {},
  onChange = () => {},
}) {
  if (editing) {
    return (
      <div className="flex items-center gap-1">
        <MatrixNumInput
          value={band.ageFrom}
          onChange={(v) => onChange({ ageFrom: v === '' ? '' : Number(v) })}
          ariaLabel="Minimum age"
          placeholder="Min"
          align="left"
          className="w-12 min-w-0"
        />
        <span className="text-xs text-muted-foreground" aria-hidden>
          –
        </span>
        <MatrixNumInput
          value={band.ageTo}
          onChange={(v) => onChange({ ageTo: v === '' ? '' : Number(v) })}
          ariaLabel="Maximum age"
          placeholder="Max"
          align="left"
          className="w-12 min-w-0"
        />
        <span className="text-[10px] text-muted-foreground">yrs</span>
        <button
          type="button"
          onClick={onSave}
          className="size-7 rounded-md bg-success/10 text-success flex items-center justify-center ml-0.5"
          aria-label="Save age band"
        >
          <Check size={11} />
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="size-7 rounded-md bg-muted text-muted-foreground flex items-center justify-center"
          aria-label="Cancel"
        >
          <X size={11} />
        </button>
      </div>
    );
  }

  return (
    <div
      className={cn('flex items-center justify-between gap-2 min-w-[7rem]', dimmed && 'opacity-50')}
    >
      <span className="text-xs font-semibold text-foreground tabular-nums whitespace-nowrap">
        {band.ageFrom}–{band.ageTo} yrs
      </span>
      {showEditButton && (
        <button
          type="button"
          onClick={onStartEdit}
          className="size-7 rounded-md text-muted-foreground hover:bg-primary/10 hover:text-primary flex items-center justify-center shrink-0"
          aria-label={`Edit age band ${band.ageFrom}–${band.ageTo}`}
        >
          <Edit2 size={11} />
        </button>
      )}
    </div>
  );
}

const ageValueType = PropTypes.oneOfType([PropTypes.number, PropTypes.string]);

AgeBandCell.propTypes = {
  band: PropTypes.shape({
    ageFrom: ageValueType.isRequired,
    ageTo: ageValueType.isRequired,
  }).isRequired,
  dimmed: PropTypes.bool,
  editing: PropTypes.bool,
  onCancel: PropTypes.func,
  onChange: PropTypes.func,
  onSave: PropTypes.func,
  onStartEdit: PropTypes.func,
  showEditButton: PropTypes.bool,
};
