import { AlertCircle } from 'lucide-react';
import PropTypes from 'prop-types';
import { memo, useState, useEffect, useMemo } from 'react';
import { Streamdown } from 'streamdown';

import flowCompleteSvg from '@/assets/svg/complete.svg';
import flowFailedSvg from '@/assets/svg/failed.svg';
import flowWarningSvg from '@/assets/svg/warning.svg';
import { cn } from '@/lib/utils';
import { parseFlowStatusMessage } from '@/utils/flow-completion';
import { extractDocumentData, hasDocumentDataMarkers } from '@/utils/document-data';

import DocumentPreview from './DocumentPreview';
import FlowNodeResultCard from './FlowNodeResultCard';
import FlowNotificationCard from './FlowNotificationCard';
import { formatJsonMarkdown } from './formatJsonMarkdown';
import FilePreviewThumbnail from '../agent/FilePreviewThumbnail';
import MessageActionBar from './MessageActionBar';
import { code } from '@streamdown/code';
import { useTheme } from 'next-themes';
import MentionText from './MentionText';
import { fileRegistry } from '@/redux/slices/chat/fileRegistry';
import fileUploadService from '@/services/fileUploadService';
import { STREAMDOWN_COMPONENTS, STREAMDOWN_REHYPE_PLUGINS } from './renderers/streamdownConfig';
import { GeneratedImagePreview } from './generated-image/GeneratedImagePreview';
import { ImagePreviewProvider } from './generated-image/ImagePreviewContext';
import { useSmoothReveal } from '@/hooks/useSmoothReveal';
import { ChatStatusAccordion } from '@/components/agent/ChatStatusAccordion';
import { VITAL_EVENTS_GROUPS } from '@/constants';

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

const FLOW_STATUS_VISUALS = {
  completed: {
    icon: flowCompleteSvg,
    testId: 'flow-status-svg-completed',
    className: 'text-foreground/90',
  },
  failed: {
    icon: flowFailedSvg,
    testId: 'flow-status-svg-failed',
    className: 'text-destructive',
  },
  cancelled: {
    icon: flowFailedSvg,
    testId: 'flow-status-svg-cancelled',
    className: 'text-destructive',
  },
  error: {
    icon: flowWarningSvg,
    testId: 'flow-status-svg-error',
    className: 'text-amber-700 dark:text-amber-300',
  },
};

function FlowStatusMessage({ status, text }) {
  const visual = FLOW_STATUS_VISUALS[status] || FLOW_STATUS_VISUALS.completed;

  return (
    <output
      className={cn('flex min-w-0 items-center gap-2 text-sm', visual.className)}
      aria-label={text}
    >
      <span
        className="flex h-7 w-7 flex-shrink-0 items-center justify-center overflow-hidden"
        aria-hidden="true"
      >
        <img
          src={visual.icon}
          alt=""
          data-testid={visual.testId}
          className="h-8 w-8 object-contain"
          draggable={false}
        />
      </span>
      <span>{text}</span>
    </output>
  );
}

FlowStatusMessage.propTypes = {
  status: PropTypes.oneOf(['completed', 'failed', 'cancelled', 'error']).isRequired,
  text: PropTypes.string.isRequired,
};

function FlowNotificationMessage({ message }) {
  return (
    <div className="flex w-full animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out justify-start">
      <div className="w-full mb-2">
        <FlowNotificationCard message={message} />
      </div>
    </div>
  );
}

FlowNotificationMessage.propTypes = {
  message: PropTypes.object.isRequired,
};

function FlowProgressMessage({ approvalControls, isStreaming, message, onFlowStepOpen }) {
  const steps = Array.isArray(message?.metadata?.steps) ? message.metadata.steps : [];

  return (
    <div className="flex w-full animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out justify-start">
      <div className="w-full mb-4">
        <ChatStatusAccordion
          steps={steps}
          eventType={VITAL_EVENTS_GROUPS.FLOW_PROGRESS}
          isStreaming={isStreaming}
          progress={message?.metadata?.progress || null}
          flowStatus={message?.metadata?.flowStatus || ''}
          approvalControls={approvalControls}
          onFlowStepOpen={onFlowStepOpen}
        />
      </div>
    </div>
  );
}

