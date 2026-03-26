import { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Loader2, Send, Square } from 'lucide-react';

import AgentLoadingSvg from '@/assets/svg/agent-loading.svg';
import { Button } from '@/components/ui/button';
import CustomMentionsEditor from '@/components/agent/CustomMentionsEditor';

import ChatMessage from './chat-message';
import DatabaseSelector from './database-selector';
import ModelSelector from './model-selector';
import { conversationPropType, databaseOptionPropType, toolCategoryPropType } from './prop-types';
import ToolSelector from './tool-selector';
import LoadingMessage from '../LoadingMessage';
import { useVoiceRecognition } from '@/hooks/use-voice-recognition';
import { VoiceMicButton } from '@/components/voice/VoiceMicButton';

function ChatView({
  conversation,
  inputValue,
  onInputChange,
  onSubmit,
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
  onEditMessage,
  onRetryMessage,
  onShareMessage,
  onResendMessage,
}) {
  const endRef = useRef(null);
  const lastStreamingScrollAtRef = useRef(0);
  const formRef = useRef(null);
  const [voicePanelOpen, setVoicePanelOpen] = useState(false);
  const voiceRecognition = useVoiceRecognition();

  const mentionData = (vaultVariables || []).map((vault) => ({
    id: vault.key,
    value: vault.key,
    display: vault.key,
  }));

  const lastMessage = conversation.messages[conversation.messages.length - 1];
  const lastMessageContentLength =
    typeof lastMessage?.content === 'string' ? lastMessage.content.length : 0;
  const userMessageCount = conversation.messages.filter(
    (message) => message.role === 'user'
  ).length;

  useEffect(() => {
    if (conversation.status === 'loading') {
      const now = Date.now();
      if (now - lastStreamingScrollAtRef.current < 80) {
        return;
      }
      lastStreamingScrollAtRef.current = now;
    }

    if (endRef.current) {
      endRef.current.scrollIntoView({
        behavior: conversation.status === 'loading' ? 'auto' : 'smooth',
        block: 'end',
      });
    }
  }, [conversation.messages.length, conversation.status, lastMessageContentLength]);

  const handleKeyDown = useCallback(
    (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        onSubmit(event);
      }
    },
    [onSubmit]
  );

  const handleVoiceToggle = useCallback(() => {
    if (voicePanelOpen) {
      voiceRecognition.stop();
      setVoicePanelOpen(false);
    } else {
      setVoicePanelOpen(true);
      voiceRecognition.start((text) => {
        onInputChange({ target: { value: text } });
        // Submit after React has processed the state update
        setTimeout(() => formRef.current?.requestSubmit(), 0);
      });
    }
  }, [voicePanelOpen, voiceRecognition, onInputChange]);

  return (
    <div className="flex h-full min-h-[calc(100vh-4rem)] flex-col">
      <div className="flex-1 overflow-y-auto px-4 py-6 lg:px-8">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
          {conversation.messages.map((message) => (
            <ChatMessage
              key={message.id}
              message={message}
              vaultKeys={vaultVariables.map((v) => v.key)}
              onEdit={onEditMessage}
              onRetry={onRetryMessage}
              onShare={onShareMessage}
              onResend={onResendMessage}
            />
          ))}
          {conversation.status === 'loading' && (
            <div className="flex w-full justify-start" role="status" aria-live="polite">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <img src={AgentLoadingSvg} alt="Loading" className="h-6 w-6" aria-hidden="true" />
                <span className="font-medium text-muted-foreground">
                  <LoadingMessage userMessageCount={userMessageCount} />
                </span>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>

      <div className="sticky bottom-0 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto w-full max-w-5xl">
          <form ref={formRef} onSubmit={onSubmit}>
            <div className="relative rounded-2xl border border-border bg-background/50 p-4 backdrop-blur-sm">
              <div className="min-h-[3.5rem] max-h-32 overflow-y-auto">
                {voicePanelOpen && (voiceRecognition.interimTranscript || voiceRecognition.transcript) && (
                <p className="mb-1 px-1 text-xs italic text-muted-foreground">
                  {voiceRecognition.interimTranscript || voiceRecognition.transcript}
                </p>
              )}
              <CustomMentionsEditor
                  value={inputValue}
                  onChange={onInputChange}
                  onKeyDown={handleKeyDown}
                  placeholder="Type your next message..."
                  className="border-0 bg-transparent text-base placeholder:text-xs placeholder:text-muted-foreground shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 md:placeholder:text-base"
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

                <VoiceMicButton
                  isActive={voicePanelOpen}
                  isListening={voiceRecognition.isListening}
                  isProcessing={false}
                  onClick={handleVoiceToggle}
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
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

ChatView.propTypes = {
  conversation: conversationPropType.isRequired,
  inputValue: PropTypes.string.isRequired,
  onInputChange: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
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
  vaultVariables: PropTypes.arrayOf(
    PropTypes.shape({
      key: PropTypes.string.isRequired,
    })
  ),
  onVaultCreated: PropTypes.func,
  onEditMessage: PropTypes.func,
  onRetryMessage: PropTypes.func,
  onShareMessage: PropTypes.func,
  onResendMessage: PropTypes.func,
};

export default ChatView;
