import { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronDown, Download, Loader2, Paperclip, Send, Square, X } from 'lucide-react';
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
import { isDashboardToolSelectorEnabled } from '@/config/featureFlags';

import ChatMessage from './chat-message';
import { SourcesPanelContent } from '@/components/chat/source-citations/SourcesPanelContent';
import { getAgentDatabaseIds } from './agent-config-utils';
import { ComposerTriggerLegend } from './composer-trigger-legend';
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

const createThinkingEventsGroup = (thinkingEvents) => ({
  type: `${VITAL_EVENTS_GROUPS.REASONING}-group`,
  eventType: VITAL_EVENTS_GROUPS.REASONING,
  id: `${VITAL_EVENTS_GROUPS.REASONING}-group-${thinkingEvents[0].id}`,
  eventGroupSteps: thinkingEvents.map((event) => ({
    id: event.id,
    content: event.content,
    timestamp: event.timestamp,
  })),
});

const flushCurrentToolGroup = (consecutiveToolGroups, currentGroup) => {
  if (currentGroup) {
    consecutiveToolGroups.push(currentGroup);
  }
};

const collectConsecutiveToolGroups = (streamEvents) => {
  const consecutiveToolGroups = [];
  let currentGroup = null;

  streamEvents.forEach((event) => {
    if (event.eventType !== 'tool_execution_complete') {
      flushCurrentToolGroup(consecutiveToolGroups, currentGroup);
      currentGroup = null;
      return;
    }

    const toolName = event.tool_name || 'tool';
    if (currentGroup?.toolName === toolName) {
      currentGroup.steps.push(event);
      return;
    }

    flushCurrentToolGroup(consecutiveToolGroups, currentGroup);
    currentGroup = { toolName, steps: [event] };
  });

  flushCurrentToolGroup(consecutiveToolGroups, currentGroup);
  return consecutiveToolGroups;
};

const stringifyToolStepContent = (content) =>
  typeof content === 'string' ? content : JSON.stringify(content ?? '');

const FENCED_JSON_BLOCK_PATTERN = /```(?:json)?\s*([\s\S]*?)```/;

const unwrapFencedJsonContent = (content) => {
  if (typeof content !== 'string') {
    return content;
  }

  const match = FENCED_JSON_BLOCK_PATTERN.exec(content);
  return match ? match[1].trim() : content;
};

const collectToolGroupContent = (steps) => {
  const combinedData = [];
  let hasNonJsonContent = false;
  const allContents = [];

  steps.forEach((step) => {
    allContents.push(stringifyToolStepContent(step.content));
    try {
      combinedData.push(JSON.parse(unwrapFencedJsonContent(step.content)));
    } catch {
      hasNonJsonContent = true;
    }
  });

  return {
    allContents,
    combinedData,
    hasNonJsonContent,
  };
};

const formatToolGroupContent = ({ allContents, combinedData, hasNonJsonContent }) => {
  if (hasNonJsonContent) {
    return allContents.join('\n\n---\n\n');
  }

  const formattedJson = JSON.stringify(
    combinedData.length === 1 ? combinedData[0] : combinedData,
    null,
    2
  );
  return `\`\`\`json\n${formattedJson}\n\`\`\``;
};

const createToolCallGroup = (group, groupIndex) => {
  const content = formatToolGroupContent(collectToolGroupContent(group.steps));
  const firstStep = group.steps[0];

  return {
    type: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group`,
    eventType: VITAL_EVENTS_GROUPS.TOOL_CALL,
    id: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group-${groupIndex}-${firstStep.id}`,
    eventGroupSteps: [
      {
        id: firstStep.id,
        title: `${group.toolName} executed`,
        content,
        timestamp: firstStep.timestamp,
      },
    ],
  };
};

const getThinkingEventGroups = (streamEvents) => {
  const thinkingEvents = streamEvents.filter((event) => event.eventType === 'thinking');
  return thinkingEvents.length > 0 ? [createThinkingEventsGroup(thinkingEvents)] : [];
};

// Groups dashboard stream events into REASONING and TOOL_CALL accordion items,
// mirroring the groupImportantEvents logic used in AgentChatSidebar.
function groupStreamEvents(streamEvents = []) {
  return getThinkingEventGroups(streamEvents).concat(
    collectConsecutiveToolGroups(streamEvents).map(createToolCallGroup)
  );
}

function getPreviewTitle(isPreviewLoading, previewData) {
  if (isPreviewLoading) {
    return 'Loading preview';
  }

  return previewData?.showOriginal ? 'Original Document' : 'Converted Document';
}

function PreviewPanelBody({ isPreviewLoading, previewData }) {
  if (isPreviewLoading) {
    return (
      <div
        className="flex h-full min-h-[280px] flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground"
        role="status"
        aria-live="polite"
      >
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-foreground">Opening your document...</p>
          <p className="text-xs text-muted-foreground">Preparing a crisp preview for you.</p>
        </div>
      </div>
    );
  }

  return (
    <DocumentViewer
      file={previewData?.originalFile}
      convertedData={previewData?.convertedData}
      showOriginal={previewData?.showOriginal}
      documentType={previewData?.documentType}
      documentTemplate={previewData?.documentTemplate}
    />
  );
}

