import { useEffect, useState } from 'react';

import { Streamdown } from 'streamdown';

import { cn } from '@/lib/utils';
import DocumentPreview from '@/components/chat/DocumentPreview';
import { extractDocumentData } from '@/utils/document-data';
import { downloadPdf } from '@/utils/download-util';
import { useTypingEffect } from '@/hooks/useTypingEffect';

import { messagePropType } from './prop-types';

// Constants
const MESSAGE_ROLE = { USER: 'user', ASSISTANT: 'assistant' };

/**
 * Renders a user message bubble.
 */
const UserMessage = ({ content }) => (
  <div className="flex justify-end">
    <div className="max-w-[80%] rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">
      <div className="break-anywhere whitespace-pre-line">{content}</div>
    </div>
  </div>
);

/**
 * Renders an error message.
 */
const ErrorMessage = ({ content }) => (
  <div className="rounded-lg bg-destructive/10 px-4 py-2 text-destructive">
    <span>{content}</span>
  </div>
);

/**
 * Renders a markdown message using Streamdown with typing animation.
 */
const MarkdownMessage = ({ content, isStreaming, messageId, shouldAnimate }) => {
  const [animateOnce, setAnimateOnce] = useState(shouldAnimate);
  const shouldStream = isStreaming || animateOnce;
  const displayedContent = useTypingEffect(content, 50, shouldStream, messageId);
  const renderedContent = shouldStream ? displayedContent : content;
  const streamMode = shouldStream ? 'streaming' : 'static';

  useEffect(() => {
    setAnimateOnce(shouldAnimate);
  }, [shouldAnimate, messageId]);

  useEffect(() => {
    if (!isStreaming && animateOnce && displayedContent === content) {
      setAnimateOnce(false);
    }
  }, [animateOnce, content, displayedContent, isStreaming]);

  return (
    <div className="rounded-2xl border border-border/60 bg-card p-4 dark:border-zinc-800">
      <Streamdown
        mode={streamMode}
        parseIncompleteMarkdown={shouldStream}
        className="prose max-w-none text-sm dark:prose-invert break-words [&_pre]:whitespace-pre-wrap [&_pre]:break-words [&_pre]:overflow-x-hidden [&_code]:break-words"
      >
        {renderedContent}
      </Streamdown>
    </div>
  );
};

/**
 * ChatMessage component renders individual chat messages.
 * Supports multiple message types:
 * - User messages (right-aligned)
 * - Document previews (with download capability)
 * - Markdown content (rendered with Streamdown)
 * - Error messages
 * 
 * @component
 * @param {Object} props
 * @param {Object} props.message - Message object to render
 */
function ChatMessage({ message }) {
  const isUser = message.role === MESSAGE_ROLE.USER;

  if (isUser) {
    return <UserMessage content={message.content} />;
  }

  // Extract document data if present (skip for error messages)
  const documentData = !message.error 
    ? extractDocumentData(message.content) 
    : null;

  /**
   * Handles document download action.
   * Uses template-based PDF generation from download-util.
   */
  const handleDownload = async () => {
    if (!documentData) return;

    try {
      // Extract document type and template from metadata
      const documentType = documentData.metadata?.type || 'resume';
      const documentTemplate = documentData.metadata?.template || 'professional';

      // Use the proper download utility with template rendering
      // Pass documentData.data (the nested actual document) not documentData wrapper
      await downloadPdf(
        documentData.data || documentData,
        documentType,
        documentTemplate,
        documentData.name // Pass name from wrapper for filename
      );
    } catch (error) {
      console.error('Failed to download document:', error);
    }
  };

  const wrapperClass = cn(
    'text-sm max-w-[85%] overflow-hidden',
    message.error && 'rounded-lg bg-destructive/10 px-4 py-2 text-destructive',
    !message.error && 'text-foreground'
  );

  // Check if message is currently streaming
  const isStreaming = message.metadata?.streaming === true;

  return (
    <div className="flex justify-start">
      <div className={wrapperClass}>
        {message.error ? (
          <ErrorMessage content={message.content} />
        ) : documentData ? (
          <DocumentPreview
            documentData={documentData}
            onDownload={handleDownload}
          />
        ) : (
          <MarkdownMessage
            content={message.content}
            isStreaming={isStreaming}
            shouldAnimate={message.metadata?.animate === true}
            messageId={message.id}
          />
        )}
      </div>
    </div>
  );
}

ChatMessage.propTypes = {
  message: messagePropType.isRequired,
};

export default ChatMessage;
