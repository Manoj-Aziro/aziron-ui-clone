import PropTypes from 'prop-types';
import { ChevronDown, Sparkles } from 'lucide-react';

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
import { useTranslation } from 'react-i18next';

function ModelSelector({ selectedModel, onSelectModel, modelSections, isLoading }) {
  const hasOptions = modelSections.some((section) => section.models.length > 0);
  const { t } = useTranslation('dashboard');

  let fallbackLabel = t('selectorNoModels', 'No models');
  if (isLoading) {
    fallbackLabel = t('LoadingModels', 'Loading models...');
  } else if (hasOptions) {
    fallbackLabel = t('selectorSelectModel', 'Select a model');
  }

  const displayLabel = selectedModel || fallbackLabel;
  const buttonTitle = selectedModel || displayLabel;

  let dropdownContent = (
    <div className="px-3 py-2 text-sm text-muted-foreground">
      {t('selectorNoModelsAvail', 'No models available')}
    </div>
  );

  if (isLoading) {
    dropdownContent = (
      <div className="px-3 py-2 text-sm text-muted-foreground">Loading models...</div>
    );
  } else if (hasOptions) {
    dropdownContent = (
      <DropdownMenuRadioGroup value={selectedModel} onValueChange={onSelectModel}>
        {modelSections.map((section, index) => (
          <div key={section.provider}>
            <DropdownMenuLabel className="px-2 py-1.5 text-xs font-medium uppercase text-muted-foreground">
              {section.providerLabel}
            </DropdownMenuLabel>
            {section.models.map((model) => (
              <DropdownMenuRadioItem key={`${section.provider}-${model}`} value={model}>
                {model}
              </DropdownMenuRadioItem>
            ))}
            {index < modelSections.length - 1 && <DropdownMenuSeparator className="my-1" />}
          </div>
        ))}
      </DropdownMenuRadioGroup>
    );
  }

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className="flex h-10 flex-shrink-0 items-center gap-1 rounded-lg border border-border bg-background px-3 py-1 text-sm font-normal shadow-none hover:bg-background focus-visible:ring-0 focus-visible:ring-offset-0 max-w-32 lg:max-w-none"
              disabled={isLoading && !hasOptions}
              aria-label={buttonTitle}
            >
              <Sparkles className="h-3 w-3" />
              <span className="truncate max-w-[8rem]">{displayLabel}</span>
              <ChevronDown className="h-3 w-3" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">{buttonTitle}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="start" className="w-56 max-h-56 sm:w-64 sm:max-h-64">
        {dropdownContent}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

ModelSelector.propTypes = {
  selectedModel: PropTypes.string,
  onSelectModel: PropTypes.func.isRequired,
  modelSections: PropTypes.arrayOf(
    PropTypes.shape({
      provider: PropTypes.string.isRequired,
      providerLabel: PropTypes.string.isRequired,
      models: PropTypes.arrayOf(PropTypes.string).isRequired,
    })
  ).isRequired,
  isLoading: PropTypes.bool,
};

ModelSelector.defaultProps = {
  selectedModel: '',
  isLoading: false,
};

export default ModelSelector;
