import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronDown, LayoutTemplate, PenLine, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function CreateFlowDropdown({
  onCreateFlow,
  variant = 'toolbar',
  buttonLabel = 'Create Flow',
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const onDoc = (event) => {
      if (ref.current && !ref.current.contains(event.target)) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const choose = (mode) => {
    setOpen(false);
    onCreateFlow?.(mode);
  };

  return (
    <div
      className={cn('relative', variant === 'toolbar' ? 'flex-shrink-0' : 'w-full max-w-sm')}
      ref={ref}
    >
      <Button
        type="button"
        className={cn(
          'group/cta gap-1.5 transition-all duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0',
          'hover:shadow-[0_4px_12px_-2px_color-mix(in_oklch,var(--primary)_45%,transparent)]',
          variant === 'prominent' && 'w-full'
        )}
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <Plus
          className="size-4 transition-transform duration-200 ease-out group-hover/cta:rotate-90"
          aria-hidden
        />
        {buttonLabel}
        <ChevronDown
          className={cn(
            'size-4 opacity-70 transition-transform duration-200',
            open && 'rotate-180'
          )}
          aria-hidden
        />
      </Button>
      {open && (
        <div
          role="menu"
          className={cn(
            'absolute z-50 mt-1.5 min-w-[260px] overflow-hidden rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg',
            variant === 'toolbar' ? 'right-0' : 'left-0 right-0'
          )}
        >
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
            onClick={() => choose('scratch')}
          >
            <span className="mt-0.5 flex size-8 flex-shrink-0 items-center justify-center rounded-md bg-muted">
              <PenLine className="size-4 text-muted-foreground" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium text-foreground">Start from scratch</span>
              <span className="text-xs leading-snug text-muted-foreground">
                Empty canvas — add nodes one at a time.
              </span>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled
            className="flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed"
            onClick={() => choose('template')}
          >
            <span className="mt-0.5 flex size-8 flex-shrink-0 items-center justify-center rounded-md bg-muted">
              <LayoutTemplate className="size-4 text-muted-foreground" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium text-foreground">Choose from template</span>
              <span className="text-xs leading-snug text-muted-foreground">
                Starter layouts you can customize.
              </span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

CreateFlowDropdown.propTypes = {
  onCreateFlow: PropTypes.func,
  variant: PropTypes.oneOf(['toolbar', 'prominent']),
  buttonLabel: PropTypes.string,
};
