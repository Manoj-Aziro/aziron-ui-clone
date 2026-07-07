import { X } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity } from 'react';
import { toast } from 'sonner';

import { AgentContextCard } from '@/components/agent/AgentContextCard';
import { SaveToKnowledgeHubSection } from '@/components/agent/SaveToKnowledgeHubSection';
import ScrollToBottomBtn from '@/components/agent/ScrollToBottomBtn';
import {
  getChatSidebarClasses,
  handleFileDrop,
  MAX_FILE_SIZE_MB,
  MAX_FILES_PER_UPLOAD,
} from '@/components/agent/utils';
import { validateFile } from '@/utils';
import { ChatComposer } from '@/components/chat/ChatComposer';
import { UploadedFilesStrip } from '@/components/chat/UploadedFilesStrip';
import DropZone from '@/components/drop-zone';
import { SidebarFooter } from '@/components/ui/sidebar';
import { ALLOWED_FILE_EXTENSIONS, ALLOWED_FILE_TYPES } from '@/constants';
import { useAgentContexts } from '@/hooks/useAgentContexts';
import { useChatStateField, useChatActions, useActiveAgent, useSelectedDatabaseIds } from '@/hooks/useChatState';
import { useFileStatusPoller } from '@/hooks/useFileStatusPoller';
import { useAgentUploadRehydration } from '@/hooks/useAgentUploadRehydration';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { useResizableLayout } from '@/hooks/use-resizable-layout';
import { cn } from '@/lib/utils';
import { uploadAgentFiles } from '@/redux/thunks/fileThunk';
import { loadVectorDatabases, selectScopedVectorDatabases } from '@/redux/slices/vectorDbSlice';
import { selectPreviewData } from '@/redux/slices/documentPreviewSlice';
import { VoiceSessionCompact } from '@/components/voice/VoiceSessionCompact';
import { Button } from '@/components/ui/button';
import { selectVoicePanelOpen, closeVoicePanel } from '@/redux/slices/voiceUiSlice';
import { useVoiceRealtime as useVoiceConversation } from '@/hooks/use-voice-realtime';

const MIN_EDITOR_HEIGHT = 50;

/**
 * ChatFooter
 *
 * Owns the chat composer area: context source loading, uploaded-files UI,
 * knowledge-hub save toggle, drag-and-drop handling, and the ChatComposer.
 */
