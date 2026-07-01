import { useRef } from 'react';
import PropTypes from 'prop-types';
import { Database } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';

const UNSELECTED_VALUE = '__none__';

function DatabaseSelector({ selectedDatabase, onSelectDatabase, options, isLoading }) {
  const triggerRef = useRef(null);
  const hasOptions = options.length > 0;
  const selectedEntry = options.find((option) => option.id === selectedDatabase);
  const { t } = useTranslation('dashboard');

  let fallbackLabel = t('selectorNoDatabases', 'No databases');

  if (hasOptions) {
    fallbackLabel = t('selectorSelectDatabase', 'Select a database');
  }

  if (isLoading) {
    fallbackLabel = t('LoadingDatabases', 'Loading databases...');
  }

  const baseLabel = selectedEntry ? selectedEntry.name : fallbackLabel;
  const buttonTitle = selectedEntry ? selectedEntry.name : baseLabel;

  const handleSelect = (value) => {
    if (value === UNSELECTED_VALUE) {
      onSelectDatabase('');
      return;
    }

    onSelectDatabase(value);
  };

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (!open) {
          setTimeout(() => triggerRef.current?.blur(), 0);
        }
      }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              ref={triggerRef}
              type="button"
              variant="outline"
              className={cn(
                'relative flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-background text-foreground shadow-none transition-colors hover:bg-muted/40 sm:w-auto sm:justify-start sm:gap-2 sm:rounded-lg sm:px-3 sm:py-1 sm:text-sm sm:hover:bg-background ring-0 focus-visible:ring-0 focus-visible:ring-offset-0 focus:ring-0 focus:ring-offset-0 outline-none',
                selectedEntry
                  ? 'border-transparent bg-[#4468AE] text-white shadow-sm ring-0 sm:border-transparent'
                  : null
              )}
              disabled={isLoading && !hasOptions}
              aria-label={buttonTitle}
            >
              <Database className="h-4 w-4" />
              <span className="sr-only">{baseLabel}</span>
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">{buttonTitle}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        align="start"
        className="w-56 max-h-56 max-w-[calc(100vw-2rem)] overflow-y-auto sm:w-64 sm:max-h-64"
      >
        {isLoading && (
          <div className="px-3 py-2 text-sm text-muted-foreground">Loading databases...</div>
        )}
        {!isLoading && hasOptions && (
          <DropdownMenuRadioGroup
            value={selectedDatabase || UNSELECTED_VALUE}
            onValueChange={handleSelect}
          >
            <DropdownMenuRadioItem value={UNSELECTED_VALUE}>No database</DropdownMenuRadioItem>
            <DropdownMenuSeparator className="my-1" />
            {options.map((option) => (
              <DropdownMenuRadioItem
                key={option.id}
                value={option.id}
                className="whitespace-normal break-words"
              >
                {option.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        )}
        {!isLoading && !hasOptions && (
          <div className="px-3 py-2 text-sm text-muted-foreground">
            {t('selectorNoDatabasesAvail', 'No databases available')}
          </div>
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
