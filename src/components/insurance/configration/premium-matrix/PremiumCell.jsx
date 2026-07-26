import PropTypes from 'prop-types';
import { useState, useRef, useLayoutEffect } from 'react';
import { Check, Edit2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatMatrixPremiumInr, parseMatrixPremiumInput } from './utils';

export default function PremiumCell({ value, readOnly, onSave, ariaLabel }) {
  const [isEditing, setIsEditing] = useState(false);
  const [text, setText] = useState('');
  const inputRef = useRef(null);
  const isEditable = readOnly ? false : true;

  const handleStartEdit = () => {
    if (readOnly) return;
    setText(value === '' || value == null ? '' : String(value));
    setIsEditing(true);
  };

  useLayoutEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleSave = () => {
    const parsed = parseMatrixPremiumInput(text);
    onSave(parsed === '' ? '' : parsed);
    setIsEditing(false);
    setText('');
  };

  const handleCancel = () => {
    setIsEditing(false);
    setText('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleCancel();
    }
  };

  if (isEditing) {
    return (
      <div className="flex items-center gap-1">
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          aria-label={ariaLabel}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="0"
          className={cn(
            'h-8 min-w-0 flex-1 px-1.5 rounded-lg border border-border bg-background text-xs text-foreground text-right tabular-nums placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30'
          )}
        />
        <button
          type="button"
          onClick={handleSave}
          className="size-7 rounded-md bg-success/10 text-success flex items-center justify-center shrink-0"
          aria-label="Save"
        >
          <Check size={11} />
        </button>
        <button
          type="button"
          onClick={handleCancel}
          className="size-7 rounded-md bg-muted text-muted-foreground flex items-center justify-center shrink-0"
          aria-label="Cancel"
        >
          <X size={11} />
        </button>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex items-center justify-end gap-1',
        isEditable && 'cursor-pointer hover:bg-muted/20 rounded-md px-1 -mx-1 py-0.5 -my-0.5'
      )}
      onDoubleClick={isEditable ? handleStartEdit : undefined}
    >
      <span className="text-xs text-right tabular-nums text-foreground pr-1">
        {formatMatrixPremiumInr(value) || '—'}
      </span>
      {isEditable && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleStartEdit();
          }}
          className="size-7 rounded-md text-muted-foreground hover:bg-primary/10 hover:text-primary flex items-center justify-center shrink-0"
          aria-label="Edit premium"
        >
          <Edit2 size={11} />
        </button>
      )}
    </div>
  );
}

PremiumCell.propTypes = {
  ariaLabel: PropTypes.string,
  onSave: PropTypes.func,
  readOnly: PropTypes.bool,
  value: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
};
