import { AlertCircle, X, Send } from 'lucide-react';
import PropTypes from 'prop-types';
import { useState, useCallback, useRef, useEffect } from 'react';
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
  vaultKeys = [],
  onEdit,
  onRetry,
  onShare,
  showActions = true,
  isEditing = false,
  onSave,
  onCancelEdit,
  onResend,
}) {
  const { resolvedTheme } = useTheme();

  const shikiTheme = resolvedTheme?.includes('dark') ? ['dracula'] : ['github-light'];

  const sender = resolveSender(message);
  const content = resolveContent(message);
  const isAgentMessage = sender === 'agent';
  const isError = isAgentMessage && Boolean(message?.error);
  const fileAttachments = Array.isArray(message?.fileAttachments) ? message.fileAttachments : [];
  const hasFileAttachments = !isAgentMessage && fileAttachments.length > 0;

  // State for inline editing
  const [editedContent, setEditedContent] = useState(content);
  const editTextareaRef = useRef(null);

  // Check if content has been modified
  const isContentModified = editedContent.trim() !== content.trim();

  // Focus textarea when editing mode is enabled
  useEffect(() => {
    if (isEditing && editTextareaRef.current) {
      editTextareaRef.current.focus();
      editTextareaRef.current.setSelectionRange(
        editTextareaRef.current.value.length,
        editTextareaRef.current.value.length
      );
    }
  }, [isEditing]);

  // Update edited content when message changes
  useEffect(() => {
    setEditedContent(content);
  }, [content]);

  const handleSave = useCallback(() => {
    if (editedContent.trim()) {
      if (onResend) {
        onResend(message, editedContent.trim());
      } else if (onSave) {
        onSave(message, editedContent.trim());
      }
    }
  }, [onSave, onResend, message, editedContent]);

  const handleCancel = useCallback(() => {
    setEditedContent(content);
    if (onCancelEdit) {
      onCancelEdit(message);
    }
  }, [onCancelEdit, message, content]);

  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSave();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleCancel();
      }
    },
    [handleSave, handleCancel]
  );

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
          {isEditing && !isAgentMessage ? (
            <div className="flex flex-col w-full">
              <textarea
                ref={editTextareaRef}
                value={editedContent}
                onChange={(e) => setEditedContent(e.target.value)}
                onKeyDown={handleKeyDown}
                className="w-full min-h-[60px] px-4 py-2 text-sm bg-primary text-primary-foreground rounded-t-lg resize-none focus:outline-none border-0 outline-none ring-0 focus:ring-0"
                placeholder="Edit your message..."
              />
              <div className="flex gap-2 justify-end pt-2 border-t border-primary-foreground/20">
                <button
                  onClick={handleCancel}
                  className="p-2 rounded-md bg-muted hover:bg-muted/80 text-destructive transition-colors"
                  title="Cancel"
                >
                  <X className="h-4 w-4" />
                </button>
                <button
                  onClick={handleSave}
                  disabled={!editedContent.trim() || !isContentModified}
                  className="p-2 rounded-md bg-muted hover:bg-muted/80 text-foreground transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Send"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            <>
              {isAgentMessage ? (
                isError ? (
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                    <span>{content}</span>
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
            </>
          )}
        </div>

        {/* Message Action Bar - Below message - Hide when editing */}
        {showActions && !isEditing && (isAgentMessage || !isStreaming) && (
          <MessageActionBar
            message={message}
            isAgentMessage={isAgentMessage}
            onEdit={onEdit}
            onRetry={onRetry}
            onShare={onShare}
            className="mt-1"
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
    metadata: PropTypes.object,
    fileAttachments: PropTypes.array,
  }).isRequired,
  isStreaming: PropTypes.bool,
  onDocumentDownload: PropTypes.func,
  onDocumentPreview: PropTypes.func,
  onFileAttachmentClick: PropTypes.func,
  vaultKeys: PropTypes.arrayOf(PropTypes.string),
  onEdit: PropTypes.func,
  onRetry: PropTypes.func,
  onShare: PropTypes.func,
  showActions: PropTypes.bool,
  isEditing: PropTypes.bool,
  onSave: PropTypes.func,
  onCancelEdit: PropTypes.func,
  onResend: PropTypes.func,
};

export default ChatMessageItem;
