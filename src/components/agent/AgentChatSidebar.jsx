import {
  AlertCircle,
  Check,
  Eye,
  FileText,
  History,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Square,
  X,
} from 'lucide-react';
import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Streamdown } from 'streamdown';

import AgentLoadingSvg from '@/assets/svg/agent-loading.svg';
import { AgentIcon } from '@/components/agent-icon';
import { ChatStatusAccordion } from '@/components/agent/ChatStatusAccordion';
import { useAgentSidebar } from '@/components/app-layout';
import DocumentPreview from '@/components/chat/DocumentPreview';
import FileMessageBubble from '@/components/chat/FileMessageBubble';
import DocumentViewer from '@/components/document/DocumentViewer';
import FileUploadPreview from '@/components/file-upload-preview';
import { SidebarRight } from '@/components/sidebar-right';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SidebarContent, SidebarFooter } from '@/components/ui/sidebar';
import { Textarea } from '@/components/ui/textarea';
import { ALLOWED_FILE_EXTENSIONS, ALLOWED_FILE_TYPES } from '@/constants';
import { useIsMobile } from '@/hooks/use-mobile';
import { useResizableLayout } from '@/hooks/use-resizable-layout';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { cn } from '@/lib/utils';
import {
  resetChat,
  sendAgentMessage,
  setAgentConversationHistory,
  setCurrentQuery,
  updateFileUploadProgress,
} from '@/redux/slices/chatSlice';
import { getConversationDetail, getConversationHistory } from '@/services/apiService';
import { isAbortError, validateFile } from '@/utils';
import { getAgentAvatar } from '@/utils/agent-assets';
import { getLoadingMessage } from '@/utils/chat-loading';
import { extractDocumentData } from '@/utils/document-data';
import { downloadPdf } from '@/utils/download-util';
import { Group, Panel, Separator } from 'react-resizable-panels';
import {
  createFileAttachmentInfo,
  createFileObject,
  createProgressCallback,
  getChatSidebarClasses,
  handleFileDrop,
  handleFilePreview,
  MAX_FILE_SIZE_MB,
  normalizeConversationMessages,
  processConversationHistory,
  revokeBlobUrls,
  revokeMessageBlobUrls,
  validateFileSize,
  lazyLoadFileData,
} from './utils';
import { VITAL_EVENTS_GROUPS } from './constants';

function showLeftPanel(isRpan, isMob) {
  if (isMob) {
    if (isRpan) {
      return false;
    } else {
      return true;
    }
  } else {
    return true;
  }
}

// Group consecutive thinking events that appear before agent responses
function groupImportantEvents(messages) {
  const result = [];
  let eventGroup = [];
  let previousEvent = '';
  let currentEvent = '';

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];

    const isThinkingEvent =
      msg.sender === 'agent' &&
      msg.model === 'stream-event' &&
      (msg.metadata?.eventType === 'thinking' || msg.metadata?.eventType === 'agent_thinking');

    const isToolExecutionEvent =
      msg.sender === 'agent' &&
      msg.model === 'stream-event' &&
      (msg.metadata?.eventType === 'tool_execution_start' ||
        msg.metadata?.eventType === 'tool_execution_complete');

    if (isThinkingEvent) {
      currentEvent = VITAL_EVENTS_GROUPS.REASONING;
    } else if (isToolExecutionEvent) {
      currentEvent = VITAL_EVENTS_GROUPS.TOOL_CALL;
    } else {
      currentEvent = VITAL_EVENTS_GROUPS.AGENT_ANSWER;
    }

    if (!previousEvent) previousEvent = currentEvent;

    if (currentEvent !== VITAL_EVENTS_GROUPS.AGENT_ANSWER) {
      if (previousEvent === currentEvent) {
        // Add to current event group
        eventGroup.push(msg);
      } else {
        // Different event type - push previous group if exists, start new group
        if (eventGroup.length > 0) {
          result.push({
            type: `${previousEvent}-group`,
            eventType: previousEvent,
            id: `${previousEvent}-group-${eventGroup[0].id}`,
            eventGroupSteps: eventGroup.map((step) => ({
              id: step.id,
              content: step.data,
              timestamp: step.metadata?.timestamp,
            })),
          });
        }

        eventGroup = [msg];
        previousEvent = currentEvent;
      }
    } else {
      // Current message is AGENT_ANSWER - push any pending event group first
      if (eventGroup.length > 0) {
        result.push({
          type: `${previousEvent}-group`,
          eventType: previousEvent,
          id: `${previousEvent}-group-${eventGroup[0].id}`,
          eventGroupSteps: eventGroup.map((step) => ({
            id: step.id,
            content: step.data,
            timestamp: step.metadata?.timestamp,
          })),
        });
        eventGroup = [];
      }

      // Add the current message
      result.push(msg);
      previousEvent = currentEvent;
    }
  }

  // If the last event of an agent reply is not actual message rather thinking/tool event(s), include that in the result array.
  if (eventGroup.length > 0) {
    result.push({
      type: `${previousEvent}-group`,
      eventType: previousEvent,
      id: `${previousEvent}-group-${eventGroup[0].id}`,
      eventGroupSteps: eventGroup.map((step) => ({
        id: step.id,
        content: step.data,
        timestamp: step.metadata?.timestamp,
      })),
    });
  }

  return result;
}

