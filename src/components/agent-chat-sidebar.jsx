import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Send, Loader2, Eye, MessageSquare, X, Paperclip, FileText } from 'lucide-react';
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
import {
  setCurrentQuery,
  sendAgentMessage,
  addUserMessage,
  addAgentMessage,
} from '@/redux/slices/chatSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import PaginatedDocument from '@/components/document/PaginatedDocument';
import GenericDocumentTemplate from '@/templates/GenericDocumentTemplate';
import mockDocumentService from '@/services/mockDocumentService';
import { createDocumentRegistry } from '@/config/document-actions-config';
import {
  handleAdaptiveCardAction as executeDocumentAction,
  extractActionMetadata,
} from '@/utils/document-actions';
import FileUploadPreview from '@/components/file-upload-preview';
import SidebarCollapseToggle from '@/components/SidebarCollapseToggle';
import { useAgentSidebar } from '@/components/app-layout';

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
  const messages = useMemo(() => chatState?.messages ?? [], [chatState?.messages]);
  const message = chatState?.currentQuery ?? '';
  const status = chatState?.status ?? 'idle';
  const endRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const footerRef = useRef(null);
  const INITIAL_FOOTER_HEIGHT = 103;
  const [footerHeight, setFooterHeight] = useState(INITIAL_FOOTER_HEIGHT);
  const [maxFooterHeight, setMaxFooterHeight] = useState(240);
  const [previewData, setPreviewData] = useState(null);
  const [, setIsDownloadingPDF] = useState(false);
  const [showMobilePreview, setShowMobilePreview] = useState(false);
  const [resumeScale, setResumeScale] = useState(0.5);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const previewUrlsRef = useRef(new Map()); // Track blob URLs for cleanup
  const userMessageCount = messages.filter((msg) => msg.sender === 'user').length;
  const loadingMessage = getLoadingMessage(userMessageCount);

  // Get left sidebar controls from context
  const { leftSidebarOpen, setLeftSidebarOpen } = useAgentSidebar();

  // Create document action registry with callbacks
  const documentRegistry = useMemo(
    () =>
      createDocumentRegistry({
        onPreview: (actionData) => {
          // Open preview in the sidebar panel
          setPreviewData(actionData.data);
          // On mobile, show overlay instead of expanding
          const isMobile = window.innerWidth < 1024; // lg breakpoint
          if (isMobile) {
            setShowMobilePreview(true);
          } else if (!isExpanded) {
            onToggleExpand?.();
          }
        },
        setIsDownloading: setIsDownloadingPDF,
        dispatch,
      }),
    [isExpanded, onToggleExpand, dispatch]
  );

  // Automatically collapse/expand left sidebar based on preview state
  useEffect(() => {
    if (previewData && isExpanded) {
      // Collapse the left sidebar when document preview is shown
      setLeftSidebarOpen(false);
    } else if (!previewData || !isExpanded) {
      // Expand the left sidebar when preview is closed
      setLeftSidebarOpen(true);
    }
  }, [previewData, isExpanded, setLeftSidebarOpen]);

  const handleAdaptiveCardAction = useCallback(
    async (actionData) => {
      if (!actionData || !actionData.action) return;

      try {
        // Log the incoming action data for debugging (development only)
        if (import.meta.env.DEV) {
          console.log('Incoming action data:', actionData);
        }
        // Extract and normalize action metadata
        const normalized = extractActionMetadata(actionData);
        if (import.meta.env.DEV) {
          console.log('Normalized action data:', normalized);
        }

        // Handle the action using the generic registry
        await executeDocumentAction(normalized, documentRegistry);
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

  const handleFileUpload = useCallback(
    async (files) => {
      try {
        // Create FormData with all files
        const formData = new FormData();

        // Append each file to FormData
        if (Array.isArray(files)) {
          files.forEach((file) => {
            formData.append('files', file);
          });
        } else {
          // Backward compatibility: single file
          formData.append('file', files);
        }

        formData.append('agentId', agent.id);

        // Provide an onProgress callback so we can stream progress messages
        const onProgress = (progress) => {
          if (!progress) return;
          const msg = typeof progress.message === 'string' ? progress.message : '';
          if (msg) {
            // Dispatch each progress paragraph as an agent message so it appears in chat
            dispatch(
              addAgentMessage({
                agentId: agent.id,
                response: {
                  content: msg,
                  model: 'document-processor-progress',
                },
              })
            );
          }
        };

        // Process the document using the mock service with progress streaming
        const result = await mockDocumentService.processResume(formData, onProgress);

        if (result.success && result.adaptiveCard) {
          // Send the adaptive card directly wrapped in the payload format
          const adaptiveCardMessage = JSON.stringify({
            payload: result.adaptiveCard,
          });

          dispatch(
            addAgentMessage({
              agentId: agent.id,
              response: {
                content: adaptiveCardMessage,
                model: 'document-processor',
              },
            })
          );
        }
      } catch (error) {
        console.error('Failed to process document:', error);
        dispatch(
          addAgentMessage({
            agentId: agent.id,
            response: {
              content: 'Failed to process document. Please try again.',
              model: 'error',
            },
          })
        );
      }
    },
    [agent, dispatch]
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

      // Revoke blob URLs from selectedFiles preview (in case user navigates away before sending)

      previewUrlsRef.current.forEach((url) => {
        URL.revokeObjectURL(url);
      });
      previewUrlsRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Empty dependency array - only run on unmount

  useEffect(() => {
    const calculateScale = () => {
      const screenWidth = window.innerWidth;
      const documentWidth = 768; // 3xl width in pixels (approximate)
      const minWidth = 400;

      // Calculate scale to fit document width in screen width
      const scale = Math.min(1, (screenWidth - 32) / documentWidth); // 32px for padding
      setResumeScale(Math.max(scale, minWidth / documentWidth));
    };

    calculateScale();
    window.addEventListener('resize', calculateScale);
    return () => window.removeEventListener('resize', calculateScale);
  }, [showMobilePreview]);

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

    if (!trimmed && selectedFiles.length === 0) return;

    if (selectedFiles.length > 0) {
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
    // Create blob URL for image preview and store it for cleanup
    if (file.type?.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      previewUrlsRef.current.set(file, url);
    }
    setSelectedFiles((prev) => [...prev, file]);
  };

  const handleFileRemove = (index) => {
    setSelectedFiles((prev) => {
      const fileToRemove = prev[index];
      // Revoke blob URL if it exists
      const url = previewUrlsRef.current.get(fileToRemove);
      if (url) {
        URL.revokeObjectURL(url);
        previewUrlsRef.current.delete(fileToRemove);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleSendWithFile = async () => {
    if (selectedFiles.length > 0) {
      const fileAttachments = selectedFiles.map((file) => ({
        name: file.name,
        size: file.size,
        type: file.type,
        // Use the stored preview URL instead of creating a new one
        preview: previewUrlsRef.current.get(file) || null,
      }));

      const userMessage = message.trim();

      // Add user message with file attachments
      dispatch(
        addUserMessage({
          agentId: agent.id,
          message: userMessage,
          fileAttachments,
        })
      );

      // Clear the input and selected files
      dispatch(setCurrentQuery({ agentId: agent.id, query: '' }));
      const filesToSend = [...selectedFiles]; // Copy before clearing

      // Clear preview URLs from ref since files are now sent
      selectedFiles.forEach((file) => {
        previewUrlsRef.current.delete(file);
      });

      setSelectedFiles([]);

      // Send all files together to the backend in a single request
      // For now, also process with mock service (will be removed later)
      await handleFileUpload(filesToSend);

      // TODO: When backend is ready, send files + message together to sendAgentMessage
      // This will replace the handleFileUpload call above
      // dispatch(
      //   sendAgentMessage({ agentId: agent.id, message: userMessage, agent, files: filesToSend })
      // );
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
                  const wrapperClass = cn(
                    'max-w-[85%] text-sm',
                    isAgentMessage
                      ? isError
                        ? 'rounded-lg bg-destructive/10 px-4 py-2 text-destructive'
                        : 'text-foreground'
                      : 'rounded-lg bg-primary px-4 py-2 text-primary-foreground'
                  );

                  return (
                    <div key={msg.id} className={cn('flex w-full', messageAlignment)}>
                      <div className={wrapperClass}>
                        {isAgentMessage ? (
                          hasAdaptiveCard ? (
                            <AdaptiveCardHost
                              payload={adaptiveCardPayload}
                              onAction={handleAdaptiveCardAction}
                            />
                          ) : isError ? (
                            <span>{msg.data}</span>
                          ) : (
                            <div className="rounded-2xl border border-border/60 bg-card p-4 dark:border-zinc-800">
                              <ReactMarkdown
                                className="prose max-w-none text-sm dark:prose-invert"
                                remarkPlugins={[remarkGfm]}
                                rehypePlugins={[rehypeHighlight]}
                              >
                                {msg.data}
                              </ReactMarkdown>
                            </div>
                          )
                        ) : msg.fileAttachments && msg.fileAttachments.length > 0 ? (
                          <div className="flex flex-col gap-2">
                            {msg.fileAttachments.map((fileAttachment, index) => (
                              <FileMessageBubble
                                key={`${msg.id}-file-${index}`}
                                fileAttachment={fileAttachment}
                              />
                            ))}
                            {msg.data && (
                              <div className="break-anywhere whitespace-pre-line">{msg.data}</div>
                            )}
                          </div>
                        ) : (
                          <div className="break-anywhere whitespace-pre-line">{msg.data}</div>
                        )}
                      </div>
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
          {/* File previews - positioned above footer */}
          {selectedFiles.length > 0 && (
            <div className={cn('px-4 pb-2', isExpanded ? 'lg:px-8' : undefined)}>
              <div
                className={cn(
                  'mx-auto w-full max-w-5xl',
                  shouldShowPreviewPanel ? 'lg:mx-0' : undefined
                )}
              >
                <div className="flex flex-col gap-2 max-h-40 overflow-y-auto">
                  {selectedFiles.map((file, index) => {
                    const previewUrl = previewUrlsRef.current.get(file);
                    return (
                      <div
                        key={`${file.name}-${index}`}
                        className="flex items-center gap-2 rounded-lg border border-border bg-card p-2"
                      >
                        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded bg-muted">
                          {file.type?.startsWith('image/') && previewUrl ? (
                            <img
                              src={previewUrl}
                              alt={file.name}
                              className="h-full w-full rounded object-cover"
                            />
                          ) : (
                            <FileText className="h-5 w-5 text-muted-foreground" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{file.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {(file.size / 1024).toFixed(1)} KB
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 flex-shrink-0"
                          onClick={() => handleFileRemove(index)}
                          aria-label="Remove file"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
          <SidebarFooter ref={footerRef} className={footerClasses} style={{ height: footerHeight }}>
            <div className={footerInnerClasses}>
              <FileUploadPreview
                onFileSelect={handleFileSelect}
                onFileRemove={handleFileRemove}
                acceptedFileTypes=".pdf,.docx"
                disabled={isSending}
                hidePreview={true}
              >
                {({ onClick, disabled }) => (
                  <Button
                    onClick={onClick}
                    disabled={disabled}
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
                disabled={(!message.trim() && selectedFiles.length === 0) || isSending}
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
          </SidebarFooter>
        </div>

        {shouldShowPreviewPanel ? (
          <div className={previewSectionClasses}>
            <div className={previewPanelClasses}>
              {/* Header with close button */}
              <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
                <h2 className="text-lg font-semibold">Document Preview</h2>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setPreviewData(null)}
                  aria-label="Close preview"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>
              {/* Preview content */}
              <div className="flex-1 overflow-auto">
                {previewData && (
                  <PaginatedDocument
                    Template={GenericDocumentTemplate}
                    documentData={previewData}
                    styleConfig={{
                      documentWrapper: 'bg-gray-100 flex flex-col items-center py-5',
                      page: 'w-[794px] bg-white shadow-lg p-[40px] relative flex flex-col font-sans text-[12pt] leading-relaxed text-gray-700 mb-5 min-h-[1122px]',
                      logoContainer: 'mb-4',
                      logo: 'h-24 w-24',
                      header: 'mb-1 pb-4 border-b border-gray-300',
                      nameSection: 'mb-5',
                      name: 'text-[32pt] font-bold text-[#05339C] mb-2 tracking-wide',
                      contactInfo: 'mt-1',
                      contactItem: 'text-[11pt] text-gray-700 mb-0.5 leading-snug',
                      content: 'py-2',
                      section: 'mb-6',
                      sectionTitle:
                        'text-xl font-semibold text-[#05339C] mt-4 mb-2 leading-relaxed font-sans',
                      text: 'text-gray-700 mb-1 leading-relaxed font-sans',
                      paragraph: 'text-gray-700 mb-2 leading-relaxed font-sans text-justify',
                      keyValueContainer: 'mb-2',
                      timelineContainer: 'space-y-4',
                      timelineItem: 'mb-4',
                      timelineTitle: 'font-semibold text-gray-900 mb-1 text-[12pt] leading-snug',
                      timelineOrganization: 'font-normal text-gray-900',
                      timelineDate: 'font-normal text-gray-900',
                      timelineDescription: 'text-gray-700 mb-1 leading-snug',
                      list: 'space-y-1 mt-1',
                      listItem: 'ps-4 ml-4 list-disc text-gray-700 leading-relaxed font-sans',
                      tagsContainer: 'flex flex-wrap gap-2 mt-2',
                      tag: 'px-3 py-1 bg-gray-100 text-gray-700 rounded text-sm',
                      cardsContainer: 'space-y-3',
                      card: 'p-4 bg-gray-50 rounded',
                      cardTitle: 'font-semibold text-gray-900 mb-1',
                      cardMetadata: 'flex gap-3 mt-2 text-sm text-gray-600',
                      cardMetadataItem: '',
                      footer:
                        'absolute bottom-[40px] left-[40px] right-[40px] text-right text-[10pt] text-gray-500',
                    }}
                  />
                )}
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
              <h2 className="text-lg font-semibold">Document Preview</h2>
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
            <div className="flex-1 overflow-auto bg-gray-100">
              <div
                style={{
                  transform: `scale(${resumeScale})`,
                  transformOrigin: 'top left',
                  width: '768px',
                  height: `${100 / resumeScale}%`,
                }}
              >
                <PaginatedDocument
                  Template={GenericDocumentTemplate}
                  documentData={previewData}
                  styleConfig={{
                    documentWrapper: 'flex flex-col',
                    page: 'w-[794px] bg-white shadow-lg p-[40px] relative flex flex-col font-sans text-[12pt] leading-relaxed text-gray-700 mb-5 min-h-[1122px]',
                    logoContainer: 'mb-4',
                    logo: 'h-24 w-24',
                    header: 'mb-1 pb-4 border-b border-gray-300',
                    nameSection: 'mb-5',
                    name: 'text-[32pt] font-bold text-[#05339C] mb-2 tracking-wide',
                    contactInfo: 'mt-1',
                    contactItem: 'text-[11pt] text-gray-700 mb-0.5 leading-snug',
                    content: 'py-2',
                    section: 'mb-6',
                    sectionTitle:
                      'text-xl font-semibold text-[#05339C] mt-4 mb-2 leading-relaxed font-sans',
                    text: 'text-gray-700 mb-1 leading-relaxed font-sans',
                    paragraph: 'text-gray-700 mb-2 leading-relaxed font-sans text-justify',
                    keyValueContainer: 'mb-2',
                    timelineContainer: 'space-y-4',
                    timelineItem: 'mb-4',
                    timelineTitle: 'font-semibold text-gray-900 mb-1 text-[12pt] leading-snug',
                    timelineOrganization: 'font-normal text-gray-900',
                    timelineDate: 'font-normal text-gray-900',
                    timelineDescription: 'text-gray-700 mb-1 leading-snug',
                    list: 'space-y-1 mt-1',
                    listItem: 'ps-4 ml-4 list-disc text-gray-700 leading-relaxed font-sans',
                    tagsContainer: 'flex flex-wrap gap-2 mt-2',
                    tag: 'px-3 py-1 bg-gray-100 text-gray-700 rounded text-sm',
                    cardsContainer: 'space-y-3',
                    card: 'p-4 bg-gray-50 rounded',
                    cardTitle: 'font-semibold text-gray-900 mb-1',
                    cardMetadata: 'flex gap-3 mt-2 text-sm text-gray-600',
                    cardMetadataItem: '',
                    footer:
                      'absolute bottom-[40px] left-[40px] right-[40px] text-right text-[10pt] text-gray-500',
                  }}
                />
              </div>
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
