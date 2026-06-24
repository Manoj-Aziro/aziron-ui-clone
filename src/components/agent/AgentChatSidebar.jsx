import { Eye, X } from 'lucide-react';
import PropTypes from 'prop-types';
import { useEffect, useMemo } from 'react';

import { AgentIcon } from '@/components/agent-icon';
import { AgentChatConversation } from '@/components/agent/AgentChatConversation';
import DocumentViewer from '@/components/document/DocumentViewer';
import { SidebarRight } from '@/components/sidebar-right';
import { Button } from '@/components/ui/button';
import { useIsMobile } from '@/hooks/use-mobile';
import { useResizableLayout } from '@/hooks/use-resizable-layout';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { selectSelectedNode } from '@/redux/slices/flowBuilderSlice';
import {
  closeDocumentPreview,
  clearSelectedFiles,
  selectPreviewData,
  selectPreviewSelectedFiles,
} from '@/redux/slices/documentPreviewSlice';
import { useFlowBuilderContext } from '@/components/flow-builder/useFlowBuilderContext';
import { cn } from '@/lib/utils';
import { getAgentAvatar } from '@/utils/agent-assets';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { getChatSidebarClasses, revokeBlobUrls } from './utils';
import { useAgentSidebar, useHeaderActions } from '../app-layout';

import SeparatorIcon from '@/assets/svg/separator-icon.svg';

function showLeftPanel(isRpan, isMob) {
  if (isMob) {
    return !isRpan;
  }
  return true;
}

