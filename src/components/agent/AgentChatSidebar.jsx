import { Eye, X } from 'lucide-react';
import PropTypes from 'prop-types';
import { useEffect, useMemo, useRef, useState } from 'react';

import AgentLoadingSvg from '@/assets/svg/agent-loading.svg';
import { AgentIcon } from '@/components/agent-icon';
import { ChatBotIcon } from '@/components/agent/ChatBotIcon';
import { FlowGenerationProgress } from '@/components/agent/FlowGenerationProgress';
import HumanApprovalCard from '@/components/agent/HumanApprovalCard';
import { ChatFooter } from '@/components/chat/ChatFooter';
import ChatContainer from '@/components/chat/ChatContainer';
import { ChatStreamer } from '@/components/chat/ChatStreamer';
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
import { setActiveAgent } from '@/redux/slices/chatSlice';
import { useFlowBuilderContext } from '@/components/flow-builder/useFlowBuilderContext';
import { useChatState } from '@/hooks/useChatState';
import { focusChatComposer } from '@/lib/focusChatComposer';
import { cn } from '@/lib/utils';
import { resumeFlowExecution } from '@/redux/thunks/flowChatThunk';
import { getAgentAvatar } from '@/utils/agent-assets';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { shouldShowHumanApprovalCard } from './approval-card-visibility';
import { getChatSidebarClasses, revokeBlobUrls, revokeMessageBlobUrls } from './utils';
import LoadingMessage from '../LoadingMessage';
import { useAgentSidebar, useHeaderActions } from '../app-layout';
import { useTranslation } from 'react-i18next';
import { loadChatSession } from '@/redux/thunks/chatSessionThunk';

import SeparatorIcon from '@/assets/svg/separator-icon.svg';

function showLeftPanel(isRpan, isMob) {
  if (isMob) {
    return !isRpan;
  }
  return true;
}

