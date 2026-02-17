import { useEffect, useRef, useState, useMemo } from 'react';
import PropTypes from 'prop-types';
import { Key, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * SlashCommandAutocomplete - VS Code-style command palette for vault variables
 * Appears when user types "/" in the input field
 */
export function SlashCommandAutocomplete({
  isOpen,
  vaultVariables,
  searchTerm,
  onSelect,
  onClose,
  position,
  textareaRef,
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const listRef = useRef(null);
  const itemRefs = useRef([]);
  const filteredVariablesRef = useRef([]);

  // Memoize filtered variables to prevent unnecessary effect re-runs
  const filteredVariables = useMemo(() => {
    const search = searchTerm.toLowerCase();
    return vaultVariables.filter((variable) => variable.key.toLowerCase().includes(search));
  }, [vaultVariables, searchTerm]);

  // Keep ref in sync with filtered variables
  useEffect(() => {
    filteredVariablesRef.current = filteredVariables;
  }, [filteredVariables]);

  // Calculate selected index based on filtered list (reset to 0 if out of bounds)
  const safeSelectedIndex = selectedIndex >= filteredVariables.length ? 0 : selectedIndex;

  // Scroll selected item into view
  useEffect(() => {
    if (itemRefs.current[safeSelectedIndex]) {
      itemRefs.current[safeSelectedIndex].scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      });
    }
  }, [safeSelectedIndex]);

  // Handle outside click to close autocomplete
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e) => {
      const clickedInsidePalette = listRef.current?.contains(e.target);
      const clickedInsideTextarea = textareaRef?.current?.contains(e.target);

      if (!clickedInsidePalette && !clickedInsideTextarea) {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose, textareaRef]);

  // Handle keyboard navigation (only when textarea or palette has focus)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      // Only handle keyboard events if textarea or autocomplete has focus
      const textareaHasFocus = textareaRef?.current === document.activeElement;
      const paletteHasFocus = listRef.current?.contains(document.activeElement);

      if (!textareaHasFocus && !paletteHasFocus) return;

      const currentFiltered = filteredVariablesRef.current;
      const currentLength = currentFiltered.length;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((prev) => {
            if (currentLength === 0) return 0;
            return Math.min(prev + 1, currentLength - 1);
          });
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((prev) => {
            if (currentLength === 0) return 0;
            return Math.max(prev - 1, 0);
          });
          break;
        case 'Enter': {
          e.preventDefault();
          // Use safeSelectedIndex calculation inline
          const safeIndex = selectedIndex >= currentLength ? 0 : selectedIndex;
          if (currentFiltered[safeIndex]) {
            onSelect(currentFiltered[safeIndex]);
          }
          break;
        }
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
        default:
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, selectedIndex, onSelect, onClose, textareaRef]);

  if (!isOpen || filteredVariables.length === 0) return null;

  return (
    <div
      ref={listRef}
      className="fixed z-[9999] w-80 rounded-lg border border-border bg-popover shadow-lg overflow-hidden"
      style={{
        bottom: position?.bottom || 'auto',
        left: position?.left || 0,
        maxHeight: '300px',
      }}
    >
      {/* Header */}
      <div className="px-3 py-2 border-b border-border bg-muted/50">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Key className="h-3.5 w-3.5" />
          <span>Vault Variables</span>
          <span className="ml-auto text-[10px]">
            {filteredVariables.length} {filteredVariables.length === 1 ? 'result' : 'results'}
          </span>
        </div>
      </div>

      {/* List */}
      <div className="overflow-y-auto max-h-[250px]">
        {filteredVariables.map((variable, index) => (
          <button
            key={variable.key}
            ref={(el) => (itemRefs.current[index] = el)}
            type="button"
            onClick={() => onSelect(variable)}
            className={cn(
              'w-full px-3 py-2.5 flex items-center gap-3 text-left transition-colors',
              'hover:bg-accent hover:text-accent-foreground',
              'focus:outline-none focus:bg-accent focus:text-accent-foreground',
              safeSelectedIndex === index && 'bg-accent text-accent-foreground'
            )}
          >
            {/* Icon */}
            <div
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded bg-primary/10 flex-shrink-0',
                safeSelectedIndex === index && 'bg-primary/20'
              )}
            >
              <Key className="h-3.5 w-3.5 text-primary" />
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{variable.key}</div>
              {variable.description && (
                <div className="text-xs text-muted-foreground truncate mt-0.5">
                  {variable.description}
                </div>
              )}
            </div>

            {/* Arrow indicator when selected */}
            {safeSelectedIndex === index && (
              <ChevronRight className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
            )}
          </button>
        ))}
      </div>

      {/* Footer hint */}
      <div className="px-3 py-1.5 border-t border-border bg-muted/30">
        <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-background border border-border font-mono">
              ↑↓
            </kbd>
            Navigate
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-background border border-border font-mono">
              ↵
            </kbd>
            Select
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-background border border-border font-mono">
              Esc
            </kbd>
            Close
          </span>
        </div>
      </div>
    </div>
  );
}

SlashCommandAutocomplete.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  vaultVariables: PropTypes.arrayOf(
    PropTypes.shape({
      key: PropTypes.string.isRequired,
      value: PropTypes.string,
      description: PropTypes.string,
    })
  ).isRequired,
  searchTerm: PropTypes.string,
  onSelect: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
  position: PropTypes.shape({
    bottom: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    left: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  }),
  textareaRef: PropTypes.shape({
    current: PropTypes.instanceOf(Element),
  }),
};

export default SlashCommandAutocomplete;
