import * as React from 'react';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChevronDown } from 'lucide-react';

const SelectContext = React.createContext(null);

export function Select({ value, defaultValue, onValueChange, children, disabled }) {
  const [open, setOpen] = React.useState(false);
  const [internalValue, setInternalValue] = React.useState(defaultValue ?? '');
  const triggerRef = React.useRef(null);
  const resizeObserverRef = React.useRef(null);
  const [triggerWidth, setTriggerWidth] = React.useState(undefined);

  const updateTriggerWidth = React.useCallback((el) => {
    const next = el ? el.offsetWidth : undefined;
    setTriggerWidth((current) => (current === next ? current : next));
  }, []);

  const registerTrigger = React.useCallback((el) => {
    if (triggerRef.current === el) {
      updateTriggerWidth(el);
      return;
    }

    resizeObserverRef.current?.disconnect();
    triggerRef.current = el;
    updateTriggerWidth(el);

    if (el && typeof ResizeObserver !== 'undefined') {
      const resizeObserver = new ResizeObserver(() => updateTriggerWidth(el));
      resizeObserver.observe(el);
      resizeObserverRef.current = resizeObserver;
    } else {
      resizeObserverRef.current = null;
    }
  }, [updateTriggerWidth]);

  React.useEffect(() => {
    return () => resizeObserverRef.current?.disconnect();
  }, []);

  const isControlled = value !== undefined;
  const currentValue = isControlled ? value : internalValue;

  const setValue = React.useCallback(
    (val) => {
      setOpen(false);
      if (!isControlled) setInternalValue(val);
      onValueChange?.(val);
    },
    [isControlled, onValueChange]
  );

  const context = React.useMemo(
    () => ({
      open,
      setOpen,
      value: currentValue,
      setValue,
      disabled,
      registerTrigger,
      triggerWidth,
    }),
    [open, currentValue, setValue, disabled, registerTrigger, triggerWidth]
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
        ref={(node) => {
          // attach to internal register and forwarded ref
          ctx.registerTrigger?.(node);
          if (typeof ref === 'function') ref(node);
          else if (ref) ref.current = node;
        }}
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

export function SelectContent({
  children,
  fixedContent,
  sideOffset = 4,
  className,
  style: contentStyle,
  ...props
}) {
  const scrollRef = React.useRef(null);

  const handleWheel = (e) => {
    if (scrollRef.current) {
      e.stopPropagation();
      scrollRef.current.scrollTop += e.deltaY;
    }
  };

  const ctx = React.useContext(SelectContext);
  const style = { ...contentStyle };
  if (ctx?.triggerWidth) style['--trigger-width'] = `${ctx.triggerWidth}px`;

  return (
    <PopoverContent
      className={cn('w-[var(--trigger-width,16rem)] p-0', className)}
      align="start"
      sideOffset={sideOffset}
      style={{ zIndex: 400, ...style }}
      onWheel={handleWheel}
      {...props}
    >
      {fixedContent}
      <div ref={scrollRef} className="max-h-64 overflow-y-auto py-0">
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

export function SelectItem({
  value,
  children,
  disabled,
  className,
  contentClassName,
  onClick,
  ...props
}) {
  const ctx = React.useContext(SelectContext);
  const selected = ctx.value === value;
  return (
    <button
      type="button"
      disabled={disabled}
      className={cn(
        'flex w-full items-center gap-3 px-3 py-2 text-sm cursor-pointer',
        selected ? 'bg-accent text-accent-foreground' : 'hover:bg-muted',
        disabled ? 'opacity-50 cursor-not-allowed' : '',
        className
      )}
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) ctx.setValue(value);
      }}
    >
      <span className={cn('truncate', contentClassName)}>{children}</span>
    </button>
  );
}
