import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LayoutTemplate, PenLine, Plus, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

export function CreateFlowDropdown({
  onCreateFlow,
  onImportFlow,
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
        className={cn('gap-1.5', variant === 'prominent' && 'w-full')}
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <Plus className="size-4" />
        {buttonLabel}
        <ChevronDown className="size-4 opacity-70" aria-hidden />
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
          <Separator className="my-1" />
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground"
            onClick={() => {
              setOpen(false);
              onImportFlow?.();
            }}
          >
            <span className="mt-0.5 flex size-8 flex-shrink-0 items-center justify-center rounded-md bg-muted">
              <Upload className="size-4 text-muted-foreground" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium text-foreground">Import from file</span>
              <span className="text-xs leading-snug text-muted-foreground">
                Upload a JSON flow config.
              </span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
