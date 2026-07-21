import ChatMessageItem from '@/components/chat/ChatMessageItem';
import { downloadPdf } from '@/utils/download-util';
import PropTypes from 'prop-types';

import { messagePropType } from './prop-types';

function ChatMessage({
  message,
  isStreaming = false,
  vaultKeys = [],
  onEdit,
  onRetry,
  onShare,
  onFileAttachmentClick,
  onOpenSources,
  allMessages = [],
  agentName = '',
}) {
  const handleDocumentDownload = async (documentData) => {
    try {
      const documentType = documentData.metadata?.type || 'resume';
      const documentTemplate = documentData.metadata?.template || 'professional';

      await downloadPdf(
        documentData.data || documentData,
        documentType,
        documentTemplate,
        documentData.name
      );
    } catch (error) {
      console.error('Failed to download document:', error);
    }
  };

  return (
    <ChatMessageItem
      message={message}
      isStreaming={isStreaming}
      onDocumentDownload={handleDocumentDownload}
      vaultKeys={vaultKeys}
      onEdit={onEdit}
      onRetry={onRetry}
      onShare={onShare}
      onFileAttachmentClick={onFileAttachmentClick}
      onOpenSources={onOpenSources}
      allMessages={allMessages}
      agentName={agentName}
    />
  );
}

ChatMessage.propTypes = {
  message: messagePropType.isRequired,
  isStreaming: PropTypes.bool,
  vaultKeys: PropTypes.arrayOf(PropTypes.string),
  onEdit: PropTypes.func,
  onRetry: PropTypes.func,
  onShare: PropTypes.func,
  onFileAttachmentClick: PropTypes.func,
  onOpenSources: PropTypes.func,
  allMessages: PropTypes.array,
  agentName: PropTypes.string,
};

export default ChatMessage;
