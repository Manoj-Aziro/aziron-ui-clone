import { useEffect, useRef, useState } from 'react';
import { ChevronDown, GitBranch, Save } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function SaveSplitButton({
  saveMenuRef,
  saveAllowed,
  saveStatus,
  saveMenuOpen,
  setSaveMenuOpen,
  onSave,
}) {
  const chevronButtonRef = useRef(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (!saveMenuOpen) return;

    const updateMenuPosition = () => {
      const triggerRect = chevronButtonRef.current?.getBoundingClientRect();
      if (!triggerRect) return;

      const menuWidth = 200;
      const viewportPadding = 8;
      const left = Math.max(
        viewportPadding,
        Math.min(triggerRect.right - menuWidth, window.innerWidth - menuWidth - viewportPadding)
      );

      setMenuPosition({
        top: triggerRect.bottom + 4,
        left,
      });
    };

    updateMenuPosition();
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);

    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
    };
  }, [saveMenuOpen]);

  return (
    <div ref={saveMenuRef} className="relative flex items-center">
      <>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={!saveAllowed || saveStatus === 'saving'}
              onClick={() => saveAllowed && saveStatus !== 'saving' && onSave(false)}
              aria-label="Save"
              aria-disabled={!saveAllowed || saveStatus === 'saving'}
              className={cn(
                'size-8 rounded-l-[6px] rounded-r-none',
                !saveAllowed || saveStatus === 'saving'
                  ? '!cursor-not-allowed text-muted-foreground opacity-50 pointer-events-auto hover:bg-unset hover:text-unset'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <Save
                size={16}
                className={saveStatus === 'saved' ? 'text-success' : ''}
                aria-hidden
              />
            </Button>
          </TooltipTrigger>

          <TooltipContent>
            {!saveAllowed && saveStatus === 'idle'
              ? 'No changes to save'
              : saveStatus === 'saving'
                ? 'Saving…'
                : saveStatus === 'saved'
                  ? 'Saved!'
                  : 'Save (⌘S)'}
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              ref={chevronButtonRef}
              type="button"
              size="icon"
              variant="ghost"
              onClick={() =>
                saveAllowed && saveStatus !== 'saving' && setSaveMenuOpen((prev) => !prev)
              }
              aria-label="Save options"
              aria-disabled={!saveAllowed || saveStatus === 'saving'}
              className={cn(
                'h-8 w-4 rounded-r-[6px] rounded-l-none',
                !saveAllowed || saveStatus === 'saving'
                  ? 'cursor-not-allowed text-muted-foreground opacity-50 pointer-events-auto hover:bg-unset hover:text-unset'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <ChevronDown size={11} aria-hidden />
            </Button>
          </TooltipTrigger>

          <TooltipContent>Save options</TooltipContent>
        </Tooltip>
      </>
      {saveMenuOpen && (
        <div
          className="fixed z-[2147483647] w-[200px] overflow-hidden rounded-[10px] border border-border bg-popover py-1 shadow-xl"
          style={{ top: menuPosition.top, left: menuPosition.left }}
        >
          <button
            type="button"
            onClick={() => {
              setSaveMenuOpen(false);
              onSave(false);
            }}
            className="flex w-full items-start gap-3 px-3 py-2 text-left transition-colors hover:bg-muted"
          >
            <Save size={16} className="mt-0.5 shrink-0 text-muted-foreground" />
            <span className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-foreground">Save</span>
              <span className="text-[10px] leading-snug text-muted-foreground">
                Overwrite current version
              </span>
            </span>
            <kbd className="ml-auto shrink-0 rounded bg-muted px-1.5 py-0.5 text-[9px] font-mono text-muted-foreground">
              ⌘S
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => {
              setSaveMenuOpen(false);
              onSave(true);
            }}
            className="flex w-full items-start gap-3 px-3 py-2 text-left transition-colors hover:bg-muted"
          >
            <GitBranch size={13} className="mt-0.5 shrink-0 text-muted-foreground" />
            <span className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-foreground">Save as new version</span>
              <span className="text-[10px] leading-snug text-muted-foreground">
                Creates a history checkpoint
              </span>
            </span>
            <kbd className="ml-auto shrink-0 rounded bg-muted px-1.5 py-0.5 text-[9px] font-mono text-muted-foreground">
              ⌘⇧S
            </kbd>
          </button>
        </div>
      )}
    </div>
  );
}
