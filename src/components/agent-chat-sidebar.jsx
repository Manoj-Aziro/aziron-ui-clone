import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import {
  Send,
  Loader2,
  Eye,
  MessageSquare,
  X,
  Paperclip,
  FileText,
  AlertCircle,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/github-dark.css';

import { SidebarRight } from '@/components/sidebar-right';
import { Button } from '@/components/ui/button';
import { SidebarContent, SidebarFooter } from '@/components/ui/sidebar';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { getAgentAvatar } from '@/utils/agent-assets';
import { AgentIcon } from '@/components/agent-icon';
import AdaptiveCardHost from '@/components/chat/adaptive-card-host';
import FileMessageBubble from '@/components/chat/FileMessageBubble';
import { parseAdaptiveCardPayload } from '@/utils/adaptive-cards';
import { getLoadingMessage } from '@/utils/chat-loading';
import { setCurrentQuery, sendAgentMessage, addAgentMessage } from '@/redux/slices/chatSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import DocumentViewer from '@/components/document/DocumentViewer';
import { createDocumentRegistry } from '@/config/document-actions-config';
import {
  handleAdaptiveCardAction as executeDocumentAction,
  extractActionMetadata,
} from '@/utils/document-actions';
import FileUploadPreview from '@/components/file-upload-preview';
import SidebarCollapseToggle from '@/components/SidebarCollapseToggle';
import { useAgentSidebar } from '@/components/app-layout';
import { convertToBase64, validateFile } from '@/utils';
import { ALLOWED_FILE_TYPES, ALLOWED_FILE_EXTENSIONS, DEV_ENV } from '@/constants';
import { Streamdown } from 'streamdown';

export function AgentChatSidebar({
  agent,
  onClose,
  isExpanded = false,
  onToggleExpand = () => {},
  style,
  ...props
}) {
  const dispatch = useAppDispatch();
  const sidebarRef = useRef(null);
  const chatState = useAppSelector((state) =>
    agent ? state.chat.agentChats[agent.id] : undefined
  );
  // todo delete this console log
  console.log(chatState, 'chatState----');
  const messages = chatState?.messages ?? [];
  const message = chatState?.currentQuery ?? '';
  const status = chatState?.status ?? 'idle';
  const endRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const footerRef = useRef(null);
  const INITIAL_FOOTER_HEIGHT = 103;
  const [footerHeight, setFooterHeight] = useState(INITIAL_FOOTER_HEIGHT);
  const [maxFooterHeight, setMaxFooterHeight] = useState(240);
  const [previewData, setPreviewData] = useState(null);
  const [downloadingMessageId, setDownloadingMessageId] = useState(null);
  const [showMobilePreview, setShowMobilePreview] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadError, setUploadError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragCounterRef = useRef(0); // Track drag enter/leave for nested elements
  const previewUrlRef = useRef(null); // Track blob URL for cleanup
  const userMessageCount = messages.filter((msg) => msg.sender === 'user').length;
  const loadingMessage = getLoadingMessage(userMessageCount);

  // Get left sidebar controls from context
  const { leftSidebarOpen, setLeftSidebarOpen } = useAgentSidebar();

  // Create document action registry with callbacks
  const documentRegistry = useMemo(
    () =>
      createDocumentRegistry({
        onPreview: (actionData) => {
          // Extract from normalized structure
          const originalFile = actionData.originalFile;

          // Extract actual document data from parsedData
          const documentData = actionData.parsedData?.data;

          // Extract type and template from parsedData.metadata
          const metadata = actionData.parsedData?.metadata || {};
          const documentType = metadata.type || 'resume';
          const documentTemplate = metadata.template || 'professional';

          // Show preview in right panel - show converted document by default
          setPreviewData({
            originalFile,
            convertedData: documentData,
            showOriginal: false,
            documentType,
            documentTemplate,
          });
          const isMobile = window.innerWidth < 1024;
          if (isMobile) {
            setShowMobilePreview(true);
          } else if (!isExpanded) {
            onToggleExpand?.();
          }
        },
        setIsDownloading: (isDownloading, messageId) => {
          setDownloadingMessageId(isDownloading ? messageId : null);
        },
      }),
    [isExpanded, onToggleExpand]
  );

  // Automatically collapse/expand left sidebar based on preview state
  useEffect(() => {
    if (previewData && isExpanded) {
      // Collapse the left sidebar when document preview is shown
      setLeftSidebarOpen(false);
    }
  }, [previewData, isExpanded, setLeftSidebarOpen]);

  const handleAdaptiveCardAction = useCallback(
    async (actionData, messageId) => {
      if (!actionData || !actionData.action) return;

      try {
        // Log the incoming action data for debugging (development only)
        if (DEV_ENV) {
          console.log('Incoming action data:', actionData);
        }
        // Extract and normalize action metadata
        const normalized = extractActionMetadata(actionData);
        if (DEV_ENV) {
          console.log('Normalized action data:', normalized);
        }

        // Handle the action using the generic registry
        await executeDocumentAction(normalized, documentRegistry, messageId);
      } catch (error) {
        console.error('Failed to handle document action:', error);

        // Optionally dispatch error message to chat
        dispatch(
          addAgentMessage({
            agentId: agent.id,
            response: {
              content: `Failed to ${actionData.action} document. Please try again.`,
              model: 'error',
            },
          })
        );
      }
    },
    [documentRegistry, dispatch, agent.id]
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  // Cleanup preview URLs when component unmounts
  useEffect(() => {
    return () => {
      // Revoke blob URLs from messages - runs only once on unmount, not on every messages change
      messages.forEach((msg) => {
        if (msg.fileAttachments && Array.isArray(msg.fileAttachments)) {
          msg.fileAttachments.forEach((attachment) => {
            if (attachment?.preview && attachment.preview.startsWith('blob:')) {
              URL.revokeObjectURL(attachment.preview);
            }
          });
        }
      });

      // Revoke blob URL from selectedFile preview (in case user navigates away before sending)
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Empty dependency array - only run on unmount

  useLayoutEffect(() => {
    function updateHeights() {
      const sidebarEl = sidebarRef.current;
      const fallbackEl = messagesContainerRef.current;
      const sourceEl = sidebarEl ?? fallbackEl;
      if (!sourceEl) return;
      const h = sourceEl.clientHeight || 0;
      const max = Math.max(INITIAL_FOOTER_HEIGHT, Math.floor(h * 0.5));
      setMaxFooterHeight(max);
      setFooterHeight((prev) => Math.min(prev, max));
    }

    updateHeights();
    window.addEventListener('resize', updateHeights);
    return () => window.removeEventListener('resize', updateHeights);
  }, [messages.length, isExpanded]);

  const startResize = () => {
    const sidebarEl = sidebarRef.current;
    if (!sidebarEl) return;

    const onMove = (event) => {
      const y = event.clientY ?? (event.touches && event.touches[0]?.clientY);
      if (typeof y !== 'number') return;
      const rect = sidebarEl.getBoundingClientRect();
      const newHeight = Math.round(rect.bottom - y);
      const clamped = Math.max(INITIAL_FOOTER_HEIGHT, Math.min(newHeight, maxFooterHeight));
      setFooterHeight(clamped);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
  };

  const handleMouseDown = (event) => {
    event.preventDefault();
    startResize(event.clientY);
  };

  const handleTouchStart = (event) => {
    startResize(event.touches?.[0]?.clientY);
  };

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

    // Only accept single file - take the first one
    const file = files[0];

    // Clear any previous upload errors
    setUploadError(null);

    // Validate the file
    const error = validateFile(file, {
      maxSizeMB: 5,
      allowedMimeTypes: ALLOWED_FILE_TYPES,
      acceptedExtensions: ALLOWED_FILE_EXTENSIONS,
    });
    if (error) {
      setUploadError(error);
      return;
    }

    // Clear previous file if exists
    if (selectedFile) {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    }

    // Create blob URL for image preview
    if (file.type?.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      previewUrlRef.current = url;
    }

    // Set new file (single file only)
    setSelectedFile(file);
  };

  if (!agent) {
    return null;
  }

  const agentName = agent.name || 'Untitled agent';
  const quickPrompts = Array.isArray(agent?.config?.quick_prompts)
    ? agent.config.quick_prompts
    : [];
  const avatar = getAgentAvatar(agent);
  const isSending = status === 'loading';

  const handleSend = () => {
    const trimmed = message.replace(/[\r\n\t]+/g, ' ').trim();

    if (!trimmed && !selectedFile) return;

    if (selectedFile) {
      handleSendWithFile();
      return;
    }

    dispatch(setCurrentQuery({ agentId: agent.id, query: '' }));
    dispatch(sendAgentMessage({ agentId: agent.id, message: trimmed, agent }));
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  const handleQuickPromptClick = (promptText) => {
    dispatch(setCurrentQuery({ agentId: agent.id, query: promptText }));
  };

  const handleFileSelect = (file) => {
    // Clear any previous upload errors
    setUploadError(null);

    // Clear previous file if exists
    if (selectedFile) {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    }

    // Create blob URL for image preview and store it for cleanup
    if (file.type?.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      previewUrlRef.current = url;
    }

    // Set new file (single file only)
    setSelectedFile(file);
  };

  const handleFileRemove = () => {
    if (selectedFile) {
      // Revoke blob URL if it exists
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      setSelectedFile(null);
    }
  };

  const handleSendWithFile = async () => {
    if (selectedFile) {
      // Convert file to base64
      const base64Data = await convertToBase64(selectedFile);

      const fileAttachment = {
        name: selectedFile.name,
        size: selectedFile.size,
        type: selectedFile.type,
        data: base64Data,
        preview: previewUrlRef.current || null,
      };

      const userMessage = message.trim();

      // Clear the input and selected file
      dispatch(setCurrentQuery({ agentId: agent.id, query: '' }));
      const fileToSend = selectedFile; // Copy before clearing

      // Clear preview URL from ref since file is now sent
      if (previewUrlRef.current) {
        previewUrlRef.current = null;
      }

      setSelectedFile(null);

      // Send file + message together to sendAgentMessage
      // The thunk handles adding the user message and calling the mock service
      // File attachment (with base64 data) will be sent to backend
      dispatch(
        sendAgentMessage({
          agentId: agent.id,
          message: userMessage,
          agent,
          file: fileToSend,
          fileAttachments: [fileAttachment], // This now contains the base64 data for backend
        })
      );
    }
  };

  const isPreviewEnabled = Boolean(agent?.isPreview ?? agent?.is_preview);
  const shouldShowPreviewPanel = isExpanded && previewData;

  const headerContent = (
    <>
      {shouldShowPreviewPanel && (
        <SidebarCollapseToggle
          customState={leftSidebarOpen ? 'expanded' : 'collapsed'}
          onCustomToggle={() => setLeftSidebarOpen((prev) => !prev)}
        />
      )}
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
        onClick={() => onToggleExpand?.()}
        aria-label="Show preview"
        className="gap-2"
      >
        <Eye className="h-4 w-4" />
      </Button>
    ) : null;

  const contentContainerClasses = cn(
    'flex flex-1 flex-col gap-4 mx-auto w-full max-w-5xl',
    shouldShowPreviewPanel ? 'lg:mx-0 lg:flex-none lg:w-auto' : undefined
  );
  const contentWrapperClasses = cn(
    'flex flex-1 min-h-0 overflow-hidden',
    shouldShowPreviewPanel ? 'flex-row gap-0' : 'flex-col'
  );
  const chatSectionClasses = cn(
    'flex flex-col overflow-hidden',
    shouldShowPreviewPanel ? 'flex-1 min-w-0' : 'flex-1'
  );
  const sidebarContentClasses = cn(
    'flex-1 min-h-0 overflow-y-auto px-4 py-4',
    isExpanded ? 'lg:px-8' : undefined
  );
  const quickPromptsOuterClasses = cn(
    'px-4 py-3 lg:border-sidebar-border',
    isExpanded ? 'lg:px-8' : undefined
  );
  const quickPromptsInnerClasses = cn(
    'space-y-2 mx-auto w-full max-w-5xl',
    shouldShowPreviewPanel ? 'lg:mx-0' : undefined
  );
  const footerClasses = cn(
    'border-t border-border/60 px-4 py-3 lg:border-sidebar-border',
    isExpanded ? 'lg:px-8' : undefined
  );
  const footerInnerClasses = cn(
    'relative flex items-stretch gap-2 mx-auto w-full max-w-5xl h-full',
    shouldShowPreviewPanel ? 'lg:mx-0' : undefined
  );
  const previewSectionClasses = cn(
    'flex min-h-0 flex-col overflow-y-auto border-l border-border/60',
    'flex-[3]'
  );
  const previewPanelClasses = cn('flex flex-1 flex-col h-full bg-background');

  return (
    <SidebarRight
      containerRef={sidebarRef}
      isExpanded={isExpanded}
      onClose={onClose}
      onToggleExpand={onToggleExpand}
      headerContent={headerContent}
      headerActions={headerActions}
      style={style}
      {...props}
    >
      <div className={contentWrapperClasses}>
        <div className={chatSectionClasses}>
          <SidebarContent className={sidebarContentClasses}>
            <div ref={messagesContainerRef} className={contentContainerClasses}>
              {messages.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                  <MessageSquare
                    className="h-10 w-10 text-muted-foreground/60"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium">Start a conversation with {agentName}</p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isAgentMessage = msg.sender === 'agent';
                  const adaptiveCardPayload = isAgentMessage
                    ? parseAdaptiveCardPayload(msg.data)
                    : null;
                  const hasAdaptiveCard = isAgentMessage && !msg.error && adaptiveCardPayload;
                  const isError = isAgentMessage && msg.error;
                  const messageAlignment = isAgentMessage ? 'justify-start' : 'justify-end';
                  const hasFileAttachments =
                    !isAgentMessage && msg.fileAttachments && msg.fileAttachments.length > 0;
                  const wrapperClass = cn(
                    'max-w-[85%] text-sm',
                    isAgentMessage
                      ? isError
                        ? 'rounded-lg bg-destructive/10 px-4 py-2 text-destructive'
                        : 'text-foreground'
                      : hasFileAttachments
                        ? 'text-primary-foreground' // No background for file attachments
                        : 'rounded-lg bg-primary px-4 py-2 text-primary-foreground'
                  );

                  // todo remove this clg
                  console.log(msg.data, 'msg-data----');

                  return (
                    <div key={msg.id} className={cn('flex w-full', messageAlignment)}>
                      <Streamdown>{TEST}</Streamdown>
                      {/* <Streamdown>{msg.data}</Streamdown> */}
                    </div>
                  );
                })
              )}
              {status === 'loading' && (
                <div className="flex w-full justify-start">
                  <div className="max-w-[85%]">
                    <div className="rounded-2xl border border-border/60 bg-card px-4 py-3 text-sm text-muted-foreground dark:border-zinc-800">
                      <span className="shimmer-text font-medium">{loadingMessage}</span>
                    </div>
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          </SidebarContent>

          {quickPrompts.length > 0 && (
            <div className={quickPromptsOuterClasses}>
              <div className={quickPromptsInnerClasses}>
                <h3 className="text-xs font-semibold uppercase text-muted-foreground">
                  Quick Prompts
                </h3>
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

          <div
            role="separator"
            aria-orientation="vertical"
            className="-mb-1 cursor-row-resize h-2 w-full bg-transparent"
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
          />
          {/* Upload error message */}
          {uploadError && (
            <div className={cn('px-4 pb-2', isExpanded ? 'lg:px-8' : undefined)}>
              <div
                className={cn(
                  'mx-auto w-full max-w-5xl',
                  shouldShowPreviewPanel ? 'lg:mx-0' : undefined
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
          {selectedFile && (
            <div className={cn('px-4 pb-2', isExpanded ? 'lg:px-8' : undefined)}>
              <div
                className={cn(
                  'mx-auto w-full max-w-5xl',
                  shouldShowPreviewPanel ? 'lg:mx-0' : undefined
                )}
              >
                <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-2">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded bg-muted">
                    {selectedFile.type?.startsWith('image/') && previewUrlRef.current ? (
                      <img
                        src={previewUrlRef.current}
                        alt={selectedFile.name}
                        className="h-full w-full rounded object-cover"
                      />
                    ) : (
                      <FileText className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{selectedFile.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {(selectedFile.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 flex-shrink-0"
                    onClick={handleFileRemove}
                    aria-label="Remove file"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}
          <SidebarFooter
            ref={footerRef}
            className={footerClasses}
            style={{ height: footerHeight }}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            <div className={footerInnerClasses}>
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
                    className="absolute bottom-2 right-12 h-8 w-8"
                    aria-label="Attach file"
                  >
                    <Paperclip className="h-4 w-4" />
                  </Button>
                )}
              </FileUploadPreview>
              <Textarea
                value={message}
                onChange={(event) =>
                  dispatch(setCurrentQuery({ agentId: agent.id, query: event.target.value }))
                }
                onKeyDown={handleKeyDown}
                placeholder={`Message ${agentName}...`}
                className={cn(
                  'min-h-0 pr-24 border border-gray-500 overflow-auto resize-none',
                  footerHeight > INITIAL_FOOTER_HEIGHT ? 'h-full flex-1' : 'h-auto'
                )}
                rows={3}
              />
              <Button
                onClick={handleSend}
                disabled={(!message.trim() && !selectedFile) || isSending}
                size="icon"
                className="absolute bottom-2 right-2 h-8 w-8"
                aria-label="Send message"
              >
                {isSending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>

            {/* Drag and drop overlay */}
            {isDragging && (
              <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-primary/5 backdrop-blur-sm">
                <div className="flex flex-col items-center gap-2 text-primary">
                  <Paperclip className="h-8 w-8" />
                  <p className="text-sm font-medium">Drop file here</p>
                </div>
              </div>
            )}
          </SidebarFooter>
        </div>

        {shouldShowPreviewPanel ? (
          <div className={previewSectionClasses}>
            <div className={previewPanelClasses}>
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
                    setLeftSidebarOpen(true);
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
        ) : null}
      </div>

      {/* Mobile Preview Overlay */}
      {showMobilePreview && previewData && (
        <div className="fixed inset-0 z-50 bg-background lg:hidden">
          <div className="flex h-full flex-col">
            {/* Header with close button */}
            <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
              <h2 className="text-lg font-semibold">
                {previewData?.showOriginal ? 'Original Document' : 'Converted Document'}
              </h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowMobilePreview(false)}
                aria-label="Close preview"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            {/* Preview content */}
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
      )}
    </SidebarRight>
  );
}

AgentChatSidebar.propTypes = {
  agent: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string,
    config: PropTypes.shape({
      quick_prompts: PropTypes.array,
    }),
    isPreview: PropTypes.bool,
    is_preview: PropTypes.bool,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  isExpanded: PropTypes.bool,
  onToggleExpand: PropTypes.func,
  style: PropTypes.object,
};

export default AgentChatSidebar;

const TEST = `
This tells the renderer: > “Don’t interpret this — just show it exactly as-is.” That’s why:
- Spacing is preserved
- Alignment works
- It looks like a terminal / dashboard

---

### Is it valid Markdown? ✅ **Yes**
But the **visual layout comes from ASCII art**, not Markdown features. Markdown is only doing:
- Fencing the content
- Adding emojis
- Basic formatting

---

### What this is *not*
❌ Not HTML  
❌ Not CSS  
❌ Not a UI component  
❌ Not MDX  
It **cannot be styled or animated** beyond monospaced text.

---

### When people use this style
- CLI-style dashboards
- Chat responses
- Readme files
- Terminal apps
- Fun “retro” displays

---

### If you want graphics / animation instead
Depending on where you render it:

| Goal                | Better choice           |
|---------------------|------------------------|
| Animated weather UI | React components + CSS |
| Icons               | \`react-icons\`         |
| Markdown + React    | **MDX**                |
| Real charts         | Canvas / SVG / Chart libs |
| Chat-only visuals   | ASCII (what you saw)   |

---

### TL;DR
> **This response is Markdown containing a fenced code block with ASCII art.**
> Markdown provides the container — ASCII provides the visuals.

If you want, tell me **where you’re rendering this** (React app, chat UI, README, terminal), and I’ll suggest the **right format** for weather graphics or animations.
Sure 🙂
Here’s a **classic and widely used mathematical formula**:

### 🔢 Quadratic Formula

$$
x = frac{-b pm sqrt{b^2 - 4ac}}{2a}
$$

**What it’s used for:**
Solves any quadratic equation of the form:

$$
ax^2 + bx + c = 0
$$

---

If you want something more specific, I can give you:

* a **physics formula**
* a **calculus formula**
* a **probability/statistics formula**
* a **computer-science formula**
* or a **simple/advanced** one

Just tell me 👍

Here’s a **clean, simple sample JSON** you can use as a reference 👇

\`\`\`json
{
  "id": "weather_001",
  "city": "Chennai",
  "country": "India",
  "timestamp": "2025-12-16T09:30:00Z",
  "weather": {
    "condition": "Partly Cloudy",
    "temperature": {
      "value": 32,
      "unit": "C"
    },
    "humidity": 78,
    "wind": {
      "speed": 14,
      "unit": "km/h",
      "direction": "NE"
    }
  },
  "forecast": [
    {
      "day": "Today",
      "high": 35,
      "low": 28,
      "chanceOfRain": 20
    },
    {
      "day": "Tomorrow",
      "high": 34,
      "low": 27,
      "chanceOfRain": 40
    }
  ],
  "alerts": [],
  "source": "sample-data"
}
\`\`\`

If you want, I can also provide:

* a **minimal JSON**
* a **nested complex JSON**
* a **JSON for UI cards (Adaptive-card-like)**
* a **JSON for API response**
* or a **schema (JSON Schema)**

Just tell me what you need next.

Got it 👍 — here’s a **simple Python sample that includes a code block** and does something useful.

### 🐍 Sample Python Code

\`\`\`python
def calculate_average(numbers):
    """
    Calculate the average of a list of numbers.
    """
    if not numbers:
        return 0

    total = sum(numbers)
    return total / len(numbers)


if __name__ == "__main__":
    values = [10, 20, 30, 40, 50]
    avg = calculate_average(values)
    print(f"Average value: {avg}")
\`\`\`

### What this demonstrates

* Function definition
* Docstring
* Basic error handling
* List processing
* \`__main__\` guard

If you want, I can also give you:

* an **async Python example**
* a **class-based example**
* a **real-world example (API, file handling)**
* or a **Python example formatted for Markdown rendering**

Just tell me what you want next.

Here’s a **clean sample HTML file** with a card-style layout and a code block 👇

\`\`\`html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sample HTML</title>
  <style>
    body {
      font-family: system-ui, sans-serif;
      background: #0f172a;
      color: #e5e7eb;
      padding: 40px;
    }

    .card {
      background: #020617;
      border-radius: 12px;
      padding: 20px;
      max-width: 600px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
    }

    h1 {
      margin-top: 0;
      font-size: 1.5rem;
    }

    pre {
      background: #020617;
      border: 1px solid #1e293b;
      border-radius: 8px;
      padding: 16px;
      overflow-x: auto;
    }

    code {
      font-family: "Fira Code", monospace;
      color: #38bdf8;
    }
  </style>
</head>
<body>

  <div class="card">
    <h1>📄 Sample HTML Card</h1>
    <p>This is a simple card-style layout with a code block:</p>

    <pre><code>
function greet(name) {
  return \`Hello, ${name}!\`;
}

console.log(greet("World"));
    </code></pre>
  </div>

</body>
</html>
\`\`\`

### What this demonstrates

* Semantic HTML
* Card-style UI (similar to Adaptive Cards look)
* Monospace code block
* Embedded CSS (no frameworks)

If you want, I can also:

* convert this to **React / JSX**
* style it using **Tailwind**
* add **syntax highlighting**
* make it **responsive / animated**

Just tell me 👍


`;
