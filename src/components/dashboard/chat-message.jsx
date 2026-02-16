import ChatMessageItem from '@/components/chat/ChatMessageItem';
import { downloadPdf } from '@/utils/download-util';

import { messagePropType } from './prop-types';

function ChatMessage({ message }) {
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

  return <ChatMessageItem message={message} onDocumentDownload={handleDocumentDownload} />;
}

ChatMessage.propTypes = {
  message: messagePropType.isRequired,
};

export default ChatMessage;
