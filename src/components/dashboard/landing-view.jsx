import { Send, Square } from 'lucide-react';
import PropTypes from 'prop-types';
import { useCallback, useMemo, useRef, useState } from 'react';

import citySafariIllustration from '@/assets/svg/city-safari.svg';
import cityIllustration from '@/assets/svg/city.svg';
import CustomMentionsEditor from '@/components/agent/CustomMentionsEditor';
import { Button } from '@/components/ui/button';
import { VoiceMicButton } from '@/components/voice/VoiceMicButton';
import { VoiceOverlay } from '@/components/voice/VoiceOverlay';
import { useVoiceRecognition } from '@/hooks/use-voice-recognition';

import DatabaseSelector from './database-selector';
import ModelSelector from './model-selector';
import { databaseOptionPropType, toolCategoryPropType } from './prop-types';
import ToolSelector from './tool-selector';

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
  const [voiceActive, setVoiceActive] = useState(false);

  const recognition = useVoiceRecognition();

  // Keep mutable refs to the latest callbacks/values so stable callbacks never
  // need to be recreated (avoids restarting recognition on every keystroke).
  const onInputChangeRef = useRef(onInputChange);
  const onSubmitRef = useRef(onSubmit);
  const inputValueRef = useRef(inputValue);
  const voiceActiveRef = useRef(false);
  onInputChangeRef.current = onInputChange;
  onSubmitRef.current = onSubmit;
  inputValueRef.current = inputValue;

  const handleBackgroundImageError = () => {
    if (backgroundImageSrc !== cityIllustration) {
      setBackgroundImageSrc(cityIllustration);
    }
  };

  // Stable callback — on final transcript: set input value then auto-submit.
  // voiceActiveRef is cleared immediately to block any subsequent recognition results
  // before recognition.stop() has had time to fire.
  const stableHandleFinal = useCallback((text) => {
    if (!voiceActiveRef.current || !text.trim()) return;
    voiceActiveRef.current = false; // block re-entry immediately
    onInputChangeRef.current({ target: { value: text.trim() } });
    // Submit after React commits the input value update
    setTimeout(() => {
      recognition.stop();
      setVoiceActive(false);
      onSubmitRef.current({ preventDefault: () => {} });
    }, 0);
  }, [recognition]);

  const activateVoice = useCallback(() => {
    voiceActiveRef.current = true;
    setVoiceActive(true);
    recognition.start(stableHandleFinal);
  }, [recognition, stableHandleFinal]);

  const deactivateVoice = useCallback(() => {
    voiceActiveRef.current = false;
    recognition.stop();
    setVoiceActive(false);
  }, [recognition]);

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-4 lg:px-8">
      {/* Voice overlay — covers the whole landing area */}
      <VoiceOverlay
        isOpen={voiceActive}
        isListening={recognition.isListening}
        isSpeaking={false}
        transcript={recognition.transcript}
        interimTranscript={recognition.interimTranscript}
      />

      <div className="relative z-10 flex w-full max-w-4xl flex-col items-center gap-4 text-center">
        <div className="space-y-4">
          <h1 className="text-3xl text-foreground">{`Good Day, ${fullName || 'there'}`}</h1>
        </div>

        <form onSubmit={onSubmit} className="w-full max-w-2xl">
          <div className="relative rounded-2xl gradient-border-ring bg-background/50 p-4 backdrop-blur-sm focus-within:ring-1 focus-within:ring-ring">
            <div className="min-h-[3.5rem] max-h-32 overflow-y-auto">
              <CustomMentionsEditor
                value={inputValue}
                onChange={onInputChange}
                onKeyDown={onKeyDown}
                placeholder="Hi there! I'm your internal AI assistant. How can I make your day easier?"
                className="border-0 bg-transparent text-base text-left placeholder:text-xs placeholder:text-muted-foreground shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 md:placeholder:text-base"
                mentionData={mentionData}
                mentionTriggers={['/', '{{']}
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

              <div className="flex flex-shrink-0 items-center gap-2">
                {voiceActive ? (
                  /* ── Voice-active controls ── */
                  <Button
                    type="button"
                    onClick={deactivateVoice}
                    className="flex items-center gap-1.5 rounded-full bg-primary px-3 h-10 sm:h-8 text-primary-foreground hover:bg-primary/90"
                    aria-label="End voice session"
                  >
                    {/* Animated sound bars */}
                    <span className="flex items-end gap-px h-3.5">
                      {[0.6, 1.0, 0.7, 0.9, 0.5].map((h, i) => (
                        <span
                          key={i}
                          style={{
                            animationDelay: `${i * 80}ms`,
                            height: `${Math.round(h * 14)}px`,
                          }}
                          className="w-[2px] rounded-full bg-primary-foreground animate-bounce"
                        />
                      ))}
                    </span>
                    <span className="text-sm font-medium">End</span>
                  </Button>
                ) : (
                  /* ── Normal mic + send controls ── */
                  <>
                    <VoiceMicButton
                      isActive={false}
                      isListening={false}
                      isProcessing={false}
                      onClick={activateVoice}
                      className="h-10 w-10 sm:h-8 sm:w-8"
                    />
                    <Button
                      type={isSubmitting ? 'button' : 'submit'}
                      onClick={isSubmitting ? onStopMessage : undefined}
                      variant="primary"
                      className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full p-0 sm:h-10 sm:w-10"
                      disabled={!isSubmitting && !inputValue.trim()}
                      aria-label={isSubmitting ? 'Stop message' : 'Send message'}
                    >
                      {isSubmitting ? (
                        <Square className="h-4 w-4" fill="currentColor" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </form>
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
  onStopMessage: PropTypes.func.isRequired,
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
