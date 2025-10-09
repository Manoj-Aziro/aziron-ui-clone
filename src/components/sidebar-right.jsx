import { useEffect, useRef, useState, useLayoutEffect } from 'react';
import { X, Send, Loader2, Maximize2, Minimize2, Eye } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Sidebar, SidebarContent, SidebarHeader, SidebarFooter } from '@/components/ui/sidebar';
import { getAgentAvatar } from '@/utils/agent-assets';
import { cn } from '@/lib/utils';
import { setCurrentQuery, sendAgentMessage } from '@/redux/slices/chatSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import AdaptiveCardHost from '@/components/chat/adaptive-card-host';
import { parseAdaptiveCardPayload } from '@/utils/adaptive-cards';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/github-dark.css';

const LOADING_MESSAGES = [
  'Thinking...',
  'Generating response...',
  'Synthesizing ideas...',
  'Working on it...',
];

export function SidebarRight({
  agent,
  onClose,
  style,
  isExpanded = false,
  onToggleExpand = () => { },
  ...props
}) {
  const dispatch = useAppDispatch();
  const chatState = useAppSelector((state) =>
    agent ? state.chat.agentChats[agent.id] : undefined
  );
  const messages = chatState?.messages ?? [];
  const message = chatState?.currentQuery ?? '';
  const status = chatState?.status ?? 'idle';
  const endRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const sidebarRef = useRef(null);
  const footerRef = useRef(null);
  const INITIAL_SIDEBAR_WIDTH = 416; // px, default 26rem
  const [sidebarWidth, setSidebarWidth] = useState(INITIAL_SIDEBAR_WIDTH);
  const [maxSidebarWidth, setMaxSidebarWidth] = useState(800);
  const INITIAL_FOOTER_HEIGHT = 103; // initial footer set to show ~3 rows
  const [footerHeight, setFooterHeight] = useState(INITIAL_FOOTER_HEIGHT);
  const [maxFooterHeight, setMaxFooterHeight] = useState(240);
  const userMessageCount = messages.filter((msg) => msg.sender === 'user').length;
  const loadingMessage = LOADING_MESSAGES[userMessageCount % LOADING_MESSAGES.length];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  useLayoutEffect(() => {
    // calculate max textarea/footer height as 50% of the parent Sidebar height (fallback to messages container)
    function updateHeights() {
      const sidebarEl = sidebarRef.current;
      const fallbackEl = messagesContainerRef.current;
      const sourceEl = sidebarEl ?? fallbackEl;
      if (!sourceEl) return;
      const h = sourceEl.clientHeight || 0;
      // ensure a sensible minimum (don't go below the initial footer height)
      const max = Math.max(INITIAL_FOOTER_HEIGHT, Math.floor(h * 0.5));
      setMaxFooterHeight(max);
      // ensure current footer height does not exceed max
      setFooterHeight((prev) => Math.min(prev, max));
    }

    updateHeights();
    window.addEventListener('resize', updateHeights);
    return () => window.removeEventListener('resize', updateHeights);
  }, [messages.length, isExpanded]);

  // compute max sidebar width as 50% of container width
  useLayoutEffect(() => {
    function updateSidebarMaxWidth() {
      const sidebarEl = sidebarRef.current;
      const containerWidth = sidebarEl?.parentElement?.clientWidth ?? document.documentElement.clientWidth;
      const max = Math.max(INITIAL_SIDEBAR_WIDTH, Math.floor(containerWidth * 0.5));
      setMaxSidebarWidth(max);
      setSidebarWidth((prev) => Math.max(INITIAL_SIDEBAR_WIDTH, Math.min(prev, max)));
    }

    updateSidebarMaxWidth();
    window.addEventListener('resize', updateSidebarMaxWidth);
    return () => window.removeEventListener('resize', updateSidebarMaxWidth);
  }, [isExpanded]);

  // Drag handlers for resizing footer
  const startResize = (clientY) => {
    const sidebarEl = sidebarRef.current;
    if (!sidebarEl) return;

    const onMove = (e) => {
      const y = e.clientY ?? (e.touches && e.touches[0]?.clientY);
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

  const handleMouseDown = (e) => {
    e.preventDefault();
    startResize(e.clientY);
  };

  const handleTouchStart = (e) => {
    startResize(e.touches?.[0]?.clientY);
  };

  // Horizontal width resize handlers
  const startWidthResize = (clientX) => {
    const sidebarEl = sidebarRef.current;
    if (!sidebarEl) return;

    const onMove = (e) => {
      const x = e.clientX ?? (e.touches && e.touches[0]?.clientX);
      if (typeof x !== 'number') return;
      const rect = sidebarEl.getBoundingClientRect();
      // compute width from the left edge (user drags the left border)
      const newWidth = Math.round(rect.right - x);
      const clamped = Math.max(INITIAL_SIDEBAR_WIDTH, Math.min(newWidth, maxSidebarWidth));
      setSidebarWidth(clamped);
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

  const handleWidthMouseDown = (e) => {
    e.preventDefault();
    startWidthResize(e.clientX);
  };

  const handleWidthTouchStart = (e) => {
    startWidthResize(e.touches?.[0]?.clientX);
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

    if (!trimmed) return;

    dispatch(setCurrentQuery({ agentId: agent.id, query: '' }));
    dispatch(sendAgentMessage({ agentId: agent.id, message: trimmed }));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleQuickPromptClick = (promptText) => {
    dispatch(setCurrentQuery({ agentId: agent.id, query: promptText }));
  };

  const isPreviewEnabled = Boolean(agent?.isPreview ?? agent?.is_preview);
  const shouldShowPreviewPanel = isPreviewEnabled && isExpanded;
  const toggleLabel = isExpanded ? 'Collapse agent panel' : 'Expand agent panel';
  const ToggleIcon = isExpanded ? Minimize2 : Maximize2;
  const handlePreviewClick = () => {
    if (!isExpanded) {
      onToggleExpand();
    }
  };
  const contentContainerClasses = cn(
    'flex flex-col gap-4 mx-auto w-full max-w-5xl',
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
    <Sidebar
      ref={sidebarRef}
      collapsible="none"
      className={cn(
        'fixed inset-0 z-40 flex h-svh w-full flex-col overflow-hidden bg-background text-sidebar-foreground shadow-lg lg:relative lg:top-0 lg:z-auto lg:border-l lg:bg-sidebar lg:shadow-none',
        isExpanded ? 'lg:w-full' : 'lg:w-[--sidebar-width]'
      )}
      style={{ '--sidebar-width': `${sidebarWidth}px`, ...style }}
      {...props}
    >
      {/* left-edge resizer for width (visible on large screens) */}
      <div
        role="separator"
        aria-orientation="vertical"
        className="hidden lg:block absolute left-0 top-0 h-full w-2 -ml-1 cursor-col-resize touch-none"
        onMouseDown={handleWidthMouseDown}
        onTouchStart={handleWidthTouchStart}
      />
      <SidebarHeader className="h-16 border-b border-border/60 px-4 lg:border-sidebar-border">
        <div className="flex h-full items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg bg-muted">
              {avatar.type === 'icon' && avatar.Component ? (
                <avatar.Component
                  role="img"
                  aria-label={avatar.ariaLabel}
                  className={cn('h-8 w-8 text-emerald-500', avatar.className)}
                />
              ) : (
                <img src={avatar.src} alt={avatar.alt} className="h-8 w-8 object-contain" />
              )}
            </div>
            <div className="flex flex-col">
              <span className="text-xs font-medium uppercase text-muted-foreground">
                Selected Agent
              </span>
              <span className="text-sm font-semibold text-foreground">{agentName}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isExpanded && isPreviewEnabled ? (
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={handlePreviewClick}
                aria-label="Show preview"
                className="gap-2"
              >
                <Eye className="h-4 w-4" />
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="icon"
              type="button"
              onClick={onToggleExpand}
              aria-label={toggleLabel}
              className="h-8 w-8"
            >
              <ToggleIcon className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={onClose}
              aria-label="Close agent panel"
              className="gap-2"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </SidebarHeader>

      <div className={contentWrapperClasses}>
        <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
          {/* Chat Messages Area - Scrollable */}
          <SidebarContent className={sidebarContentClasses}>
            <div ref={messagesContainerRef} className={contentContainerClasses}>
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
                  <p className="text-sm">Start a conversation with {agentName}</p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isAgentMessage = msg.sender === 'agent';
                  const adaptiveCardPayload = isAgentMessage
                    ? parseAdaptiveCardPayload(msg.data)
                    : null;
                  const hasAdaptiveCard = isAgentMessage && !msg.error && adaptiveCardPayload;
                  const showStyledMarkdown = isAgentMessage && !msg.error && !adaptiveCardPayload;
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
                          <span>{msg.data}</span>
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

          {/* Quick Prompts Section */}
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

          {/* Footer with Textarea and Send Button */}
          {/* resizer divider */}
          <div
            role="separator"
            aria-orientation="vertical"
            className="-mb-1 cursor-row-resize h-2 w-full bg-transparent"
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
          />
          <SidebarFooter ref={footerRef} className={footerClasses} style={{ height: footerHeight }}>
            <div className={footerInnerClasses}>
              <Textarea
                value={message}
                onChange={(e) =>
                  dispatch(setCurrentQuery({ agentId: agent.id, query: e.target.value }))
                }
                onKeyDown={handleKeyDown}
                placeholder={`Message ${agentName}...`}
                className={cn('min-h-0 pr-12 border border-gray-500 overflow-auto resize-none', footerHeight > INITIAL_FOOTER_HEIGHT ? 'h-full flex-1' : 'h-auto')}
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
                {agent?.previewContent ? (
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
    </Sidebar>
  );
}
