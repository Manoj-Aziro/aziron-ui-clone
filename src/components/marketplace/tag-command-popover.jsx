import { Check, Search, Tag as TagIcon, X } from 'lucide-react';
import PropTypes from 'prop-types';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

/**
 * TagCommandPopover replaces the old ~100-chip tag wall. Tags live behind one
 * quiet trigger; opening it reveals a searchable, frequency-ranked command list.
 *
 * Accessibility (review must-fix #5): the trigger's accessible name includes the
 * active selection count; the search field auto-focuses on open; the option list
 * is an `aria-listbox` with full ArrowUp/ArrowDown/Home/End/Enter keyboard
 * navigation and an `aria-activedescendant` pointer; Escape returns focus to the
 * trigger (Radix Popover focus management). Selected tags are announced via
 * `aria-selected`.
 */
export function TagCommandPopover({ options, value, onToggle, onClear, triggerClassName }) {
  const { t } = useTranslation('marketplace');
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const searchRef = useRef(null);
  const listRef = useRef(null);

  const selected = useMemo(() => new Set(value), [value]);

  // Frequency-ranked, then alphabetical; selected tags float to the top so the
  // current selection is always visible without scrolling.
  const ranked = useMemo(() => {
    const sorted = [...options].sort((a, b) => {
      const aSel = selected.has(a.tag) ? 1 : 0;
      const bSel = selected.has(b.tag) ? 1 : 0;
      if (aSel !== bSel) return bSel - aSel;
      if (b.count !== a.count) return b.count - a.count;
      return a.tag.localeCompare(b.tag);
    });
    const q = search.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((o) => o.tag.toLowerCase().includes(q));
  }, [options, search, selected]);

  // Clamp the active index into range during render (no reset effect needed —
  // the index is reset at the open/search event sites instead).
  const activeBounded = ranked.length === 0 ? -1 : Math.min(activeIndex, ranked.length - 1);

  // Keep the active option scrolled into view as the user arrows through.
  useEffect(() => {
    if (!open || activeBounded < 0 || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-index="${activeBounded}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [activeBounded, open]);

  const moveActive = (delta) => {
    if (ranked.length === 0) return;
    setActiveIndex((prev) => {
      const base = prev < 0 || prev >= ranked.length ? 0 : prev;
      const next = base + delta;
      if (next < 0) return ranked.length - 1;
      if (next >= ranked.length) return 0;
      return next;
    });
  };

  const handleKeyDown = (event) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        moveActive(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        moveActive(-1);
        break;
      case 'Home':
        event.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        event.preventDefault();
        setActiveIndex(ranked.length - 1);
        break;
      case 'Enter': {
        event.preventDefault();
        const option = ranked[activeBounded];
        if (option) onToggle(option.tag);
        break;
      }
      default:
        break;
    }
  };

  const count = value.length;
  const triggerLabel =
    count > 0
      ? t('skillFilters.tagsTriggerActive', '{{count}} tags', { count })
      : t('skillFilters.tagsTrigger', 'Browse tags');

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setActiveIndex(0);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="tag-command-trigger"
          aria-label={t('skillFilters.tagsAria', 'Filter by tags ({{count}} selected)', { count })}
          className={cn(
            'flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors',
            count > 0
              ? 'border-primary/40 bg-primary/5 text-foreground'
              : 'border-border bg-background text-muted-foreground hover:bg-muted',
            triggerClassName
          )}
        >
          <span className="flex items-center gap-1.5">
            <TagIcon className="size-3.5" aria-hidden />
            {triggerLabel}
          </span>
          {count > 0 ? (
            <span className="flex size-4 items-center justify-center rounded-full bg-primary text-[9px] font-semibold text-primary-foreground">
              {count}
            </span>
          ) : (
            <Search className="size-3.5 opacity-60" aria-hidden />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-64 p-0"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          searchRef.current?.focus();
        }}
      >
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <input
            ref={searchRef}
            type="text"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder={t('skillFilters.tagsSearch', 'Search tags…')}
            aria-label={t('skillFilters.tagsSearch', 'Search tags…')}
            aria-controls="tag-command-list"
            aria-activedescendant={activeBounded >= 0 ? `tag-option-${activeBounded}` : undefined}
            className="h-6 w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
            autoComplete="off"
          />
          {count > 0 ? (
            <button
              type="button"
              onClick={onClear}
              className="shrink-0 text-[10px] font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              {t('skillFilters.tagsClear', 'Clear')}
            </button>
          ) : null}
        </div>
        <ul
          ref={listRef}
          id="tag-command-list"
          role="listbox"
          aria-label={t('skillFilters.tagsListAria', 'Tags')}
          aria-multiselectable="true"
          className="max-h-64 overflow-y-auto py-1"
        >
          {ranked.length === 0 ? (
            <li className="px-3 py-6 text-center text-xs text-muted-foreground" role="presentation">
              {t('skillFilters.tagsNoResults', 'No tags match “{{query}}”.', {
                query: search.trim(),
              })}
            </li>
          ) : (
            ranked.map((option, index) => {
              const isSelected = selected.has(option.tag);
              const isActive = index === activeBounded;
              return (
                <li key={option.tag} role="presentation">
                  <button
                    type="button"
                    id={`tag-option-${index}`}
                    data-index={index}
                    data-testid={`filter-tag-${option.tag}`}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => onToggle(option.tag)}
                    onMouseEnter={() => setActiveIndex(index)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition-colors',
                      isActive ? 'bg-muted' : 'bg-transparent',
                      isSelected ? 'text-foreground' : 'text-muted-foreground'
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={cn(
                          'flex size-3.5 shrink-0 items-center justify-center rounded-[4px] border',
                          isSelected
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border'
                        )}
                      >
                        {isSelected ? <Check className="size-2.5" aria-hidden /> : null}
                      </span>
                      <span className="truncate">{option.tag}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-[10px] text-muted-foreground">
                      {option.count}
                      {option.truncated ? '+' : ''}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
        {count > 0 ? (
          <div className="flex flex-wrap gap-1 border-t border-border px-3 py-2">
            {value.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onToggle(tag)}
                className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/5 px-2 py-0.5 text-[10px] font-medium text-foreground"
                aria-label={t('filters.remove', { label: `#${tag}` })}
              >
                {tag}
                <X className="size-2.5 text-muted-foreground" aria-hidden />
              </button>
            ))}
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

TagCommandPopover.propTypes = {
  options: PropTypes.arrayOf(
    PropTypes.shape({
      tag: PropTypes.string.isRequired,
      count: PropTypes.number,
      truncated: PropTypes.bool,
    })
  ).isRequired,
  value: PropTypes.arrayOf(PropTypes.string),
  onToggle: PropTypes.func.isRequired,
  onClear: PropTypes.func,
  triggerClassName: PropTypes.string,
};

TagCommandPopover.defaultProps = {
  value: [],
  onClear: () => {},
  triggerClassName: '',
};
