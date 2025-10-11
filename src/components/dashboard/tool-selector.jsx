import PropTypes from 'prop-types';
import { ChevronDown, Wrench } from 'lucide-react';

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

import { cn } from '@/lib/utils';

import { toolCategoryPropType } from './prop-types';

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
  const hasOptions = categories.some((category) => category.tools.length > 0);
  const selectedToolEntry = findToolByValue(categories, selectedTool);
  const displayLabel = selectedToolEntry
    ? selectedToolEntry.label
    : isLoading
      ? 'Loading tools...'
      : hasOptions
        ? 'Select a tool'
        : 'No tools';
  const buttonTitle = selectedToolEntry?.description
    ? `${selectedToolEntry.label} — ${selectedToolEntry.description}`
    : displayLabel;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
					className={cn(
            'relative flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-[#4468AE]/40 focus-visible:ring-offset-2 sm:w-auto sm:justify-start sm:gap-2 sm:rounded-lg sm:px-3 sm:py-1 sm:text-sm sm:hover:bg-background',
            selectedToolEntry
              ? 'border-transparent bg-[#4468AE] text-white shadow-sm ring-1 ring-[#4468AE]/40 hover:bg-[#4468AE]/90 sm:border-transparent'
              : null
          )}
          disabled={isLoading && !hasOptions}
          title={buttonTitle}
          aria-label={buttonTitle}
        >
          <Wrench className="h-4 w-4" />
          <span className="sr-only">{displayLabel}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-56 max-h-56 overflow-y-auto sm:w-72 sm:max-h-64"
      >
        {isLoading ? (
          <div className="px-3 py-2 text-sm text-muted-foreground">Loading tools...</div>
        ) : hasOptions ? (
          <DropdownMenuRadioGroup value={selectedTool} onValueChange={onSelectTool}>
            {categories.map((category, index) => (
              <div key={category.category}>
                <DropdownMenuLabel className="px-2 py-1.5 text-xs font-medium uppercase text-muted-foreground">
                  {category.categoryLabel}
                </DropdownMenuLabel>
                {category.tools.map((tool) => (
                  <DropdownMenuRadioItem
                    key={`${category.category}-${tool.value}`}
                    value={tool.value}
                    className="flex flex-col items-start gap-1 py-2 text-left"
                    title={tool.description || tool.label}
                  >
                    <span className="text-sm font-medium text-foreground">{tool.label}</span>
                    {tool.description && (
                      <span className="text-xs text-muted-foreground">{tool.description}</span>
                    )}
                  </DropdownMenuRadioItem>
                ))}
                {index < categories.length - 1 && <DropdownMenuSeparator className="my-1" />}
              </div>
            ))}
          </DropdownMenuRadioGroup>
        ) : (
          <div className="px-3 py-2 text-sm text-muted-foreground">No tools available</div>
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
