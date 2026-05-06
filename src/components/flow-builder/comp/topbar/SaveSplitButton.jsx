import { useEffect, useRef, useState } from 'react';
import { ChevronDown, GitBranch, Save } from 'lucide-react';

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
      <button
        type="button"
        disabled={!saveAllowed || saveStatus === 'saving'}
        onClick={() => onSave(false)}
        title={
          !saveAllowed && saveStatus === 'idle'
            ? 'No changes to save'
            : saveStatus === 'saving'
              ? 'Saving…'
              : saveStatus === 'saved'
                ? 'Saved!'
                : 'Save (⌘S)'
        }
        className={`flex size-8 items-center justify-center rounded-l-[6px] transition-colors ${
          !saveAllowed || saveStatus === 'saving'
            ? 'cursor-not-allowed text-muted-foreground/35 opacity-50'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground'
        }`}
      >
        <Save size={16} className={saveStatus === 'saved' ? 'text-success' : ''} aria-hidden />
      </button>
      <button
        ref={chevronButtonRef}
        type="button"
        disabled={!saveAllowed || saveStatus === 'saving'}
        onClick={() => saveAllowed && setSaveMenuOpen((prev) => !prev)}
        title="Save options"
        className={`flex h-8 w-4 items-center justify-center rounded-r-[6px] transition-colors ${
          !saveAllowed || saveStatus === 'saving'
            ? 'cursor-not-allowed text-muted-foreground/20 opacity-50'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground'
        }`}
      >
        <ChevronDown size={11} aria-hidden />
      </button>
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