export function AgentChatSidebar({ agent, onClose, ...props }) {
  const { onToggle, setPreview, closePan, isFullWidth } = useResizableLayout();
  const isMob = useIsMobile(1024);

  // Use isFullWidth from useResizableLayout context as the source of truth for expansion state
  const isExpanded = isFullWidth || false;
  const dispatch = useAppDispatch();
  const chatState = useAppSelector((state) =>
    agent ? state.chat.agentChats[agent.id] : undefined
  );
  const authenticatedUserId = useAppSelector(
    (state) => state.auth?.user?.id || state.auth?.user?.user_id || state.auth?.user?.userId || null
  );
  const messages = chatState?.messages ?? [];
  const message = chatState?.currentQuery ?? '';
  const status = chatState?.status ?? 'idle';
  const conversationId = chatState?.conversationId ?? null;
  const endRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const textareaRef = useRef(null);
  const [previewData, setPreviewData] = useState(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploadError, setUploadError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [conversationHistory, setConversationHistory] = useState({
    items: [],
    isLoading: false,
    error: null,
  });
  const [historyLoadingId, setHistoryLoadingId] = useState(null);
  const [historyError, setHistoryError] = useState(null);
  const dragCounterRef = useRef(0);
  const activeRequestRef = useRef(null);
  const userMessageCount = messages.filter((msg) => msg.sender === 'user').length;
  const loadingMessage = getLoadingMessage(userMessageCount);
  const { setLeftSidebarOpen } = useAgentSidebar();

  // Automatically collapse/expand left sidebar based on preview state
  useEffect(() => {
    if (previewData && isExpanded) {
      setLeftSidebarOpen(false);
    }
  }, [previewData, isExpanded, setLeftSidebarOpen]);

  useEffect(() => {
    setHistoryLoadingId(null);
    setHistoryError(null);
  }, [agent?.id, authenticatedUserId]);

  // Fetch top conversation history for selected agent
  useEffect(() => {
    let isMounted = true;

    const fetchHistory = async () => {
      if (!agent?.id) {
        if (isMounted) {
          setConversationHistory({ items: [], isLoading: false, error: null });
        }
        return;
      }

      setConversationHistory({ items: [], isLoading: true, error: null });

      try {
        const response = await getConversationHistory();
        if (!isMounted) return;
        const payload = response?.data ?? response;
        const conversationsData = Array.isArray(payload?.conversations)
          ? payload.conversations
          : Array.isArray(payload)
            ? payload
            : [];

        const sorted = processConversationHistory(
          conversationsData,
          agent.id,
          authenticatedUserId,
          3
        );

        setConversationHistory({ items: sorted, isLoading: false, error: null });
      } catch (error) {
        if (!isMounted) return;
        console.error('Failed to fetch conversation history', error);
        setConversationHistory({
          items: [],
          isLoading: false,
          error: 'Unable to load conversation history.',
        });
      }
    };

    fetchHistory();

    return () => {
      isMounted = false;
    };
  }, [agent?.id, authenticatedUserId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  // Cleanup preview URLs when component unmounts
  useEffect(() => {
    return () => {
      revokeMessageBlobUrls(messages);
      revokeBlobUrls(selectedFiles);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleValidationError = (errorMessage) => {
    setUploadError(errorMessage);
  };

  // Drag and drop handlers
  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounterRef.current = 0;

    if (isSending) return;

    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    setUploadError(null);

    const result = handleFileDrop(files, selectedFiles, validateFile, {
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
      setSelectedFiles((prev) => [...prev, ...result.validFiles]);
    }
  };

  if (!agent) {
    return null;
  }

  const agentName = agent.name || 'Untitled agent';
  const quickPrompts = Array.isArray(agent?.quick_prompts) ? agent.quick_prompts : [];
  const avatar = getAgentAvatar(agent);
  const isSending = status === 'loading';

  const handleSend = () => {
    const trimmed = message.replace(/[\r\n\t]+/g, ' ').trim();

    if (!trimmed && selectedFiles.length === 0) return;

    if (selectedFiles.length > 0) {
      handleSendWithFile();
      return;
    }

    dispatch(setCurrentQuery({ agentId: agent.id, query: '' }));
    const request = dispatch(
      sendAgentMessage({
        agentId: agent.id,
        message: trimmed,
        agent,
        conversationId,
      })
    );
    activeRequestRef.current = request;
  };

  const handleStopMessage = () => {
    if (activeRequestRef.current) {
      activeRequestRef.current.abort();
      activeRequestRef.current = null;
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      // Prevent sending if a request is already in progress
      if (!isSending) {
        handleSend();
      }
    }
  };

  const handleQuickPromptClick = (promptText) => {
    dispatch(setCurrentQuery({ agentId: agent.id, query: promptText }));
  };

  const handleHistorySelect = async (historyItem) => {
    if (!agent || !historyItem?.id) {
      return;
    }
    setHistoryError(null);
    setHistoryLoadingId(historyItem.id);

    try {
      const response = await getConversationDetail(historyItem.id);
      const conversationData = response?.data ?? response;
      const isAgentMatch = conversationData?.agent_id === agent.id;
      const isUserMatch = authenticatedUserId
        ? conversationData?.user_id === authenticatedUserId
        : true;
      if (!conversationData || !isAgentMatch || !isUserMatch) {
        throw new Error('Conversation not available for this agent.');
      }
      const normalizedMessages = normalizeConversationMessages(conversationData);
      dispatch(
        setAgentConversationHistory({
          agentId: agent.id,
          messages: normalizedMessages,
          conversationId: conversationData.id,
        })
      );
      setIsHistoryOpen(false);
      textareaRef.current?.focus();
    } catch (error) {
      console.error('Failed to load conversation history', error);
      setHistoryError('Unable to load conversation. Please try again.');
    } finally {
      setHistoryLoadingId(null);
    }
  };

  const handleNewConversation = () => {
    if (!agent) {
      return;
    }
    dispatch(resetChat({ agentId: agent.id }));
    revokeBlobUrls(selectedFiles);
    setSelectedFiles([]);
    setPreviewData(null);
    setUploadError(null);
    setIsHistoryOpen(false);
    textareaRef.current?.focus();
  };

  const handleFileSelect = (file) => {
    setUploadError(null);

    const { isValid, totalMB } = validateFileSize(selectedFiles, file);

    if (!isValid) {
      setUploadError(
        `Total file size (${totalMB} MB) exceeds the 5 MB limit. Please remove some files before adding more.`
      );
      return;
    }

    const fileObj = createFileObject(file);
    setSelectedFiles((prev) => [...prev, fileObj]);
  };

  const handleFileRemove = (fileId) => {
    setSelectedFiles((prev) => {
      const fileToRemove = prev.find((f) => f.id === fileId);
      if (fileToRemove?.preview) {
        URL.revokeObjectURL(fileToRemove.preview);
      }
      return prev.filter((f) => f.id !== fileId);
    });
  };

  const handleSendWithFile = async () => {
    if (selectedFiles.length > 0) {
      setIsUploading(true);
      const userMessage = message.trim();
      const filesForAbortRestore = [...selectedFiles]; // Store files for potential restore on abort

      dispatch(setCurrentQuery({ agentId: agent.id, query: '' }));

      const filesToSend = selectedFiles.map((fileObj) => fileObj.file);
      const fileAttachmentsInfo = selectedFiles.map(createFileAttachmentInfo);

      revokeBlobUrls(selectedFiles);
      setSelectedFiles([]);

      // Convert fileRef to base64 data for preview support and Redux serializability
      const fileAttachmentsWithData = await Promise.all(
        fileAttachmentsInfo.map(async (attachment) => {
          try {
            const base64Data = await lazyLoadFileData(attachment.fileRef, {
              name: attachment.name,
              type: attachment.type,
            });
            const { fileRef, ...attachmentWithoutFileRef } = attachment;
            void fileRef;
            return {
              ...attachmentWithoutFileRef,
              data: base64Data, // Add base64 data for immediate preview
            };
          } catch (error) {
            console.error('Failed to convert file to base64:', error);
            // Fallback: return without data (preview will fail but upload continues)
            const { fileRef, ...attachmentWithoutFileRef } = attachment;
            void fileRef;
            return attachmentWithoutFileRef;
          }
        })
      );

      const fileSizes = filesToSend.map((f) => f.size);
      const onUploadProgress = createProgressCallback(
        fileSizes,
        fileAttachmentsWithData,
        (updatedAttachments) => {
          dispatch(
            updateFileUploadProgress({
              agentId: agent.id,
              fileAttachments: updatedAttachments,
            })
          );
        }
      );

      try {
        const request = dispatch(
          sendAgentMessage({
            agentId: agent.id,
            message: userMessage,
            agent,
            files: filesToSend,
            fileAttachments: fileAttachmentsWithData,
            conversationId,
            onUploadProgress,
          })
        );
        activeRequestRef.current = request;
        await request.unwrap();

        const completedAttachments = fileAttachmentsWithData.map((f) => ({
          ...f,
          uploadProgress: 100,
          uploadStatus: 'completed',
        }));

        dispatch(
          updateFileUploadProgress({
            agentId: agent.id,
            fileAttachments: completedAttachments,
          })
        );

        activeRequestRef.current = null;
        setIsUploading(false);
      } catch (error) {
        console.error('File upload failed:', error);
        activeRequestRef.current = null;

        // Check if the error is an abort
        if (isAbortError(error)) {
          // Restore files on abort
          setSelectedFiles(filesForAbortRestore);
          setIsUploading(false);
          return;
        }

        const errorAttachments = fileAttachmentsWithData.map((f) => ({
          ...f,
          uploadProgress: 0,
          uploadStatus: 'error',
        }));

        dispatch(
          updateFileUploadProgress({
            agentId: agent.id,
            fileAttachments: errorAttachments,
          })
        );

        const errorMessage =
          (error && typeof error === 'object' && 'message' in error && error.message) ||
          (typeof error === 'string' ? error : null);

        setUploadError(
          errorMessage || 'Upload failed. Please check your connection and try again.'
        );
        setIsUploading(false);
      }
    }
  };

  const isPreviewEnabled = Boolean(agent?.isPreview ?? agent?.is_preview);

  const headerContent = (
    <>
      <AgentIcon avatar={avatar} />
      <div className="flex min-w-0 flex-col">
        <span className="text-xs font-medium uppercase text-muted-foreground">Selected Agent</span>
        <span className="text-sm font-semibold text-foreground max-w-[180px] truncate">
          {agentName}
        </span>
      </div>
    </>
  );

  const headerActions =
    !isExpanded && isPreviewEnabled ? (
      <Button
        variant="outline"
        size="sm"
        type="button"
        onClick={() => onToggle?.()}
        aria-label="Show preview"
        className="gap-2"
      >
        <Eye className="h-4 w-4" />
      </Button>
    ) : null;

  const classes = getChatSidebarClasses(isExpanded, previewData, cn);

  console.log('all messages', groupImportantEvents(messages));
  return (
    <Group orientation="horizontal">
      {previewData && (
        <>
          <Panel defaultSize="70%">
            <div className="h-full">
              <div className={classes.previewPanel}>
                {/* Header with close button */}
                <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
                  <h2 className="text-lg font-semibold">
                    {previewData?.showOriginal ? 'Original Document' : 'Converted Document'}
                  </h2>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setPreviewData(null);
                      // setLeftSidebarOpen(true);
                    }}
                    aria-label="Close preview"
                  >
                    <X className="h-5 w-5" />
                  </Button>
                </div>
                {/* Document Viewer */}
                <div className="flex-1 overflow-hidden">
                  <DocumentViewer
                    file={previewData?.originalFile}
                    convertedData={previewData?.convertedData}
                    showOriginal={previewData?.showOriginal}
                    documentType={previewData?.documentType}
                    documentTemplate={previewData?.documentTemplate}
                  />
                </div>
              </div>
            </div>
          </Panel>

          <Separator className={cn('justify-center items-center', isMob ? 'hidden' : 'flex ')}>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              height="24px"
              viewBox="0 0 24 24"
              width="24px"
              fill="currentColor"
              className="w-6 h-6 sm:w-2 sm:h-8 shrink-0 bg-slate-600 rounded-sm"
            >
              <path d="M9 6H9.01M15 6H15.01M15 12H15.01M9 12H9.01M9 18H9.01M15 18H15.01M10 6C10 6.55228 9.55228 7 9 7C8.44772 7 8 6.55228 8 6C8 5.44772 8.44772 5 9 5C9.55228 5 10 5.44772 10 6ZM16 6C16 6.55228 15.5523 7 15 7C14.4477 7 14 6.55228 14 6C14 5.44772 14.4477 5 15 5C15.5523 5 16 5.44772 16 6ZM10 12C10 12.5523 9.55228 13 9 13C8.44772 13 8 12.5523 8 12C8 11.4477 8.44772 11 9 11C9.55228 11 10 11.4477 10 12ZM16 12C16 12.5523 15.5523 13 15 13C14.4477 13 14 12.5523 14 12C14 11.4477 14.4477 11 15 11C15.5523 11 16 11.4477 16 12ZM10 18C10 18.5523 9.55228 19 9 19C8.44772 19 8 18.5523 8 18C8 17.4477 8.44772 17 9 17C9.55228 17 10 17.4477 10 18ZM16 18C16 18.5523 15.5523 19 15 19C14.4477 19 14 18.5523 14 18C14 17.4477 14.4477 17 15 17C15.5523 17 16 17.4477 16 18Z"></path>
            </svg>
          </Separator>
        </>
      )}

      {showLeftPanel(previewData, isMob) && (
        <Panel defaultSize="30%" minSize="30%" maxSize="50%">
          <SidebarRight
            isExpanded={isExpanded}
            onClose={() => {
              onClose();
              onToggle();
              closePan();
            }}
            onToggleExpand={() => {
              onToggle();
              setPreviewData(null);
            }}
            headerContent={headerContent}
            headerActions={headerActions}
            {...props}
          >
            <div className="flex h-full [container-type:size] [container-style:height]">
              <div className={cn(classes.contentWrapper, 'h-[100cqh]')}>
                <div className={cn(classes.chatSection)}>
                  <Group orientation="vertical" className="h-full">
                    <Panel
                      defaultSize="75%"
                      className="flex justify-center items-center flex-col w-full"
                    >
                      <SidebarContent className={cn(classes.sidebarContent, 'w-full')}>
                        <div ref={messagesContainerRef} className={classes.contentContainer}>
                          {messages.length === 0 ? (
                            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                              <MessageSquare
                                className="h-10 w-10 text-muted-foreground/60"
                                aria-hidden="true"
                              />
                              <p className="text-sm font-medium">
                                Start a conversation with {agentName}
                              </p>
                            </div>
                          ) : (
                            groupImportantEvents(messages).map((item) => {
                              // Handle event groups (thinking or tool execution)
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
                                      />
                                    </div>
                                  </div>
                                );
                              }

                              // Handle regular message
                              const msg = item;
                              const isAgentMessage = msg.sender === 'agent';
                              const isError = isAgentMessage && msg.error;

                              let documentData =
                                isAgentMessage && !isError ? extractDocumentData(msg.data) : null;

                              // Merge message metadata into documentData if available
                              if (documentData && msg.metadata) {
                                documentData = {
                                  ...documentData,
                                  metadata: {
                                    ...documentData.metadata,
                                    ...msg.metadata,
                                  },
                                };
                              }

                              const messageAlignment = isAgentMessage
                                ? 'justify-start'
                                : 'justify-end';
                              const hasFileAttachments =
                                !isAgentMessage &&
                                msg.fileAttachments &&
                                msg.fileAttachments.length > 0;

                              // Skip rendering error messages with no displayable content
                              if (isError && typeof msg.data !== 'string') {
                                return null;
                              }

                              const wrapperClass = cn(
                                'text-sm break-words',
                                isAgentMessage
                                  ? isError
                                    ? 'rounded-lg bg-destructive/10 px-4 py-2 text-destructive'
                                    : 'text-foreground'
                                  : hasFileAttachments
                                    ? 'rounded-lg bg-muted p-3 text-foreground'
                                    : 'rounded-lg bg-primary px-4 py-2 text-primary-foreground'
                              );

                              // Set appropriate width based on content type
                              const containerMaxWidth = isAgentMessage
                                ? documentData
                                  ? 'max-w-md' // Constrained width for document previews
                                  : 'w-full' // Full width for text messages
                                : hasFileAttachments
                                  ? 'max-w-[95%] min-w-[280px]'
                                  : 'max-w-[80%]';

                              return (
                                <div
                                  key={msg.id}
                                  className={cn(
                                    'flex w-full animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out',
                                    messageAlignment
                                  )}
                                >
                                  <div
                                    className={cn(
                                      'flex flex-col gap-1',
                                      containerMaxWidth,
                                      !isAgentMessage && 'items-end'
                                    )}
                                  >
                                    <div className={wrapperClass}>
                                      {isAgentMessage ? (
                                        isError ? (
                                          // Error messages - msg.data guaranteed to be string here due to early return
                                          <div className="flex items-start gap-2">
                                            <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                                            <span>{msg.data}</span>
                                          </div>
                                        ) : documentData ? (
                                          <DocumentPreview
                                            documentData={documentData}
                                            onDownload={async () => {
                                              try {
                                                const documentType =
                                                  documentData.metadata?.type || 'resume';
                                                const documentTemplate =
                                                  documentData.metadata?.template || 'professional';

                                                await downloadPdf(
                                                  documentData.data || documentData,
                                                  documentType,
                                                  documentTemplate,
                                                  documentData.name
                                                );
                                              } catch (error) {
                                                console.error(
                                                  'Failed to download document:',
                                                  error
                                                );
                                              }
                                            }}
                                            onPreview={() => {
                                              setPreview();

                                              setPreviewData({
                                                originalFile: {
                                                  name: documentData.name || 'document.pdf',
                                                  type: documentData.type || 'application/pdf',
                                                  data: documentData.data,
                                                  size: documentData.size,
                                                },
                                                convertedData: documentData.data,
                                                showOriginal: false,
                                                documentType:
                                                  documentData.metadata?.type || 'resume',
                                                documentTemplate:
                                                  documentData.metadata?.template || 'professional',
                                              });
                                            }}
                                          />
                                        ) : (
                                          <div className="min-w-0 overflow-x-auto">
                                            <Streamdown
                                              className="prose prose-sm max-w-none dark:prose-invert"
                                              animated
                                              isAnimating={status === 'streaming'}
                                            >
                                              {msg.data}
                                            </Streamdown>
                                          </div>
                                        )
                                      ) : msg.fileAttachments && msg.fileAttachments.length > 0 ? (
                                        <div className="flex flex-col gap-2 w-full">
                                          {msg.fileAttachments.map((fileAttachment, index) => (
                                            <FileMessageBubble
                                              key={`${msg.id}-file-${index}`}
                                              fileAttachment={fileAttachment}
                                              onClick={async () => {
                                                const result = await handleFilePreview(
                                                  fileAttachment,
                                                  import.meta.env.DEV
                                                );

                                                if (!result.success) {
                                                  toast.error(result.error.title, {
                                                    description: result.error.description,
                                                  });
                                                  return;
                                                }

                                                setPreviewData(result.data);
                                                setPreview();
                                                setLeftSidebarOpen(false);
                                              }}
                                            />
                                          ))}
                                          {typeof msg.data === 'string' && msg.data.trim() && (
                                            <div className="whitespace-pre-wrap">{msg.data}</div>
                                          )}
                                        </div>
                                      ) : (
                                        <div className="whitespace-pre-wrap">{msg.data}</div>
                                      )}
                                    </div>
                                    {!isAgentMessage && msg.aborted && (
                                      <div className="flex items-center gap-1.5 px-2 py-0.5 text-xs text-muted-foreground">
                                        <AlertCircle className="h-3 w-3" />
                                        <span>Message aborted</span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          )}

                          {status === 'loading' && (
                            <div
                              className="flex w-full justify-start"
                              role="status"
                              aria-live="polite"
                              aria-label={loadingMessage}
                            >
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <img
                                  src={AgentLoadingSvg}
                                  alt="Loading"
                                  className="h-6 w-6"
                                  aria-hidden="true"
                                />
                                <span className="font-medium">{loadingMessage}</span>
                              </div>
                            </div>
                          )}
                          <div ref={endRef} />
                        </div>
                      </SidebarContent>

                      {uploadError && (
                        <div className={cn('px-4 pb-2 w-full', isExpanded ? 'lg:px-8' : undefined)}>
                          <div
                            className={cn(
                              'mx-auto w-full max-w-5xl',
                              previewData ? 'lg:mx-0' : undefined
                            )}
                          >
                            <div className="flex items-center gap-2 rounded-lg border border-destructive bg-destructive/10 p-3">
                              <AlertCircle className="h-4 w-4 flex-shrink-0 text-destructive" />
                              <p className="flex-1 text-sm text-destructive">{uploadError}</p>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 flex-shrink-0"
                                onClick={() => setUploadError(null)}
                                aria-label="Dismiss error"
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* File preview - positioned above footer */}
                      {selectedFiles.length > 0 && (
                        <div className={cn('px-4 pb-2 w-full', isExpanded ? 'lg:px-8' : undefined)}>
                          <div
                            className={cn(
                              'mx-auto w-full max-w-5xl',
                              previewData ? 'lg:mx-0' : undefined
                            )}
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between px-1">
                                <span className="text-xs font-medium text-muted-foreground">
                                  {selectedFiles.length} file{selectedFiles.length > 1 ? 's' : ''}{' '}
                                  selected
                                </span>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    revokeBlobUrls(selectedFiles);
                                    setSelectedFiles([]);
                                  }}
                                  className="h-6 text-xs"
                                >
                                  Clear all
                                </Button>
                              </div>
                              <div className="space-y-2 max-h-32 overflow-y-auto">
                                {selectedFiles.map((fileObj) => (
                                  <div
                                    key={fileObj.id}
                                    className="flex flex-col gap-1 rounded-lg border border-border bg-card p-2"
                                  >
                                    <div className="flex items-center gap-2">
                                      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded bg-muted">
                                        {fileObj.file.type?.startsWith('image/') &&
                                        fileObj.preview ? (
                                          <img
                                            src={fileObj.preview}
                                            alt={fileObj.file.name}
                                            className="h-full w-full rounded object-cover"
                                          />
                                        ) : (
                                          <FileText className="h-5 w-5 text-muted-foreground" />
                                        )}
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                          {fileObj.uploadStatus === 'uploading' && (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" />
                                          )}
                                          {fileObj.uploadStatus === 'completed' && (
                                            <Check className="h-3.5 w-3.5 text-green-500" />
                                          )}
                                          {fileObj.uploadStatus === 'error' && (
                                            <AlertCircle className="h-3.5 w-3.5 text-red-500" />
                                          )}
                                          <p className="text-sm font-medium truncate">
                                            {fileObj.file.name}
                                          </p>
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                          {(fileObj.file.size / 1024).toFixed(1)} KB
                                          {fileObj.uploadStatus === 'uploading' &&
                                            ` • ${fileObj.uploadProgress}%`}
                                        </p>
                                      </div>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-6 w-6 flex-shrink-0"
                                        onClick={() => handleFileRemove(fileObj.id)}
                                        aria-label="Remove file"
                                        disabled={fileObj.uploadStatus === 'uploading'}
                                      >
                                        <X className="h-4 w-4" />
                                      </Button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                      {quickPrompts.length > 0 && (
                        <div className={cn(classes.quickPromptsOuter, 'w-full')}>
                          <div className={classes.quickPromptsInner}>
                            <div className="flex flex-wrap gap-2">
                              {quickPrompts.map((prompt) => (
                                <button
                                  key={`${agent.id}-${prompt.label}`}
                                  onClick={() => handleQuickPromptClick(prompt.prompt)}
                                  className="rounded-full border border-gray-500 px-3 py-1 text-xs text-muted-foreground"
                                >
                                  {prompt.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </Panel>
                    <Panel minSize="25%" maxSize="50%" defaultSize="25%" className="pb-4">
                      {/* Upload error message */}
                      <SidebarFooter
                        className={cn(classes.footer, 'h-full relative')}
                        onDragEnter={handleDragEnter}
                        onDragLeave={handleDragLeave}
                        onDragOver={handleDragOver}
                        onDrop={handleDrop}
                      >
                        <div className={cn(classes.footerInner, 'flex-col')}>
                          <Textarea
                            ref={textareaRef}
                            value={message}
                            onChange={(event) =>
                              dispatch(
                                setCurrentQuery({ agentId: agent.id, query: event.target.value })
                              )
                            }
                            onKeyDown={handleKeyDown}
                            placeholder={`Message ${agentName}...`}
                            className={cn(
                              'min-h-0 pl-3 pr-3 pb-12 border-0 overflow-auto resize-none  focus-visible:ring-0 h-full'
                            )}
                            rows={4}
                          />

                          <div className="flex flex-wrap items-center gap-1 pr-4 justify-between">
                            <div>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={handleNewConversation}
                                aria-label="Start new conversation"
                              >
                                <Plus className="h-4 w-4" />
                              </Button>

                              <HistoryPopover
                                isHistoryOpen={isHistoryOpen}
                                setIsHistoryOpen={setIsHistoryOpen}
                                conversationHistory={conversationHistory}
                                handleHistorySelect={handleHistorySelect}
                                historyLoadingId={historyLoadingId}
                                historyError={historyError}
                              />
                            </div>

                            <div className="flex gap-2">
                              <FileUploadPreview
                                onFileSelect={handleFileSelect}
                                onFileRemove={handleFileRemove}
                                onValidationError={handleValidationError}
                                disabled={isSending}
                                hidePreview={true}
                              >
                                {({ onClick, disabled }) => (
                                  <Button
                                    onClick={onClick}
                                    disabled={disabled || isSending}
                                    size="icon"
                                    variant="ghost"
                                    className="h-8 w-8"
                                    aria-label="Attach file"
                                  >
                                    <Paperclip className="h-4 w-4" />
                                  </Button>
                                )}
                              </FileUploadPreview>

                              <Button
                                onClick={isSending || isUploading ? handleStopMessage : handleSend}
                                disabled={
                                  !isSending &&
                                  !isUploading &&
                                  !message.trim() &&
                                  selectedFiles.length === 0
                                }
                                size="icon"
                                className="h-8 w-8"
                                aria-label={
                                  isSending || isUploading ? 'Stop message' : 'Send message'
                                }
                              >
                                {isSending || isUploading ? (
                                  <Square className="h-4 w-4" fill="currentColor" />
                                ) : (
                                  <Send className="h-4 w-4" />
                                )}
                              </Button>
                            </div>
                          </div>
                        </div>

                        {/* Drag and drop overlay */}
                        {isDragging && (
                          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-primary/5 backdrop-blur-sm">
                            <div className="flex flex-col items-center gap-2 text-primary">
                              <Paperclip className="h-8 w-8" />
                              <p className="text-sm font-medium">Drop files here</p>
                            </div>
                          </div>
                        )}
                      </SidebarFooter>
                    </Panel>
                  </Group>
                </div>
              </div>
            </div>
          </SidebarRight>
        </Panel>
      )}
    </Group>
  );
}

AgentChatSidebar.propTypes = {
  agent: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string,
    quick_prompts: PropTypes.array,
    isPreview: PropTypes.bool,
    is_preview: PropTypes.bool,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
};

export default AgentChatSidebar;

function HistoryPopover({
  isHistoryOpen,
  setIsHistoryOpen,
  conversationHistory,
  handleHistorySelect,
  historyLoadingId,
  historyError,
}) {
  return (
    <Popover open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
      <PopoverTrigger asChild>
        <Button size="icon" variant="ghost" aria-label="Show history">
          <History className="h-4 w-4" />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        side="top"
        className="w-64 p-3"
        aria-label="Recent chat history"
      >
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Recent Topics</p>
          {conversationHistory.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading history...</p>
          ) : conversationHistory.error ? (
            <p className="text-sm text-destructive">{conversationHistory.error}</p>
          ) : conversationHistory.items.length > 0 ? (
            <div className="space-y-1">
              {conversationHistory.items.map((historyItem, index) => (
                <button
                  key={`${historyItem.id ?? 'history'}-${index}`}
                  type="button"
                  onClick={() => handleHistorySelect(historyItem)}
                  disabled={historyLoadingId === historyItem.id}
                  className="flex w-full items-center justify-between rounded-md border border-transparent p-2 text-left text-sm transition hover:border-border hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="line-clamp-2">{historyItem.text}</span>
                  {historyLoadingId === historyItem.id && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                  )}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No history yet.</p>
          )}
          {historyError ? <p className="text-xs text-destructive">{historyError}</p> : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}

HistoryPopover.propTypes = {
  isHistoryOpen: PropTypes.bool.isRequired,
  setIsHistoryOpen: PropTypes.func.isRequired,
  conversationHistory: PropTypes.shape({
    items: PropTypes.arrayOf(
      PropTypes.shape({
        id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
        text: PropTypes.string,
      })
    ),
    isLoading: PropTypes.bool,
    error: PropTypes.string,
  }).isRequired,
  handleHistorySelect: PropTypes.func.isRequired,
  historyLoadingId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  historyError: PropTypes.string,
};
