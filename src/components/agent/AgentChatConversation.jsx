import PropTypes from 'prop-types';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import AgentLoadingSvg from '@/assets/svg/agent-loading.svg';
import { ChatBotIcon } from '@/components/agent/ChatBotIcon';
import { FlowGenerationProgress } from '@/components/agent/FlowGenerationProgress';
import HumanApprovalCard from '@/components/agent/HumanApprovalCard';
import { ChatFooter } from '@/components/chat/ChatFooter';
import ChatContainer from '@/components/chat/ChatContainer';
import { useChatStateField, useChatActions } from '@/hooks/useChatState';
import { useVaults } from '@/hooks/useVaults';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { useResizableLayout } from '@/hooks/use-resizable-layout';
import { focusChatComposer } from '@/lib/focusChatComposer';
import { cn } from '@/lib/utils';
import { setActiveAgent } from '@/redux/slices/chatSlice';
import { setPreviewData } from '@/redux/slices/documentPreviewSlice';
import { loadChatSession } from '@/redux/thunks/chatSessionThunk';
import { resumeFlowExecution } from '@/redux/thunks/flowChatThunk';
import { sendAgentMessage } from '@/redux/thunks/agentMessageThunk';
import { buildImagePreview, buildGeneratedImagePreview } from './utils';

import { shouldShowHumanApprovalCard } from './approval-card-visibility';
import { revokeMessageBlobUrls } from './utils';
import LoadingMessage from '../LoadingMessage';

const QUICK_PROMPTS_TRANSITION_MS = 180;

/**
 * Standalone, self-wired chat conversation. Given a resolved `agent`, it owns the
 * full conversation experience (messages, quick prompts, human-approval card,
 * flow-generation progress, streaming and the composer/footer) by wiring itself to
 * Redux via `useChatState()`. It is layout-agnostic: it ships neutral default
 * styling and accepts sidebar-specific layout classes via `className` /
 * `contentClassName` / `classNames`, so it can be plugged in anywhere.
 */
