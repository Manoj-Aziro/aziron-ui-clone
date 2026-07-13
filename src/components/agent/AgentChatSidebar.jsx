import { Eye } from 'lucide-react';
import PropTypes from 'prop-types';
import { useEffect, useMemo } from 'react';

import { AgentIcon } from '@/components/agent-icon';
import { AgentChatConversation } from '@/components/agent/AgentChatConversation';
import { SidebarRight } from '@/components/sidebar-right';
import { Button } from '@/components/ui/button';
import { useResizableLayout } from '@/hooks/use-resizable-layout';
import { useAppSelector } from '@/hooks/useRedux';
import { selectSelectedNode } from '@/redux/slices/flowBuilderSlice';
import { selectVoicePanelOpen } from '@/redux/slices/voiceUiSlice';
import { useFlowBuilderContext } from '@/components/flow-builder/useFlowBuilderContext';
import { cn } from '@/lib/utils';
import { getAgentAvatar } from '@/utils/agent-assets';
import { getChatSidebarClasses } from './utils';
import { useHeaderActions } from '../app-layout';
import { SidebarContent } from '../ui/sidebar';

/**
 * AgentChatSidebar's single responsibility is the right-hand chat sidebar:
 * the SidebarRight chrome (header / tabs / expand-collapse) wrapping the
 * standalone AgentChatConversation. It owns no resize layout and no document
 * preview — the hosting view (e.g. Agents.jsx) is responsible for the overall
 * layout (which panel shows the list vs. the document preview).
 */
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

  // Use isFullWidth from useResizableLayout context as the source of truth for expansion state
  const isExpanded = isFullWidth || false;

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

  const { setHideAppHeader } = useHeaderActions();
  const isFlowContext = activeConversationAgent?.isFlow === true;

  const voicePanelOpen = useAppSelector(selectVoicePanelOpen);
  const isVoiceFocusMode = voicePanelOpen;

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

  const classes = useMemo(() => getChatSidebarClasses(isExpanded, false, cn), [isExpanded]);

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
    <SidebarRight
      isExpanded={isExpanded}
      onClose={() => {
        closePan();
        onClose?.();
      }}
      onToggleExpand={onToggle}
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
      <SidebarContent
        className={cn('w-full transition-all duration-200 h-full py-4')}
        data-testid="agent-chat-messages"
      >
        <AgentChatConversation
          agent={activeConversationAgent}
          flowId={flowBuilderCtx?.flowId ?? null}
          isCreateFlowAgent={isCreateFlowAgent}
          onGeneratedFlowExecute={resolvedOnGeneratedFlowExecute}
          contentClassName={classes.contentContainer}
          isVoiceFocusMode={isVoiceFocusMode}
          classNames={{
            contentWrapper: classes.contentWrapper,
            chatSection: classes.chatSection,
            quickPromptsOuter: classes.quickPromptsOuter,
            quickPromptsInner: classes.quickPromptsInner,
          }}
        />
      </SidebarContent>
    </SidebarRight>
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
