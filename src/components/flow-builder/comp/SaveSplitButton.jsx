import PropTypes from 'prop-types';
import { ChevronDown, GitBranch, Save } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

const getSaveTooltipText = ({ saveAllowed, saveStatus }) => {
  if (!saveAllowed && saveStatus === 'idle') {
    return 'No changes to save';
  }

  if (saveStatus === 'saving') {
    return 'Saving…';
  }

  if (saveStatus === 'saved') {
    return 'Saved!';
  }

  return 'Save (⌘S)';
};

export function SaveSplitButton({
  saveAllowed,
  saveStatus,
  saveMenuOpen,
  setSaveMenuOpen,
  onSave,
}) {
  const saveTooltipText = getSaveTooltipText({ saveAllowed, saveStatus });

  return (
    <div className="relative flex items-center">
      <Tooltip open={saveMenuOpen ? false : undefined}>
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
            <Save size={16} className={saveStatus === 'saved' ? 'text-success' : ''} aria-hidden />
          </Button>
        </TooltipTrigger>

        <TooltipContent>{saveTooltipText}</TooltipContent>
      </Tooltip>

      <Popover open={saveMenuOpen} onOpenChange={setSaveMenuOpen}>
        <Tooltip open={saveMenuOpen ? false : undefined}>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={!saveAllowed || saveStatus === 'saving'}
                aria-label="Save options"
                className={cn(
                  'h-8 w-4 rounded-r-[6px] rounded-l-none',
                  !saveAllowed || saveStatus === 'saving'
                    ? 'cursor-not-allowed text-muted-foreground opacity-50 pointer-events-auto hover:bg-unset hover:text-unset'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                <ChevronDown size={11} aria-hidden />
              </Button>
            </PopoverTrigger>
          </TooltipTrigger>

          <TooltipContent>Save options</TooltipContent>
        </Tooltip>

        <PopoverContent
          align="end"
          sideOffset={4}
          className="w-[200px] overflow-hidden rounded-[10px] p-0"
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
        </PopoverContent>
      </Popover>
    </div>
  );
}

SaveSplitButton.propTypes = {
  saveAllowed: PropTypes.bool,
  saveStatus: PropTypes.oneOf(['idle', 'saving', 'saved']),
  saveMenuOpen: PropTypes.bool,
  setSaveMenuOpen: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
};