FlowProgressMessage.propTypes = {
  approvalControls: PropTypes.shape({
    awaitingApproval: PropTypes.object,
    disabled: PropTypes.bool,
    onApprove: PropTypes.func,
    onReject: PropTypes.func,
  }),
  isStreaming: PropTypes.bool,
  message: PropTypes.object.isRequired,
  onFlowStepOpen: PropTypes.func,
};

function FlowNodeResultMessage({ message }) {
  return (
    <div className="flex w-full animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out justify-start">
      <div className="w-full mb-4">
        <FlowNodeResultCard
          nodeOutput={message?.metadata?.nodeOutput}
          nodeName={message?.metadata?.nodeName}
          nodeType={message?.metadata?.nodeType}
          executionId={message?.metadata?.executionId}
        />
      </div>
    </div>
  );
}

FlowNodeResultMessage.propTypes = {
  message: PropTypes.object.isRequired,
};

function DocumentUnavailableMessage() {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-800 dark:bg-amber-950/30">
      <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-500" />
      <div>
        <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
          Document preview unavailable
        </p>
        <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">
          The document was generated but could not be displayed. Please try again.
        </p>
      </div>
    </div>
  );
}

const createDocumentHandler = (handler, documentData) => {
  if (typeof handler === 'function') {
    return () => handler(documentData);
  }

  return undefined;
};

function AgentMessageContent({
  content,
  documentData,
  flowStatusMessage,
  generatedImage,
  isError,
  onDocumentDownload,
  onDocumentPreview,
  onGeneratedImageClick,
  onImagePreview,
  revealedContent,
  shikiTheme,
  shouldAnimate,
}) {
  if (isError) {
    return (
      <div className="flex items-start gap-2">
        <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
        <span>{content}</span>
      </div>
    );
  }

  if (flowStatusMessage) {
    return <FlowStatusMessage status={flowStatusMessage.status} text={flowStatusMessage.text} />;
  }

  if (documentData) {
    return (
      <DocumentPreview
        documentData={documentData}
        onDownload={createDocumentHandler(onDocumentDownload, documentData)}
        onPreview={createDocumentHandler(onDocumentPreview, documentData)}
      />
    );
  }

  if (hasDocumentDataMarkers(content)) {
    return <DocumentUnavailableMessage />;
  }

  return (
    <ImagePreviewProvider onImagePreview={onImagePreview}>
      <div className="min-w-0">
        <Streamdown
          // Keep prose classes explicit for streamed markdown theming.
          className="prose prose-sm max-w-none dark:prose-invert text-foreground/90 dark:text-foreground/85
                    prose-p:text-foreground/90 dark:prose-p:text-foreground/85
                    prose-li:text-foreground/85 dark:prose-li:text-foreground/80
                    prose-strong:text-foreground"
          animated={{ animation: 'fadeIn' }}
          isAnimating={shouldAnimate}
          plugins={{
            code,
          }}
          rehypePlugins={STREAMDOWN_REHYPE_PLUGINS}
          components={STREAMDOWN_COMPONENTS}
          shikiTheme={shikiTheme}
        >
          {revealedContent}
        </Streamdown>
        {generatedImage && (
          <GeneratedImagePreview image={generatedImage} onPreview={onGeneratedImageClick} />
        )}
      </div>
    </ImagePreviewProvider>
  );
}

AgentMessageContent.propTypes = {
  content: PropTypes.string.isRequired,
  documentData: PropTypes.object,
  flowStatusMessage: PropTypes.shape({
    status: PropTypes.oneOf(['completed', 'failed', 'cancelled', 'error']).isRequired,
    text: PropTypes.string.isRequired,
  }),
  generatedImage: PropTypes.object,
  isError: PropTypes.bool,
  onDocumentDownload: PropTypes.func,
  onDocumentPreview: PropTypes.func,
  onGeneratedImageClick: PropTypes.func,
  onImagePreview: PropTypes.func,
  revealedContent: PropTypes.string.isRequired,
  shikiTheme: PropTypes.arrayOf(PropTypes.string).isRequired,
  shouldAnimate: PropTypes.bool,
};

