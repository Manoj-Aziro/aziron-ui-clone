import PropTypes from 'prop-types';
import { memo } from 'react';

import { defaultChatEventRenderers } from './chatEventRenderers';

const STREAM_EVENT_TYPES = new Set([
  'thinking',
  'agent_thinking',
  'tool_execution_start',
  'tool_execution_complete',
  'vector_search_start',
  'vector_search_progress',
  'vector_search_complete',
]);

export const getRendererKey = (message) => {
  if (message?.sender === 'user' || message?.role === 'user') {
    return 'user';
  }

  const eventType = message?.metadata?.eventType;
  if (STREAM_EVENT_TYPES.has(eventType)) {
    return eventType;
  }

  const model = message?.model;
  const isFlowModel = ['flow-progress', 'flow-notification', 'flow-node-result'].includes(model);

  if (isFlowModel) {
    return model;
  }

  return 'agent';
};

export const ChatMessageItem = memo(function ChatMessageItem({
  message,
  isStreaming = false,
  renderers = defaultChatEventRenderers,
  onEdit,
  onRetry,
  onShare,
  allMessages,
  agentName,
  showActions = true,
  onImagePreview,
  onGeneratedImagePreview,
  ...rendererProps
}) {
  const rendererKey = getRendererKey(message);
  const Renderer = renderers[rendererKey];

  if (!Renderer) {
    return null;
  }

  return Renderer({
    ...rendererProps,
    message,
    isStreaming,
    onEdit,
    onRetry,
    onShare,
    allMessages,
    agentName,
    showActions,
    onImagePreview,
    onGeneratedImagePreview,
  });
});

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
    model: PropTypes.string,
    fileAttachments: PropTypes.array,
  }).isRequired,
  isStreaming: PropTypes.bool,
  renderers: PropTypes.object.isRequired,
  onEdit: PropTypes.func,
  onRetry: PropTypes.func,
  onShare: PropTypes.func,
  allMessages: PropTypes.array,
  agentName: PropTypes.string,
  showActions: PropTypes.bool,
  onDocumentDownload: PropTypes.func,
  onDocumentPreview: PropTypes.func,
  onFileAttachmentClick: PropTypes.func,
  onImagePreview: PropTypes.func,
  onGeneratedImagePreview: PropTypes.func,
  vaultKeys: PropTypes.arrayOf(PropTypes.string),
};

export default ChatMessageItem;
