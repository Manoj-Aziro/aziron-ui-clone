import PropTypes from 'prop-types';
import { ChevronDown, Database } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import { cn } from '@/lib/utils';

const UNSELECTED_VALUE = '__none__';

function DatabaseSelector({ selectedDatabase, onSelectDatabase, options, isLoading }) {
  const hasOptions = options.length > 0;
  const selectedEntry = options.find((option) => option.id === selectedDatabase);
  const baseLabel = selectedEntry
    ? selectedEntry.name
    : isLoading
      ? 'Loading databases...'
      : hasOptions
        ? 'Select a database'
        : 'No databases';
  const buttonTitle = selectedEntry ? selectedEntry.name : baseLabel;

  const handleSelect = (value) => {
    if (value === UNSELECTED_VALUE) {
      onSelectDatabase('');
      return;
    }

    onSelectDatabase(value);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className={cn(
            'relative flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-[#4468AE]/40 focus-visible:ring-offset-2 sm:w-auto sm:justify-start sm:gap-2 sm:rounded-lg sm:px-3 sm:py-1 sm:text-sm sm:hover:bg-background',
            selectedEntry
              ? 'border-transparent bg-[#4468AE] text-white shadow-sm ring-1 ring-[#4468AE]/40 hover:bg-[#4468AE]/90 sm:border-transparent'
              : null
          )}
          disabled={isLoading && !hasOptions}
          title={buttonTitle}
          aria-label={buttonTitle}
        >
          <Database className="h-4 w-4" />
          <span className="sr-only">{baseLabel}</span>
          <span className="hidden sm:inline sm:max-w-[8rem] sm:truncate">{baseLabel}</span>
          <ChevronDown className="hidden h-3 w-3 sm:inline" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-56 max-h-56 overflow-y-auto sm:w-64 sm:max-h-64"
      >
        {isLoading ? (
          <div className="px-3 py-2 text-sm text-muted-foreground">Loading databases...</div>
        ) : hasOptions ? (
          <DropdownMenuRadioGroup
            value={selectedDatabase || UNSELECTED_VALUE}
            onValueChange={handleSelect}
          >
            <DropdownMenuRadioItem value={UNSELECTED_VALUE}>No database</DropdownMenuRadioItem>
            <DropdownMenuSeparator className="my-1" />
            {options.map((option) => (
              <DropdownMenuRadioItem key={option.id} value={option.id} className="truncate">
                {option.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        ) : (
          <div className="px-3 py-2 text-sm text-muted-foreground">No databases available</div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

DatabaseSelector.propTypes = {
  selectedDatabase: PropTypes.string,
  onSelectDatabase: PropTypes.func.isRequired,
  options: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      name: PropTypes.string.isRequired,
    })
  ).isRequired,
  isLoading: PropTypes.bool,
};

DatabaseSelector.defaultProps = {
  selectedDatabase: '',
  isLoading: false,
};

export default DatabaseSelector;
