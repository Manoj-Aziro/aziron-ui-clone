import { useRef } from 'react';
import PropTypes from 'prop-types';
import { Check, Database, Lock } from 'lucide-react';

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

import { AgentManagedSelectorNotice } from './agent-managed-selector-notice';

const UNSELECTED_VALUE = '__none__';

function DatabaseSelector({
  selectedDatabase,
  onSelectDatabase,
  options,
  isLoading,
  readOnly,
  readOnlyCollectionIds,
}) {
  const triggerRef = useRef(null);
  const hasOptions = options.length > 0;
  const selectedEntry = options.find((option) => option.id === selectedDatabase);
  const { t } = useTranslation('dashboard');

  // Agent-managed databases (read-only): resolve each collection id to a name where
  // it exists in the dashboard's database list, otherwise fall back to the raw id.
  const agentDatabases = readOnly
    ? (Array.isArray(readOnlyCollectionIds) ? readOnlyCollectionIds : []).map((id) => ({
        id,
        name: options.find((option) => option.id === id)?.name || id,
      }))
    : [];
  const hasAgentDatabases = agentDatabases.length > 0;
  const readOnlyLabel = !hasAgentDatabases
    ? 'No database'
    : agentDatabases.length === 1
      ? agentDatabases[0].name
      : `${agentDatabases.length} databases`;

  const baseLabel = readOnly
    ? readOnlyLabel
    : selectedEntry
      ? selectedEntry.name
      : isLoading
        ? t('LoadingDatabases', 'Loading databases...')
        : hasOptions
          ? t('selectorSelectDatabase', 'Select a database')
          : t('selectorNoDatabases', 'No databases');
  const buttonTitle = baseLabel;
  const isHighlighted = readOnly ? hasAgentDatabases : Boolean(selectedEntry);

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
                isHighlighted
                  ? 'border-transparent bg-[#4468AE] text-white shadow-sm ring-0 sm:border-transparent'
                  : null,
                readOnly && 'opacity-70'
              )}
              disabled={isLoading && !hasOptions}
              aria-label={buttonTitle}
            >
              <Database className="h-4 w-4" />
              {readOnly && <Lock className="h-3 w-3" />}
              <span className="sr-only">{baseLabel}</span>
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          {readOnly ? `${buttonTitle} · managed by the selected agent` : buttonTitle}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        align="start"
        className="w-56 max-h-56 max-w-[calc(100vw-2rem)] overflow-y-auto sm:w-64 sm:max-h-64"
      >
        {readOnly ? (
          <>
            <AgentManagedSelectorNotice />
            {hasAgentDatabases ? (
              <div className="py-1">
                {agentDatabases.map((database) => (
                  <div
                    key={database.id}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm text-foreground"
                  >
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#4468AE]" aria-hidden />
                    <span className="whitespace-normal break-words">{database.name}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-3 py-2 text-sm text-muted-foreground">
                No database configured for this agent
              </div>
            )}
          </>
        ) : isLoading ? (
          <div className="px-3 py-2 text-sm text-muted-foreground">Loading databases...</div>
        ) : hasOptions ? (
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
        ) : (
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
  readOnly: PropTypes.bool,
  readOnlyCollectionIds: PropTypes.arrayOf(PropTypes.string),
};

DatabaseSelector.defaultProps = {
  selectedDatabase: '',
  isLoading: false,
  readOnly: false,
  readOnlyCollectionIds: [],
};

export default DatabaseSelector;
