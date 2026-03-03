import ChatMessageItem from '@/components/chat/ChatMessageItem';
import { downloadPdf } from '@/utils/download-util';
import PropTypes from 'prop-types';

import { messagePropType } from './prop-types';

function ChatMessage({ message, vaultKeys = [] }) {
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
      onDocumentDownload={handleDocumentDownload}
      vaultKeys={vaultKeys}
    />
  );
}

ChatMessage.propTypes = {
  message: messagePropType.isRequired,
  vaultKeys: PropTypes.arrayOf(PropTypes.string),
};

export default ChatMessage;
