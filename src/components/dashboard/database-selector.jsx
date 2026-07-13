import { useState } from 'react';
import PropTypes from 'prop-types';
import { Circle, Database, Lock } from 'lucide-react';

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
import { agentOwnsDatabaseOption } from './agent-config-utils';

const UNSELECTED_VALUE = '__none__';

function DatabaseSelector({
  selectedDatabase,
  onSelectDatabase,
  options,
  isLoading,
  readOnly,
  readOnlyDatabaseIds,
}) {
  const hasOptions = options.length > 0;
  const selectedEntry = options.find((option) => option.id === selectedDatabase);
  const { t } = useTranslation('dashboard');
  // Control both open states so the hover tooltip can't linger once the menu
  // opens, and the menu's close-focus can't re-trigger the tooltip.
  const [menuOpen, setMenuOpen] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(false);

  // Read-only (an agent is attached): keep the full, consistent database list but
  // highlight only the databases the agent uses.
  const agentIdSet = readOnly ? new Set((readOnlyDatabaseIds || []).map(String)) : null;
  const ownedOptions = readOnly
    ? options.filter((option) => agentOwnsDatabaseOption(option, agentIdSet))
    : [];
  const hasAgentDatabases = ownedOptions.length > 0;
  const readOnlyLabel = !hasAgentDatabases
    ? 'No database'
    : ownedOptions.length === 1
      ? ownedOptions[0].name
      : `${ownedOptions.length} databases`;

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
      open={menuOpen}
      onOpenChange={(open) => {
        setMenuOpen(open);
        if (open) setTooltipOpen(false);
      }}
    >
      <Tooltip
        open={tooltipOpen && !menuOpen}
        onOpenChange={(next) => setTooltipOpen(next && !menuOpen)}
      >
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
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
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {readOnly ? (
          <>
            <AgentManagedSelectorNotice />
            {!hasAgentDatabases && (
              <div className="border-b border-border py-1.5 pl-8 pr-3 text-xs text-muted-foreground">
                This agent has no database.
              </div>
            )}
            {hasOptions ? (
              <div className="py-1">
                {options.map((option) => {
                  const owned = agentOwnsDatabaseOption(option, agentIdSet);
                  return (
                    <div
                      key={option.id}
                      className={cn(
                        'relative flex items-center whitespace-normal break-words py-1.5 pl-8 pr-2 text-sm',
                        owned
                          ? 'bg-accent font-medium text-accent-foreground'
                          : 'text-muted-foreground'
                      )}
                    >
                      {owned && (
                        <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                          <Circle className="h-2 w-2 fill-current" aria-hidden />
                        </span>
                      )}
                      <span>{option.name}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="px-3 py-2 text-sm text-muted-foreground">
                {t('selectorNoDatabasesAvail', 'No databases available')}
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
  readOnlyDatabaseIds: PropTypes.arrayOf(PropTypes.string),
};

DatabaseSelector.defaultProps = {
  selectedDatabase: '',
  isLoading: false,
  readOnly: false,
  readOnlyDatabaseIds: [],
};

export default DatabaseSelector;