const createFilePreviewObject = (fileAttachment, index) => ({
  id: fileAttachment.id || `file-${index}`,
  name: fileAttachment.name || 'Unknown file',
  size: fileAttachment.size || 0,
  type: fileAttachment.type || '',
  status: fileAttachment.uploadStatus || 'completed',
  progress: fileAttachment.uploadProgress || 100,
  error: fileAttachment.error,
  fileRefId: fileAttachment.fileRefId,
  data: fileAttachment.data,
  preview: fileAttachment.preview,
});

function FileAttachmentPreview({ fileAttachment, index, messageId, onFileAttachmentClick }) {
  const file = resolveAttachmentFile(fileAttachment);
  const fileObj = createFilePreviewObject(fileAttachment, index);

  const openAttachment = () => {
    if (typeof onFileAttachmentClick === 'function') {
      onFileAttachmentClick(fileAttachment);
    }
  };

  const handleKeyDown = (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && typeof onFileAttachmentClick === 'function') {
      e.preventDefault();
      onFileAttachmentClick(fileAttachment);
    }
  };

  return (
    <button
      type="button"
      className="border rounded p-2 cursor-pointer bg-transparent text-left hover:bg-accent/50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      key={`${messageId ?? 'message'}-file-${index}`}
      onClick={openAttachment}
      onKeyDown={handleKeyDown}
      aria-label={`Open attachment ${fileAttachment.name || 'file'}`}
    >
      <FilePreviewThumbnail file={file} fileObj={fileObj} onRemove={null} />
    </button>
  );
}

FileAttachmentPreview.propTypes = {
  fileAttachment: PropTypes.object.isRequired,
  index: PropTypes.number.isRequired,
  messageId: PropTypes.string,
  onFileAttachmentClick: PropTypes.func,
};

function UserMessageContent({
  badgeMentions,
  content,
  hasFileAttachments,
  messageId,
  onFileAttachmentClick,
  resolvedAttachments,
  vaultKeys,
}) {
  if (!hasFileAttachments) {
    return (
      <div className="rounded-lg bg-primary px-3 py-2 text-primary-foreground">
        <MentionText text={content} vaultKeys={vaultKeys} badgeMentions={badgeMentions} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 w-full items-end">
      <div className="flex flex-wrap gap-2 justify-end">
        {resolvedAttachments.map((fileAttachment, index) => (
          <FileAttachmentPreview
            key={`${messageId ?? 'message'}-file-${index}`}
            fileAttachment={fileAttachment}
            index={index}
            messageId={messageId}
            onFileAttachmentClick={onFileAttachmentClick}
          />
        ))}
      </div>
      {content.trim() && (
        <div className="rounded-lg bg-primary px-3 py-2 text-primary-foreground">
          <MentionText text={content} vaultKeys={vaultKeys} badgeMentions={badgeMentions} />
        </div>
      )}
    </div>
  );
}

UserMessageContent.propTypes = {
  badgeMentions: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string.isRequired,
      type: PropTypes.oneOf(['agent', 'skill']),
    })
  ),
  content: PropTypes.string.isRequired,
  hasFileAttachments: PropTypes.bool,
  messageId: PropTypes.string,
  onFileAttachmentClick: PropTypes.func,
  resolvedAttachments: PropTypes.array.isRequired,
  vaultKeys: PropTypes.arrayOf(PropTypes.string).isRequired,
};

const buildUserMessageBadgeMentions = (message) => {
  const metadata = message?.metadata;
  if (!metadata || typeof metadata !== 'object') {
    return [];
  }

  const mentions = [];
  const attachedAgentName =
    typeof metadata.attachedAgentName === 'string' ? metadata.attachedAgentName.trim() : '';

  if (attachedAgentName) {
    mentions.push({ label: `/${attachedAgentName}`, type: 'agent' });
  }

  if (Array.isArray(metadata.skillNames)) {
    metadata.skillNames.forEach((name) => {
      const skillName = typeof name === 'string' ? name.trim() : '';
      if (skillName) {
        mentions.push({ label: `/${skillName}`, type: 'skill' });
      }
    });
  }

  return mentions;
};

const getMessageWrapperClass = ({ isAgentMessage, isError }) => {
  if (!isAgentMessage) {
    return cn('text-sm break-words ', ' text-primary-foreground w-full');
  }

  if (isError) {
    return cn('text-sm break-words ', 'rounded-lg bg-destructive/10 px-4 py-2 text-destructive');
  }

  return cn('text-sm break-words ', 'text-foreground');
};

