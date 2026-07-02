import { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronDown, Download, Loader2, Paperclip, Plus, Send, Square, X } from 'lucide-react';
// import { Loader2, Send, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import AgentLoadingSvg from '@/assets/svg/agent-loading.svg';
import DocumentViewer from '@/components/document/DocumentViewer';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import CustomMentionsEditor from '@/components/agent/CustomMentionsEditor';
import { ChatStatusAccordion } from '@/components/agent/ChatStatusAccordion';
import { PromptEnhanceButton } from '@/components/chat/PromptEnhanceButton';
import FileUploadPreview from '@/components/file-upload-preview';
import { VITAL_EVENTS_GROUPS } from '@/constants';
import { cn } from '@/lib/utils';
import { handleFilePreview, MAX_FILES_PER_UPLOAD } from '@/components/agent/utils';

import ChatMessage from './chat-message';
import DatabaseSelector from './database-selector';
import ModelSelector from './model-selector';
import { conversationPropType, databaseOptionPropType, toolCategoryPropType } from './prop-types';
import ToolSelector from './tool-selector';
import UploadedFilesStrip from './uploaded-files-strip';
import WebSearchToggle from './web-search-toggle';
import LoadingMessage from '../LoadingMessage';
import { VoiceMicButton } from '@/components/voice/VoiceMicButton';
import { VoiceSettingsControl } from '@/components/voice/VoiceSettingsControl';
import { VoiceSessionCompact } from '@/components/voice/VoiceSessionCompact';
import { LIVE_VOICE_DEFAULT_PREFERENCES } from '@/lib/live-voice-config';

// Walks the messages array and collapses consecutive stream-event messages into
// grouped accordion items inline. Regular messages (user/assistant) are emitted
// in exact arrival order. Within each stream-event block, REASONING is emitted
// before TOOL_CALL groups (matching agent chat ordering), with tool groups in
// consecutive execution order. Returns a mixed array of messages and group descriptors.
function processMessagesForRender(messages) {
  const result = [];
  let i = 0;
  while (i < messages.length) {
    const msg = messages[i];
    if (msg.role === 'stream-event') {
      // Collect all consecutive stream-event messages in this block
      const block = [];
      while (i < messages.length && messages[i].role === 'stream-event') {
        const m = messages[i];
        block.push({
          id: m.id,
          eventType: m.metadata?.eventType,
          content: m.content,
          tool_name: m.metadata?.tool_name,
          timestamp: m.createdAt,
        });
        i++;
      }
      groupStreamEvents(block).forEach((group) => result.push(group));
    } else {
      result.push(msg);
      i++;
    }
  }
  return result;
}

