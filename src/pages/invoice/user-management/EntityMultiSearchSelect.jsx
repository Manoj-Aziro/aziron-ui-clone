import { useMemo, useState } from 'react';
import { ChevronsUpDown, Search } from 'lucide-react';

import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

import { normalizeSearchText } from './utils';

export function EntityMultiSearchSelect({
  values = [],
  onValuesChange,
  options = [],
  placeholder = 'Select options',
  searchPlaceholder = 'Search...',
  emptyText = 'No options found',
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selectedValues = useMemo(() => (Array.isArray(values) ? values : []), [values]);
  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);

  const selectedOptions = useMemo(
    () => options.filter((option) => selectedSet.has(option.value)),
    [options, selectedSet]
  );

  const selectedLabel = useMemo(() => {
    if (selectedOptions.length === 0) return placeholder;
    return selectedOptions.map((option) => option.label).join(', ');
  }, [placeholder, selectedOptions]);

  const filteredOptions = useMemo(() => {
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) return options;

    return options.filter((option) => {
      const haystack = [
        option.label,
        option.value,
        ...(Array.isArray(option.keywords) ? option.keywords : []),
      ]
        .map(normalizeSearchText)
        .join(' ');

      return haystack.includes(normalizedQuery);
    });
  }, [options, query]);

  const handleOpenChange = (nextOpen) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery('');
    }
  };

  const handleToggleValue = (nextValue) => {
    const nextSelected = new Set(selectedValues);
    if (nextSelected.has(nextValue)) {
      nextSelected.delete(nextValue);
    } else {
      nextSelected.add(nextValue);
    }
    onValuesChange?.(Array.from(nextSelected));
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={selectedLabel}
          disabled={disabled}
          className={cn(
            'flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-sm shadow-sm',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            'disabled:cursor-not-allowed disabled:opacity-50'
          )}
        >
          <span
            className={cn(
              'truncate text-left',
              selectedOptions.length === 0 && 'text-muted-foreground'
            )}
          >
            {selectedLabel}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
        <div className="border-b p-2">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-9 pl-8"
            />
          </div>
        </div>
        <div className="max-h-64 overflow-y-auto p-2" role="listbox" aria-multiselectable="true">
          {filteredOptions.length === 0 ? (
            <div className="px-2 py-6 text-center text-sm text-muted-foreground">{emptyText}</div>
          ) : (
            <div className="space-y-1">
              {filteredOptions.map((option) => {
                const selected = selectedSet.has(option.value);

                return (
                  <label
                    key={`${option.value}-${option.label}`}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-2 hover:bg-muted',
                      option.disabled && 'pointer-events-none opacity-50'
                    )}
                  >
                    <Checkbox
                      checked={selected}
                      disabled={option.disabled}
                      onCheckedChange={() => handleToggleValue(option.value)}
                    />
                    <span className="truncate text-sm">{option.label}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
