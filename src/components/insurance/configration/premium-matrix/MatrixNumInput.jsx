import { cn } from '@/lib/utils';

export default function MatrixNumInput({
  value,
  onChange,
  ariaLabel,
  placeholder,
  align = 'right',
  className,
  disabled,
  onKeyDown,
  onBlur,
}) {
  return (
    <input
      type="number"
      value={value ?? ''}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      placeholder={placeholder}
      className={cn(
        'h-8 min-w-[4.5rem] px-2 rounded-lg border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60 w-full disabled:cursor-not-allowed',
        align === 'right' ? 'text-right w-full' : 'text-left',
        className
      )}
    />
  );
}
