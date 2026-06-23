import { Calendar } from 'lucide-react';

import { cn } from '@/lib/utils';

const isPickerInputType = (type) => type === 'date' || type === 'month';

function Input({ ref, className, type, onClick, isError = false, ...props }) {
  const handleClick = (event) => {
    onClick?.(event);
    if (event.defaultPrevented || !isPickerInputType(type)) return;

    const input = event.currentTarget;
    if (typeof input.showPicker === 'function') {
      try {
        input.showPicker();
      } catch {
        // ignore picker errors for unsupported browsers/input states
      }
    }
  };

  const inputElement = (
    <input
      type={type}
      className={cn(
        'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
        isPickerInputType(type) &&
          'peer cursor-pointer pr-10 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0',
        isError &&
          'border-destructive focus-visible:ring-0 focus-visible:ring-destructive text-destructive placeholder:text-destructive',
        className
      )}
      ref={ref}
      onClick={handleClick}
      {...props}
    />
  );

  if (!isPickerInputType(type)) {
    return inputElement;
  }

  return (
    <div className="relative">
      {inputElement}
      <div
        className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
        role="button"
        tabIndex={0}
        aria-label="Open picker"
        onClick={(e) => {
          e.preventDefault();
          const input = e.currentTarget.previousElementSibling;
          if (input && typeof input.showPicker === 'function') {
            try {
              input.showPicker();
            } catch {
              // ignore picker errors for unsupported browsers/input states
            }
          }
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;

          event.preventDefault();
          const input = event.currentTarget.previousElementSibling;
          if (input && typeof input.showPicker === 'function') {
            try {
              input.showPicker();
            } catch {
              // ignore picker errors for unsupported browsers/input states
            }
          }
        }}
      >
        <Calendar
          aria-hidden="true"
          className="h-4 w-4 text-muted-foreground peer-disabled:opacity-50"
        />
      </div>
    </div>
  );
}
Input.displayName = 'Input';

export { Input };
