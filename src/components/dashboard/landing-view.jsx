import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { BookOpen, Code2, ListChecks, Loader2, Search, Send, Sparkles } from 'lucide-react';

import cityIllustration from '@/assets/svg/city.svg';
import citySafariIllustration from '@/assets/svg/city-safari.svg';
import { Button } from '@/components/ui/button';
import CustomMentionsEditor from '@/components/agent/CustomMentionsEditor';

import DatabaseSelector from './database-selector';
import ModelSelector from './model-selector';
import { databaseOptionPropType, toolCategoryPropType } from './prop-types';
import ToolSelector from './tool-selector';

const quickActions = [
  { label: 'Code', icon: Code2 },
  { label: 'Learn', icon: BookOpen },
  { label: 'Prepare', icon: ListChecks },
  { label: 'Research', icon: Search },
  { label: 'Summarise', icon: Sparkles },
];
const SAFARI_UA_EXCLUSION_PATTERN = /(Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS|SamsungBrowser)/i;

const isSafariLikeBrowser = () => {
  if (typeof navigator === 'undefined') {
    return false;
  }

  const userAgent = navigator.userAgent || '';
  const isIosWebkit = /iP(hone|ad|od)/i.test(userAgent) && /AppleWebKit/i.test(userAgent);
  const hasSafariToken = /Safari/i.test(userAgent);

  return isIosWebkit || (hasSafariToken && !SAFARI_UA_EXCLUSION_PATTERN.test(userAgent));
};

function LandingView({
  fullName,
  inputValue,
  onInputChange,
  onSubmit,
  onKeyDown,
  isSubmitting,
  selectedModel,
  onSelectModel,
  modelSections,
  isModelLoading,
  selectedTool,
  onSelectTool,
  toolCategories,
  isToolLoading,
  selectedDatabase,
  onSelectDatabase,
  databaseOptions,
  isDatabaseLoading,
  vaultVariables,
  onVaultCreated,
}) {
  const mentionData = (vaultVariables || []).map((vault) => ({
    id: vault.key,
    value: vault.key,
    display: vault.key,
  }));
  const useStaticBackground = useMemo(() => isSafariLikeBrowser(), []);
  const [backgroundImageSrc, setBackgroundImageSrc] = useState(
    useStaticBackground ? citySafariIllustration : cityIllustration
  );

  const handleBackgroundImageError = () => {
    if (backgroundImageSrc !== cityIllustration) {
      setBackgroundImageSrc(cityIllustration);
    }
  };

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 lg:px-8">
      <div className="relative z-10 flex w-full max-w-4xl flex-col items-center gap-4 text-center">
        <div className="space-y-4">
          <h1 className="text-3xl text-foreground">{`Good Day, ${fullName || 'there'}`}</h1>
        </div>

        <form onSubmit={onSubmit} className="w-full max-w-2xl">
          <div className="relative rounded-2xl gradient-border-ring bg-background/50 p-4 backdrop-blur-sm">
            <div className="min-h-[3.5rem] max-h-32">
              <CustomMentionsEditor
                value={inputValue}
                onChange={onInputChange}
                onKeyDown={onKeyDown}
                placeholder="Hi there! I'm your internal AI assistant. How can I make your day easier?"
                className="border-0 bg-transparent text-base text-left placeholder:text-xs placeholder:text-muted-foreground shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 md:placeholder:text-base"
                mentionData={mentionData}
                mentionTrigger="/"
                menuHeader="Vault Variables"
                onVaultCreated={onVaultCreated}
              />
            </div>

            <div className="mt-4 flex items-center gap-3">
              <div className="flex flex-1 flex-nowrap items-center gap-3 overflow-x-auto">
                <ModelSelector
                  selectedModel={selectedModel}
                  onSelectModel={onSelectModel}
                  modelSections={modelSections}
                  isLoading={isModelLoading}
                />

                <DatabaseSelector
                  selectedDatabase={selectedDatabase}
                  onSelectDatabase={onSelectDatabase}
                  options={databaseOptions}
                  isLoading={isDatabaseLoading}
                />

                <ToolSelector
                  selectedTool={selectedTool}
                  onSelectTool={onSelectTool}
                  categories={toolCategories}
                  isLoading={isToolLoading}
                />
              </div>

              <Button
                type="submit"
                className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-[#4468AE] p-0 text-background hover:bg-[#4468AE]/90 sm:h-10 sm:w-10"
                disabled={isSubmitting || !inputValue.trim()}
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {quickActions.map((action) => (
            <Button
              key={action.label}
              variant="outline"
              className="flex items-center gap-2 rounded-full border-border bg-background/50 px-4 py-2 hover:bg-background/80"
            >
              <action.icon className="h-4 w-4" />
              {action.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-0 flex w-full justify-center overflow-hidden">
        <div className="w-full translate-y-1/3">
          <img
            src={backgroundImageSrc}
            alt="City skyline"
            className="h-auto w-full opacity-70"
            onError={handleBackgroundImageError}
            decoding="async"
          />
        </div>
      </div>
    </div>
  );
}

LandingView.propTypes = {
  inputValue: PropTypes.string.isRequired,
  onInputChange: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
  onKeyDown: PropTypes.func,
  isSubmitting: PropTypes.bool.isRequired,
  selectedModel: PropTypes.string.isRequired,
  onSelectModel: PropTypes.func.isRequired,
  modelSections: PropTypes.arrayOf(
    PropTypes.shape({
      provider: PropTypes.string.isRequired,
      providerLabel: PropTypes.string.isRequired,
      models: PropTypes.arrayOf(PropTypes.string).isRequired,
    })
  ).isRequired,
  isModelLoading: PropTypes.bool.isRequired,
  selectedTool: PropTypes.string.isRequired,
  onSelectTool: PropTypes.func.isRequired,
  toolCategories: PropTypes.arrayOf(toolCategoryPropType).isRequired,
  isToolLoading: PropTypes.bool.isRequired,
  selectedDatabase: PropTypes.string.isRequired,
  onSelectDatabase: PropTypes.func.isRequired,
  databaseOptions: PropTypes.arrayOf(databaseOptionPropType).isRequired,
  isDatabaseLoading: PropTypes.bool.isRequired,
  fullName: PropTypes.string,
  vaultVariables: PropTypes.arrayOf(
    PropTypes.shape({
      key: PropTypes.string.isRequired,
    })
  ),
  onVaultCreated: PropTypes.func,
};

LandingView.defaultProps = {
  onKeyDown: undefined,
  fullName: '',
  vaultVariables: [],
  onVaultCreated: undefined,
};

export default LandingView;
