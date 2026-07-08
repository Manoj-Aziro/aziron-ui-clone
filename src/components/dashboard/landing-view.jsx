import { ChevronDown, Paperclip, Send, Square } from 'lucide-react';
import PropTypes from 'prop-types';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import citySafariIllustration from '@/assets/svg/city-safari.svg';
import cityIllustration from '@/assets/svg/city.svg';
import CustomMentionsEditor from '@/components/agent/CustomMentionsEditor';
import { PromptEnhanceButton } from '@/components/chat/PromptEnhanceButton';
import FileUploadPreview from '@/components/file-upload-preview';
import { Button } from '@/components/ui/button';
import { VoiceMicButton } from '@/components/voice/VoiceMicButton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MAX_FILES_PER_UPLOAD } from '@/components/agent/utils';
import { isDashboardToolSelectorEnabled } from '@/config/featureFlags';

import { getAgentDatabaseIds } from './agent-config-utils';
import { ComposerTriggerLegend } from './composer-trigger-legend';
import DatabaseSelector from './database-selector';
import ModelSelector from './model-selector';
import { databaseOptionPropType, toolCategoryPropType } from './prop-types';
import ToolSelector from './tool-selector';
import UploadedFilesStrip from './uploaded-files-strip';
import WebSearchToggle from './web-search-toggle';
import azironLogoAnimated from '@/assets/gif/aziron-logo.gif';
import { VoiceSettingsControl } from '@/components/voice/VoiceSettingsControl';
import { VoiceSessionCompact } from '@/components/voice/VoiceSessionCompact';
import { LIVE_VOICE_DEFAULT_PREFERENCES } from '@/lib/live-voice-config';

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
  onStopMessage,
  selectedModel,
  onSelectModel,
  modelSections,
  isModelLoading,
  selectedTool,
  onSelectTool,
  webSearchEnabled,
  onToggleWebSearch,
  toolCategories,
  isToolLoading,
  selectedDatabase,
  onSelectDatabase,
  databaseOptions,
  isDatabaseLoading,
  onEnhancePrompt,
  getEnhanceMetadata,
  vaultVariables,
  onVaultCreated,
  agentOptions,
  isAgentLoading,
  onAgentSelect,
  attachedAgent,
  skillOptions,
  isSkillLoading,
  onSkillSelect,
  onSkillsSelect,
  isVoiceActive,
  isVoiceConnecting,
  onVoiceActivate,
  onVoiceDeactivate,
  isVoiceListening,
  isVoiceSpeaking,
  voiceTranscript,
  voiceInterimTranscript,
  voiceNoiseGateStatus,
  voicePreferences,
  onVoicePreferencesChange,
  uploadedFiles = [],
  uploadError = null,
  onFileSelect,
  onFileValidationError,
  onFileRemove,
  onClearUploadedFiles,
}) {
  const { t } = useTranslation('dashboard');
  const resolvedVoicePreferences = voicePreferences || LIVE_VOICE_DEFAULT_PREFERENCES;
  const mentionData = (vaultVariables || []).map((vault) => ({
    id: vault.key,
    value: vault.key,
    display: vault.key,
  }));
  const useStaticBackground = useMemo(() => isSafariLikeBrowser(), []);
  const [backgroundImageSrc, setBackgroundImageSrc] = useState(
    useStaticBackground ? citySafariIllustration : cityIllustration
  );
  // True while a prompt enhancement request is in flight — used to block sending
  // so an enhancement isn't applied over an already-sent/changed draft.
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [voiceOptionsOpen, setVoiceOptionsOpen] = useState(false);
  const hasReadyFiles = uploadedFiles.some((file) => file.status === 'completed');
  const hasUploadingFiles = uploadedFiles.some((file) => file.status === 'uploading');
  // When an agent is attached, the model/database selectors are locked and reflect
  // the agent's own configuration instead of the dashboard selections.
  const isAgentSelected = Boolean(attachedAgent);
  const agentModel = attachedAgent?.model || '';
  const agentDatabaseIds = getAgentDatabaseIds(attachedAgent);

  const handleKeyDown = (event) => {
    if (isEnhancing && event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      return;
    }
    onKeyDown?.(event);
  };

  const handleBackgroundImageError = () => {
    if (backgroundImageSrc !== cityIllustration) {
      setBackgroundImageSrc(cityIllustration);
    }
  };

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 lg:px-8 pb-16 sm:pb-0">
      <div className="relative z-10 flex w-full max-w-4xl flex-col items-center gap-4 text-center pb-14">
        {!isVoiceActive && (
          <div className="space-y-4">
            <img
              src={azironLogoAnimated}
              alt="Aziron logo"
              className="h-[100px] w-[100px] mx-auto"
            />

            <h1 className="text-3xl text-foreground">
              {fullName ? t('landingGreeting', { name: fullName }) : t('landingGreetingDefault')}
            </h1>
          </div>
        )}
        <div className="rounded-2xl gradient-border-ring bg-background/50 w-full max-w-2xl backdrop-blur-sm focus-within:ring-1 focus-within:ring-ring">
          {!isVoiceActive && (
            <form onSubmit={onSubmit} className="w-full max-w-2xl">
              <div className="relative p-4">
                {uploadError && (
                  <div className="mb-3 rounded-lg border border-destructive bg-destructive/10 px-3 py-2 text-left text-xs text-destructive">
                    {uploadError}
                  </div>
                )}

                <UploadedFilesStrip
                  files={uploadedFiles}
                  onRemoveFile={onFileRemove}
                  onClearAll={onClearUploadedFiles}
                  className="mb-3 text-left"
                />

                <div className="min-h-[3.5rem] max-h-32 overflow-y-auto">
                  <CustomMentionsEditor
                    value={inputValue}
                    onChange={onInputChange}
                    onKeyDown={handleKeyDown}
                    placeholder={t('landingPlaceholder')}
                    testId="chat-input"
                    className="border-0 bg-transparent text-base text-left placeholder:text-xs placeholder:text-muted-foreground shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 md:placeholder:text-base"
                    mentionData={mentionData}
                    mentionTriggers={['{{']}
                    agentOptions={agentOptions}
                    agentOptionsLoading={isAgentLoading}
                    onAgentSelect={onAgentSelect}
                    skillOptions={skillOptions}
                    skillOptionsLoading={isSkillLoading}
                    onSkillSelect={onSkillSelect}
                    onSkillsSelect={onSkillsSelect}
                    menuHeader={t('landingVaultVariables')}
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
                      readOnly={isAgentSelected}
                      readOnlyModel={agentModel}
                    />

                    <DatabaseSelector
                      selectedDatabase={selectedDatabase}
                      onSelectDatabase={onSelectDatabase}
                      options={databaseOptions}
                      isLoading={isDatabaseLoading}
                      readOnly={isAgentSelected}
                      readOnlyDatabaseIds={agentDatabaseIds}
                    />

                    {isDashboardToolSelectorEnabled ? (
                      <ToolSelector
                        selectedTool={selectedTool}
                        onSelectTool={onSelectTool}
                        categories={toolCategories}
                        isLoading={isToolLoading}
                        readOnly={isAgentSelected}
                      />
                    ) : null}
                  </div>

                  <div className="flex flex-shrink-0 items-center gap-2">
                    <WebSearchToggle
                      enabled={webSearchEnabled}
                      onToggle={onToggleWebSearch}
                      disabled={isAgentSelected}
                    />

                    <FileUploadPreview
                      uploadedFiles={uploadedFiles}
                      onFileSelect={onFileSelect}
                      onValidationError={onFileValidationError}
                      maxFiles={MAX_FILES_PER_UPLOAD}
                      disabled={isSubmitting || isEnhancing}
                      hidePreview
                    >
                      {({ onClick, disabled }) => (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={onClick}
                          disabled={disabled}
                          className="h-10 w-10 sm:h-8 sm:w-8"
                          aria-label="Attach file"
                        >
                          <Paperclip className="h-4 w-4" />
                        </Button>
                      )}
                    </FileUploadPreview>

                    {typeof onEnhancePrompt === 'function' && (
                      <PromptEnhanceButton
                        getValue={() => inputValue}
                        onEnhanced={onEnhancePrompt}
                        getMetadata={getEnhanceMetadata}
                        onLoadingChange={setIsEnhancing}
                        disabled={isSubmitting || !inputValue.trim()}
                        label={t('chatEnhancePrompt')}
                        className="h-10 w-10 sm:h-8 sm:w-8"
                      />
                    )}
                    <VoiceMicButton
                      isActive={isVoiceActive}
                      isListening={isVoiceListening}
                      isProcessing={isVoiceConnecting || isVoiceSpeaking}
                      onClick={isVoiceActive ? onVoiceDeactivate : onVoiceActivate}
                      disabled={isEnhancing}
                      className="h-10 w-10 sm:h-8 sm:w-8"
                    />
                    <Popover open={voiceOptionsOpen} onOpenChange={setVoiceOptionsOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-10 w-10 sm:h-8 sm:w-8"
                          aria-label="Voice options"
                        >
                          <ChevronDown className="h-4 w-4" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="end"
                        side="top"
                        className="w-[340px] border-0 bg-transparent p-0 shadow-none"
                      >
                        <VoiceSettingsControl
                          languageMode={resolvedVoicePreferences.languageMode}
                          suppressionProfile={resolvedVoicePreferences.suppressionProfile}
                          onLanguageModeChange={(languageMode) =>
                            onVoicePreferencesChange?.((current) => ({ ...current, languageMode }))
                          }
                          onSuppressionProfileChange={(suppressionProfile) =>
                            onVoicePreferencesChange?.((current) => ({
                              ...current,
                              suppressionProfile,
                            }))
                          }
                        />
                      </PopoverContent>
                    </Popover>
                    <Button
                      type={isSubmitting ? 'button' : 'submit'}
                      onClick={isSubmitting ? onStopMessage : undefined}
                      variant="primary"
                      className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full p-0 sm:h-10 sm:w-10"
                      disabled={
                        !isSubmitting &&
                        (hasUploadingFiles || (!inputValue.trim() && !hasReadyFiles) || isEnhancing)
                      }
                      aria-label={isSubmitting ? t('landingStopMessage') : t('landingSendMessage')}
                      data-testid="send-button"
                    >
                      {isSubmitting ? (
                        <Square className="h-4 w-4" fill="currentColor" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            </form>
          )}

          {isVoiceActive && (
            <div className="p-4">
              <VoiceSessionCompact
                isConnecting={isVoiceConnecting}
                isListening={isVoiceListening}
                isSpeaking={isVoiceSpeaking}
                transcript={voiceTranscript}
                interimTranscript={voiceInterimTranscript}
                noiseGateStatus={voiceNoiseGateStatus}
                onEnd={onVoiceDeactivate}
              />
            </div>
          )}
        </div>
        {!isVoiceActive && <ComposerTriggerLegend className="justify-center" />}
      </div>

      <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-0 flex w-full justify-center overflow-hidden">
        <div className="w-[180%] sm:w-full h-[120px] sm:h-auto  sm:translate-y-1/3">
          <img
            src={backgroundImageSrc}
            alt="City skyline"
            className="w-full h-full object-cover opacity-70"
            onError={handleBackgroundImageError}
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
  onStopMessage: PropTypes.func.isRequired,
  isVoiceActive: PropTypes.bool,
  isVoiceConnecting: PropTypes.bool,
  onVoiceActivate: PropTypes.func,
  onVoiceDeactivate: PropTypes.func,
  isVoiceListening: PropTypes.bool,
  isVoiceSpeaking: PropTypes.bool,
  voiceTranscript: PropTypes.string,
  voiceInterimTranscript: PropTypes.string,
  voiceNoiseGateStatus: PropTypes.string,
  voicePreferences: PropTypes.shape({
    languageMode: PropTypes.string.isRequired,
    language: PropTypes.string.isRequired,
    suppressionProfile: PropTypes.string.isRequired,
  }),
  onVoicePreferencesChange: PropTypes.func,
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
  webSearchEnabled: PropTypes.bool,
  onToggleWebSearch: PropTypes.func.isRequired,
  toolCategories: PropTypes.arrayOf(toolCategoryPropType).isRequired,
  isToolLoading: PropTypes.bool.isRequired,
  selectedDatabase: PropTypes.string.isRequired,
  onSelectDatabase: PropTypes.func.isRequired,
  databaseOptions: PropTypes.arrayOf(databaseOptionPropType).isRequired,
  isDatabaseLoading: PropTypes.bool.isRequired,
  onEnhancePrompt: PropTypes.func,
  getEnhanceMetadata: PropTypes.func,
  fullName: PropTypes.string,
  vaultVariables: PropTypes.arrayOf(
    PropTypes.shape({
      key: PropTypes.string.isRequired,
    })
  ),
  onVaultCreated: PropTypes.func,
  agentOptions: PropTypes.arrayOf(PropTypes.object),
  isAgentLoading: PropTypes.bool,
  onAgentSelect: PropTypes.func,
  attachedAgent: PropTypes.object,
  skillOptions: PropTypes.arrayOf(PropTypes.object),
  isSkillLoading: PropTypes.bool,
  onSkillSelect: PropTypes.func,
  onSkillsSelect: PropTypes.func,
  uploadedFiles: PropTypes.arrayOf(PropTypes.object),
  uploadError: PropTypes.string,
  onFileSelect: PropTypes.func,
  onFileValidationError: PropTypes.func,
  onFileRemove: PropTypes.func,
  onClearUploadedFiles: PropTypes.func,
};

LandingView.defaultProps = {
  onKeyDown: undefined,
  fullName: '',
  vaultVariables: [],
  onVaultCreated: undefined,
  agentOptions: [],
  isAgentLoading: false,
  onAgentSelect: undefined,
  attachedAgent: null,
  skillOptions: [],
  isSkillLoading: false,
  onSkillSelect: undefined,
  onSkillsSelect: undefined,
  webSearchEnabled: false,
  isVoiceActive: false,
  isVoiceConnecting: false,
  onVoiceActivate: undefined,
  onVoiceDeactivate: undefined,
  isVoiceListening: false,
  isVoiceSpeaking: false,
  voiceTranscript: '',
  voiceInterimTranscript: '',
  voiceNoiseGateStatus: '',
  voicePreferences: undefined,
  onVoicePreferencesChange: undefined,
  uploadedFiles: [],
  uploadError: null,
  onFileSelect: undefined,
  onFileValidationError: undefined,
  onFileRemove: undefined,
  onClearUploadedFiles: undefined,
};

export default LandingView;
