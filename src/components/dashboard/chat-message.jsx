import { Streamdown } from 'streamdown';
import PropTypes from 'prop-types';

import { cn } from '@/lib/utils';
import DocumentPreview from '@/components/chat/DocumentPreview';
import { extractDocumentData } from '@/utils/document-data';
import { downloadPdf } from '@/utils/download-util';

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

UserMessage.propTypes = {
  content: PropTypes.string.isRequired,
};

/**
 * Renders an error message.
 */
const ErrorMessage = ({ content }) => (
  <div className="rounded-lg bg-destructive/10 px-4 py-2 text-destructive">
    <span>{content}</span>
  </div>
);

ErrorMessage.propTypes = {
  content: PropTypes.string.isRequired,
};

/**
 * Renders a markdown message using Streamdown.
 */
const MarkdownMessage = ({ content }) => (
  <div className="rounded-2xl border border-border/60 bg-card p-4 dark:border-zinc-800">
    <Streamdown className="prose max-w-none text-sm dark:prose-invert">{content}</Streamdown>
  </div>
);

MarkdownMessage.propTypes = {
  content: PropTypes.string.isRequired,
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
  const documentData = !message.error ? extractDocumentData(message.content) : null;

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

  return (
    <div className="flex justify-start">
      <div className={wrapperClass}>
        {message.error ? (
          <ErrorMessage content={message.content} />
        ) : documentData ? (
          <DocumentPreview documentData={documentData} onDownload={handleDownload} />
        ) : (
          <MarkdownMessage content={message.content} />
        )}
      </div>
    </div>
  );
}

ChatMessage.propTypes = {
  message: messagePropType.isRequired,
};

export default ChatMessage;
