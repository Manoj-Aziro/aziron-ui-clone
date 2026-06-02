import { forwardRef, useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { formatMatrixPremiumInr, parseMatrixPremiumInput } from './utils';

const MatrixPremiumInput = forwardRef(function MatrixPremiumInput(
  { value, onChange, ariaLabel, disabled, onEnterDown },
  ref
) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState('');

  useEffect(() => {
    if (!focused) {
      setText(value === '' || value == null ? '' : formatMatrixPremiumInr(value));
    }
  }, [value, focused]);

  return (
    <input
      ref={ref}
      type="text"
      inputMode="numeric"
      disabled={disabled}
      aria-label={ariaLabel}
      value={focused ? text : value === '' || value == null ? '' : formatMatrixPremiumInr(value)}
      onFocus={() => {
        setFocused(true);
        setText(value === '' || value == null ? '' : String(value));
      }}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        setFocused(false);
        const parsed = parseMatrixPremiumInput(text);
        onChange(parsed === '' ? '' : parsed);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          onEnterDown?.();
        }
      }}
      placeholder="₹0"
      className={cn(
        'h-8 min-w-[4.5rem] w-full px-2 rounded-lg border border-border bg-background text-xs text-foreground text-right tabular-nums placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60 disabled:cursor-not-allowed'
      )}
    />
  );
});

export default MatrixPremiumInput;