const QUICK_PROMPTS_TRANSITION_MS = 180;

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

  // Keep the Redux chat slice in sync with the effective conversation target.
  useEffect(() => {
    dispatch(
      setActiveAgent({
        agent: activeConversationAgent,
        flowId: flowBuilderCtx?.flowId ?? null,
      })
    );
  }, [activeConversationAgent, flowBuilderCtx?.flowId, dispatch]);

  const { chatState, actions } = useChatState();
  const authenticatedUserId = useAppSelector(
    (state) => state.auth?.user?.id || state.auth?.user?.user_id || state.auth?.user?.userId || null
  );
  const messages = useMemo(() => chatState?.messages ?? [], [chatState?.messages]);
  const status = chatState?.status ?? 'idle';
  const conversationId = chatState?.conversationId ?? null;
  const awaitingApproval = chatState?.flowExecution?.awaitingApproval ?? null;
  const flowGenerationEvents = useMemo(
    () => chatState?.flowExecution?.flowGenerationEvents ?? [],
    [chatState?.flowExecution?.flowGenerationEvents]
  );

  const isCreateFlowAgent =
    activeTab !== 'execute' && agent?.isFlow === true && agent?.flowChatMode === 'create';
  const approvalActionPending = chatState?.flowExecution?.approvalActionPending ?? null;
  const awaitingApprovalNodeDetails =
    (awaitingApproval?.nodeId &&
      chatState?.flowExecution?.nodeDetails?.[awaitingApproval.nodeId]) ||
    null;
  const awaitingApprovalNodeType =
    awaitingApproval?.nodeType || awaitingApprovalNodeDetails?.nodeType || '';
  const isHumanApprovalPending = awaitingApprovalNodeType === 'human_approval';
  const isApprovalActionPending =
    Boolean(approvalActionPending) &&
    String(approvalActionPending?.executionId || '').trim() ===
      String(awaitingApproval?.executionId || '').trim() &&
    String(approvalActionPending?.nodeId || '').trim() ===
      String(awaitingApproval?.nodeId || '').trim();
  const shouldRenderHumanApprovalCard = shouldShowHumanApprovalCard({
    awaitingApproval,
    awaitingApprovalNodeType,
    isApprovalActionPending,
  });
  const hasInlineHumanApprovalProgressStep = useMemo(() => {
    if (!shouldRenderHumanApprovalCard) return false;

    const approvalNodeId = String(awaitingApproval?.nodeId || '').trim();
    const approvalExecutionId = String(awaitingApproval?.executionId || '').trim();

    return messages.some((msg) => {
      if (msg?.model !== 'flow-progress') return false;
      const steps = Array.isArray(msg?.metadata?.steps) ? msg.metadata.steps : [];
      return steps.some((step) => {
        const nodeType = String(step?.nodeType || '')
          .replace(/[_-]+/g, ' ')
          .trim()
          .toLowerCase();
        if (nodeType !== 'human approval') return false;

        const stepNodeId = String(step?.nodeId || '').trim();
        const stepExecutionId = String(step?.executionId || step?.raw?.executionId || '').trim();
        if (approvalNodeId && stepNodeId && approvalNodeId !== stepNodeId) return false;
        if (approvalExecutionId && stepExecutionId && approvalExecutionId !== stepExecutionId) {
          return false;
        }

        return true;
      });
    });
  }, [
    awaitingApproval?.executionId,
    awaitingApproval?.nodeId,
    messages,
    shouldRenderHumanApprovalCard,
  ]);
  const approvalFollowKey = shouldRenderHumanApprovalCard
    ? [
        'approval',
        awaitingApproval?.executionId || '',
        awaitingApproval?.nodeId || '',
        awaitingApproval?.capturedAt || '',
        hasInlineHumanApprovalProgressStep ? 'inline' : 'fallback',
      ].join(':')
    : '';
  const approvalCardRef = useRef(null);

  const previewData = useAppSelector(selectPreviewData);
  const selectedFiles = useAppSelector(selectPreviewSelectedFiles);

  const quickPrompts = useMemo(
    () =>
      Array.isArray(activeConversationAgent?.quick_prompts)
        ? activeConversationAgent.quick_prompts
        : [],
    [activeConversationAgent?.quick_prompts]
  );
  const shouldShowQuickPrompts =
    quickPrompts.length > 0 &&
    messages.length === 0 &&
    status !== 'loading' &&
    status !== 'streaming';
  const [isQuickPromptsMounted, setIsQuickPromptsMounted] = useState(shouldShowQuickPrompts);
  const [isQuickPromptsVisible, setIsQuickPromptsVisible] = useState(shouldShowQuickPrompts);

  const userMessageCount = messages.filter((msg) => msg.sender === 'user').length;
  const { setLeftSidebarOpen } = useAgentSidebar();
  const { setHideAppHeader } = useHeaderActions();
  const isFlowContext = activeConversationAgent?.isFlow === true;
  const { t } = useTranslation('agent-chat', { keyPrefix: 'chatSidebar' });

  // Restore the latest persisted chat session when the active agent/flow changes.
  useEffect(() => {
    if (activeConversationAgent?.id) {
      dispatch(loadChatSession(activeConversationAgent));
    }
  }, [activeConversationAgent?.id, dispatch]);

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

  useEffect(() => {
    if (shouldShowQuickPrompts) {
      setIsQuickPromptsMounted(true);

      const animationFrame = window.requestAnimationFrame(() => {
        setIsQuickPromptsVisible(true);
      });

      return () => {
        window.cancelAnimationFrame(animationFrame);
      };
    }

    setIsQuickPromptsVisible(false);

    const timeoutId = window.setTimeout(() => {
      setIsQuickPromptsMounted(false);
    }, QUICK_PROMPTS_TRANSITION_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [shouldShowQuickPrompts]);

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

  // Cleanup preview URLs when component unmounts
  useEffect(() => {
    return () => {
      revokeMessageBlobUrls(messages);
      revokeBlobUrls(selectedFiles);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!activeConversationAgent) {
    return null;
  }

  const agentName = activeConversationAgent.name || 'Untitled agent';
  const avatar = getAgentAvatar(activeConversationAgent);
  const isSending = status === 'loading';

  const submitAwaitingApproval = (inputValue) => {
    if (!activeConversationAgent?.id || !awaitingApproval) {
      return;
    }

    if (isApprovalActionPending) {
      return;
    }

    actions.setCurrentQuery('');

    dispatch(
      resumeFlowExecution({
        agentId: activeConversationAgent.id,
        executionId: awaitingApproval.executionId,
        nodeId: awaitingApproval.nodeId,
        inputValue,
      })
    );
  };

  const handleApprove = () => {
    if (isApprovalActionPending) {
      return;
    }
    submitAwaitingApproval('approve');
  };

  const handleReject = () => {
    if (isApprovalActionPending) {
      return;
    }
    submitAwaitingApproval('reject');
  };

  const handleQuickPromptClick = (promptText) => {
    actions.setCurrentQuery(promptText);
    focusChatComposer();
  };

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

  const classes = getChatSidebarClasses(isExpanded, previewData, cn);
  const isVoiceFocusMode = false;

  return (
    <Group orientation="horizontal">
      <ChatStreamer />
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
            <div className={cn('flex h-full [container-type:size] [container-style:height]')}>
              <div className={cn(classes.contentWrapper, 'h-[100cqh] flex-1 min-w-0')}>
                <div className={cn(classes.chatSection)}>
                  <div className="relative flex-1 min-h-0 flex justify-center items-center flex-col w-full">
                    <ChatContainer
                      messages={messages}
                      status={status}
                      agentName={agentName}
                      emptyState={
                        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                          <div className="h-36 w-36">
                            <ChatBotIcon
                              aria-hidden="true"
                              className="h-[100%] w-32 text-muted-foreground"
                            />
                          </div>
                          <p className="text-sm font-medium">
                            {t('panelPlaceholder', { agentName })}
                          </p>
                        </div>
                      }
                      loadingIndicator={
                        <div className="flex w-full justify-start" role="status" aria-live="polite">
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <img
                              src={AgentLoadingSvg}
                              alt="Loading"
                              className="h-6 w-6"
                              aria-hidden="true"
                            />
                            <span className="font-medium text-muted-foreground">
                              <LoadingMessage userMessageCount={userMessageCount} />
                            </span>
                          </div>
                        </div>
                      }
                      className={cn(
                        'w-full transition-all duration-200 h-full py-4',
                        isVoiceFocusMode && 'pointer-events-none select-none blur-[3px] opacity-35'
                      )}
                      contentClassName={classes.contentContainer}
                      followKey={approvalFollowKey}
                      data-testid="agent-chat-messages"
                    />
                    {isCreateFlowAgent && flowGenerationEvents.length > 0 && (
                      <div className="flex w-full justify-start animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out">
                        <div className="w-full max-w-full">
                          <FlowGenerationProgress
                            events={flowGenerationEvents}
                            isStreaming={status === 'loading'}
                            onExecute={resolvedOnGeneratedFlowExecute}
                          />
                        </div>
                      </div>
                    )}
                    {shouldRenderHumanApprovalCard && !hasInlineHumanApprovalProgressStep && (
                      <div ref={approvalCardRef} className="w-full">
                        <HumanApprovalCard
                          disabled={isSending || isApprovalActionPending}
                          onApprove={handleApprove}
                          onReject={handleReject}
                        />
                      </div>
                    )}

                    {isQuickPromptsMounted && (
                      <div
                        className={cn(
                          'w-full overflow-hidden transition-[max-height,opacity,filter] duration-200 ease-out motion-reduce:transition-none',
                          isVoiceFocusMode &&
                            'pointer-events-none select-none blur-[3px] opacity-35',
                          isQuickPromptsVisible ? 'max-h-48 opacity-100' : 'max-h-0 opacity-0'
                        )}
                        aria-hidden={isVoiceFocusMode}
                      >
                        <div
                          className={cn(
                            classes.quickPromptsOuter,
                            'w-full transform transition-[transform,opacity] duration-200 ease-out motion-reduce:transform-none motion-reduce:transition-none',
                            isQuickPromptsVisible
                              ? 'translate-y-0 opacity-100'
                              : 'translate-y-3 opacity-0'
                          )}
                        >
                          <div className={classes.quickPromptsInner}>
                            <div className="flex flex-wrap gap-2">
                              {quickPrompts.map((prompt) => (
                                <button
                                  type="button"
                                  key={`${activeConversationAgent.id}-${prompt.label}`}
                                  onClick={() => handleQuickPromptClick(prompt.prompt)}
                                  data-testid="agent-quick-prompt"
                                  className="rounded-full border border-gray-500 px-3 py-1 text-xs text-muted-foreground"
                                >
                                  {prompt.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <ChatFooter />
                </div>
              </div>
            </div>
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
  onGeneratedFlowExecute: PropTypes.func,
};

export default AgentChatSidebar;
