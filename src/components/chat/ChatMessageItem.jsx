import { AlertCircle } from 'lucide-react';
import PropTypes from 'prop-types';
import { memo } from 'react';
import { Streamdown } from 'streamdown';

import flowCompleteGif from '@/assets/gif/complete.gif';
import { cn } from '@/lib/utils';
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

const FLOW_COMPLETE_TEXT = 'Flow execution completed';

const stripFlowCompletePrefix = (value) =>
  String(value || '')
    .replace(/^✅\s*/u, '')
    .trim();

const isFlowCompleteMessage = (message, content) =>
  message?.model === 'flow' && stripFlowCompletePrefix(content) === FLOW_COMPLETE_TEXT;

function FlowCompleteMessage() {
  return (
    <div
      className="flex min-w-0 items-center gap-2 text-sm text-foreground/90"
      role="status"
      aria-label={FLOW_COMPLETE_TEXT}
    >
      <span
        className="flex h-7 w-7 flex-shrink-0 items-center justify-center overflow-hidden"
        aria-hidden="true"
      >
        <img
          src={flowCompleteGif}
          alt=""
          data-testid="flow-complete-gif"
          className="h-8 w-8 object-contain"
          draggable={false}
        />
      </span>
      <span>{FLOW_COMPLETE_TEXT}</span>
    </div>
  );
}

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
  onStopFlowExecution = null,
  isStoppingFlowExecution = false,
}) {
  const { resolvedTheme } = useTheme();

  const shikiTheme = resolvedTheme?.includes('dark') ? ['dracula'] : ['github-light'];

  const sender = resolveSender(message);
  const content = resolveContent(message);
  const isAgentMessage = sender === 'agent';
  const formattedContent = isAgentMessage ? formatJsonMarkdown(content) : content;
  const isFlowComplete = isAgentMessage && isFlowCompleteMessage(message, content);

  // Only smooth-reveal active streaming text. Completed responses should render immediately.
  const shouldAnimate = isAgentMessage && isStreaming && !isFlowComplete;
  const revealedContent = useSmoothReveal(formattedContent, shouldAnimate, {
    initialDelayMs: 140,
  });

  const isError = isAgentMessage && Boolean(message?.error);
  const fileAttachments = Array.isArray(message?.fileAttachments) ? message.fileAttachments : [];
  const hasFileAttachments = !isAgentMessage && fileAttachments.length > 0;
  const generatedImage = isAgentMessage ? message?.metadata?.generated_image : null;

  // For flow agents: only show actions on the final completion message (model: 'flow'),
  // not on intermediate notification messages (model: 'flow-notification') or node result cards
  const isFlowNotification = message?.model === 'flow-notification';
  const isFlowNodeResult = message?.model === 'flow-node-result';
  const isFlowProgress = message?.model === 'flow-progress';
  const shouldShowActions = showActions && !isFlowNotification && !isFlowNodeResult;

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
            onStopFlowExecution={onStopFlowExecution}
            isStoppingFlowExecution={isStoppingFlowExecution}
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
            ) : isFlowComplete ? (
              <FlowCompleteMessage />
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
                {fileAttachments.map((fileAttachment, index) => {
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
                    data: fileAttachment.data, // Include base64 data for preview when file not in registry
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
  onStopFlowExecution: PropTypes.func,
  isStoppingFlowExecution: PropTypes.bool,
};

export default ChatMessageItem;
