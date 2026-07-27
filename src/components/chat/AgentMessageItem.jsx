import { AlertCircle } from 'lucide-react';
import PropTypes from 'prop-types';
import { memo, useCallback, useMemo } from 'react';
import { Streamdown } from 'streamdown';

import { useAppDispatch } from '@/hooks/useRedux';
import { useResizableLayout } from '@/hooks/use-resizable-layout';
import { openDocumentPreview } from '@/redux/slices/documentPreviewSlice';
import { downloadPdf } from '@/utils/download-util';

import flowCompleteSvg from '@/assets/svg/complete.svg';
import flowFailedSvg from '@/assets/svg/failed.svg';
import flowWarningSvg from '@/assets/svg/warning.svg';
import { cn } from '@/lib/utils';
import { parseFlowStatusMessage } from '@/utils/flow-completion';
import { extractDocumentData, hasDocumentDataMarkers } from '@/utils/document-data';

import DocumentPreview from './DocumentPreview';
import MessageActionBar from './MessageActionBar';
import { formatJsonMarkdown } from './formatJsonMarkdown';
import { code } from '@streamdown/code';
import { useTheme } from 'next-themes';
import { STREAMDOWN_COMPONENTS, STREAMDOWN_REHYPE_PLUGINS } from './renderers/streamdownConfig';
import { GeneratedImagePreview } from './generated-image/GeneratedImagePreview';
import { ImagePreviewProvider } from './generated-image/ImagePreviewContext';
import { SourceCitations } from './source-citations/SourceCitations';
import { useOpenSources } from './source-citations/SourcesPanelContext';
import {
  extractInlineSourceSections,
  findRawSources,
  normalizeSources,
} from '@/utils/source-citations';
import { useSmoothReveal } from '@/hooks/useSmoothReveal';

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