export function AgentChatSidebar({
  agent,
  executeAgent = null,
  activeTab = 'chat',
  onActiveTabChange,
  enableExecuteTab = false,
  onClose,
  selectedNode,
  currentExecutingNode,
  handleUpdateNode,
  onGeneratedFlowExecute,
  flowContext,
  onSelectedNodeChange,
  ...props
}) {
  const { onToggle, closePan, isFullWidth } = useResizableLayout();
  const isMob = useIsMobile(1024);

  // Use isFullWidth from useResizableLayout context as the source of truth for expansion state
  const isExpanded = isFullWidth || false;
  const dispatch = useAppDispatch();

  // Resolve flow-specific props from FlowBuilderContext when not provided directly.
  // useFlowBuilderContext() returns null outside a flow page, so this is safe for
  // Agents.jsx / Marketplace.jsx which don't wrap with FlowModeProvider.
  const flowBuilderCtx = useFlowBuilderContext();
  const _reduxSelectedNode = useAppSelector(selectSelectedNode);
  const resolvedFlowContext = flowContext ?? flowBuilderCtx?.flowContext ?? null;
  const resolvedSelectedNode =
    selectedNode !== undefined ? selectedNode : flowBuilderCtx !== null ? _reduxSelectedNode : null;
  const resolvedCurrentExecutingNode =
    currentExecutingNode ?? resolvedFlowContext?.currentExecutingNode ?? null;
  const resolvedHandleUpdateNode = handleUpdateNode ?? resolvedFlowContext?.onUpdateNode ?? null;
  const resolvedOnGeneratedFlowExecute =
    onGeneratedFlowExecute ?? flowBuilderCtx?.onGeneratedFlowExecute ?? null;
  const showExecuteTab =
    enableExecuteTab &&
    agent?.isFlow === true &&
    agent?.flowChatMode === 'create' &&
    Boolean(executeAgent?.id);
  const activeConversationAgent = activeTab === 'execute' && showExecuteTab ? executeAgent : agent;

  const isCreateFlowAgent =
    activeTab !== 'execute' && agent?.isFlow === true && agent?.flowChatMode === 'create';

  const authenticatedUserId = useAppSelector(
    (state) => state.auth?.user?.id || state.auth?.user?.user_id || state.auth?.user?.userId || null
  );

  const previewData = useAppSelector(selectPreviewData);
  const selectedFiles = useAppSelector(selectPreviewSelectedFiles);

  const { setLeftSidebarOpen } = useAgentSidebar();
  const { setHideAppHeader } = useHeaderActions();
  const isFlowContext = activeConversationAgent?.isFlow === true;

  useEffect(() => {
    if (activeTab === 'execute' && !showExecuteTab && typeof onActiveTabChange === 'function') {
      onActiveTabChange('chat');
    }
  }, [activeTab, onActiveTabChange, showExecuteTab]);

  useEffect(() => {
    const shouldHideAppHeader = isExpanded && !isFlowContext;

    setHideAppHeader(shouldHideAppHeader);

    return () => {
      setHideAppHeader(false);
    };
  }, [isExpanded, isFlowContext, setHideAppHeader]);

  // Automatically collapse/expand left sidebar based on preview state
  useEffect(() => {
    if (previewData && isExpanded) {
      setLeftSidebarOpen(false);
    }
  }, [previewData, isExpanded, setLeftSidebarOpen]);

  // Reset document preview when the conversation target changes.
  useEffect(() => {
    dispatch(closeDocumentPreview());
    dispatch(clearSelectedFiles());
  }, [activeConversationAgent?.id, authenticatedUserId, dispatch]);

  // Cleanup preview file URLs when component unmounts.
  useEffect(() => {
    return () => {
      revokeBlobUrls(selectedFiles);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const classes = useMemo(
    () => getChatSidebarClasses(isExpanded, previewData, cn),
    [isExpanded, previewData]
  );

  if (!activeConversationAgent) {
    return null;
  }

  const agentName = activeConversationAgent.name || 'Untitled agent';
  const avatar = getAgentAvatar(activeConversationAgent);

  const isPreviewEnabled = Boolean(
    activeConversationAgent?.isPreview ?? activeConversationAgent?.is_preview
  );

  const headerContent = (
    <>
      <AgentIcon avatar={avatar} />
      <div className="flex min-w-0 flex-col">
        <span
          data-testid="agent-chat-header-name"
          className="text-sm font-semibold text-foreground max-w-[180px] truncate"
        >
          {agentName}
        </span>
      </div>
    </>
  );

  const headerActions =
    !isExpanded && isPreviewEnabled ? (
      <Button
        variant="outline"
        size="sm"
        type="button"
        onClick={() => onToggle?.()}
        aria-label="Show preview"
        className="gap-2"
      >
        <Eye className="h-4 w-4" />
      </Button>
    ) : null;

  return (
    <Group orientation="horizontal">
      {previewData && (
        <>
          <Panel defaultSize="70%">
            <div className="h-full">
              <div className={classes.previewPanel}>
                {/* Header with close button */}
                <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
                  <h2 className="text-lg font-semibold">
                    {previewData?.showOriginal ? 'Original Document' : 'Converted Document'}
                  </h2>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => dispatch(closeDocumentPreview())}
                    aria-label="Close preview"
                  >
                    <X className="h-5 w-5" />
                  </Button>
                </div>
                {/* Document Viewer */}
                <div className="flex-1 overflow-hidden">
                  <DocumentViewer
                    file={previewData?.originalFile}
                    convertedData={previewData?.convertedData}
                    showOriginal={previewData?.showOriginal}
                    documentType={previewData?.documentType}
                    documentTemplate={previewData?.documentTemplate}
                  />
                </div>
              </div>
            </div>
          </Panel>

          <Separator className={cn('justify-center items-center', isMob ? 'hidden' : 'flex ')}>
            <img src={SeparatorIcon} alt="separator-icon" />
          </Separator>
        </>
      )}

      {showLeftPanel(previewData, isMob) && (
        <Panel defaultSize="30%" minSize="30%" maxSize="50%">
          <SidebarRight
            isExpanded={isExpanded}
            onClose={() => {
              dispatch(closeDocumentPreview());
              closePan();
              onClose();
            }}
            onToggleExpand={() => {
              onToggle();
              dispatch(closeDocumentPreview());
            }}
            headerContent={headerContent}
            headerActions={headerActions}
            showHeader={!isFlowContext}
            floatingCloseIcon={isFlowContext}
            selectedNode={resolvedSelectedNode}
            currentExecutingNode={resolvedCurrentExecutingNode}
            handleUpdateNode={resolvedHandleUpdateNode}
            activeTab={activeTab}
            onActiveTabChange={onActiveTabChange}
            chatTabLabel={showExecuteTab ? 'Create / Update' : 'Chat'}
            showExecuteTab={showExecuteTab}
            flowContext={resolvedFlowContext}
            onSelectedNodeChange={onSelectedNodeChange}
            {...props}
          >
            <AgentChatConversation
              agent={activeConversationAgent}
              flowId={flowBuilderCtx?.flowId ?? null}
              isCreateFlowAgent={isCreateFlowAgent}
              onGeneratedFlowExecute={resolvedOnGeneratedFlowExecute}
              contentClassName={classes.contentContainer}
              classNames={{
                contentWrapper: classes.contentWrapper,
                chatSection: classes.chatSection,
                quickPromptsOuter: classes.quickPromptsOuter,
                quickPromptsInner: classes.quickPromptsInner,
              }}
            />
          </SidebarRight>
        </Panel>
      )}
    </Group>
  );
}

AgentChatSidebar.propTypes = {
  agent: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    name: PropTypes.string,
    quick_prompts: PropTypes.array,
    isPreview: PropTypes.bool,
    is_preview: PropTypes.bool,
    isFlow: PropTypes.bool,
    flowChatMode: PropTypes.string,
  }).isRequired,
  executeAgent: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    name: PropTypes.string,
    quick_prompts: PropTypes.array,
    isPreview: PropTypes.bool,
    is_preview: PropTypes.bool,
    isFlow: PropTypes.bool,
    flowChatMode: PropTypes.string,
  }),
  activeTab: PropTypes.string,
  onActiveTabChange: PropTypes.func,
  enableExecuteTab: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  selectedNode: PropTypes.object,
  currentExecutingNode: PropTypes.object,
  handleUpdateNode: PropTypes.func,
  onGeneratedFlowExecute: PropTypes.func,
  flowContext: PropTypes.object,
  onSelectedNodeChange: PropTypes.func,
};

export default AgentChatSidebar;