// Groups dashboard stream events into REASONING and TOOL_CALL accordion items,
// mirroring the groupImportantEvents logic used in AgentChatSidebar.
function groupStreamEvents(streamEvents) {
  if (!streamEvents || streamEvents.length === 0) {
    return [];
  }

  const result = [];

  // Thinking events → single REASONING accordion
  const thinkingEvents = streamEvents.filter((e) => e.eventType === 'thinking');
  if (thinkingEvents.length > 0) {
    result.push({
      type: `${VITAL_EVENTS_GROUPS.REASONING}-group`,
      eventType: VITAL_EVENTS_GROUPS.REASONING,
      id: `${VITAL_EVENTS_GROUPS.REASONING}-group-${thinkingEvents[0].id}`,
      eventGroupSteps: thinkingEvents.map((e) => ({
        id: e.id,
        content: e.content,
        timestamp: e.timestamp,
      })),
    });
  }

  // tool_execution_complete events → one TOOL_CALL accordion per consecutive run of the same tool_name,
  // preserving stream order (A→B→A produces three groups, not two).
  const consecutiveToolGroups = [];
  let currentGroup = null;

  streamEvents.forEach((e) => {
    if (e.eventType === 'tool_execution_complete') {
      const toolName = e.tool_name || 'tool';
      if (currentGroup && currentGroup.toolName === toolName) {
        currentGroup.steps.push(e);
      } else {
        if (currentGroup) {
          consecutiveToolGroups.push(currentGroup);
        }
        currentGroup = { toolName, steps: [e] };
      }
      return;
    }

    if (currentGroup) {
      consecutiveToolGroups.push(currentGroup);
      currentGroup = null;
    }
  });
  if (currentGroup) {
    consecutiveToolGroups.push(currentGroup);
  }

  consecutiveToolGroups.forEach((group, groupIndex) => {
    const toolName = group.toolName;
    const steps = group.steps;
    const combinedData = [];
    let hasNonJsonContent = false;
    const allContents = [];

    steps.forEach((step) => {
      allContents.push(
        typeof step.content === 'string' ? step.content : JSON.stringify(step.content ?? '')
      );
      try {
        let contentToParse = step.content;
        if (typeof contentToParse === 'string' && contentToParse.includes('```')) {
          const match = contentToParse.match(/```(?:json)?\s*([\s\S]*?)```/);
          if (match) {
            contentToParse = match[1].trim();
          }
        }
        combinedData.push(JSON.parse(contentToParse));
      } catch {
        hasNonJsonContent = true;
      }
    });

    let content;
    if (hasNonJsonContent) {
      content = allContents.join('\n\n---\n\n');
    } else {
      const formattedJson = JSON.stringify(
        combinedData.length === 1 ? combinedData[0] : combinedData,
        null,
        2
      );
      content = `\`\`\`json\n${formattedJson}\n\`\`\``;
    }

    result.push({
      type: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group`,
      eventType: VITAL_EVENTS_GROUPS.TOOL_CALL,
      id: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group-${groupIndex}-${steps[0].id}`,
      eventGroupSteps: [
        {
          id: steps[0].id,
          title: `${toolName} executed`,
          content,
          timestamp: steps[0].timestamp,
        },
      ],
    });
  });

  return result;
}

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
  onEditMessage,
  onRetryMessage,
  onShareMessage,
  onNewConversation,
  onDownloadConversation,
  isDownloadingConversation = false,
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
  const endRef = useRef(null);
  const lastStreamingScrollAtRef = useRef(0);
  const formRef = useRef(null);
  const previewRequestIdRef = useRef(0);
  // True while a prompt enhancement request is in flight — used to block sending
  // so an enhancement isn't applied over an already-sent/changed draft.
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [voiceOptionsOpen, setVoiceOptionsOpen] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);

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
  const isVoiceFocusMode = isVoiceActive;
  const hasReadyFiles = uploadedFiles.some((file) => file.status === 'completed');
  const hasUploadingFiles = uploadedFiles.some((file) => file.status === 'uploading');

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
        if (isEnhancing) return;
        onSubmit(event);
      }
    },
    [onSubmit, isEnhancing]
  );

  const handleVoiceToggle = useCallback(() => {
    if (isVoiceActive) {
      onVoiceDeactivate?.();
    } else {
      onVoiceActivate?.();
    }
  }, [isVoiceActive, onVoiceActivate, onVoiceDeactivate]);

  const handleClosePreview = useCallback(() => {
    previewRequestIdRef.current += 1;
    setPreviewData(null);
    setIsPreviewLoading(false);
  }, []);

  const handleFileAttachmentClick = useCallback(async (fileAttachment) => {
    const requestId = previewRequestIdRef.current + 1;
    previewRequestIdRef.current = requestId;
    setPreviewData(null);
    setIsPreviewLoading(true);

    try {
      const result = await handleFilePreview(fileAttachment, import.meta.env.DEV);
      if (previewRequestIdRef.current !== requestId) {
        return;
      }

      if (!result.success) {
        toast.error(result.error.title, {
          description: result.error.description,
        });
        return;
      }

      setPreviewData(result.data);
    } finally {
      if (previewRequestIdRef.current === requestId) {
        setIsPreviewLoading(false);
      }
    }
  }, []);

  const renderMessages = processMessagesForRender(conversation.messages);
  const hasActiveEventGroup =
    renderMessages.length > 0 &&
    renderMessages.some(
      (item, index) =>
        item.type?.endsWith('-group') &&
        conversation.status === 'loading' &&
        index >= renderMessages.length - 2
    );

  return (
    <div className="relative flex h-full min-h-[calc(100vh-4rem)] overflow-hidden bg-background">
      {(previewData || isPreviewLoading) && (
        <aside
          className="absolute inset-0 z-30 flex flex-col border-r border-border bg-background shadow-xl md:relative md:z-auto md:w-[52vw] md:min-w-[28rem] md:max-w-[52rem] md:shadow-none"
          data-testid="dashboard-file-preview"
        >
          <div className="flex h-14 items-center justify-between border-b border-border/60 px-4">
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold">
                {isPreviewLoading
                  ? 'Loading preview'
                  : previewData?.showOriginal
                    ? 'Original Document'
                    : 'Converted Document'}
              </h2>
              <p className="truncate text-xs text-muted-foreground">
                {previewData?.originalFile?.name || 'Preparing document preview'}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleClosePreview}
              className="h-9 w-9 flex-shrink-0 rounded-full"
              aria-label="Close file preview"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            {isPreviewLoading ? (
              <div
                className="flex h-full min-h-[280px] flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground"
                role="status"
                aria-live="polite"
              >
                <Loader2 className="h-7 w-7 animate-spin text-primary" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">Opening your document...</p>
                  <p className="text-xs text-muted-foreground">
                    Preparing a crisp preview for you.
                  </p>
                </div>
              </div>
            ) : (
              <DocumentViewer
                file={previewData?.originalFile}
                convertedData={previewData?.convertedData}
                showOriginal={previewData?.showOriginal}
                documentType={previewData?.documentType}
                documentTemplate={previewData?.documentTemplate}
              />
            )}
          </div>
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div
          className={cn(
            'min-h-0 flex-1 overflow-y-auto px-4 py-6 transition-all duration-200 lg:px-8',
            isVoiceFocusMode && 'pointer-events-none select-none blur-[3px] opacity-35'
          )}
          aria-hidden={isVoiceFocusMode}
        >
          <div
            className={cn(
              'mx-auto flex w-full flex-col gap-4',
              previewData ? 'max-w-4xl' : 'max-w-5xl'
            )}
          >
            {renderMessages.map((item, index, arr) => {
              const isLastItem = index === arr.length - 1;
              const isActivelyStreaming = conversation.status === 'loading' && isLastItem;
              if (item.type && item.type.endsWith('-group')) {
                return (
                  <div
                    key={item.id}
                    className="flex w-full justify-start animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out"
                  >
                    <div className="w-full max-w-full">
                      <ChatStatusAccordion
                        steps={item.eventGroupSteps}
                        eventType={item.eventType}
                        isStreaming={isActivelyStreaming}
                      />
                    </div>
                  </div>
                );
              }
              return (
                <ChatMessage
                  key={item.id}
                  message={item}
                  isStreaming={isActivelyStreaming}
                  vaultKeys={vaultVariables.map((v) => v.key)}
                  onEdit={onEditMessage}
                  onRetry={onRetryMessage}
                  onShare={onShareMessage}
                  onFileAttachmentClick={handleFileAttachmentClick}
                  allMessages={conversation.messages}
                  agentName="Assistant"
                />
              );
            })}
            {conversation.status === 'loading' && !hasActiveEventGroup && (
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

        {/* <VoiceOverlay */}
        {/*   isOpen={isVoiceActive} */}
        {/*   isListening={isVoiceListening} */}
        {/*   isSpeaking={isVoiceSpeaking} */}
        {/*   transcript={voiceTranscript} */}
        {/*   interimTranscript={voiceInterimTranscript} */}
        {/* /> */}

        <div className="sticky bottom-0 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/60">
          <div
            className={cn(
              'mx-auto w-full rounded-2xl border border-border bg-background/50 p-4 backdrop-blur-sm @container',
              previewData ? 'max-w-4xl' : 'max-w-5xl'
            )}
          >
            {!isVoiceActive && (
              <form ref={formRef} onSubmit={onSubmit}>
                <div className="relative rounded-2xl">
                  {uploadError && (
                    <div className="mb-3 rounded-lg border border-destructive bg-destructive/10 px-3 py-2 text-xs text-destructive">
                      {uploadError}
                    </div>
                  )}

                  <UploadedFilesStrip
                    files={uploadedFiles}
                    onRemoveFile={onFileRemove}
                    onClearAll={onClearUploadedFiles}
                    className="mb-3"
                  />

                  <div className="min-h-[3.5rem] max-h-32 overflow-y-auto">
                    <CustomMentionsEditor
                      value={inputValue}
                      onChange={onInputChange}
                      onKeyDown={handleKeyDown}
                      placeholder={t('chatPlaceholder')}
                      testId="chat-input"
                      className="border-0 bg-transparent text-base placeholder:text-xs placeholder:text-muted-foreground shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 md:placeholder:text-base"
                      mentionData={mentionData}
                      mentionTriggers={['{{']}
                      agentOptions={agentOptions}
                      agentOptionsLoading={isAgentLoading}
                      onAgentSelect={onAgentSelect}
                      menuHeader={t('chatVaultVariables')}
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
                      <WebSearchToggle enabled={webSearchEnabled} onToggle={onToggleWebSearch} />

                      {typeof onEnhancePrompt === 'function' && (
                        <PromptEnhanceButton
                          getValue={() => inputValue}
                          onEnhanced={onEnhancePrompt}
                          getMetadata={getEnhanceMetadata}
                          onLoadingChange={setIsEnhancing}
                          disabled={isSubmitting || !inputValue.trim()}
                          label={t('chatEnhancePrompt')}
                        />
                      )}

                      <VoiceMicButton
                        isActive={isVoiceActive}
                        isListening={isVoiceListening}
                        isProcessing={isVoiceConnecting || (isVoiceSpeaking && !isVoiceListening)}
                        onClick={handleVoiceToggle}
                        disabled={isEnhancing}
                      />
                      <Popover open={voiceOptionsOpen} onOpenChange={setVoiceOptionsOpen}>
                        <TooltipProvider delayDuration={300}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <PopoverTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-10 w-10 rounded-full flex-shrink-0"
                                  aria-label="Voice options"
                                >
                                  <ChevronDown className="h-4 w-4" />
                                </Button>
                              </PopoverTrigger>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="text-xs">
                              Voice options
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                        <PopoverContent
                          align="end"
                          side="top"
                          className="w-[340px] border-0 bg-transparent p-0 shadow-none"
                        >
                          <VoiceSettingsControl
                            languageMode={resolvedVoicePreferences.languageMode}
                            suppressionProfile={resolvedVoicePreferences.suppressionProfile}
                            onLanguageModeChange={(languageMode) =>
                              onVoicePreferencesChange?.((current) => ({
                                ...current,
                                languageMode,
                              }))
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

                      {typeof onNewConversation === 'function' && (
                        <TooltipProvider delayDuration={300}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={onNewConversation}
                                className="h-10 w-10 rounded-full flex-shrink-0"
                                aria-label="Start new conversation"
                              >
                                <Plus className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="text-xs">
                              Start new conversation
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      )}

                      {typeof onDownloadConversation === 'function' && (
                        <TooltipProvider delayDuration={300}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={onDownloadConversation}
                                disabled={isDownloadingConversation}
                                className="h-10 w-10 rounded-full flex-shrink-0"
                                aria-label="Download conversation"
                              >
                                {isDownloadingConversation ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Download className="h-4 w-4" />
                                )}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="text-xs">
                              Download conversation
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      )}

                      <FileUploadPreview
                        uploadedFiles={uploadedFiles}
                        onFileSelect={onFileSelect}
                        onValidationError={onFileValidationError}
                        maxFiles={MAX_FILES_PER_UPLOAD}
                        disabled={isSubmitting || isEnhancing}
                        hidePreview
                      >
                        {({ onClick, disabled }) => (
                          <TooltipProvider delayDuration={300}>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={onClick}
                                  disabled={disabled}
                                  className="h-10 w-10 rounded-full flex-shrink-0"
                                  aria-label="Attach file"
                                >
                                  <Paperclip className="h-4 w-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="top" className="text-xs">
                                Attach file
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        )}
                      </FileUploadPreview>

                      <Button
                        type={isSubmitting ? 'button' : 'submit'}
                        onClick={isSubmitting ? onStopMessage : undefined}
                        variant="primary"
                        className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full p-0 sm:h-10 sm:w-10"
                        disabled={
                          !isSubmitting &&
                          (hasUploadingFiles ||
                            (!inputValue.trim() && !hasReadyFiles) ||
                            isEnhancing)
                        }
                        aria-label={isSubmitting ? t('chatStopMessage') : t('chatSendMessage')}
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
              <VoiceSessionCompact
                isConnecting={isVoiceConnecting}
                isListening={isVoiceListening}
                isSpeaking={isVoiceSpeaking}
                transcript={voiceTranscript}
                interimTranscript={voiceInterimTranscript}
                noiseGateStatus={voiceNoiseGateStatus}
                onEnd={handleVoiceToggle}
              />
            )}
          </div>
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
  vaultVariables: PropTypes.arrayOf(
    PropTypes.shape({
      key: PropTypes.string.isRequired,
    })
  ),
  onVaultCreated: PropTypes.func,
  agentOptions: PropTypes.arrayOf(PropTypes.object),
  isAgentLoading: PropTypes.bool,
  onAgentSelect: PropTypes.func,
  onEditMessage: PropTypes.func,
  onRetryMessage: PropTypes.func,
  onShareMessage: PropTypes.func,
  onNewConversation: PropTypes.func,
  onDownloadConversation: PropTypes.func,
  isDownloadingConversation: PropTypes.bool,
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
  uploadedFiles: PropTypes.arrayOf(PropTypes.object),
  uploadError: PropTypes.string,
  onFileSelect: PropTypes.func,
  onFileValidationError: PropTypes.func,
  onFileRemove: PropTypes.func,
  onClearUploadedFiles: PropTypes.func,
};

ChatView.defaultProps = {
  webSearchEnabled: false,
  isVoiceConnecting: false,
  voiceInterimTranscript: '',
  voiceNoiseGateStatus: '',
  voicePreferences: undefined,
  onVoicePreferencesChange: undefined,
  agentOptions: [],
  isAgentLoading: false,
  onAgentSelect: undefined,
  uploadedFiles: [],
  uploadError: null,
  onFileSelect: undefined,
  onFileValidationError: undefined,
  onFileRemove: undefined,
  onClearUploadedFiles: undefined,
};

export default ChatView;
