import PropTypes from 'prop-types';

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

MatrixNumInput.propTypes = {
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onChange: PropTypes.func.isRequired,
  ariaLabel: PropTypes.string,
  placeholder: PropTypes.string,
  align: PropTypes.oneOf(['left', 'right']),
  className: PropTypes.string,
  disabled: PropTypes.bool,
  onKeyDown: PropTypes.func,
  onBlur: PropTypes.func,
};
