import { AlertCircle } from 'lucide-react';
import PropTypes from 'prop-types';
import { Streamdown } from 'streamdown';

import { cn } from '@/lib/utils';
import { extractDocumentData } from '@/utils/document-data';

import DocumentPreview from './DocumentPreview';
import FileMessageBubble from './FileMessageBubble';
import MessageActionBar from './MessageActionBar';
import { code } from '@streamdown/code';
import { useTheme } from 'next-themes';
import MentionText from './MentionText';

const resolveSender = (message) => {
  if (typeof message?.sender === 'string') {
    return message.sender;
  }

  if (message?.role === 'assistant') {
    return 'agent';
  }

  if (message?.role === 'user') {
    return 'user';
  }

  return 'agent';
};

const resolveContent = (message) => {
  if (typeof message?.data === 'string') {
    return message.data;
  }

  if (typeof message?.content === 'string') {
    return message.content;
  }

  return '';
};

export function ChatMessageItem({
  message,
  isStreaming = false,
  onDocumentDownload,
  onDocumentPreview,
  onFileAttachmentClick,
  onContactSupport,
  vaultKeys = [],
  onEdit,
  onRetry,
  onShare,
  showActions = true,
  allMessages = [],
}) {
  const { resolvedTheme } = useTheme();

  const shikiTheme = resolvedTheme?.includes('dark') ? ['dracula'] : ['github-light'];

  const sender = resolveSender(message);
  const content = resolveContent(message);
  const isAgentMessage = sender === 'agent';
  const isError = isAgentMessage && Boolean(message?.error);
  const fileAttachments = Array.isArray(message?.fileAttachments) ? message.fileAttachments : [];
  const hasFileAttachments = !isAgentMessage && fileAttachments.length > 0;

  // For flow agents: only show actions on the final completion message (model: 'flow'),
  // not on intermediate notification messages (model: 'flow-notification')
  const isFlowNotification = message?.model === 'flow-notification';
  const shouldShowActions = showActions && !isFlowNotification;

  if (isError && typeof content !== 'string') {
    return null;
  }

  let documentData = isAgentMessage && !isError ? extractDocumentData(content) : null;

  if (documentData && message?.metadata) {
    documentData = {
      ...documentData,
      metadata: {
        ...documentData.metadata,
        ...message.metadata,
      },
    };
  }

  const messageAlignment = isAgentMessage ? 'justify-start' : 'justify-end';
  const wrapperClass = cn(
    'text-sm break-words',
    isAgentMessage
      ? isError
        ? 'rounded-lg bg-destructive/10 px-4 py-2 text-destructive'
        : 'text-foreground'
      : hasFileAttachments
        ? 'rounded-lg bg-primary p-3 text-primary-foreground max-w-full'
        : 'rounded-lg bg-primary px-3 py-2 text-primary-foreground'
  );

  const containerMaxWidth = isAgentMessage ? (documentData ? 'max-w-md' : 'w-full') : 'max-w-[80%]';

  return (
    <div
      className={cn(
        'flex w-full animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out group',
        messageAlignment
      )}
    >
      <div className={cn('flex flex-col gap-1', containerMaxWidth, !isAgentMessage && 'items-end')}>
        <div className={wrapperClass}>
          {isAgentMessage ? (
            isError ? (
              <div className="rounded-2xl border border-border/60 bg-card p-4 dark:border-zinc-800 max-w-full">
                <div className="flex items-start gap-3">
                  <div
                    className="text-2xl flex-shrink-0"
                    role="img"
                    aria-label="Error icon"
                  >
                    ⚠️
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-destructive mb-1">
                      Error
                    </p>
                    <div className="text-sm text-destructive break-words">
                      <Streamdown className="prose prose-sm max-w-none dark:prose-invert [&>p]:text-destructive [&>*]:text-destructive">
                        {content}
                      </Streamdown>
                      {onContactSupport && (
                        <div className="mt-2">
                          {message.metadata?.supportTicketCreated ? (
                            <span className="text-muted-foreground text-sm italic">
                              Support ticket created
                            </span>
                          ) : (
                            <button
                              onClick={() => {
                                onContactSupport({
                                  message: content,
                                  timestamp: message.timestamp || new Date().toISOString(),
                                  messageId: message.id,
                                });
                              }}
                              className="text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 underline underline-offset-2 transition-colors cursor-pointer"
                            >
                              Contact Support
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : documentData ? (
              <DocumentPreview
                documentData={documentData}
                onDownload={
                  typeof onDocumentDownload === 'function'
                    ? () => onDocumentDownload(documentData)
                    : undefined
                }
                onPreview={
                  typeof onDocumentPreview === 'function'
                    ? () => onDocumentPreview(documentData)
                    : undefined
                }
              />
            ) : (
              <div className="min-w-0">
                <Streamdown
                  className="prose prose-sm max-w-none dark:prose-invert prose-pre:max-w-full prose-pre:overflow-x-auto"
                  animated
                  isAnimating={isStreaming}
                  plugins={{
                    code,
                  }}
                  shikiTheme={shikiTheme}
                >
                  {content}
                </Streamdown>
              </div>
            )
          ) : hasFileAttachments ? (
            <div className="flex flex-col gap-2 w-full">
              {fileAttachments.map((fileAttachment, index) => (
                <FileMessageBubble
                  key={`${message?.id ?? 'message'}-file-${index}`}
                  fileAttachment={fileAttachment}
                  onClick={
                    typeof onFileAttachmentClick === 'function'
                      ? () => onFileAttachmentClick(fileAttachment)
                      : undefined
                  }
                />
              ))}
              {content.trim() && <MentionText text={content} vaultKeys={vaultKeys} />}
            </div>
          ) : (
            <MentionText text={content} vaultKeys={vaultKeys} />
          )}
        </div>

        {/* Message Action Bar - Below message */}
        {shouldShowActions && (isAgentMessage || !isStreaming) && (
          <MessageActionBar
            message={message}
            isAgentMessage={isAgentMessage}
            onEdit={onEdit}
            onRetry={onRetry}
            onShare={onShare}
            className="mt-1"
            allMessages={allMessages}
          />
        )}

        {!isAgentMessage && message?.aborted && (
          <div className="flex items-center gap-1.5 px-2 py-0.5 text-xs text-muted-foreground">
            <AlertCircle className="h-3 w-3" />
            <span>Message aborted</span>
          </div>
        )}
      </div>
    </div>
  );
}

ChatMessageItem.propTypes = {
  message: PropTypes.shape({
    id: PropTypes.string,
    sender: PropTypes.oneOf(['user', 'agent']),
    role: PropTypes.oneOf(['user', 'assistant']),
    data: PropTypes.string,
    content: PropTypes.string,
    error: PropTypes.bool,
    aborted: PropTypes.bool,
    timestamp: PropTypes.string,
    metadata: PropTypes.object,
    model: PropTypes.string,
    fileAttachments: PropTypes.array,
  }).isRequired,
  isStreaming: PropTypes.bool,
  onDocumentDownload: PropTypes.func,
  onDocumentPreview: PropTypes.func,
  onFileAttachmentClick: PropTypes.func,
  onContactSupport: PropTypes.func,
  vaultKeys: PropTypes.arrayOf(PropTypes.string),
  onEdit: PropTypes.func,
  onRetry: PropTypes.func,
  onShare: PropTypes.func,
  showActions: PropTypes.bool,
  allMessages: PropTypes.array,
};

export default ChatMessageItem;