const getContainerMaxWidth = ({ isAgentMessage, isDocumentLike }) => {
  if (!isAgentMessage) {
    return 'max-w-[80%]';
  }

  if (isDocumentLike) {
    return 'max-w-md';
  }

  return 'w-full';
};

const getShikiTheme = (resolvedTheme) => {
  if (resolvedTheme?.includes('dark')) {
    return ['dracula'];
  }

  return ['github-light'];
};

const resolveFormattedContent = ({ content, isAgentMessage }) => {
  if (isAgentMessage) {
    return formatJsonMarkdown(content);
  }

  return content;
};

const resolveFlowStatusMessage = ({ content, isAgentMessage, message }) => {
  if (isAgentMessage) {
    return parseFlowStatusMessage(message, content);
  }

  return null;
};

const resolveGeneratedImage = ({ isAgentMessage, message }) => {
  if (isAgentMessage) {
    return message?.metadata?.generated_image;
  }

  return null;
};

const normalizeFileAttachments = (rawFileAttachments) => {
  if (Array.isArray(rawFileAttachments)) {
    return rawFileAttachments;
  }

  return [];
};

const resolveAttachmentFile = (fileAttachment) => {
  if (fileAttachment.fileRefId) {
    return fileRegistry.get(fileAttachment.fileRefId);
  }

  return null;
};

const resolveAttachmentsWithFetchedData = ({ fetchedData, fetchFailedIds, fileAttachments }) => {
  if (!fetchedData.size && !fetchFailedIds.size) {
    return fileAttachments;
  }

  return fileAttachments.map((att) => {
    if (fetchedData.has(att.fileMetadataId)) {
      return { ...att, ...fetchedData.get(att.fileMetadataId) };
    }

    if (fetchFailedIds.has(att.fileMetadataId)) {
      return { ...att, fetchError: true };
    }

    return att;
  });
};

const getContextFilesToFetch = ({ fileAttachments, isAgentMessage }) => {
  if (!fileAttachments.length || isAgentMessage) {
    return [];
  }

  return fileAttachments.filter((fileAttachment) => {
    return fileAttachment.isContext && !fileAttachment.data && fileAttachment.fileMetadataId;
  });
};

const fetchContextFileContent = (fileAttachment) =>
  fileUploadService
    .getFileContent(fileAttachment.fileMetadataId)
    .then((res) => ({ fileMetadataId: fileAttachment.fileMetadataId, res }))
    .catch(() => ({ fileMetadataId: fileAttachment.fileMetadataId, res: null }));

const collectFileFetchResults = (results) => {
  const dataMap = new Map();
  const failedSet = new Set();

  results.forEach((result) => {
    const { fileMetadataId, res } = result.value;

    if (res?.base64_content && res?.content_type) {
      const { content_type, base64_content } = res;
      dataMap.set(fileMetadataId, {
        data: `data:${content_type};base64,${base64_content}`,
        type: content_type,
      });
      return;
    }

    failedSet.add(fileMetadataId);
  });

  return { dataMap, failedSet };
};

const applyFetchedFileResults = ({ dataMap, failedSet, setFetchedData, setFetchFailedIds }) => {
  if (dataMap.size > 0) {
    setFetchedData(dataMap);
  }

  if (failedSet.size > 0) {
    setFetchFailedIds(failedSet);
  }
};