export function ChatFooter() {
  const dispatch = useAppDispatch();
  const { isFullWidth } = useResizableLayout();
  const isExpanded = isFullWidth || false;
  const previewData = useAppSelector(selectPreviewData);
  const isPreviewOpen = Boolean(previewData);

  // Use granular selectors to avoid re-rendering on unrelated chat state changes
  // (e.g. currentQuery typing). Only chatState fields actually read here are selected.
  const messages = useChatStateField((chat) => chat?.messages ?? []);
  const status = useChatStateField((chat) => chat?.status ?? 'idle');
  const uploadedFiles = useChatStateField((chat) => chat?.uploadedFiles ?? []);
  const fileUploadError = useChatStateField((chat) => chat?.fileUploadError ?? null);
  const conversationId = useChatStateField((chat) => chat?.conversationId ?? null);
  const activeContextSourceId = useChatStateField((chat) => chat?.activeContextSourceId ?? null);
  const selectedContextFiles = useChatStateField((chat) => chat?.selectedContextFiles ?? []);
  const webSearchEnabled = useChatStateField((chat) => chat?.webSearchEnabled ?? false);
  const awaitingApproval = useChatStateField(
    (chat) => chat?.flowExecution?.awaitingApproval ?? null
  );

  const selectedContextFileIds = useMemo(
    () => selectedContextFiles.map((f) => f.id),
    [selectedContextFiles]
  );

  // actions and activeAgent don't change on keystroke — safe to use full hook
  const activeAgent = useActiveAgent();
  const selectedDatabaseIds = useSelectedDatabaseIds();
  const actions = useChatActions();

  const isContextEnabled = !activeAgent?.isFlow;
  const { sources: contextSources, refetch: refetchContexts } = useAgentContexts(
    isContextEnabled ? activeAgent?.id : undefined,
    conversationId
  );

  // Default to the first non-empty source once contexts load (if none selected yet).
  useEffect(() => {
    if (!isContextEnabled || !activeAgent?.id) return;
    if (activeContextSourceId || contextSources.length === 0) return;
    actions.setActiveContextSource(contextSources[0].id);
  }, [isContextEnabled, activeAgent?.id, activeContextSourceId, contextSources, actions]);

  // Refresh contexts whenever the conversation gains/changes messages (a turn may
  // attach new files). Skip mid-stream churn — refetch only once the turn settles.
  const prevContextMsgCountRef = useRef(messages.length);
  useEffect(() => {
    if (!isContextEnabled || !activeAgent?.id) return;
    if (status === 'loading') return;
    if (messages.length === prevContextMsgCountRef.current) return;
    prevContextMsgCountRef.current = messages.length;
    refetchContexts?.();
  }, [messages.length, status, isContextEnabled, activeAgent?.id, refetchContexts]);

  // Restore any in-progress uploads that were persisted to IDB before a page refresh
  useAgentUploadRehydration(activeAgent?.id);
  // Poll backend for file-processing updates; clears IDB when files reach terminal state
  useFileStatusPoller(activeAgent?.id, uploadedFiles, activeAgent);

  const configuredDatabaseIds = useMemo(
    () => activeAgent?.database_ids || (activeAgent?.database_id ? [activeAgent.database_id] : []),
    [activeAgent?.database_id, activeAgent?.database_ids]
  );
  const allowedCollectionIds = useMemo(
    () =>
      Array.isArray(activeAgent?.vectordb_collections) ? activeAgent.vectordb_collections : [],
    [activeAgent?.vectordb_collections]
  );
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

  // Load available vector databases whenever the configured DB ids change.
  useEffect(() => {
    if (configuredDatabaseIds.length === 0) return;
    dispatch(loadVectorDatabases());
  }, [configuredDatabaseIds, dispatch]);

  // Reset selected databases to the agent defaults when the active agent changes.
  useEffect(() => {
    actions.setSelectedDatabaseIds(configuredDatabaseIds);
  }, [activeAgent?.id, configuredDatabaseIds, actions]);

  const [kbEnabled, setKbEnabled] = useState(false);
  const [selectedKbFileIds, setSelectedKbFileIds] = useState(new Set());
  const [kbSelectedHubId, setKbSelectedHubId] = useState(null);
  const [uploadError, setUploadError] = useState(null);
  const [editorExtraHeight, setEditorExtraHeight] = useState(0);
  const [isResizing, setIsResizing] = useState(false);
  const footerWrapperRef = useRef(null);
  const kbSectionRef = useRef(null);
  const dragListenersRef = useRef(null);

  // Reset KB/upload UI when the active agent changes.
  useEffect(() => {
    setKbEnabled(false);
    setSelectedKbFileIds(new Set());
    setKbSelectedHubId(null);
    setUploadError(null);
    setEditorExtraHeight(0);
  }, [activeAgent?.id]);

  // When all files are removed, reset the editor to its default 2-line height.
  useEffect(() => {
    if (uploadedFiles.length === 0) {
      setEditorExtraHeight(0);
    }
  }, [uploadedFiles.length]);

  // While files are present, observe the footer's rendered height so that any
  // row that grows it (file thumbnails, KB toggle, status rows, etc.) immediately
  // re-applies the 50% cap — not just when the file count changes.
  useEffect(() => {
    if (uploadedFiles.length === 0 || !footerWrapperRef.current) return;

    const el = footerWrapperRef.current;
    const clamp = () => {
      const chatSection = el.parentElement;
      if (!chatSection) return;
      const chatHeight = chatSection.clientHeight;
      const footerHeight = el.clientHeight;
      setEditorExtraHeight((prevExtra) => {
        const nonEditorHeight = footerHeight - (MIN_EDITOR_HEIGHT + prevExtra);
        const maxAllowedExtra = Math.max(0, chatHeight * 0.5 - nonEditorHeight - MIN_EDITOR_HEIGHT);
        return Math.min(prevExtra, maxAllowedExtra);
      });
    };

    const observer = new ResizeObserver(clamp);
    observer.observe(el);
    return () => observer.disconnect();
  }, [uploadedFiles.length]);

  const handleKbEnabledChange = useCallback((enabled) => {
    setKbEnabled(enabled);
    if (!enabled) {
      setSelectedKbFileIds(new Set());
      setKbSelectedHubId(null);
    }
  }, []);

  const handleResizeStart = useCallback(
    (e) => {
      e.preventDefault();
      const startY = e.clientY;
      const startExtra = editorExtraHeight;

      let initialNonEditorHeight = 0;
      if (footerWrapperRef.current) {
        const initialFooterHeight = footerWrapperRef.current.clientHeight;
        initialNonEditorHeight = initialFooterHeight - (MIN_EDITOR_HEIGHT + startExtra);
      }

      setIsResizing(true);

      const onMouseMove = (evt) => {
        const delta = startY - evt.clientY;
        const newExtra = Math.max(0, startExtra + delta);

        const chatSection = footerWrapperRef.current?.parentElement;
        if (!chatSection) {
          setEditorExtraHeight(newExtra);
          return;
        }

        const chatHeight = chatSection.clientHeight;
        const maxAllowedExtra = Math.max(
          0,
          chatHeight * 0.5 - initialNonEditorHeight - MIN_EDITOR_HEIGHT
        );

        setEditorExtraHeight(Math.min(newExtra, maxAllowedExtra));
      };

      const onMouseUp = () => {
        setIsResizing(false);
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        dragListenersRef.current = null;
      };

      dragListenersRef.current = { onMouseMove, onMouseUp };
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    },
    [editorExtraHeight]
  );

  // Remove any in-flight drag listeners when the component unmounts mid-drag
  useEffect(() => {
    return () => {
      if (dragListenersRef.current) {
        document.removeEventListener('mousemove', dragListenersRef.current.onMouseMove);
        document.removeEventListener('mouseup', dragListenersRef.current.onMouseUp);
        dragListenersRef.current = null;
      }
    };
  }, []);

  const handleDrop = useCallback(
    async (files) => {
      if (status === 'loading' || awaitingApproval) return;

      if (uploadedFiles.length + files.length > MAX_FILES_PER_UPLOAD) {
        setUploadError(
          `You can upload a maximum of ${MAX_FILES_PER_UPLOAD} files at once. You selected ${uploadedFiles.length + files.length} files.`
        );
        return;
      }

      setUploadError(null);

      const result = handleFileDrop(files, uploadedFiles, validateFile, {
        maxSizeMB: MAX_FILE_SIZE_MB,
        allowedMimeTypes: ALLOWED_FILE_TYPES,
        acceptedExtensions: ALLOWED_FILE_EXTENSIONS,
      });

      if (result.sizeError) {
        setUploadError(result.sizeError);
        return;
      }

      if (result.errors.length > 0) {
        setUploadError(result.errors.join('; '));
      }

      if (result.validFiles.length > 0) {
        try {
          const filesToUpload = result.validFiles.map((fileObj) => fileObj.file);
          const uploadResult = await dispatch(
            uploadAgentFiles({
              agentId: activeAgent.id,
              files: filesToUpload,
              agent: activeAgent,
            })
          ).unwrap();

          const returnedFiles = uploadResult.files || [];
          const errorFiles = returnedFiles.filter((f) => f.status === 'error');
          const successFiles = returnedFiles.filter(
            (f) => f.status === 'uploaded' || f.status === 'completed'
          );

          if (errorFiles.length > 0 && successFiles.length === 0) {
            const errorMsg = errorFiles[0]?.error || 'File upload failed';
            setUploadError(errorMsg);
            toast.error(`Upload failed: ${errorMsg}`);
          } else if (errorFiles.length > 0) {
            toast.warning(`${successFiles.length} file(s) uploaded, ${errorFiles.length} failed`);
            setUploadError(`${errorFiles.length} file(s) failed to upload`);
          } else {
            setUploadError(null);
            toast.success(`${successFiles.length} file(s) uploaded successfully`);
          }
        } catch (error) {
          const errorMsg =
            typeof error === 'string'
              ? error
              : error?.message
                ? error.message
                : error?.error
                  ? error.error
                  : 'File upload failed';
          setUploadError(errorMsg);
          toast.error(`Upload failed: ${errorMsg}`);
        }
      }
    },
    [activeAgent, awaitingApproval, dispatch, status, uploadedFiles]
  );

  const handleFileSelect = useCallback(
    async (file) => {
      setUploadError(null);

      try {
        const result = await dispatch(
          uploadAgentFiles({
            agentId: activeAgent.id,
            files: [file],
            agent: activeAgent,
          })
        ).unwrap();

        const uploadedFile = result.files?.[0];
        if (uploadedFile?.status === 'error') {
          const errorMsg = uploadedFile.error || 'File upload failed';
          setUploadError(errorMsg);
          toast.error(`Upload failed: ${errorMsg}`);
        } else {
          setUploadError(null);
          toast.success(`${file.name} uploaded successfully`);
        }
      } catch (error) {
        const errorMsg =
          typeof error === 'string'
            ? error
            : error?.message
              ? error.message
              : error?.error
                ? error.error
                : 'File upload failed';
        setUploadError(errorMsg);
        toast.error(`Upload failed: ${errorMsg}`);
      }
    },
    [activeAgent, dispatch]
  );

  const handleFileRemove = useCallback(
    (fileId) => {
      actions.removeUploadedFile({ fileId });
      setUploadError(null);
    },
    [actions]
  );

  const handleClearAll = useCallback(() => {
    actions.clearUploadedFiles();
    setUploadError(null);
    setEditorExtraHeight(0);
    setKbEnabled(false);
    setSelectedKbFileIds(new Set());
    setKbSelectedHubId(null);
  }, [actions]);

  const handleSelectAllKb = useCallback(() => {
    const savableFiles = uploadedFiles.filter(
      (f) => f.status === 'uploaded' || f.status === 'completed'
    );
    const savableIds = savableFiles.map((f) => f.id);
    const isAllSavableSelected =
      savableIds.length > 0 && savableIds.every((id) => selectedKbFileIds.has(id));
    setSelectedKbFileIds(isAllSavableSelected ? new Set() : new Set(savableIds));
  }, [uploadedFiles, selectedKbFileIds]);

  const handleToggleKbFile = useCallback((fileId, checked) => {
    setSelectedKbFileIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(fileId);
      else next.delete(fileId);
      return next;
    });
  }, []);

  const isKbSaveAllowed =
    (activeAgent?.is_owned_by_me == null ? true : Boolean(activeAgent.is_owned_by_me)) &&
    (activeAgent?.can_save_kb == null ? true : Boolean(activeAgent.can_save_kb));

  const isKbInvalid = kbEnabled && selectedKbFileIds.size > 0 && !kbSelectedHubId;

  const handleNewConversation = useCallback(() => {
    setKbEnabled(false);
    setSelectedKbFileIds(new Set());
    setKbSelectedHubId(null);
    setUploadError(null);
  }, []);

  const handleAfterSend = useCallback(() => {
    kbSectionRef.current?.save();
  }, []);

  const classes = useMemo(
    () => getChatSidebarClasses(isExpanded, isPreviewOpen, cn),
    [isExpanded, isPreviewOpen]
  );

  const voicePanelOpen = useAppSelector(selectVoicePanelOpen);
  const voice = useVoiceConversation(activeAgent?.id, activeAgent, {
    webSearchEnabled,
    databaseIds: selectedDatabaseIds,
    vectordbCollections: selectedCollectionIds,
  });

  const handleSourceChange = useCallback(
    (sourceId) => actions.setActiveContextSource(sourceId),
    [actions]
  );

  const handleToggleContextFile = useCallback(
    (file) => actions.toggleContextFile(file),
    [actions]
  );

  const handleVoiceEnd = useCallback(() => {
    voice.deactivate();
    dispatch(closeVoicePanel());
  }, [voice, dispatch]);

  const handleDismissError = useCallback(() => {
    setUploadError(null);
    if (fileUploadError) {
      actions.setFileUploadError(null);
    }
  }, [fileUploadError, actions]);

  const handleHubChange = useCallback((hubId) => setKbSelectedHubId(hubId), []);

  return (
    <>
      {/* Drag handle — dragging up grows the editor; dragging down shrinks it back */}
      <div
        role="separator"
        aria-label="Drag to resize chat input"
        aria-orientation="horizontal"
        className={cn(
          'relative h-3 w-full shrink-0 -mb-2 cursor-ns-resize select-none flex items-center justify-center group',
          isResizing && 'z-10'
        )}
        onMouseDown={handleResizeStart}
      >
        <div
          className={cn(
            'absolute inset-x-0 h-px transition-colors duration-150',
            'bg-border group-hover:bg-border/80'
          )}
        />
      </div>

      {/* Footer — shrinks to fit its content (file previews + KB + editor + buttons) */}
      <div ref={footerWrapperRef} className="shrink-0 relative px-2">
        <ScrollToBottomBtn status={status} messages={messages} />
        <SidebarFooter
          data-testid="chat-drop-zone"
          className={cn(
            classes.footer,
            'flex flex-col relative bg-background backdrop-blur supports-[backdrop-filter]:bg-background max-w-3xl mx-auto border-secondary lg:border-secondary'
          )}
        >
          <DropZone onDrop={handleDrop} className="h-full">
            <Activity mode={!voicePanelOpen ? 'visible' : 'hidden'}>
              <div
                className={cn(
                  'relative flex flex-col mx-auto w-full max-w-5xl',
                  isPreviewOpen ? 'lg:mx-0' : undefined
                )}
              >
                {(uploadError || fileUploadError) && (
                  <div className="w-full px-2 pt-2">
                    <div className="flex items-start gap-2 rounded-lg border border-destructive bg-destructive/10 p-2">
                      <span
                        tabIndex={0}
                        data-testid="upload-error-message"
                        className="flex-1 text-xs text-destructive"
                      >
                        {uploadError || fileUploadError}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 flex-shrink-0"
                        onClick={handleDismissError}
                        aria-label="Dismiss error"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}

                {isContextEnabled && (
                  <AgentContextCard
                    sources={contextSources}
                    activeSourceId={activeContextSourceId}
                    selectedFileIds={selectedContextFileIds}
                    onSourceChange={handleSourceChange}
                    onToggleFile={handleToggleContextFile}
                  />
                )}

                <UploadedFilesStrip
                  uploadedFiles={uploadedFiles}
                  kbEnabled={kbEnabled}
                  isKbSaveAllowed={isKbSaveAllowed}
                  selectedKbFileIds={selectedKbFileIds}
                  onToggleKbFile={handleToggleKbFile}
                  onRemoveFile={handleFileRemove}
                  onClearAll={handleClearAll}
                  onSelectAll={handleSelectAllKb}
                />

                {uploadedFiles.length > 0 && (
                  <div className="border-b border-border/40">
                    <SaveToKnowledgeHubSection
                      ref={kbSectionRef}
                      uploadedFiles={uploadedFiles}
                      isExpanded={isExpanded}
                      selectedFileIds={selectedKbFileIds}
                      onEnabledChange={handleKbEnabledChange}
                      setSelectedKbFileIds={setSelectedKbFileIds}
                      onHubChange={handleHubChange}
                      disabled={!isKbSaveAllowed}
                    />
                  </div>
                )}

                <ChatComposer
                  editorExtraHeight={editorExtraHeight}
                  onFileSelect={handleFileSelect}
                  onValidationError={setUploadError}
                  onNewConversation={handleNewConversation}
                  onAfterSend={handleAfterSend}
                  isKbInvalid={isKbInvalid}
                  voice={voice}
                />
              </div>
            </Activity>

            <Activity mode={voicePanelOpen ? 'visible' : 'hidden'}>
              <div className="flex items-center justify-center h-full max-h-full overflow-hidden py-2">
                <div className="w-full max-w-[520px]">
                  <VoiceSessionCompact
                    isConnecting={voice.isConnecting}
                    isListening={voice.isListening}
                    isSpeaking={voice.isSpeaking}
                    transcript={voice.transcript}
                    interimTranscript={voice.interimTranscript}
                    noiseGateStatus={voice.noiseGateStatus}
                    onEnd={handleVoiceEnd}
                  />
                </div>
              </div>
            </Activity>
          </DropZone>
        </SidebarFooter>
      </div>
    </>
  );
}

export default memo(ChatFooter);
