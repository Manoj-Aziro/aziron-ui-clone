import { ChevronDown, Database, Download, Paperclip, Plus, Send, Square } from 'lucide-react';
import PropTypes from 'prop-types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { CustomMentionsEditor } from '@/components/agent/CustomMentionsEditor';
import { PromptEnhanceButton } from '@/components/chat/PromptEnhanceButton';
import FileUploadPreview from '@/components/file-upload-preview';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import WebSearchToggle from '@/components/dashboard/web-search-toggle';
import { VoiceMicButton } from '@/components/voice/VoiceMicButton';
import { VoiceSettingsControl } from '@/components/voice/VoiceSettingsControl';
import HistoryPopover from '@/components/agent/HistoryPopover';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { useChatState } from '@/hooks/useChatState';
import { useConversationHistory } from '@/hooks/useConversationHistory';
import { useVaults } from '@/hooks/useVaults';
import { useVoiceRealtime as useVoiceConversation } from '@/hooks/use-voice-realtime';
import { useFlowBuilderContext } from '@/components/flow-builder/useFlowBuilderContext';
import { useTranslation } from 'react-i18next';
import { CHAT_COMPOSER_INPUT_ID, focusChatComposer } from '@/lib/focusChatComposer';
import { composeEnhancePayload, modelPart } from '@/lib/promptEnhancement';
import { cn } from '@/lib/utils';
import { getStreamController } from '@/lib/activeStreamRegistry';
import { sendAgentMessage } from '@/redux/thunks/agentMessageThunk';
import { sendFlowMessage, resumeFlowExecution } from '@/redux/thunks/flowChatThunk';
import { checkFilesStatus, convertFilesToBase64 } from '@/redux/thunks/fileThunk';
import { downloadConversation } from '@/utils/conversation-download-util';
import {
  openVoicePanel,
  closeVoicePanel,
  openVoiceSettings,
  closeVoiceSettings,
  selectVoicePanelOpen,
  selectVoiceSettingsOpen,
} from '@/redux/slices/voiceUiSlice';
import {
  selectConversationHistoryState,
  loadConversationDetail,
  downloadHistoryItem,
  openHistory,
  closeHistory,
} from '@/redux/slices/conversationHistorySlice';
import {
  selectAvailableVectorDatabases,
  selectIsLoadingVectorDatabases,
  selectScopedVectorDatabases,
} from '@/redux/slices/vectorDbSlice';
import { MAX_FILES_PER_UPLOAD } from '@/components/agent/utils';

const MIN_EDITOR_HEIGHT = 50;

const getFlowVariableValue = (variable) =>
  variable?.value ?? variable?.default_value ?? variable?.defaultValue ?? '';

const hasMissingRequiredFlowVariables = (variables) =>
  (Array.isArray(variables) ? variables : []).some((variable) => {
    if (!variable?.required) return false;
    const value = getFlowVariableValue(variable);
    return value === undefined || value === null || (typeof value === 'string' && !value.trim());
  });