export function AgentChatConversation({
  agent,
  flowId = null,
  isCreateFlowAgent = false,
  onGeneratedFlowExecute = null,
  isVoiceFocusMode = false,
  emptyState,
  className,
  contentClassName,
  classNames = {},
}) {
  const dispatch = useAppDispatch();
  const { t } = useTranslation('agent-chat', { keyPrefix: 'chatSidebar' });
  const { isFullWidth, setPreview } = useResizableLayout();
  const isExpanded = isFullWidth || false;
  const authToken = useAppSelector((state) => state.auth?.token);

  // Keep the Redux chat slice in sync with this conversation's agent. This is what
  // makes the component pluggable: mounting it with an `agent` activates the
  // corresponding conversation state.
  useEffect(() => {
    dispatch(setActiveAgent({ agent, flowId }));
  }, [agent, flowId, dispatch]);

  // Use granular selectors to avoid re-rendering on unrelated chat state changes
  // (e.g. currentQuery typing). Only fields actually read here are selected.
  const messages = useChatStateField((chat) => chat?.messages ?? []);
  const status = useChatStateField((chat) => chat?.status ?? 'idle');
  const flowExecution = useChatStateField((chat) => chat?.flowExecution ?? {});
  const actions = useChatActions();
  const { vaults: allVaults } = useVaults();

  const awaitingApproval = flowExecution?.awaitingApproval ?? null;
  const flowGenerationEvents = useMemo(
    () => flowExecution?.flowGenerationEvents ?? [],
    [flowExecution?.flowGenerationEvents]
  );
  const approvalActionPending = flowExecution?.approvalActionPending ?? null;
  const awaitingApprovalNodeDetails =
    (awaitingApproval?.nodeId && flowExecution?.nodeDetails?.[awaitingApproval.nodeId]) || null;
  const awaitingApprovalNodeType =
    awaitingApproval?.nodeType || awaitingApprovalNodeDetails?.nodeType || '';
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

  const quickPrompts = useMemo(
    () => (Array.isArray(agent?.quick_prompts) ? agent.quick_prompts : []),
    [agent?.quick_prompts]
  );
  const shouldShowQuickPrompts =
    quickPrompts.length > 0 &&
    messages.length === 0 &&
    status !== 'loading' &&
    status !== 'streaming';
  const [isQuickPromptsMounted, setIsQuickPromptsMounted] = useState(shouldShowQuickPrompts);
  const [isQuickPromptsVisible, setIsQuickPromptsVisible] = useState(shouldShowQuickPrompts);

  const userMessageCount = messages.filter((msg) => msg.sender === 'user').length;

  // Restore the latest persisted chat session when the active agent changes.
  useEffect(() => {
    if (agent?.id) {
      dispatch(loadChatSession(agent));
    }
  }, [agent?.id, dispatch]);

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

  // Cleanup message preview URLs when the conversation unmounts.
  useEffect(() => {
    return () => {
      revokeMessageBlobUrls(messages);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEditMessage = useCallback(
    (message) => {
      const content =
        typeof message?.data === 'string'
          ? message.data
          : typeof message?.content === 'string'
            ? message.content
            : '';
      if (content) {
        actions.setCurrentQuery(content);
        focusChatComposer();
      }
    },
    [actions]
  );

  const handleRetryMessage = useCallback(
    (message) => {
      if (!message || message.sender !== 'agent') return;
      const idx = messages.findIndex((m) => m.id === message.id);
      if (idx <= 0) return;
      let prevUserMsg = null;
      for (let i = idx - 1; i >= 0; i--) {
        if (messages[i].sender === 'user') {
          prevUserMsg = messages[i];
          break;
        }
      }
      if (!prevUserMsg) return;
      const retryText =
        typeof prevUserMsg.data === 'string'
          ? prevUserMsg.data
          : typeof prevUserMsg.content === 'string'
            ? prevUserMsg.content
            : '';
      if (!retryText) return;
      const previousFileAttachments = Array.isArray(prevUserMsg.fileAttachments)
        ? prevUserMsg.fileAttachments
        : [];
      const retryFileMetadataIds = previousFileAttachments
        .map((attachment) => attachment?.fileMetadataId)
        .filter(Boolean);
      dispatch(
        sendAgentMessage({
          agent,
          agentId: agent?.id,
          message: retryText,
          files: [],
          fileAttachments: previousFileAttachments.length > 0 ? previousFileAttachments : undefined,
          fileMetadataIds: retryFileMetadataIds.length > 0 ? retryFileMetadataIds : null,
        })
      );
    },
    [messages, agent, dispatch]
  );

  const handleShareMessage = useCallback(() => {
    toast.success('Message link copied to clipboard');
  }, []);

  const handleImagePreview = useCallback(
    async ({ src, alt, mimeType, blob } = {}) => {
      const result = await buildImagePreview({
        src,
        alt,
        mimeType,
        blob,
        token: authToken,
        isDev: import.meta.env.DEV,
      });

      if (!result.success) {
        toast.error(result.error.title, {
          description: result.error.description,
        });
        return;
      }

      dispatch(setPreviewData(result.data));
      setPreview?.();
    },
    [authToken, dispatch, setPreview]
  );

  const handleGeneratedImagePreview = useCallback(
    async ({ image, blob } = {}) => {
      const result = await buildGeneratedImagePreview({
        image,
        blob,
        token: authToken,
        isDev: import.meta.env.DEV,
      });

      if (!result.success) {
        toast.error(result.error.title, {
          description: result.error.description,
        });
        return;
      }

      dispatch(setPreviewData(result.data));
      setPreview?.();
    },
    [authToken, dispatch, setPreview]
  );

  if (!agent) {
    return null;
  }

  const agentName = agent.name || 'Untitled agent';
  const isSending = status === 'loading';

  const submitAwaitingApproval = (inputValue) => {
    if (!agent?.id || !awaitingApproval) {
      return;
    }

    if (isApprovalActionPending) {
      return;
    }

    actions.setCurrentQuery('');

    dispatch(
      resumeFlowExecution({
        agentId: agent.id,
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
    const bracePattern = /\{\{([A-Z_][A-Z0-9_]*)\}\}/g;
    const slashPattern = /\/([A-Z_][A-Z0-9_]+)/g;

    const mentionedVars = new Set();
    let match;

    while ((match = bracePattern.exec(promptText)) !== null) {
      mentionedVars.add(match[1]);
    }
    while ((match = slashPattern.exec(promptText)) !== null) {
      mentionedVars.add(match[1]);
    }

    if (mentionedVars.size > 0 && Array.isArray(allVaults) && allVaults.length > 0) {
      const existingVaultKeys = new Set(allVaults.map((v) => v.key));
      const missingVars = Array.from(mentionedVars).filter(
        (varName) => !existingVaultKeys.has(varName)
      );

      if (missingVars.length > 0) {
        if (missingVars.length === mentionedVars.size) {
          toast.warning(
            'No vault variables in the selected prompt exist. Please create them in the Vault before using this prompt.',
            { duration: 5000 }
          );
        } else {
          const varList = missingVars.join(', ');
          const message =
            missingVars.length === 1
              ? `Vault variable "${varList}" does not exist. Please create it in the Vault before using this prompt.`
              : `Vault variables (${varList}) do not exist. Please create them in the Vault before using this prompt.`;
          toast.warning(message, { duration: 5000 });
        }
      }
    }

    actions.setCurrentQuery(promptText);
    focusChatComposer();
  };

  return (
    <>
      <div className={cn('flex h-full [container-type:size] [container-style:height]', className)}>
        <div
          className={cn(
            'flex flex-1 min-h-0 overflow-hidden flex-col',
            classNames.contentWrapper,
            'h-[100cqh] flex-1 min-w-0'
          )}
        >
          <div className={cn('flex flex-1 flex-col overflow-hidden', classNames.chatSection)}>
            <div className="relative flex-1 min-h-0 flex justify-center items-center flex-col w-full">
              <ChatContainer
                messages={messages}
                status={status}
                agentName={agentName}
                onEdit={handleEditMessage}
                onRetry={handleRetryMessage}
                onShare={handleShareMessage}
                showActions={!isVoiceFocusMode}
                onImagePreview={handleImagePreview}
                onGeneratedImagePreview={handleGeneratedImagePreview}
                emptyState={
                  emptyState ?? (
                    <div
                      className={cn(
                        'flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground',
                        isExpanded && 'max-w-3xl mx-auto'
                      )}
                    >
                      <div className="h-36 w-36">
                        <ChatBotIcon
                          aria-hidden="true"
                          className="h-[100%] w-32 text-muted-foreground"
                        />
                      </div>
                      <p className="text-sm font-medium">{t('panelPlaceholder', { agentName })}</p>
                    </div>
                  )
                }
                loadingIndicator={
                  <div
                    className={cn('flex w-full justify-start', isExpanded && 'max-w-3xl mx-auto')}
                    role="status"
                    aria-live="polite"
                  >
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
                contentClassName={contentClassName}
                followKey={approvalFollowKey}
                messageWrapperClassName={isExpanded ? 'max-w-3xl mx-auto' : undefined}
              />
              {isCreateFlowAgent && flowGenerationEvents.length > 0 && (
                <div
                  className={cn(
                    'flex w-full justify-start animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out',
                    isExpanded && 'max-w-3xl mx-auto'
                  )}
                >
                  <div className="w-full max-w-full">
                    <FlowGenerationProgress
                      events={flowGenerationEvents}
                      isStreaming={status === 'loading'}
                      onExecute={onGeneratedFlowExecute}
                    />
                  </div>
                </div>
              )}

              {shouldRenderHumanApprovalCard && !hasInlineHumanApprovalProgressStep && (
                <div
                  ref={approvalCardRef}
                  className={cn('w-full', isExpanded && 'max-w-3xl mx-auto')}
                >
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
                    isVoiceFocusMode && 'pointer-events-none select-none blur-[3px] opacity-35',
                    isQuickPromptsVisible ? 'max-h-48 opacity-100' : 'max-h-0 opacity-0'
                  )}
                  aria-hidden={isVoiceFocusMode}
                >
                  <div
                    className={cn(
                      classNames.quickPromptsOuter,
                      'w-full transform transition-[transform,opacity] duration-200 ease-out motion-reduce:transform-none motion-reduce:transition-none',
                      isQuickPromptsVisible
                        ? 'translate-y-0 opacity-100'
                        : 'translate-y-3 opacity-0'
                    )}
                  >
                    <div className={classNames.quickPromptsInner}>
                      <div className="flex flex-wrap gap-2">
                        {quickPrompts.map((prompt) => (
                          <button
                            type="button"
                            key={`${agent.id}-${prompt.label}`}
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
    </>
  );
}

AgentChatConversation.propTypes = {
  agent: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    name: PropTypes.string,
    quick_prompts: PropTypes.array,
    isFlow: PropTypes.bool,
    flowChatMode: PropTypes.string,
  }),
  flowId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  isCreateFlowAgent: PropTypes.bool,
  onGeneratedFlowExecute: PropTypes.func,
  isVoiceFocusMode: PropTypes.bool,
  emptyState: PropTypes.node,
  className: PropTypes.string,
  contentClassName: PropTypes.string,
  classNames: PropTypes.shape({
    contentWrapper: PropTypes.string,
    chatSection: PropTypes.string,
    quickPromptsOuter: PropTypes.string,
    quickPromptsInner: PropTypes.string,
  }),
};

export default memo(AgentChatConversation);