export const AgentMessageItem = memo(function AgentMessageItem({
  message,
  isStreaming = false,
  onEdit,
  onRetry,
  onShare,
  allMessages,
  agentName,
  showActions = true,
  onImagePreview,
  onGeneratedImagePreview,
  onOpenSources,
}) {
  const dispatch = useAppDispatch();
  const { closePan, isFullWidth } = useResizableLayout();
  // The opener comes either from a direct prop (dashboard, which renders
  // ChatMessage directly) or from context (agents, where it tunnels through the
  // chat container). When neither is present the "N sources" pill is not shown.
  const contextOpenSources = useOpenSources();
  const openSources = onOpenSources ?? contextOpenSources;
  const { resolvedTheme } = useTheme();

  const shikiTheme = resolvedTheme?.includes('dark') ? ['dracula'] : ['github-light'];

  const content = resolveContent(message);
  // Web sources are frequently emitted inline as a trailing `Sources:` list in the
  // answer (dashboard search). Pull them out and render the stripped body so the
  // list isn't shown twice; structured metadata sources (agent RAG) are merged in.
  const {
    sources: inlineSources,
    content: displayContent,
    sections: inlineSourceSections,
  } = useMemo(() => extractInlineSourceSections(content), [content]);
  const hasInlineSourcePlacements = inlineSourceSections.some(
    (section) => section.sources.length > 0
  );
  const formattedContent = formatJsonMarkdown(displayContent);
  const flowStatusMessage = parseFlowStatusMessage(message, content);
  const isFlowStatusMessage = Boolean(flowStatusMessage);

  // Only smooth-reveal active streaming text. Completed responses should render immediately.
  const shouldAnimate = isStreaming && !isFlowStatusMessage;
  const shouldAnimateMarkdown = shouldAnimate && !hasInlineSourcePlacements;
  const revealedContent = useSmoothReveal(formattedContent, shouldAnimateMarkdown, {
    initialDelayMs: 140,
  });

  const isError = Boolean(message?.error);
  const generatedImage = message?.metadata?.generated_image;
  const structuredRawSources = useMemo(
    () =>
      findRawSources(message?.metadata) || findRawSources(message?.metadata?.streamMetadata) || [],
    [message?.metadata]
  );
  const { allSources, sourceSections } = useMemo(() => {
    const allSources = normalizeSources([...structuredRawSources, ...inlineSources]);
    const sourcesByKey = new Map(allSources.map((source) => [source.dedupeKey, source]));
    const sections = inlineSourceSections
      .map((section) => {
        const sectionSources = normalizeSources(section.sources).map((source) => {
          return sourcesByKey.get(source.dedupeKey) || source;
        });

        return {
          content: formatJsonMarkdown(section.content),
          sources: sectionSources,
        };
      })
      .filter((section) => section.content || section.sources.length > 0);

    return {
      allSources,
      sourceSections: sections,
    };
  }, [structuredRawSources, inlineSources, inlineSourceSections]);

  const handleOpenSources = useCallback(
    (sourceList) => {
      if (!sourceList?.length) return;
      openSources?.(sourceList);
    },
    [openSources]
  );
  const shouldShowAggregateSources = Boolean(
    showActions && !isStreaming && !isError && allSources.length > 0 && openSources
  );
  const sourcedSectionIndexes = sourceSections.reduce((indexes, section, index) => {
    if (section.sources.length > 0) {
      indexes.push(index);
    }
    return indexes;
  }, []);
  const shouldHideSingleTrailingSectionSource =
    shouldShowAggregateSources &&
    !generatedImage &&
    sourcedSectionIndexes.length === 1 &&
    sourcedSectionIndexes[0] === sourceSections.length - 1;

  let documentData = !isError ? extractDocumentData(content) : null;

  if (documentData && message?.metadata) {
    documentData = {
      ...documentData,
      metadata: {
        ...documentData.metadata,
        ...message.metadata,
      },
    };
  }

  const wrapperClass = cn(
    'text-sm break-words',
    isError ? 'rounded-lg bg-destructive/10 px-4 py-2 text-destructive' : 'text-foreground'
  );

  const isDocumentLike = Boolean(documentData) || hasDocumentDataMarkers(content);
  const containerMaxWidth = isDocumentLike ? 'max-w-md' : 'w-full';
  const renderMarkdownSection = (markdown, isAnimating = false) => {
    if (!markdown) {
      return null;
    }

    return (
      <Streamdown
        className="prose prose-sm max-w-none dark:prose-invert text-foreground/90 dark:text-foreground/85
        prose-p:text-foreground/90 dark:prose-p:text-foreground/85
        prose-li:text-foreground/85 dark:prose-li:text-foreground/80
        prose-strong:text-foreground"
        animated={{ animation: 'fadeIn' }}
        isAnimating={isAnimating}
        plugins={{
          code,
        }}
        rehypePlugins={STREAMDOWN_REHYPE_PLUGINS}
        components={STREAMDOWN_COMPONENTS}
        shikiTheme={shikiTheme}
      >
        {markdown}
      </Streamdown>
    );
  };

  const handleDocumentPreview = useCallback(() => {
    if (!documentData) return;
    dispatch(
      openDocumentPreview({
        originalFile: {
          name:
            documentData.name ||
            documentData.metadata?.title ||
            documentData.metadata?.filename ||
            'Document',
          type: documentData.type || documentData.metadata?.type || 'application/pdf',
          data: documentData.data || documentData,
          size: documentData.size || documentData.metadata?.size || 0,
        },
        convertedData: documentData,
        showOriginal: false,
        documentType: documentData.metadata?.type || 'resume',
        documentTemplate: documentData.metadata?.template || 'professional',
      })
    );
    // The preview renders in the layout's left panel, which is collapsed to zero
    // width while the chat sidebar is full-width. Exit full-width so it's visible.
    if (isFullWidth) {
      closePan?.();
    }
  }, [dispatch, documentData, isFullWidth, closePan]);

  const handleDocumentDownload = useCallback(async () => {
    if (!documentData) return;
    try {
      await downloadPdf(
        documentData.data || documentData,
        documentData.metadata?.type || 'resume',
        documentData.metadata?.template || 'professional',
        documentData.name || documentData.metadata?.title || 'Document'
      );
    } catch (error) {
      console.error('Failed to download document:', error);
    }
  }, [documentData]);

  return (
    <div
      className={cn(
        'flex w-full animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out group',
        'justify-start'
      )}
    >
      <div className={cn('flex flex-col gap-1 mb-4', containerMaxWidth)}>
        <div className={wrapperClass}>
          {isError ? (
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
              <span>{content}</span>
            </div>
          ) : flowStatusMessage ? (
            <FlowStatusMessage status={flowStatusMessage.status} text={flowStatusMessage.text} />
          ) : documentData ? (
            <DocumentPreview
              documentData={documentData}
              onPreview={handleDocumentPreview}
              onDownload={handleDocumentDownload}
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
                {hasInlineSourcePlacements
                  ? sourceSections.map((section, index) => (
                      // Group each section with its own pill so the pill sits tucked
                      // at the end of that section (not floating below), with clear
                      // spacing before the next section. min-w-0 keeps it responsive.
                      <div key={`source-section-${index}`} className="mb-4 min-w-0 last:mb-0">
                        {renderMarkdownSection(section.content)}
                        {section.sources.length > 0 &&
                          openSources &&
                          !(
                            shouldHideSingleTrailingSectionSource &&
                            index === sourcedSectionIndexes[0]
                          ) && (
                            <SourceCitations
                              sources={section.sources}
                              labelVariant="first-source"
                              className="mt-1"
                            />
                          )}
                      </div>
                    ))
                  : renderMarkdownSection(revealedContent, shouldAnimateMarkdown)}
                {generatedImage && (
                  <GeneratedImagePreview
                    image={generatedImage}
                    onPreview={onGeneratedImagePreview}
                  />
                )}
              </div>
            </ImagePreviewProvider>
          )}
        </div>

        {showActions && !isStreaming && (
          // The aggregate "Sources" pill sits inline, right after the chat action
          // buttons; flex-wrap lets it drop to its own line on a narrow chat panel.
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
            <MessageActionBar
              message={message}
              isAgentMessage
              onEdit={onEdit}
              onRetry={onRetry}
              onShare={onShare}
              allMessages={allMessages}
              agentName={agentName}
            />
            {shouldShowAggregateSources && (
              <SourceCitations
                sources={allSources}
                onOpen={() => handleOpenSources(allSources)}
                labelVariant="aggregate"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
});

AgentMessageItem.propTypes = {
  message: PropTypes.shape({
    id: PropTypes.string,
    sender: PropTypes.oneOf(['user', 'agent']),
    role: PropTypes.oneOf(['user', 'assistant']),
    data: PropTypes.string,
    content: PropTypes.string,
    error: PropTypes.bool,
    metadata: PropTypes.object,
    model: PropTypes.string,
    fileAttachments: PropTypes.array,
  }).isRequired,
  isStreaming: PropTypes.bool,
  onEdit: PropTypes.func,
  onRetry: PropTypes.func,
  onShare: PropTypes.func,
  allMessages: PropTypes.array,
  agentName: PropTypes.string,
  showActions: PropTypes.bool,
  onImagePreview: PropTypes.func,
  onGeneratedImagePreview: PropTypes.func,
  onOpenSources: PropTypes.func,
};

export default AgentMessageItem;
