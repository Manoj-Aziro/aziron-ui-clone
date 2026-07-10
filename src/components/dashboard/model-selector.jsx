import { useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronDown, Lock, Sparkles } from 'lucide-react';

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
import { useTranslation } from 'react-i18next';

import { AgentManagedSelectorNotice } from './agent-managed-selector-notice';

// AUTO_VALUE is the sentinel sent to the backend to mean "let the deterministic
// auto-router pick the model" (the per-request agent runs in Config.ModelMode="auto").
const AUTO_VALUE = 'auto';

// Highlight for the agent's current model while the picker is locked (read-only) —
// keeps it visually selected (and its radio dot at full opacity) even though disabled.
const READONLY_SELECTED_CLASS =
  'bg-accent font-medium text-accent-foreground data-[disabled]:opacity-100';

function ModelSelector({
  selectedModel,
  onSelectModel,
  modelSections,
  isLoading,
  readOnly,
  readOnlyModel,
}) {
  const hasOptions = modelSections.some((section) => section.models.length > 0);
  const { t } = useTranslation('dashboard');
  // Control both open states so the hover tooltip can't linger once the menu
  // opens, and the menu's close-focus can't re-trigger the tooltip.
  const [menuOpen, setMenuOpen] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(false);

  const autoLabel = t('selectorAutoModel', 'Auto');
  // In read-only mode (an agent is attached) the dropdown reflects the agent's own
  // model instead of the dashboard selection.
  const effectiveModel = readOnly ? readOnlyModel : selectedModel;
  const displayLabel = readOnly
    ? effectiveModel && effectiveModel !== AUTO_VALUE
      ? effectiveModel
      : autoLabel
    : selectedModel
      ? selectedModel === AUTO_VALUE
        ? autoLabel
        : selectedModel
      : isLoading
        ? t('LoadingModels', 'Loading models...')
        : hasOptions
          ? t('selectorSelectModel', 'Select a model')
          : t('selectorNoModels', 'No models');
  const buttonTitle = effectiveModel || displayLabel;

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
                'flex h-10 flex-shrink-0 items-center gap-1 rounded-lg border border-border bg-background px-3 py-1 text-sm font-normal shadow-none hover:bg-background focus-visible:ring-0 focus-visible:ring-offset-0 max-w-32 lg:max-w-none',
                readOnly && 'opacity-70'
              )}
              disabled={isLoading && !hasOptions}
              aria-label={buttonTitle}
            >
              {readOnly ? <Lock className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
              <span className="truncate max-w-[8rem]">{displayLabel}</span>
              <ChevronDown className="h-3 w-3" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          {readOnly ? `${buttonTitle} · managed by the selected agent` : buttonTitle}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        align="start"
        className="w-56 max-h-56 sm:w-64 sm:max-h-64"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {readOnly && <AgentManagedSelectorNotice />}
        {isLoading ? (
          <div className="px-3 py-2 text-sm text-muted-foreground">Loading models...</div>
        ) : hasOptions ? (
          <DropdownMenuRadioGroup
            value={effectiveModel}
            onValueChange={readOnly ? undefined : onSelectModel}
          >
            {/* Auto: top entry + default. Routes to the backend auto-router (provider pinned
                server-side); no provider section owns it. */}
            <DropdownMenuRadioItem
              value={AUTO_VALUE}
              disabled={readOnly}
              className={cn(readOnly && effectiveModel === AUTO_VALUE && READONLY_SELECTED_CLASS)}
            >
              {autoLabel}
            </DropdownMenuRadioItem>
            <DropdownMenuSeparator className="my-1" />
            {modelSections.map((section, index) => (
              <div key={section.provider}>
                <DropdownMenuLabel className="px-2 py-1.5 text-xs font-medium uppercase text-muted-foreground">
                  {section.providerLabel}
                </DropdownMenuLabel>
                {section.models.map((model) => (
                  <DropdownMenuRadioItem
                    key={`${section.provider}-${model}`}
                    value={model}
                    disabled={readOnly}
                    className={cn(readOnly && effectiveModel === model && READONLY_SELECTED_CLASS)}
                  >
                    {model}
                  </DropdownMenuRadioItem>
                ))}
                {index < modelSections.length - 1 && <DropdownMenuSeparator className="my-1" />}
              </div>
            ))}
          </DropdownMenuRadioGroup>
        ) : (
          <div className="px-3 py-2 text-sm text-muted-foreground">
            {t('selectorNoModelsAvail', 'No models available')}
          </div>
        )}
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
  readOnly: PropTypes.bool,
  readOnlyModel: PropTypes.string,
};

ModelSelector.defaultProps = {
  selectedModel: '',
  isLoading: false,
  readOnly: false,
  readOnlyModel: '',
};

export default ModelSelector;