const useResolvedFileAttachments = ({ fileAttachments, isAgentMessage }) => {
  const [fetchedData, setFetchedData] = useState(() => new Map());
  const [fetchFailedIds, setFetchFailedIds] = useState(() => new Set());
  const resolvedAttachments = useMemo(
    () => resolveAttachmentsWithFetchedData({ fetchedData, fetchFailedIds, fileAttachments }),
    [fileAttachments, fetchedData, fetchFailedIds]
  );

  useEffect(() => {
    const toFetch = getContextFilesToFetch({ fileAttachments, isAgentMessage });
    if (toFetch.length === 0) {
      return undefined;
    }

    let cancelled = false;

    Promise.allSettled(toFetch.map(fetchContextFileContent)).then((results) => {
      if (cancelled) {
        return;
      }

      applyFetchedFileResults({
        ...collectFileFetchResults(results),
        setFetchedData,
        setFetchFailedIds,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [fileAttachments, isAgentMessage]);

  return resolvedAttachments;
};

const renderFlowMessage = ({
  approvalControls,
  isFlowNodeResult,
  isFlowNotification,
  isFlowProgress,
  isStreaming,
  message,
  onFlowStepOpen,
}) => {
  if (isFlowNotification) {
    return <FlowNotificationMessage message={message} />;
  }

  if (isFlowProgress) {
    return (
      <FlowProgressMessage
        approvalControls={approvalControls}
        isStreaming={isStreaming}
        message={message}
        onFlowStepOpen={onFlowStepOpen}
      />
    );
  }

  if (isFlowNodeResult) {
    return <FlowNodeResultMessage message={message} />;
  }

  return null;
};

const resolveDocumentData = ({ content, isAgentMessage, isError, message }) => {
  if (!isAgentMessage || isError) {
    return null;
  }

  const documentData = extractDocumentData(content);
  if (!documentData || !message?.metadata) {
    return documentData;
  }

  return {
    ...documentData,
    metadata: {
      ...documentData.metadata,
      ...message.metadata,
    },
  };
};

const getMessageAlignment = (isAgentMessage) => {
  if (isAgentMessage) {
    return 'justify-start';
  }

  return 'justify-end';
};

const renderMessageContent = ({
  content,
  documentData,
  flowStatusMessage,
  generatedImage,
  hasFileAttachments,
  isAgentMessage,
  isError,
  message,
  onDocumentDownload,
  onDocumentPreview,
  onFileAttachmentClick,
  onGeneratedImageClick,
  onImagePreview,
  resolvedAttachments,
  revealedContent,
  shikiTheme,
  shouldAnimate,
  vaultKeys,
}) => {
  if (isAgentMessage) {
    return (
      <AgentMessageContent
        content={content}
        documentData={documentData}
        flowStatusMessage={flowStatusMessage}
        generatedImage={generatedImage}
        isError={isError}
        onDocumentDownload={onDocumentDownload}
        onDocumentPreview={onDocumentPreview}
        onGeneratedImageClick={onGeneratedImageClick}
        onImagePreview={onImagePreview}
        revealedContent={revealedContent}
        shikiTheme={shikiTheme}
        shouldAnimate={shouldAnimate}
      />
    );
  }

  return (
    <UserMessageContent
      badgeMentions={buildUserMessageBadgeMentions(message)}
      content={content}
      hasFileAttachments={hasFileAttachments}
      messageId={message?.id}
      onFileAttachmentClick={onFileAttachmentClick}
      resolvedAttachments={resolvedAttachments}
      vaultKeys={vaultKeys}
    />
  );
};

export const ChatMessageItem = memo(function ChatMessageItem({
  message,
  isStreaming = false,
  onDocumentDownload,
  onDocumentPreview,
  onFileAttachmentClick,
  onGeneratedImageClick,
  onImagePreview,
  vaultKeys = [],
  onEdit,
  onRetry,
  onShare,
  showActions = true,
  allMessages = [],
  agentName = '',
  approvalControls = null,
  onFlowStepOpen = null,
}) {
  const { resolvedTheme } = useTheme();

  const shikiTheme = getShikiTheme(resolvedTheme);

  const sender = resolveSender(message);
  const content = resolveContent(message);
  const isAgentMessage = sender === 'agent';
  const formattedContent = resolveFormattedContent({ content, isAgentMessage });
  const flowStatusMessage = resolveFlowStatusMessage({ content, isAgentMessage, message });
  const isFlowStatusMessage = Boolean(flowStatusMessage);

  // Only smooth-reveal active streaming text. Completed responses should render immediately.
  const shouldAnimate = isAgentMessage && isStreaming && !isFlowStatusMessage;
  const revealedContent = useSmoothReveal(formattedContent, shouldAnimate, {
    initialDelayMs: 140,
  });

  const isError = isAgentMessage && Boolean(message?.error);
  const rawFileAttachments = message?.fileAttachments;
  const fileAttachments = useMemo(
    () => normalizeFileAttachments(rawFileAttachments),
    [rawFileAttachments]
  );
  const hasFileAttachments = !isAgentMessage && fileAttachments.length > 0;
  const generatedImage = resolveGeneratedImage({ isAgentMessage, message });

  // Context files (sent via file_metadata_ids) have no local data. Fetch it lazily from the
  // server so thumbnails can render and click-to-preview works without a separate roundtrip.
  // Only the fetched base64 payloads live in state; resolvedAttachments is derived via useMemo
  // so it stays in sync with fileAttachments automatically (no synchronous setState in effect).
  const resolvedAttachments = useResolvedFileAttachments({ fileAttachments, isAgentMessage });

  // For flow agents: only show actions on the final completion message (model: 'flow'),
  // not on intermediate notification messages (model: 'flow-notification') or node result cards
  const isFlowNotification = message?.model === 'flow-notification';
  const isFlowNodeResult = message?.model === 'flow-node-result';
  const isFlowProgress = message?.model === 'flow-progress';
  const shouldShowActions = showActions && !isFlowNotification && !isFlowNodeResult;
  const flowMessage = renderFlowMessage({
    approvalControls,
    isFlowNodeResult,
    isFlowNotification,
    isFlowProgress,
    isStreaming,
    message,
    onFlowStepOpen,
  });

  if (flowMessage) {
    return flowMessage;
  }

  if (isError && typeof content !== 'string') {
    return null;
  }

  const documentData = resolveDocumentData({ content, isAgentMessage, isError, message });
  const messageAlignment = getMessageAlignment(isAgentMessage);
  const wrapperClass = getMessageWrapperClass({ isAgentMessage, isError });

  const isDocumentLike = Boolean(documentData) || hasDocumentDataMarkers(content);
  const containerMaxWidth = getContainerMaxWidth({ isAgentMessage, isDocumentLike });
  const messageContent = renderMessageContent({
    content,
    documentData,
    flowStatusMessage,
    generatedImage,
    hasFileAttachments,
    isAgentMessage,
    isError,
    message,
    onDocumentDownload,
    onDocumentPreview,
    onFileAttachmentClick,
    onGeneratedImageClick,
    onImagePreview,
    resolvedAttachments,
    revealedContent,
    shikiTheme,
    shouldAnimate,
    vaultKeys,
  });

  return (
    <div
      className={cn(
        'flex w-full animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out group',
        messageAlignment
      )}
    >
      <div
        className={cn(
          'flex flex-col gap-1 mb-4',
          containerMaxWidth,
          !isAgentMessage && 'items-end'
        )}
      >
        <div className={wrapperClass}>{messageContent}</div>

        {/* Abort info - Shows first for user messages */}
        {!isAgentMessage && message?.aborted && (
          <div className="flex items-center gap-1.5 px-2 py-1 text-xs text-muted-foreground">
            <AlertCircle className="h-3 w-3" />
            <span>Stopped generating</span>
          </div>
        )}

        {/* Message Action Bar - Below abort info */}
        {shouldShowActions && !isStreaming && (
          <MessageActionBar
            message={message}
            isAgentMessage={isAgentMessage}
            onEdit={onEdit}
            onRetry={onRetry}
            onShare={onShare}
            allMessages={allMessages}
            fileAttachments={fileAttachments}
            agentName={agentName}
          />
        )}
      </div>
    </div>
  );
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
  onDocumentDownload: PropTypes.func,
  onDocumentPreview: PropTypes.func,
  onFileAttachmentClick: PropTypes.func,
  onGeneratedImageClick: PropTypes.func,
  onImagePreview: PropTypes.func,
  vaultKeys: PropTypes.arrayOf(PropTypes.string),
  onEdit: PropTypes.func,
  onRetry: PropTypes.func,
  onShare: PropTypes.func,
  showActions: PropTypes.bool,
  allMessages: PropTypes.array,
  agentName: PropTypes.string,
  approvalControls: PropTypes.shape({
    awaitingApproval: PropTypes.object,
    disabled: PropTypes.bool,
    onApprove: PropTypes.func,
    onReject: PropTypes.func,
  }),
  onFlowStepOpen: PropTypes.func,
};

export default ChatMessageItem;
