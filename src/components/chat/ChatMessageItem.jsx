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
import { MultipleChoiceQuestionCard } from '@/components/agent/MultipleChoiceQuestionCard';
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
    <div
      className={cn('flex min-w-0 items-center gap-2 text-sm', visual.className)}
      role="status"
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
    </div>
  );
}

FlowStatusMessage.propTypes = {
  status: PropTypes.oneOf(['completed', 'failed', 'cancelled', 'error']).isRequired,
  text: PropTypes.string.isRequired,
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
  onAskHumanAnswer = null,
}) {
  const { resolvedTheme } = useTheme();

  const shikiTheme = resolvedTheme?.includes('dark') ? ['dracula'] : ['github-light'];

  const sender = resolveSender(message);
  const content = resolveContent(message);
  const isAgentMessage = sender === 'agent';
  const formattedContent = isAgentMessage ? formatJsonMarkdown(content) : content;
  const flowStatusMessage = isAgentMessage ? parseFlowStatusMessage(message, content) : null;
  const isFlowStatusMessage = Boolean(flowStatusMessage);

  // Only smooth-reveal active streaming text. Completed responses should render immediately.
  const shouldAnimate = isAgentMessage && isStreaming && !isFlowStatusMessage;
  const revealedContent = useSmoothReveal(formattedContent, shouldAnimate, {
    initialDelayMs: 140,
  });

  const isError = isAgentMessage && Boolean(message?.error);
  const rawFileAttachments = message?.fileAttachments;
  const fileAttachments = useMemo(
    () => (Array.isArray(rawFileAttachments) ? rawFileAttachments : []),
    [rawFileAttachments]
  );
  const hasFileAttachments = !isAgentMessage && fileAttachments.length > 0;
  const generatedImage = isAgentMessage ? message?.metadata?.generated_image : null;

  // Context files (sent via file_metadata_ids) have no local data. Fetch it lazily from the
  // server so thumbnails can render and click-to-preview works without a separate roundtrip.
  // Only the fetched base64 payloads live in state; resolvedAttachments is derived via useMemo
  // so it stays in sync with fileAttachments automatically (no synchronous setState in effect).
  const [fetchedData, setFetchedData] = useState(() => new Map());
  const [fetchFailedIds, setFetchFailedIds] = useState(() => new Set());
  const resolvedAttachments = useMemo(() => {
    if (!fetchedData.size && !fetchFailedIds.size) return fileAttachments;
    return fileAttachments.map((att) => {
      if (fetchedData.has(att.fileMetadataId)) {
        return { ...att, ...fetchedData.get(att.fileMetadataId) };
      }
      if (fetchFailedIds.has(att.fileMetadataId)) {
        return { ...att, fetchError: true };
      }
      return att;
    });
  }, [fileAttachments, fetchedData, fetchFailedIds]);
  useEffect(() => {
    if (!fileAttachments.length || isAgentMessage) return;
    const toFetch = fileAttachments.filter((f) => f.isContext && !f.data && f.fileMetadataId);
    if (toFetch.length === 0) return;

    let cancelled = false;
    Promise.allSettled(
      toFetch.map((f) =>
        fileUploadService
          .getFileContent(f.fileMetadataId)
          .then((res) => ({ fileMetadataId: f.fileMetadataId, res }))
          .catch(() => ({ fileMetadataId: f.fileMetadataId, res: null }))
      )
    ).then((results) => {
      if (cancelled) return;
      const dataMap = new Map();
      const failedSet = new Set();
      results.forEach((r) => {
        const { fileMetadataId, res } = r.value;
        if (res?.base64_content && res?.content_type) {
          const { content_type, base64_content } = res;
          dataMap.set(fileMetadataId, {
            data: `data:${content_type};base64,${base64_content}`,
            type: content_type,
          });
        } else {
          failedSet.add(fileMetadataId);
        }
      });
      if (dataMap.size > 0) setFetchedData(dataMap);
      if (failedSet.size > 0) setFetchFailedIds(failedSet);
    });
    return () => {
      cancelled = true;
    };
  }, [fileAttachments, isAgentMessage]);

  // For flow agents: only show actions on the final completion message (model: 'flow'),
  // not on intermediate notification messages (model: 'flow-notification') or node result cards
  const isFlowNotification = message?.model === 'flow-notification';
  const isFlowNodeResult = message?.model === 'flow-node-result';
  const isFlowProgress = message?.model === 'flow-progress';
  const isAskHuman = message?.model === 'ask-human-question';
  const shouldShowActions =
    showActions && !isFlowNotification && !isFlowNodeResult && !isAskHuman;

  if (isAskHuman) {
    return (
      <div className="flex w-full animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out justify-start">
        <div className="w-full mb-4">
          <MultipleChoiceQuestionCard
            message={message}
            onSubmit={(answers) => onAskHumanAnswer?.(message, answers)}
          />
        </div>
      </div>
    );
  }

  if (isFlowNotification) {
    return (
      <div className="flex w-full animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out justify-start">
        <div className="w-full mb-2">
          <FlowNotificationCard message={message} />
        </div>
      </div>
    );
  }

  if (isFlowProgress) {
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

  if (isFlowNodeResult) {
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
    'text-sm break-words ',
    isAgentMessage
      ? isError
        ? 'rounded-lg bg-destructive/10 px-4 py-2 text-destructive'
        : 'text-foreground'
      : ' text-primary-foreground w-full'
  );

  const isDocumentLike = Boolean(documentData) || hasDocumentDataMarkers(content);
  const containerMaxWidth = isAgentMessage
    ? isDocumentLike
      ? 'max-w-md'
      : 'w-full'
    : 'max-w-[80%]';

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
        <div className={wrapperClass}>
          {isAgentMessage ? (
            isError ? (
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                <span>{content}</span>
              </div>
            ) : flowStatusMessage ? (
              <FlowStatusMessage status={flowStatusMessage.status} text={flowStatusMessage.text} />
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
            ) : hasDocumentDataMarkers(content) ? (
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
            ) : (
              <ImagePreviewProvider onImagePreview={onImagePreview}>
                <div className="min-w-0">
                  <Streamdown
                    //! DO NOT DELETE THIS CLASS //TODO - remove later if not needed
                    // className="prose prose-sm max-w-none dark:prose-invert prose-pre:max-w-full prose-pre:overflow-x-hidden"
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
                    <GeneratedImagePreview
                      image={generatedImage}
                      onPreview={onGeneratedImageClick}
                    />
                  )}
                </div>
              </ImagePreviewProvider>
            )
          ) : hasFileAttachments ? (
            <div className="flex flex-col gap-2 w-full items-end">
              <div className="flex flex-wrap gap-2 justify-end">
                {resolvedAttachments.map((fileAttachment, index) => {
                  // Get File object from registry if available
                  const file = fileAttachment.fileRefId
                    ? fileRegistry.get(fileAttachment.fileRefId)
                    : null;

                  // Create a fileObj structure compatible with FilePreviewThumbnail
                  const fileObj = {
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
                  };

                  return (
                    <div
                      role="button"
                      tabIndex={0}
                      className="border rounded p-2 cursor-pointer hover:bg-accent/50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      key={`${message?.id ?? 'message'}-file-${index}`}
                      onClick={() => {
                        if (typeof onFileAttachmentClick === 'function') {
                          onFileAttachmentClick(fileAttachment);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (
                          (e.key === 'Enter' || e.key === ' ') &&
                          typeof onFileAttachmentClick === 'function'
                        ) {
                          e.preventDefault();
                          onFileAttachmentClick(fileAttachment);
                        }
                      }}
                      aria-label={`Open attachment ${fileAttachment.name || 'file'}`}
                    >
                      <FilePreviewThumbnail file={file} fileObj={fileObj} onRemove={null} />
                    </div>
                  );
                })}
              </div>
              {content.trim() && (
                <div className="rounded-lg bg-primary px-3 py-2 text-primary-foreground">
                  <MentionText text={content} vaultKeys={vaultKeys} />
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg bg-primary px-3 py-2 text-primary-foreground">
              <MentionText text={content} vaultKeys={vaultKeys} />
            </div>
          )}
        </div>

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
  onAskHumanAnswer: PropTypes.func,
};

export default ChatMessageItem;
