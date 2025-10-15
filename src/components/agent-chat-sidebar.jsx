import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Send, Loader2, Eye, MessageSquare } from 'lucide-react';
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
import { parseAdaptiveCardPayload, parseResumeToolPayload } from '@/utils/adaptive-cards';
import { getLoadingMessage } from '@/utils/chat-loading';
import {
  setCurrentQuery,
  sendAgentMessage,
  addUserMessage,
  addAgentMessage,
} from '@/redux/slices/chatSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import ResumeUploadCard from '@/components/resume/resume-upload-card';
import ResumeActionCard from '@/components/resume/resume-action-card';
import ResumePreviewModal from '@/components/resume/resume-preview-modal';
import resumeService from '@/services/resumeService';
import { downloadResumePDF } from '@/components/resume/resume-download-handler';

export function AgentChatSidebar({
  agent,
  onClose,
  isExpanded = false,
  onToggleExpand = () => { },
  style,
  ...props
}) {
  const dispatch = useAppDispatch();
  const sidebarRef = useRef(null);
  const chatState = useAppSelector((state) =>
    agent ? state.chat.agentChats[agent.id] : undefined
  );
  const messages = chatState?.messages ?? [];
  const message = chatState?.currentQuery ?? '';
  const status = chatState?.status ?? 'idle';
  const endRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const footerRef = useRef(null);
  const INITIAL_FOOTER_HEIGHT = 103;
  const [footerHeight, setFooterHeight] = useState(INITIAL_FOOTER_HEIGHT);
  const [maxFooterHeight, setMaxFooterHeight] = useState(240);
  const [previewModalData, setPreviewModalData] = useState(null);
  const [isDownloadingPDF, setIsDownloadingPDF] = useState(false);
  const [previewPanelData, setPreviewPanelData] = useState(null);
  const userMessageCount = messages.filter((msg) => msg.sender === 'user').length;
  const loadingMessage = getLoadingMessage(userMessageCount);

  const handleResumeUpload = useCallback(
    async (file) => {
      try {
        // Add user message showing file upload
        dispatch(
          addUserMessage({
            agentId: agent.id,
            message: `📄 Uploaded resume: ${file.name}`,
          })
        );

        // Create FormData with the file
        const formData = new FormData();
        formData.append('file', file);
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
                  model: 'resume-formatter-progress',
                },
              })
            );
          }
        };

        // Process the resume using the mock service with progress streaming
        const result = await resumeService.processResume(formData, onProgress);

        if (result.success && result.data) {
          // If the service provides an adaptiveCard payload, dispatch it so AdaptiveCardHost can render it
          if (result.adaptiveCard) {
            // Send as a resume tool payload so the resume-tool rendering branch
            // can pick up the adaptiveCard and render our React ResumeActionCard
            const resumeToolMessage = JSON.stringify({
              type: 'resume',
              tool: 'resume_formatter',
              stage: 'display',
              data: {
                ...result.data,
                adaptiveCard: result.adaptiveCard,
                fileName: result.fileName,
                fileSize: result.fileSize,
              },
            });

            dispatch(
              addAgentMessage({
                agentId: agent.id,
                response: {
                  content: resumeToolMessage,
                  model: 'resume-formatter',
                },
              })
            );
          } else {
            // Fallback: send resume data as a tool payload (existing behavior)
            const resumeMessage = JSON.stringify({
              type: 'resume',
              tool: 'resume_formatter',
              stage: 'display',
              data: result.data,
            });

            dispatch(
              addAgentMessage({
                agentId: agent.id,
                response: {
                  content: resumeMessage,
                  model: 'resume-formatter',
                },
              })
            );
          }
        }
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error('Failed to process resume:', error);
        dispatch(
          addAgentMessage({
            agentId: agent.id,
            response: {
              content: 'Failed to process resume. Please try again.',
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

  const startResize = (clientY) => {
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

  // Check if this is the Resume Formatter agent
  const RESUME_FORMATTER_ID = 'f8a9c2d1-4e6b-4a8c-9f3d-7e2b8c5d6a9f';
  const isResumeFormatter = agent.id === RESUME_FORMATTER_ID;
  const hasMessages = messages.length > 0;

  const handleSend = () => {
    const trimmed = message.replace(/[\r\n\t]+/g, ' ').trim();

    if (!trimmed) return;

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

  const isPreviewEnabled = Boolean(agent?.isPreview ?? agent?.is_preview);
  const shouldShowPreviewPanel = isPreviewEnabled && isExpanded;

  const headerContent = (
    <>
      <AgentIcon avatar={avatar} />
      <div className="flex min-w-0 flex-col">
        <span className="text-xs font-medium uppercase text-muted-foreground">
          Selected Agent
        </span>
        <span className="text-sm font-semibold text-foreground max-w-[180px] truncate">
          {agentName}
        </span>
      </div>
    </>
  );

  const headerActions = !isExpanded && isPreviewEnabled ? (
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
    shouldShowPreviewPanel ? 'lg:mx-0 lg:flex-none' : undefined
  );
  const contentWrapperClasses = cn(
    'flex flex-1 min-h-0 flex-col overflow-hidden',
    shouldShowPreviewPanel ? 'lg:flex-row lg:items-stretch lg:gap-8' : undefined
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
    'flex min-h-0 flex-col overflow-hidden px-4 py-4',
    isExpanded ? 'lg:pr-8' : undefined,
    'lg:h-full lg:flex-1 lg:items-stretch'
  );
  const previewPanelClasses = cn(
    'flex flex-1 min-h-0 flex-col gap-4 rounded-2xl border border-border/60 bg-card/60 p-6',
    shouldShowPreviewPanel ? 'lg:h-full' : undefined
  );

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
        <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
          <SidebarContent className={sidebarContentClasses}>
            <div ref={messagesContainerRef} className={contentContainerClasses}>
              {messages.length === 0 ? (
                isResumeFormatter ? (
                  <div className="flex flex-1 items-center justify-center">
                    <ResumeUploadCard onUpload={handleResumeUpload} isProcessing={isSending} />
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                    <MessageSquare
                      className="h-10 w-10 text-muted-foreground/60"
                      aria-hidden="true"
                    />
                    <p className="text-sm font-medium">Start a conversation with {agentName}</p>
                  </div>
                )
              ) : (
                messages.map((msg) => {
                  const isAgentMessage = msg.sender === 'agent';
                  const adaptiveCardPayload = isAgentMessage
                    ? parseAdaptiveCardPayload(msg.data)
                    : null;
                  const resumeToolPayload = isAgentMessage ? parseResumeToolPayload(msg.data) : null;
                  const hasAdaptiveCard = isAgentMessage && !msg.error && adaptiveCardPayload;
                  const hasResumeTool = isAgentMessage && !msg.error && resumeToolPayload;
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
                            <AdaptiveCardHost payload={adaptiveCardPayload} />
                          ) : isError ? (
                            <span>{msg.data}</span>
                          ) : hasResumeTool ? (
                            // Render a Resume Action Card for resume tool responses
                            <div className="p-2">
                              {resumeToolPayload.data?.adaptiveCard && resumeToolPayload.data.adaptiveCard.resumeActionCard ? (
                                <ResumeActionCard
                                  fileName={resumeToolPayload.data.adaptiveCard.metadata?.fileName || resumeToolPayload.data?.fileName || 'Resume'}
                                  fileSize={resumeToolPayload.data.adaptiveCard.metadata?.fileSize || resumeToolPayload.data?.fileSize || 0}
                                  isProcessing={false}
                                  loadingMessage={''}
                                  onDownload={async (data) => {
                                    setIsDownloadingPDF(true);
                                    try {
                                      await downloadResumePDF(data || resumeToolPayload.data);
                                    } finally {
                                      setIsDownloadingPDF(false);
                                    }
                                  }}
                                  onPreview={(data) => {
                                    setPreviewPanelData(data || resumeToolPayload.data);
                                    if (!isExpanded) onToggleExpand?.();
                                  }}
                                  resumeData={resumeToolPayload.data}
                                />
                              ) : (
                                <ResumeActionCard
                                  fileName={resumeToolPayload.data?.fileName || 'Resume'}
                                  fileSize={resumeToolPayload.data?.fileSize || 0}
                                  isProcessing={false}
                                  loadingMessage={''}
                                  onDownload={async (data) => {
                                    setIsDownloadingPDF(true);
                                    try {
                                      await downloadResumePDF(data);
                                    } finally {
                                      setIsDownloadingPDF(false);
                                    }
                                  }}
                                  onPreview={(data) => {
                                    setPreviewPanelData(data);
                                    if (!isExpanded) onToggleExpand?.();
                                  }}
                                  resumeData={resumeToolPayload.data}
                                />
                              )}
                            </div>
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

          {!(isResumeFormatter && hasMessages === false) && (
            <>
              <div
                role="separator"
                aria-orientation="vertical"
                className="-mb-1 cursor-row-resize h-2 w-full bg-transparent"
                onMouseDown={handleMouseDown}
                onTouchStart={handleTouchStart}
              />
              <SidebarFooter
                ref={footerRef}
                className={footerClasses}
                style={{ height: footerHeight }}
              >
                <div className={footerInnerClasses}>
                  <Textarea
                    value={message}
                    onChange={(event) =>
                      dispatch(setCurrentQuery({ agentId: agent.id, query: event.target.value }))
                    }
                    onKeyDown={handleKeyDown}
                    placeholder={`Message ${agentName}...`}
                    className={cn(
                      'min-h-0 pr-12 border border-gray-500 overflow-auto resize-none',
                      footerHeight > INITIAL_FOOTER_HEIGHT ? 'h-full flex-1' : 'h-auto'
                    )}
                    rows={3}
                  />
                  <Button
                    onClick={handleSend}
                    disabled={!message.trim() || isSending}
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
            </>
          )}
        </div>

        {shouldShowPreviewPanel ? (
          <div className={previewSectionClasses}>
            <div className={previewPanelClasses}>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  Preview
                </h2>
                <span className="text-xs text-muted-foreground/80">Live</span>
              </div>
              <div className="flex-1 overflow-y-auto rounded-xl border border-dashed border-border/60 bg-background/60 p-4 text-sm text-muted-foreground">
                {previewPanelData ? (
                  // Render ResumePage when preview data is set
                  <div className="w-full">
                    {/* styleConfig matches ResumePreviewModal */}
                    <ResumePreviewModal
                      resumeData={previewPanelData}
                      onClose={() => setPreviewPanelData(null)}
                      onDownload={async () => {
                        setIsDownloadingPDF(true);
                        try {
                          await downloadResumePDF(previewPanelData);
                        } finally {
                          setIsDownloadingPDF(false);
                        }
                      }}
                      isDownloading={isDownloadingPDF}
                    />
                  </div>
                ) : agent?.previewContent ? (
                  <div>{agent.previewContent}</div>
                ) : agent?.previewDescription ? (
                  <p>{agent.previewDescription}</p>
                ) : agent?.description ? (
                  <p>{agent.description}</p>
                ) : (
                  <p>No preview content available yet for this agent.</p>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </SidebarRight>
  );
}

export default AgentChatSidebar;