PreviewPanelBody.propTypes = {
  isPreviewLoading: PropTypes.bool.isRequired,
  previewData: PropTypes.shape({
    convertedData: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
    documentTemplate: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
    documentType: PropTypes.string,
    originalFile: PropTypes.object,
    showOriginal: PropTypes.bool,
  }),
};

function hasActiveStreamingEventGroup(renderMessages, conversationStatus) {
  if (conversationStatus !== 'loading') {
    return false;
  }

  return renderMessages.some(
    (item, index) => item.type?.endsWith('-group') && index >= renderMessages.length - 2
  );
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
  attachedAgent,
  skillOptions,
  isSkillLoading,
  onSkillSelect,
  onSkillsSelect,
  mentionRestore,
  onEditMessage,
  onRetryMessage,
  onShareMessage,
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
  // Sources for the docked right-side panel (opened from a message's "N sources"
  // pill). Kept local so the panel reflows the chat instead of overlaying it.
  // `displayedSources` lags `sourcesPanelData` so the panel keeps its content
  // while it animates closed, then unmounts the content on transition end.
  const [sourcesPanelData, setSourcesPanelData] = useState(null);
  const [displayedSources, setDisplayedSources] = useState(null);
  const isSourcesPanelOpen = Boolean(sourcesPanelData);

  const openSourcesPanel = useCallback((sources) => {
    setSourcesPanelData(sources);
    setDisplayedSources(sources);
  }, []);
  const closeSourcesPanel = useCallback(() => setSourcesPanelData(null), []);

  const mentionData =
    vaultVariables?.map((vault) => ({
      id: vault.key,
      value: vault.key,
      display: vault.key,
    })) ?? [];

  const lastMessage = conversation.messages[conversation.messages.length - 1];
  const lastMessageContentLength =
    typeof lastMessage?.content === 'string' ? lastMessage.content.length : 0;
  const userMessageCount = conversation.messages.filter(
    (message) => message.role === 'user'
  ).length;
  const isVoiceFocusMode = isVoiceActive;
  const hasReadyFiles = uploadedFiles.some((file) => file.status === 'completed');
  const hasUploadingFiles = uploadedFiles.some((file) => file.status === 'uploading');
  // When an agent is attached, the model/database selectors are locked and reflect
  // the agent's own configuration instead of the dashboard selections.
  const isAgentSelected = Boolean(attachedAgent);
  const agentModel = attachedAgent?.model || '';
  const agentDatabaseIds = getAgentDatabaseIds(attachedAgent);
  const downloadConversationIcon = isDownloadingConversation ? (
    <Loader2 className="h-4 w-4 animate-spin" />
  ) : (
    <Download className="h-4 w-4" />
  );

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
  const hasActiveEventGroup = hasActiveStreamingEventGroup(renderMessages, conversation.status);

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
                {getPreviewTitle(isPreviewLoading, previewData)}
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
            <PreviewPanelBody isPreviewLoading={isPreviewLoading} previewData={previewData} />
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
              if (item.type?.endsWith('-group')) {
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
                  onOpenSources={openSourcesPanel}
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

        <div className="sticky bottom-0 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/60">
          <div
            data-composer-surface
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
                      skillOptions={skillOptions}
                      skillOptionsLoading={isSkillLoading}
                      onSkillSelect={onSkillSelect}
                      onSkillsSelect={onSkillsSelect}
                      mentionRestore={mentionRestore}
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
                                {downloadConversationIcon}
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
          {!isVoiceActive && <ComposerTriggerLegend className="mx-auto max-w-5xl justify-center" />}
        </div>
      </div>

      {/* Sources drawer. Animating the wrapper's width (0 → 25rem) shrinks the
          chat's flex column in lockstep, so opening the panel resizes the chat
          smoothly instead of the slot snapping open and the panel sliding in
          after. The inner content is a fixed width pinned to the right and
          revealed by the clipping wrapper, so the text doesn't reflow mid-animation. */}
      <div
        data-testid="dashboard-sources-panel"
        onTransitionEnd={(event) => {
          if (event.propertyName === 'width' && !isSourcesPanelOpen) {
            setDisplayedSources(null);
          }
        }}
        className={cn(
          'absolute inset-y-0 right-0 z-30 h-full flex-none overflow-hidden transition-[width] duration-300 ease-out md:relative md:inset-auto',
          isSourcesPanelOpen ? 'w-screen md:w-[25rem]' : 'w-0'
        )}
      >
        <div className="absolute right-0 top-0 h-full w-screen border-l border-border bg-background shadow-xl md:w-[25rem] md:shadow-none">
          {displayedSources && (
            <SourcesPanelContent sources={displayedSources} onClose={closeSourcesPanel} />
          )}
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
  attachedAgent: PropTypes.object,
  skillOptions: PropTypes.arrayOf(PropTypes.object),
  isSkillLoading: PropTypes.bool,
  onSkillSelect: PropTypes.func,
  onSkillsSelect: PropTypes.func,
  mentionRestore: PropTypes.object,
  onEditMessage: PropTypes.func,
  onRetryMessage: PropTypes.func,
  onShareMessage: PropTypes.func,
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
  attachedAgent: null,
  skillOptions: [],
  isSkillLoading: false,
  onSkillSelect: undefined,
  onSkillsSelect: undefined,
  uploadedFiles: [],
  uploadError: null,
  onFileSelect: undefined,
  onFileValidationError: undefined,
  onFileRemove: undefined,
  onClearUploadedFiles: undefined,
};

export default ChatView;
