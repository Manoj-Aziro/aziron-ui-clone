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
  allMessages = [],
  agentName = '',
  onStopFlowExecution,
  isStoppingFlowExecution = false,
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
      allMessages={allMessages}
      agentName={agentName}
      onStopFlowExecution={onStopFlowExecution}
      isStoppingFlowExecution={isStoppingFlowExecution}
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
  allMessages: PropTypes.array,
  agentName: PropTypes.string,
  onStopFlowExecution: PropTypes.func,
  isStoppingFlowExecution: PropTypes.bool,
};

export default ChatMessage;
