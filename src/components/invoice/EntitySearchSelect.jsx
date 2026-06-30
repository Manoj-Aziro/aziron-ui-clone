import { useMemo, useState } from 'react';
import { Check, ChevronsUpDown, Search } from 'lucide-react';
import PropTypes from 'prop-types';

import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';

const normalize = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase();

const optionValuePropType = PropTypes.oneOfType([PropTypes.string, PropTypes.number]);

export function EntitySearchSelect({
  ref,
  value = '',
  onValueChange,
  options = [],
  placeholder = 'Select an option',
  searchPlaceholder = 'Search...',
  emptyText = 'No options found',
  disabled = false,
  className,
  ...triggerProps
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    if (!query) return options;
    const normalizedQuery = normalize(query);

    return options.filter((option) => {
      const haystack = [
        option.label,
        option.value,
        ...(Array.isArray(option.keywords) ? option.keywords : []),
      ]
        .map(normalize)
        .join(' ');

      return haystack.includes(normalizedQuery);
    });
  }, [options, query]);

  const handleSelect = (nextValue) => {
    onValueChange?.(nextValue);
    setOpen(false);
    setQuery('');
  };

  const handleOpenChange = (nextOpen) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery('');
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          ref={ref}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            'flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 text-sm shadow-sm',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            'disabled:cursor-not-allowed disabled:opacity-50',
            className
          )}
          {...triggerProps}
        >
          <span className={cn('truncate text-left', !selectedOption && 'text-muted-foreground')}>
            {selectedOption ? selectedOption.label : placeholder}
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
              className="h-9 pl-8"
            />
          </div>
        </div>
        <div className="max-h-64 overflow-y-auto p-1">
          {filteredOptions.length === 0 ? (
            <div className="px-2 py-6 text-center text-sm text-muted-foreground">{emptyText}</div>
          ) : (
            filteredOptions.map((option) => {
              const isSelected = option.value === value;

              return (
                <button
                  key={`${option.value}-${option.label}`}
                  type="button"
                  className={cn(
                    'flex w-full items-center gap-2 rounded-sm px-2 py-2 text-sm hover:bg-muted',
                    option.disabled && 'pointer-events-none opacity-50'
                  )}
                  onClick={() => handleSelect(option.value)}
                >
                  <Check className={cn('h-4 w-4', isSelected ? 'opacity-100' : 'opacity-0')} />
                  <span className="truncate">{option.label}</span>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

EntitySearchSelect.propTypes = {
  className: PropTypes.string,
  disabled: PropTypes.bool,
  emptyText: PropTypes.string,
  onValueChange: PropTypes.func,
  options: PropTypes.arrayOf(
    PropTypes.shape({
      disabled: PropTypes.bool,
      keywords: PropTypes.arrayOf(PropTypes.string),
      label: PropTypes.string.isRequired,
      value: optionValuePropType.isRequired,
    })
  ),
  placeholder: PropTypes.string,
  ref: PropTypes.oneOfType([
    PropTypes.func,
    PropTypes.shape({
      current: PropTypes.any,
    }),
  ]),
  searchPlaceholder: PropTypes.string,
  value: optionValuePropType,
};