export function ChatComposer({
  editorExtraHeight,
  onFileSelect,
  onValidationError,
  onNewConversation,
  onAfterSend,
  isKbInvalid,
}) {
  const dispatch = useAppDispatch();
  const { chatState, activeAgent, webSearchEnabled, selectedDatabaseIds, actions } = useChatState();
  const { t } = useTranslation('agent-chat', { keyPrefix: 'chatSidebar' });

  const messages = useMemo(() => chatState?.messages ?? [], [chatState?.messages]);
  const uploadedFiles = useMemo(() => chatState?.uploadedFiles ?? [], [chatState?.uploadedFiles]);
  const selectedContextFiles = useMemo(
    () => chatState?.selectedContextFiles ?? [],
    [chatState?.selectedContextFiles]
  );
  const currentQuery = chatState?.currentQuery ?? '';
  const status = chatState?.status ?? 'idle';
  const conversationId = chatState?.conversationId ?? null;
  const awaitingApproval = chatState?.flowExecution?.awaitingApproval ?? null;
  const approvalActionPending = chatState?.flowExecution?.approvalActionPending ?? null;

  const isSending = status === 'loading';
  const isUploading = useMemo(
    () => uploadedFiles.some((f) => f.status === 'uploading'),
    [uploadedFiles]
  );
  const isFlowContext = activeAgent?.isFlow === true;

  const [isEnhancing, setIsEnhancing] = useState(false);
  const activeRequestRef = useRef(null);

  const { vaults: vaultVariables, refetch: refetchVaults } = useVaults();
  const [optimisticVaults, setOptimisticVaults] = useState([]);

  const allVaults = useMemo(() => {
    const vaultMap = new Map();
    vaultVariables.forEach((v) => vaultMap.set(v.key, v));
    optimisticVaults.forEach((v) => vaultMap.set(v.key, v));
    return Array.from(vaultMap.values());
  }, [vaultVariables, optimisticVaults]);

  const handleVaultCreated = useCallback(
    (vaultData) => {
      setOptimisticVaults((prev) => [...prev, vaultData]);
      refetchVaults();
    },
    [refetchVaults]
  );

  useEffect(() => {
    if (vaultVariables.length > 0 && optimisticVaults.length > 0) {
      const actualKeys = new Set(vaultVariables.map((v) => v.key));
      const remainingOptimistic = optimisticVaults.filter((v) => !actualKeys.has(v.key));
      if (remainingOptimistic.length !== optimisticVaults.length) {
        setOptimisticVaults(remainingOptimistic);
      }
    }
  }, [vaultVariables, optimisticVaults]);

  const mentionData = useMemo(
    () =>
      allVaults.map((vault) => ({
        id: vault.key,
        value: vault.key,
        display: vault.key,
      })),
    [allVaults]
  );

  const flowContext = useFlowBuilderContext();
  const resolvedFlowVariables = useMemo(
    () => (Array.isArray(flowContext?.flowVariables) ? flowContext.flowVariables : []),
    [flowContext?.flowVariables]
  );

  const isHumanApprovalPending = useMemo(() => {
    const nodeType =
      awaitingApproval?.nodeType ||
      (awaitingApproval?.nodeId &&
        chatState?.flowExecution?.nodeDetails?.[awaitingApproval.nodeId]?.nodeType) ||
      '';
    return nodeType === 'human_approval';
  }, [awaitingApproval, chatState?.flowExecution?.nodeDetails]);

  const isApprovalActionPending = useMemo(
    () =>
      Boolean(approvalActionPending) &&
      String(approvalActionPending?.executionId || '').trim() ===
        String(awaitingApproval?.executionId || '').trim() &&
      String(approvalActionPending?.nodeId || '').trim() ===
        String(awaitingApproval?.nodeId || '').trim(),
    [approvalActionPending, awaitingApproval]
  );

  // ── Feature-slice selectors ───────────────────────────────────────────────
  const voicePanelOpen = useAppSelector(selectVoicePanelOpen);
  const voiceSettingsOpen = useAppSelector(selectVoiceSettingsOpen);

  const configuredDatabaseIds = useMemo(
    () => activeAgent?.database_ids || (activeAgent?.database_id ? [activeAgent.database_id] : []),
    [activeAgent?.database_id, activeAgent?.database_ids]
  );
  const allowedCollectionIds = useMemo(
    () =>
      Array.isArray(activeAgent?.vectordb_collections) ? activeAgent.vectordb_collections : [],
    [activeAgent?.vectordb_collections]
  );

  const availableVectorDatabases = useAppSelector(selectAvailableVectorDatabases);
  const isLoadingVectorDatabases = useAppSelector(selectIsLoadingVectorDatabases);
  const scopedVectorDatabases = useAppSelector((state) =>
    selectScopedVectorDatabases(state, configuredDatabaseIds)
  );

  const selectedCollectionIds = useMemo(() => {
    if (selectedDatabaseIds.length === 0) return [];

    const selectedSet = new Set(selectedDatabaseIds);
    const allowedSet = allowedCollectionIds.length > 0 ? new Set(allowedCollectionIds) : null;

    return scopedVectorDatabases
      .filter((database) => selectedSet.has(database.id))
      .flatMap((database) => (Array.isArray(database.collections) ? database.collections : []))
      .map((collection) => collection?.id)
      .filter((collectionId) => {
        if (!collectionId) return false;
        return allowedSet ? allowedSet.has(collectionId) : true;
      });
  }, [allowedCollectionIds, scopedVectorDatabases, selectedDatabaseIds]);

  const hasVectorDbSelector = configuredDatabaseIds.length > 0;
  const selectedVectorDbLabel = useMemo(() => {
    if (!hasVectorDbSelector) return 'Data sources';
    if (selectedDatabaseIds.length === 0) return 'No data source';
    if (selectedDatabaseIds.length === configuredDatabaseIds.length) {
      return `All sources (${selectedDatabaseIds.length})`;
    }
    return `Sources (${selectedDatabaseIds.length})`;
  }, [configuredDatabaseIds.length, hasVectorDbSelector, selectedDatabaseIds.length]);

  const voice = useVoiceConversation(activeAgent?.id, activeAgent, {
    webSearchEnabled,
    databaseIds: selectedDatabaseIds,
    vectordbCollections: selectedCollectionIds,
  });

  const conversationHistory = useAppSelector(selectConversationHistoryState);
  const historyData = useConversationHistory(
    activeAgent?.id && !activeAgent?.isFlow ? activeAgent.id : null,
    { page: conversationHistory.page, pageSize: 10, sortBy: 'updated_at', sortDir: 'desc' }
  );

  useEffect(() => {
    if (voice?.error) {
      toast.error(voice.error);
    }
  }, [voice?.error]);

  // Auto-close voice panel when the voice session deactivates.
  useEffect(() => {
    if (!voice.isActive && voicePanelOpen) {
      dispatch(closeVoicePanel());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.isActive]);

  const submitAwaitingApproval = useCallback(
    (inputValue) => {
      if (!activeAgent?.id || !awaitingApproval) return;
      if (isApprovalActionPending) return;

      actions.setCurrentQuery('');

      const request = dispatch(
        resumeFlowExecution({
          agentId: activeAgent.id,
          executionId: awaitingApproval.executionId,
          nodeId: awaitingApproval.nodeId,
          inputValue,
        })
      );
      activeRequestRef.current = request;
    },
    [actions, activeAgent?.id, awaitingApproval, dispatch, isApprovalActionPending]
  );

  const handleSend = useCallback(async () => {
    const trimmed = currentQuery.replace(/[\r\n\t]+/g, ' ').trim();

    const hasUploadedFiles = uploadedFiles.length > 0;
    const anyFileError = uploadedFiles.some((f) => f.status === 'error');
    const anyFileUploading = uploadedFiles.some((f) => f.status === 'uploading');

    const contextMetadataIds = selectedContextFiles.map((f) => f.id).filter(Boolean);
    const hasContextFiles = contextMetadataIds.length > 0;
    const contextAttachments = selectedContextFiles.map((f) => ({
      name: f.name,
      type: f.type,
      fileMetadataId: f.id,
      uploadStatus: 'completed',
      uploadProgress: 100,
      isContext: true,
    }));
    const clearContextSelection = () => actions.clearSelectedContextFiles();

    if (hasUploadedFiles && anyFileUploading) {
      toast.error('Please wait for all files to finish uploading');
      return;
    }

    if (hasUploadedFiles && anyFileError) {
      toast.error(
        'Cannot send message: one or more files failed to upload. Please remove failed files and try again.'
      );
      return;
    }

    if (!trimmed && !hasUploadedFiles && !hasContextFiles && !awaitingApproval) return;

    if (awaitingApproval) {
      if (!trimmed) return;
      submitAwaitingApproval(trimmed);
      return;
    }

    if (activeAgent?.isFlow && hasMissingRequiredFlowVariables(resolvedFlowVariables)) {
      toast.error('Enter required flow values before running.');
      return;
    }

    if (hasUploadedFiles) {
      try {
        const fileMetadataIds = uploadedFiles.map((f) => f.fileMetadataId).filter(Boolean);

        if (fileMetadataIds.length === 0) {
          toast.error('File metadata missing. Please try re-uploading the files.');
          return;
        }

        const statusResult = await dispatch(
          checkFilesStatus({
            agentId: activeAgent.id,
            fileMetadataIds,
            agent: activeAgent,
          })
        ).unwrap();

        const allCompleted = statusResult.statusResults.every(
          (s) => s.status === 'completed' || s.status === 'uploaded'
        );

        if (!allCompleted) {
          toast.error('Files are still processing. Please wait.');
          return;
        }

        const conversionResult = await dispatch(
          convertFilesToBase64({ agentId: activeAgent.id, fileMetadataIds })
        ).unwrap();

        const convertedFileAttachments = conversionResult.convertedFiles;

        actions.setCurrentQuery('');
        const sendMessageThunk = activeAgent?.isFlow ? sendFlowMessage : sendAgentMessage;
        const request = dispatch(
          sendMessageThunk({
            agentId: activeAgent.id,
            message: trimmed,
            agent: activeAgent,
            conversationId,
            fileAttachments: [...convertedFileAttachments, ...contextAttachments],
            fileMetadataIds: [...fileMetadataIds, ...contextMetadataIds],
            vaultKeys: allVaults.map((v) => v.key),
            webSearchEnabled,
            databaseIds: selectedDatabaseIds,
            vectordbCollections: selectedCollectionIds,
            ...(activeAgent?.isFlow && {
              selectedNode: flowContext?.selectedNode || null,
              flowVariables: resolvedFlowVariables,
            }),
          })
        );
        activeRequestRef.current = request;

        actions.clearUploadedFiles({ preserveRegistry: true });
        clearContextSelection();
      } catch {
        toast.error('Failed to verify file status. Please try again.');
        return;
      }
    } else if (hasContextFiles) {
      actions.setCurrentQuery('');
      const sendMessageThunk = activeAgent?.isFlow ? sendFlowMessage : sendAgentMessage;
      const request = dispatch(
        sendMessageThunk({
          agentId: activeAgent.id,
          message: trimmed,
          agent: activeAgent,
          conversationId,
          fileAttachments: contextAttachments,
          fileMetadataIds: contextMetadataIds,
          vaultKeys: allVaults.map((v) => v.key),
          ...(activeAgent?.isFlow && {
            selectedNode: flowContext?.selectedNode || null,
            flowVariables: resolvedFlowVariables,
          }),
        })
      );
      activeRequestRef.current = request;
      clearContextSelection();
    } else {
      actions.setCurrentQuery('');
      const sendMessageThunk = activeAgent?.isFlow ? sendFlowMessage : sendAgentMessage;
      const request = dispatch(
        sendMessageThunk({
          agentId: activeAgent.id,
          message: trimmed,
          agent: activeAgent,
          conversationId,
          vaultKeys: allVaults.map((v) => v.key),
          webSearchEnabled,
          databaseIds: selectedDatabaseIds,
          vectordbCollections: selectedCollectionIds,
          ...(activeAgent?.isFlow && {
            selectedNode: flowContext?.selectedNode || null,
            flowVariables: resolvedFlowVariables,
          }),
        })
      );
      activeRequestRef.current = request;
    }

    onAfterSend?.();
  }, [
    actions,
    activeAgent,
    webSearchEnabled,
    conversationId,
    currentQuery,
    flowContext?.selectedNode,
    onAfterSend,
    resolvedFlowVariables,
    selectedCollectionIds,
    selectedDatabaseIds,
    selectedContextFiles,
    submitAwaitingApproval,
    uploadedFiles,
    allVaults,
    dispatch,
    awaitingApproval,
  ]);

  const handleStopMessage = useCallback(() => {
    const activeStream = chatState?.activeStream;
    if (activeStream?.requestId) {
      const controller = getStreamController(activeStream.requestId);
      if (controller) {
        controller.abort();
      }
    }

    actions.abortStream();

    if (activeRequestRef.current) {
      activeRequestRef.current.abort();
      activeRequestRef.current = null;
    }
  }, [actions, chatState?.activeStream]);

  const handleKeyDown = useCallback(
    (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        if (!isSending && !isHumanApprovalPending && !isEnhancing) {
          handleSend();
        }
      }
    },
    [handleSend, isEnhancing, isHumanApprovalPending, isSending]
  );

  const handleToggleChatDatabase = useCallback(
    (databaseId) => {
      actions.toggleChatDatabase(databaseId);
    },
    [actions]
  );

  const handleHistorySelect = useCallback(
    async (historyItem) => {
      if (!activeAgent?.id || !historyItem?.id) return;

      try {
        const result = await dispatch(
          loadConversationDetail({
            conversationId: historyItem.id,
            agentId: activeAgent.id,
          })
        ).unwrap();

        actions.setAgentConversationHistory({
          agentId: activeAgent.id,
          messages: result.messages,
          conversationId: result.conversationId,
        });
        dispatch(closeHistory());
        focusChatComposer();
      } catch (error) {
        if (error?.aborted) return;
        console.error('Failed to load conversation history', error);
        toast.error(error?.message || 'Unable to load conversation.');
      }
    },
    [activeAgent?.id, actions, dispatch]
  );

  const handleDownloadHistoryItem = useCallback(
    async (historyItem) => {
      try {
        await dispatch(downloadHistoryItem(historyItem)).unwrap();
      } catch (error) {
        toast.error(error?.message || 'Download failed');
      }
    },
    [dispatch]
  );

  const handleDownloadConversation = useCallback(async () => {
    if (messages.length === 0) return;
    try {
      await downloadConversation(messages, null, activeAgent?.name || 'Untitled agent');
    } catch (error) {
      toast.error(error?.message || 'Download failed');
    }
  }, [activeAgent?.name, messages]);

  const handleNewConversationClick = useCallback(() => {
    actions.setCurrentQuery('');
    actions.resetChat();
    onNewConversation?.();
    focusChatComposer();
  }, [actions, onNewConversation]);

  const isNewChatDisabled = useMemo(
    () =>
      isHumanApprovalPending ||
      isApprovalActionPending ||
      status === 'loading' ||
      status === 'streaming',
    [isHumanApprovalPending, isApprovalActionPending, status]
  );

  const isSendDisabled =
    !isSending &&
    !isUploading &&
    (isEnhancing ||
      (isHumanApprovalPending
        ? true
        : awaitingApproval
          ? !currentQuery.trim() || isApprovalActionPending
          : isKbInvalid ||
            (!currentQuery.trim() &&
              uploadedFiles.length === 0 &&
              selectedContextFiles.length === 0)));

  const isAttachDisabled = isSending || Boolean(awaitingApproval);

  return (
    <div className="flex flex-col overflow-hidden pt-2">
      <div className="overflow-y-auto" style={{ height: MIN_EDITOR_HEIGHT + editorExtraHeight }}>
        <CustomMentionsEditor
          id={CHAT_COMPOSER_INPUT_ID}
          testId="agent-chat-input"
          value={currentQuery}
          onChange={(event) => actions.setCurrentQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            isHumanApprovalPending
              ? approvalActionPending
                ? 'Approval is being submitted...'
                : 'Choose approve or reject above to continue...'
              : awaitingApproval
                ? t('placeholder.awaitingApproval', 'Respond to the approval request above...')
                : t('placeholder.chat', 'Ask anything, or describe your task…')
          }
          mentionData={mentionData}
          menuHeader="Vault Variables"
          mentionTriggers={['/', '{{']}
          disabled={isHumanApprovalPending || Boolean(approvalActionPending)}
          className={cn('border-0 focus-visible:ring-0')}
          onVaultCreated={handleVaultCreated}
        />
      </div>

      <div className="flex items-center gap-2 pl-2 pr-4 py-2 flex-shrink-0">
        <div className="flex flex-1 items-center gap-1 min-w-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="icon"
                variant="ghost"
                onClick={handleNewConversationClick}
                aria-label="Start new conversation"
                data-testid="agent-chat-new"
                className="h-8 w-8"
                disabled={isNewChatDisabled}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">Start new conversation</TooltipContent>
          </Tooltip>

          {!isFlowContext && (historyData.items.length > 0 || conversationId) && (
            <HistoryPopover
              isHistoryOpen={conversationHistory.isOpen}
              setIsHistoryOpen={(open) => dispatch(open ? openHistory() : closeHistory())}
              conversationHistory={{
                items: historyData.items,
                isLoading: historyData.isLoading,
                error: historyData.error,
                page: historyData.page,
                totalPages: historyData.totalPages,
                pageSize: historyData.pageSize,
              }}
              handleHistorySelect={handleHistorySelect}
              historyLoadingId={conversationHistory.loadingId}
              historyError={conversationHistory.error}
              onDownloadHistoryItem={handleDownloadHistoryItem}
              downloadingHistoryId={conversationHistory.downloadingId}
              historyPage={historyData.page}
              setHistoryPage={historyData.setHistoryPage}
            />
          )}

          {messages.length > 0 && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={handleDownloadConversation}
                  aria-label="Download conversation"
                  className="h-8 w-8"
                >
                  <Download className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">Download conversation</TooltipContent>
            </Tooltip>
          )}
        </div>

        <div className="flex flex-shrink-0 items-center gap-2">
          <WebSearchToggle
            enabled={webSearchEnabled}
            onToggle={(enabled) => actions.setChatWebSearchEnabled(enabled)}
            className="h-8 w-8"
          />

          {hasVectorDbSelector && (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-2 rounded-full px-3"
                  aria-label="Select chat data sources"
                >
                  <Database className="h-4 w-4" />
                  <span className="text-xs sm:text-sm">{selectedVectorDbLabel}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="center" side="top" className="w-[280px] p-3">
                <div className="space-y-3">
                  <div>
                    <div className="text-sm font-medium">Vector databases</div>
                    <p className="text-xs text-muted-foreground">
                      Choose which attached knowledge sources this chat can use.
                    </p>
                  </div>

                  {isLoadingVectorDatabases ? (
                    <div className="text-xs text-muted-foreground">Loading data sources...</div>
                  ) : scopedVectorDatabases.length === 0 ? (
                    <div className="text-xs text-muted-foreground">
                      No attached vector databases available for this agent.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {scopedVectorDatabases.map((database) => {
                        const checked = selectedDatabaseIds.includes(database.id);
                        const collectionCount = Array.isArray(database.collections)
                          ? database.collections.length
                          : 0;

                        return (
                          <label
                            key={database.id}
                            className="flex cursor-pointer items-start gap-3 rounded-md border border-border/60 px-3 py-2"
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={() => handleToggleChatDatabase(database.id)}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium">{database.name}</span>
                              <span className="block text-xs text-muted-foreground">
                                {collectionCount} collection{collectionCount === 1 ? '' : 's'}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          )}

          {voicePanelOpen && voice.isActive ? (
            <div className="flex items-center gap-2">
              <VoiceMicButton
                isActive={voice.isActive}
                isListening={voice.isListening}
                isProcessing={voice.isConnecting || (voice.isSpeaking && !voice.isListening)}
                onClick={() => {
                  if (voice.isActive) {
                    voice.deactivate();
                    dispatch(closeVoicePanel());
                  } else {
                    voice.activate();
                    dispatch(openVoicePanel());
                  }
                }}
              />
              <Popover
                open={voiceSettingsOpen}
                onOpenChange={(open) => dispatch(open ? openVoiceSettings() : closeVoiceSettings())}
              >
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    aria-label="Voice options"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  side="top"
                  className="w-[340px] p-0 border-0 bg-transparent shadow-none"
                >
                  <VoiceSettingsControl
                    languageMode={voice.voicePreferences.languageMode}
                    suppressionProfile={voice.voicePreferences.suppressionProfile}
                    onLanguageModeChange={(languageMode) =>
                      voice.setVoicePreferences((current) => ({ ...current, languageMode }))
                    }
                    onSuppressionProfileChange={(suppressionProfile) =>
                      voice.setVoicePreferences((current) => ({ ...current, suppressionProfile }))
                    }
                  />
                </PopoverContent>
              </Popover>
              <Button
                onClick={() => {
                  voice.deactivate();
                  dispatch(closeVoicePanel());
                }}
                className="flex items-center gap-1.5 rounded-full bg-primary px-3 h-8 text-primary-foreground hover:bg-primary/90"
                aria-label="End voice session"
              >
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
            </div>
          ) : (
            <div className="flex gap-2">
              <PromptEnhanceButton
                getValue={() => currentQuery}
                onLoadingChange={setIsEnhancing}
                onEnhanced={(text) => {
                  actions.setCurrentQuery(text);
                  focusChatComposer();
                }}
                getMetadata={() =>
                  composeEnhancePayload(
                    modelPart({
                      provider: activeAgent?.provider,
                      model: activeAgent?.model,
                    })
                  )
                }
                disabled={
                  isSending ||
                  isUploading ||
                  Boolean(awaitingApproval) ||
                  isHumanApprovalPending ||
                  !currentQuery.trim()
                }
                label={t('enhancePrompt')}
                className="h-8 w-8"
              />
              <div className="flex items-center gap-1">
                <VoiceMicButton
                  isActive={voice.isActive}
                  isListening={voice.isListening}
                  isProcessing={voice.isConnecting || (voice.isSpeaking && !voice.isListening)}
                  disabled={isEnhancing}
                  onClick={() => {
                    if (voice.isActive) {
                      voice.deactivate();
                      dispatch(closeVoicePanel());
                    } else {
                      voice.activate();
                      dispatch(openVoicePanel());
                    }
                  }}
                />
                <Popover
                  open={voiceSettingsOpen}
                  onOpenChange={(open) =>
                    dispatch(open ? openVoiceSettings() : closeVoiceSettings())
                  }
                >
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          aria-label="Voice options"
                        >
                          <ChevronDown className="h-4 w-4" />
                        </Button>
                      </PopoverTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="top">Voice options</TooltipContent>
                  </Tooltip>
                  <PopoverContent
                    align="start"
                    side="top"
                    className="w-[340px] p-0 border-0 bg-transparent shadow-none"
                  >
                    <VoiceSettingsControl
                      languageMode={voice.voicePreferences.languageMode}
                      suppressionProfile={voice.voicePreferences.suppressionProfile}
                      onLanguageModeChange={(languageMode) =>
                        voice.setVoicePreferences((current) => ({ ...current, languageMode }))
                      }
                      onSuppressionProfileChange={(suppressionProfile) =>
                        voice.setVoicePreferences((current) => ({ ...current, suppressionProfile }))
                      }
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <FileUploadPreview
                uploadedFiles={uploadedFiles}
                onFileSelect={onFileSelect}
                onFileRemove={() => {}}
                onValidationError={onValidationError}
                maxFiles={MAX_FILES_PER_UPLOAD}
                disabled={isSending}
                hidePreview={true}
              >
                {({ onClick, disabled }) => (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        onClick={onClick}
                        disabled={disabled || isAttachDisabled}
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        aria-label="Attach file"
                      >
                        <Paperclip className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="top">Attach file</TooltipContent>
                  </Tooltip>
                )}
              </FileUploadPreview>
              <Button
                onClick={isSending || isUploading ? handleStopMessage : handleSend}
                disabled={isSendDisabled}
                size="icon"
                className="h-8 w-8 rounded-full"
                data-testid="agent-chat-send"
                aria-label={isSending || isUploading ? 'Stop message' : 'Send message'}
              >
                {isSending || isUploading ? (
                  <Square className="h-4 w-4" fill="currentColor" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

ChatComposer.propTypes = {
  editorExtraHeight: PropTypes.number.isRequired,
  onFileSelect: PropTypes.func.isRequired,
  onValidationError: PropTypes.func.isRequired,
  onNewConversation: PropTypes.func,
  onAfterSend: PropTypes.func,
  isKbInvalid: PropTypes.bool,
};

export default ChatComposer;
