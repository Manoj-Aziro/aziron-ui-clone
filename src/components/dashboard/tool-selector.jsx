import { useRef } from 'react';
import PropTypes from 'prop-types';
import { Wrench } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

import { cn } from '@/lib/utils';

import { toolCategoryPropType } from './prop-types';
import { useTranslation } from 'react-i18next';

const findToolByValue = (categories, value) => {
  if (!value) {
    return undefined;
  }

  for (const category of categories) {
    const match = category.tools.find((tool) => tool.value === value);
    if (match) {
      return match;
    }
  }

  return undefined;
};

function ToolSelector({ selectedTool, onSelectTool, categories, isLoading }) {
  const triggerRef = useRef(null);
  const skipNextValueRef = useRef('');
  const hasOptions = categories.some((category) => category.tools.length > 0);
  const selectedToolEntry = findToolByValue(categories, selectedTool);
  const { t } = useTranslation('dashboard');

  const handleToolValueChange = (value) => {
    if (skipNextValueRef.current && skipNextValueRef.current === value) {
      skipNextValueRef.current = '';
      return;
    }

    skipNextValueRef.current = '';
    onSelectTool(value);
  };

  const handleToolItemSelect = (event, toolValue) => {
    if (selectedTool === toolValue) {
      event.preventDefault();
      skipNextValueRef.current = toolValue;
      onSelectTool('');
    }
  };

  let fallbackLabel = t('selectorNoTools', 'No tools');

  if (hasOptions) {
    fallbackLabel = t('selectorSelectTool', 'Select a tool');
  }

  if (isLoading) {
    fallbackLabel = t('LoadingTools', 'Loading tools...');
  }

  const displayLabel = selectedToolEntry ? selectedToolEntry.label : fallbackLabel;
  const buttonTitle = selectedToolEntry?.description ? selectedToolEntry.label : displayLabel;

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
              size="icon"
              className={cn(
                'relative flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-background text-foreground shadow-none transition-colors hover:bg-muted/40 sm:w-auto sm:justify-start sm:gap-2 sm:rounded-lg sm:px-3 sm:py-1 sm:text-sm sm:hover:bg-background ring-0 focus-visible:ring-0 focus-visible:ring-offset-0 focus:ring-0 focus:ring-offset-0 outline-none',
                selectedToolEntry
                  ? 'border-transparent bg-[#4468AE] text-white shadow-sm ring-0 sm:border-transparent'
                  : null
              )}
              disabled={isLoading && !hasOptions}
              aria-label={buttonTitle}
            >
              <Wrench className="h-4 w-4" />
              <span className="sr-only">{displayLabel}</span>
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">{buttonTitle}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        align="start"
        className="w-56 max-h-56 overflow-y-auto sm:w-72 sm:max-h-64"
      >
        {isLoading && (
          <div className="px-3 py-2 text-sm text-muted-foreground">Loading tools...</div>
        )}
        {!isLoading && hasOptions && (
          <DropdownMenuRadioGroup value={selectedTool} onValueChange={handleToolValueChange}>
            {categories.map((category, index) => (
              <div key={category.category}>
                <DropdownMenuLabel className="px-2 py-1.5 text-xs font-medium uppercase text-muted-foreground">
                  {category.categoryLabel}
                </DropdownMenuLabel>
                {category.tools.map((tool) => (
                  <DropdownMenuRadioItem
                    key={`${category.category}-${tool.value}`}
                    value={tool.value}
                    onSelect={(event) => handleToolItemSelect(event, tool.value)}
                    className="flex flex-col items-start gap-1 py-2 text-left"
                    title={tool.description || tool.label}
                  >
                    <span className="text-sm font-medium text-foreground">{tool.label}</span>
                    {tool.description && (
                      <span className="max-w-full text-xs text-muted-foreground line-clamp-2">
                        {tool.description}
                      </span>
                    )}
                  </DropdownMenuRadioItem>
                ))}
                {index < categories.length - 1 && <DropdownMenuSeparator className="my-1" />}
              </div>
            ))}
          </DropdownMenuRadioGroup>
        )}
        {!isLoading && !hasOptions && (
          <div className="px-3 py-2 text-sm text-muted-foreground">
            {t('selectorNoToolsAvail', 'No tools available')}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

ToolSelector.propTypes = {
  selectedTool: PropTypes.string,
  onSelectTool: PropTypes.func.isRequired,
  categories: PropTypes.arrayOf(toolCategoryPropType).isRequired,
  isLoading: PropTypes.bool,
};

ToolSelector.defaultProps = {
  selectedTool: '',
  isLoading: false,
};

export default ToolSelector;
