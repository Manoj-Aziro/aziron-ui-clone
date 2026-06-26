import PropTypes from 'prop-types';
import { memo, useMemo } from 'react';

import { SidebarContent } from '@/components/ui/sidebar';
import StickToBottom from '@/components/stick-to-bottom';
import { cn } from '@/lib/utils';
import { groupImportantEvents } from '@/components/agent/utils-sec';
import { ChatStatusAccordion } from '@/components/agent/ChatStatusAccordion';
import ChatMessageItem from './ChatMessageItem';
import { defaultChatEventRenderers } from './chatEventRenderers';

/**
 * Self-contained message list container.
 *
 * Rendering is fully driven by the `renderers` prop so callers can override
 * how each event type / model is displayed without passing callbacks down.
 * Message nodes expose data-* attributes for a future IndexedDB persistence
 * helper to read conversation state without coupling to React props.
 */
export const ChatContainer = memo(function ChatContainer({
  messages = [],
  status = 'idle',
  agentName = '',
  emptyState = null,
  loadingIndicator = null,
  renderers = defaultChatEventRenderers,
  className,
  contentClassName,
  messageWrapperClassName,
  groupWrapperClassName,
  followKey = '',
  onEdit,
  onRetry,
  onShare,
  showActions = true,
  onImagePreview,
  onGeneratedImagePreview,
  'data-testid': dataTestId = 'chat-container-messages',
}) {
  const groupedMessages = useMemo(() => groupImportantEvents(messages), [messages]);
  const isStreaming = status === 'loading' || status === 'streaming';
  const hasActiveEventGroup = useMemo(
    () =>
      groupedMessages.length > 0 &&
      groupedMessages.some(
        (item, index) =>
          item.type?.endsWith('-group') && isStreaming && index >= groupedMessages.length - 2
      ),
    [groupedMessages, isStreaming]
  );

  const resolvedEmptyState = emptyState || (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
      <p className="text-sm font-medium">Start a conversation with {agentName || 'the agent'}.</p>
    </div>
  );

  return (
    <SidebarContent
      className={cn('w-full transition-all duration-200 h-full py-4', className)}
      data-testid={dataTestId}
    >
      <StickToBottom.Content
        className={cn(
          contentClassName,
          'w-full',
          messages.length === 0 && 'justify-center h-full items-center'
        )}
        status={status}
        messages={messages}
        followKey={followKey}
      >
        {messages.length === 0
          ? resolvedEmptyState
          : groupedMessages.map((item, index) => {
              const isLast = index === groupedMessages.length - 1;
              const itemIsStreaming = isStreaming && isLast;

              if (item.type?.endsWith('-group')) {
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex w-full justify-start animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out',
                      groupWrapperClassName
                    )}
                    data-event-group-type={item.eventType}
                  >
                    <div className="w-full max-w-full">
                      <ChatStatusAccordion
                        steps={item.eventGroupSteps}
                        eventType={item.eventType}
                        isStreaming={isStreaming && index >= groupedMessages.length - 2}
                      />
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={item.id || `msg-${index}`}
                  className={cn('w-full', messageWrapperClassName)}
                  data-message-id={item.id}
                  data-message-sender={item.sender}
                  data-message-model={item.model}
                  data-message-event-type={item.metadata?.eventType}
                >
                  <ChatMessageItem
                    message={item}
                    isStreaming={itemIsStreaming}
                    renderers={renderers}
                    onEdit={onEdit}
                    onRetry={onRetry}
                    onShare={onShare}
                    allMessages={messages}
                    agentName={agentName}
                    showActions={showActions}
                    onImagePreview={onImagePreview}
                    onGeneratedImagePreview={onGeneratedImagePreview}
                  />
                </div>
              );
            })}

        {isStreaming && !hasActiveEventGroup && loadingIndicator}
      </StickToBottom.Content>
    </SidebarContent>
  );
});

ChatContainer.propTypes = {
  messages: PropTypes.arrayOf(PropTypes.object),
  status: PropTypes.oneOf(['idle', 'loading', 'streaming', 'succeeded', 'failed']),
  agentName: PropTypes.string,
  emptyState: PropTypes.node,
  loadingIndicator: PropTypes.node,
  renderers: PropTypes.object,
  className: PropTypes.string,
  contentClassName: PropTypes.string,
  messageWrapperClassName: PropTypes.string,
  groupWrapperClassName: PropTypes.string,
  followKey: PropTypes.string,
  onEdit: PropTypes.func,
  onRetry: PropTypes.func,
  onShare: PropTypes.func,
  showActions: PropTypes.bool,
  onImagePreview: PropTypes.func,
  onGeneratedImagePreview: PropTypes.func,
  'data-testid': PropTypes.string,
};

export default ChatContainer;
