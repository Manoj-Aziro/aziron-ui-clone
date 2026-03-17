import * as React from 'react';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChevronDown } from 'lucide-react';

const SelectContext = React.createContext(null);

export function Select({ value, defaultValue, onValueChange, children, disabled }) {
  const [open, setOpen] = React.useState(false);
  const [internalValue, setInternalValue] = React.useState(defaultValue ?? '');

  const isControlled = value !== undefined;
  const currentValue = isControlled ? value : internalValue;

  const setValue = React.useCallback(
    (val) => {
      if (!isControlled) setInternalValue(val);
      onValueChange?.(val);
      setOpen(false);
    },
    [isControlled, onValueChange]
  );

  const context = React.useMemo(
    () => ({ open, setOpen, value: currentValue, setValue, disabled }),
    [open, currentValue, setValue, disabled]
  );

  return (
    <SelectContext.Provider value={context}>
      <Popover open={open} onOpenChange={setOpen}>
        {children}
      </Popover>
    </SelectContext.Provider>
  );
}

export const SelectTrigger = React.forwardRef(function SelectTrigger(
  { className, children, showChevron = false, isError = false, ...props },
  ref
) {
  const ctx = React.useContext(SelectContext);
  return (
    <PopoverTrigger asChild>
      <button
        ref={ref}
        type="button"
        disabled={ctx.disabled}
        className={cn(
          'flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-sm shadow-sm',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          'data-[state=open]:ring-2',
          'active:outline-none',
        isError &&
          'border-destructive focus-visible:ring-0 focus-visible:ring-destructive text-destructive placeholder:text-destructive',
        className
        )}
        {...props}
      >
        {children}
        {showChevron && <ChevronDown className="h-4 w-4 opacity-50" />}
      </button>
    </PopoverTrigger>
  );
});

export function SelectValue({ placeholder, children }) {
  const ctx = React.useContext(SelectContext);
  const hasChildrenValue = children !== undefined && children !== null && children !== '';
  const resolvedValue = hasChildrenValue ? children : ctx.value || placeholder;
  return <span className={cn('truncate text-left')}>{resolvedValue}</span>;
}

export function SelectContent({ children, sideOffset = 4, ...props }) {
  const scrollRef = React.useRef(null);

  const handleWheel = (e) => {
    if (scrollRef.current) {
      e.stopPropagation();
      scrollRef.current.scrollTop += e.deltaY;
    }
  };

  return (
    <PopoverContent
      className="w-[var(--trigger-width,16rem)] p-0"
      align="start"
      sideOffset={sideOffset}
      style={{ zIndex: 400 }}
      onWheel={handleWheel}
      {...props}
    >
      <div ref={scrollRef} className="max-h-64 overflow-y-auto py-1">
        {children}
      </div>
    </PopoverContent>
  );
}

export function SelectGroup({ children }) {
  return <div className="py-1">{children}</div>;
}

export function SelectLabel({ children }) {
  return <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">{children}</div>;
}

export function SelectItem({ value, children, disabled }) {
  const ctx = React.useContext(SelectContext);
  const selected = ctx.value === value;
  return (
    <button
      type="button"
      disabled={disabled}
      className={cn(
        'flex w-full items-center gap-2 px-2 py-2 text-sm cursor-pointer',
        selected ? 'bg-accent text-accent-foreground' : 'hover:bg-muted',
        disabled ? 'opacity-50 cursor-not-allowed' : ''
      )}
      onClick={() => ctx.setValue(value)}
    >
      <span className="truncate">{children}</span>
    </button>
  );
}
