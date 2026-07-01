import {
  AlertCircle,
  Database,
  Download,
  ChevronDown,
  Eye,
  History,
  Loader2,
  Paperclip,
  Plus,
  Send,
  Square,
  X,
} from 'lucide-react';
import PropTypes from 'prop-types';
import { Activity, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import AgentLoadingSvg from '@/assets/svg/agent-loading.svg';
import { AgentIcon } from '@/components/agent-icon';
import { ChatBotIcon } from '@/components/agent/ChatBotIcon';
import { SaveToKnowledgeHubSection } from '@/components/agent/SaveToKnowledgeHubSection';
import { ChatStatusAccordion } from '@/components/agent/ChatStatusAccordion';
import { FlowGenerationProgress } from '@/components/agent/FlowGenerationProgress';
import { CustomMentionsEditor } from '@/components/agent/CustomMentionsEditor';
import FilePreviewThumbnail from '@/components/agent/FilePreviewThumbnail';
import { AgentContextCard } from '@/components/agent/AgentContextCard';
import { useAgentContexts } from '@/hooks/useAgentContexts';
import HumanApprovalCard from '@/components/agent/HumanApprovalCard';
import ChatMessageItem from '@/components/chat/ChatMessageItem';
import { PromptEnhanceButton } from '@/components/chat/PromptEnhanceButton';
import DocumentViewer from '@/components/document/DocumentViewer';
import FileUploadPreview from '@/components/file-upload-preview';
import { SidebarRight } from '@/components/sidebar-right';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SidebarContent, SidebarFooter } from '@/components/ui/sidebar';
import { ALLOWED_FILE_EXTENSIONS, ALLOWED_FILE_TYPES } from '@/constants';
import { useVoiceRealtime as useVoiceConversation } from '@/hooks/use-voice-realtime';
import { VoiceMicButton } from '@/components/voice/VoiceMicButton';
import { useIsMobile } from '@/hooks/use-mobile';
import { useResizableLayout } from '@/hooks/use-resizable-layout';
import { useVaults } from '@/hooks/useVaults';
import { useSelector } from 'react-redux';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { selectSelectedNode } from '@/redux/slices/flowBuilderSlice';
import { useFlowBuilderContext } from '@/components/flow-builder/useFlowBuilderContext';
import { useChatState } from '@/hooks/useChatState';
import { cn } from '@/lib/utils';
import { resumeFlowExecution } from '@/redux/slices/flowChatSlice';
import { uploadAgentFiles, checkFilesStatus } from '@/redux/thunks/fileThunk';
import { fileRegistry } from '@/redux/slices/chat/fileRegistry';
import { getConversationDetail, getConversationHistory } from '@/services/apiService';
import fileUploadService from '@/services/fileUploadService';
import { validateFile } from '@/utils';
import { getAgentAvatar } from '@/utils/agent-assets';
import { composeEnhancePayload, modelPart } from '@/lib/promptEnhancement';
import { downloadPdf } from '@/utils/download-util';
import {
  downloadConversation,
  downloadHistoryConversation,
} from '@/utils/conversation-download-util';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { shouldShowHumanApprovalCard } from './approval-card-visibility';
import {
  anyTrue,
  buildGeneratedImagePreview,
  buildImagePreview,
  calculateTotalFileSize,
  getChatSidebarClasses,
  handleFileDrop,
  handleFilePreview,
  MAX_FILE_SIZE_MB,
  MAX_FILES_PER_UPLOAD,
  revokeBlobUrls,
  revokeMessageBlobUrls,
  validateFileSize,
} from './utils';
import {
  normalizeConversationMessages,
  processConversationHistory,
} from '@/utils/conversation-util';
import {
  buildDocumentPreviewPayload,
  normalizePreviewContent,
} from '@/redux/slices/chat/preview-utils';
import { VITAL_EVENTS_GROUPS } from '../../constants';
import LoadingMessage from '../LoadingMessage';
import { useAgentSidebar, useHeaderActions } from '../app-layout';
import { useTranslation } from 'react-i18next';
import { VoiceSettingsControl } from '../voice/VoiceSettingsControl';
import { VoiceSessionCompact } from '../voice/VoiceSessionCompact';
import WebSearchToggle from '@/components/dashboard/web-search-toggle';
import apiClient from '@/lib/apiClient';

import { sendAgentMessage } from '../../redux/thunks/agentMessageThunk';
import { resumeAgentHumanInput } from '../../redux/thunks/agentResumeThunk';
import { sendFlowMessage } from '../../redux/thunks/flowChatThunk';
import { convertFilesToBase64 } from '@/redux/thunks/fileThunk';
import { useStickToBottomContext } from '@/hooks/use-stick-to-bottom';
import StickToBottom from '../stick-to-bottom';
import { useAgentUploadRehydration } from '@/hooks/useAgentUploadRehydration';
import { useFileStatusPoller } from '@/hooks/useFileStatusPoller';

function showLeftPanel(isRpan, isMob) {
  if (isMob) {
    if (isRpan) {
      return false;
    } else {
      return true;
    }
  } else {
    return true;
  }
}

const getFlowVariableValue = (variable) =>
  variable?.value ?? variable?.default_value ?? variable?.defaultValue ?? '';

const hasMissingRequiredFlowVariables = (variables) =>
  (Array.isArray(variables) ? variables : []).some((variable) => {
    if (!variable?.required) return false;
    const value = getFlowVariableValue(variable);
    return value === undefined || value === null || (typeof value === 'string' && !value.trim());
  });

// Helper function to extract reasoning from thinking event content
export function extractReasoning(content) {
  if (!content || typeof content !== 'string') {
    return content;
  }

  try {
    // Try to find JSON block in the content
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch && jsonMatch[1]) {
      const parsed = JSON.parse(jsonMatch[1].trim());
      if (parsed.reasoning) {
        return parsed.reasoning;
      }
    }

    // Try to find JSON object directly
    const objectMatch = content.match(/\{[\s\S]*\}/);
    if (objectMatch) {
      const parsed = JSON.parse(objectMatch[0]);
      if (parsed.reasoning) {
        return parsed.reasoning;
      }
    }
  } catch (error) {
    // If parsing fails, return original content
    console.debug('Failed to extract reasoning from content:', error);
  }

  return content;
}

// Helper function to group important streaming events by user message and event type
// Group events by their association with a user message and event type
export function groupImportantEvents(messages) {
  const result = [];
  let currentUserMessageIndex = -1;
  const eventGroupsByMessage = {}; // Structure: { messageIndex: { eventType: [events] } }

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];

    if (msg.sender === 'user') {
      currentUserMessageIndex = i;
      result.push({ ...msg, originalIndex: i });
      continue;
    }

    const isThinkingEvent =
      msg.sender === 'agent' &&
      msg.model === 'stream-event' &&
      (msg.metadata?.eventType === 'thinking' || msg.metadata?.eventType === 'agent_thinking');

    const isToolExecutionEvent =
      msg.sender === 'agent' &&
      msg.model === 'stream-event' &&
      (msg.metadata?.eventType === 'tool_execution_start' ||
        msg.metadata?.eventType === 'tool_execution_complete');

    let eventType;
    if (isThinkingEvent) {
      eventType = VITAL_EVENTS_GROUPS.REASONING;
    } else if (isToolExecutionEvent) {
      eventType = VITAL_EVENTS_GROUPS.TOOL_CALL;
    } else {
      eventType = VITAL_EVENTS_GROUPS.AGENT_ANSWER;
    }

    if (eventType === VITAL_EVENTS_GROUPS.AGENT_ANSWER) {
      result.push(msg);
      continue;
    }

    if (!eventGroupsByMessage[currentUserMessageIndex]) {
      eventGroupsByMessage[currentUserMessageIndex] = {};
    }
    if (!eventGroupsByMessage[currentUserMessageIndex][eventType]) {
      eventGroupsByMessage[currentUserMessageIndex][eventType] = [];
    }
    eventGroupsByMessage[currentUserMessageIndex][eventType].push(msg);
  }

  const finalResult = [];
  for (let i = 0; i < result.length; i++) {
    const currentMsg = result[i];
    const { originalIndex, ...msgWithoutIndex } = currentMsg;
    const messageIndex = originalIndex;

    finalResult.push(msgWithoutIndex);

    if (currentMsg.sender === 'user' && eventGroupsByMessage[messageIndex]) {
      if (eventGroupsByMessage[messageIndex][VITAL_EVENTS_GROUPS.REASONING]) {
        const thinkingEvents = eventGroupsByMessage[messageIndex][VITAL_EVENTS_GROUPS.REASONING];
        finalResult.push({
          type: `${VITAL_EVENTS_GROUPS.REASONING}-group`,
          eventType: VITAL_EVENTS_GROUPS.REASONING,
          id: `${VITAL_EVENTS_GROUPS.REASONING}-group-${messageIndex}-${thinkingEvents[0].id}`,
          eventGroupSteps: thinkingEvents.map((step) => ({
            id: step.id,
            content: extractReasoning(step.data),
            timestamp: step.metadata?.timestamp,
          })),
        });
      }

      if (eventGroupsByMessage[messageIndex][VITAL_EVENTS_GROUPS.TOOL_CALL]) {
        const toolEvents = eventGroupsByMessage[messageIndex][VITAL_EVENTS_GROUPS.TOOL_CALL];

        const groupedByToolName = [];
        let currentGroup = null;

        toolEvents.forEach((step) => {
          const eventType = step.metadata?.eventType;
          const toolName = step.metadata?.tool_name || 'tool';

          if (eventType === 'tool_execution_start') {
            if (currentGroup && currentGroup.toolName === toolName) {
              currentGroup.steps.push(step);
            } else {
              if (currentGroup) {
                groupedByToolName.push(currentGroup);
              }
              currentGroup = { toolName, steps: [step] };
            }
            return;
          }

          if (eventType === 'tool_execution_complete') {
            if (currentGroup && currentGroup.toolName === toolName) {
              currentGroup.steps.push(step);
            } else {
              if (currentGroup) {
                groupedByToolName.push(currentGroup);
              }
              currentGroup = { toolName, steps: [step] };
            }
            return;
          }

          if (currentGroup) {
            groupedByToolName.push(currentGroup);
            currentGroup = null;
          }
        });

        if (currentGroup) {
          groupedByToolName.push(currentGroup);
        }

        const allToolSteps = [];

        groupedByToolName.forEach((group) => {
          const startEvents = group.steps.filter(
            (s) => s.metadata?.eventType === 'tool_execution_start'
          );
          const completeEvents = group.steps.filter(
            (s) => s.metadata?.eventType === 'tool_execution_complete'
          );

          if (completeEvents.length > 0) {
            const combinedData = [];
            let hasNonJsonContent = false;
            const allContents = [];

            completeEvents.forEach((step) => {
              allContents.push(
                typeof step.data === 'string' ? step.data : JSON.stringify(step.data ?? '')
              );

              try {
                let contentToParse = step.data;
                if (typeof contentToParse === 'string' && contentToParse.includes('```')) {
                  const jsonMatch = contentToParse.match(/```(?:json)?\s*([\s\S]*?)```/);
                  if (jsonMatch && jsonMatch[1]) {
                    contentToParse = jsonMatch[1].trim();
                  }
                }

                const parsed = JSON.parse(contentToParse);
                combinedData.push(parsed);
              } catch {
                hasNonJsonContent = true;
              }
            });

            let content;
            if (hasNonJsonContent) {
              content = allContents.join('\n\n---\n\n');
            } else {
              const formattedJson = JSON.stringify(
                combinedData.length === 1 ? combinedData[0] : combinedData,
                null,
                2
              );
              content = `\`\`\`json\n${formattedJson}\n\`\`\``;
            }

            allToolSteps.push({
              id: completeEvents[0].id,
              title: `${group.toolName} executed`,
              content,
              eventType: 'tool_execution_complete',
              timestamp: completeEvents[0].metadata?.timestamp,
            });
          } else if (startEvents.length > 0) {
            allToolSteps.push({
              id: startEvents[0].id,
              title: group.toolName,
              content: undefined,
              eventType: 'tool_execution_start',
              timestamp: startEvents[0].metadata?.timestamp,
            });
          }
        });

        if (allToolSteps.length > 0) {
          finalResult.push({
            type: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group`,
            eventType: VITAL_EVENTS_GROUPS.TOOL_CALL,
            id: `${VITAL_EVENTS_GROUPS.TOOL_CALL}-group-${messageIndex}`,
            eventGroupSteps: allToolSteps,
          });
        }
      }
    }
  }

  return finalResult;
}

const QUICK_PROMPTS_TRANSITION_MS = 180;
const MIN_EDITOR_HEIGHT = 50;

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
  const { onToggle, setPreview, closePan, isFullWidth } = useResizableLayout();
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
  const resolvedFlowContextRef = useRef(resolvedFlowContext);
  resolvedFlowContextRef.current = resolvedFlowContext;
  const resolvedSelectedNode =
    selectedNode !== undefined ? selectedNode : flowBuilderCtx !== null ? _reduxSelectedNode : null;
  const resolvedCurrentExecutingNode =
    currentExecutingNode ?? resolvedFlowContext?.currentExecutingNode ?? null;
  const resolvedHandleUpdateNode = handleUpdateNode ?? resolvedFlowContext?.onUpdateNode ?? null;
  const resolvedFlowVariables = useMemo(
    () =>
      Array.isArray(resolvedFlowContext?.flowVariables) ? resolvedFlowContext.flowVariables : [],
    [resolvedFlowContext?.flowVariables]
  );
  const resolvedOnGeneratedFlowExecute =
    onGeneratedFlowExecute ?? flowBuilderCtx?.onGeneratedFlowExecute ?? null;
  const showExecuteTab =
    enableExecuteTab &&
    agent?.isFlow === true &&
    agent?.flowChatMode === 'create' &&
    Boolean(executeAgent?.id);
  const activeConversationAgent = activeTab === 'execute' && showExecuteTab ? executeAgent : agent;
  const { chatState, actions } = useChatState(activeConversationAgent);
  const authenticatedUserId = useSelector(
    (state) => state.auth?.user?.id || state.auth?.user?.user_id || state.auth?.user?.userId || null
  );
  const authToken = useSelector((state) => state.auth?.token);
  const messages = useMemo(() => chatState?.messages ?? [], [chatState?.messages]);
  const message = chatState?.currentQuery ?? '';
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
  const uploadedFiles = useMemo(() => chatState?.uploadedFiles ?? [], [chatState?.uploadedFiles]);
  const fileUploadError = chatState?.fileUploadError ?? null;

  // Context files attached to the agent (uploaded files + vector DBs). Agent-only feature.
  const isContextEnabled = !activeConversationAgent?.isFlow;
  const {
    sources: contextSources,
    isLoading: contextsLoading,
    refetch: refetchContexts,
  } = useAgentContexts(isContextEnabled ? activeConversationAgent?.id : undefined, conversationId);
  const activeContextSourceId = chatState?.activeContextSourceId ?? null;
  const selectedContextFiles = useMemo(
    () => chatState?.selectedContextFiles ?? [],
    [chatState?.selectedContextFiles]
  );
  const selectedContextFileIds = useMemo(
    () => selectedContextFiles.map((f) => f.id),
    [selectedContextFiles]
  );

  // Default to the first non-empty source once contexts load (if none selected yet).
  useEffect(() => {
    if (!isContextEnabled || !activeConversationAgent?.id) return;
    if (activeContextSourceId || contextSources.length === 0) return;
    actions.setActiveContextSource({
      agentId: activeConversationAgent.id,
      sourceId: contextSources[0].id,
    });
  }, [
    isContextEnabled,
    activeConversationAgent?.id,
    activeContextSourceId,
    contextSources,
    actions,
  ]);

  // Refresh contexts whenever the conversation gains/changes messages (a turn may
  // attach new files). Skip mid-stream churn — refetch only once the turn settles.
  const prevContextMsgCountRef = useRef(messages.length);
  useEffect(() => {
    if (!isContextEnabled || !activeConversationAgent?.id) return;
    if (status === 'loading') return;
    if (messages.length === prevContextMsgCountRef.current) return;
    prevContextMsgCountRef.current = messages.length;
    refetchContexts?.();
  }, [messages.length, status, isContextEnabled, activeConversationAgent?.id, refetchContexts]);

  const [, setDisableSend] = useState({
    isSaveToKhEnabled: false,
    isSelectedHub: false,
  });
  const isUploading = useMemo(
    () => uploadedFiles.some((f) => f.status === 'uploading'),
    [uploadedFiles]
  );

  // Restore any in-progress uploads that were persisted to IDB before a page refresh
  useAgentUploadRehydration(activeConversationAgent?.id);
  // Poll backend for file-processing updates; clears IDB when files reach terminal state
  useFileStatusPoller(activeConversationAgent?.id, uploadedFiles, activeConversationAgent);

  const approvalCardRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const textareaRef = useRef(null);
  const [previewData, setPreviewData] = useState(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploadError, setUploadError] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [editorExtraHeight, setEditorExtraHeight] = useState(0);
  const [isResizing, setIsResizing] = useState(false);
  // True while a prompt enhancement request is in flight — used to block sending
  // so an enhancement isn't applied over an already-sent/changed draft.
  const [isEnhancing, setIsEnhancing] = useState(false);
  const chatSectionRef = useRef(null);
  const footerWrapperRef = useRef(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [conversationHistory, setConversationHistory] = useState({
    items: [],
    isLoading: false,
    error: null,
    page: 1,
    totalPages: 1,
    pageSize: 10,
  });
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLoadingId, setHistoryLoadingId] = useState(null);
  const [historyError, setHistoryError] = useState(null);
  const [isDownloadingConversation, setIsDownloadingConversation] = useState(false);
  const [downloadingHistoryId, setDownloadingHistoryId] = useState(null);

  const [voicePanelOpen, setVoicePanelOpen] = useState(false);
  const [voiceSettingsOpen, setVoiceSettingsOpen] = useState(false);
  const [chatWebSearchEnabled, setChatWebSearchEnabled] = useState(false);
  const [availableVectorDatabases, setAvailableVectorDatabases] = useState([]);
  const [isLoadingVectorDatabases, setIsLoadingVectorDatabases] = useState(false);
  const [selectedChatDatabaseIds, setSelectedChatDatabaseIds] = useState([]);
  const prevVoiceActiveRef = useRef(false);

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
  const dragCounterRef = useRef(0);
  // Holds the active drag listeners so the unmount cleanup can remove them
  const dragListenersRef = useRef(null);

  // Remove any in-flight drag listeners when the component unmounts mid-drag
  useEffect(() => {
    return () => {
      if (dragListenersRef.current) {
        document.removeEventListener('mousemove', dragListenersRef.current.onMouseMove);
        document.removeEventListener('mouseup', dragListenersRef.current.onMouseUp);
        dragListenersRef.current = null;
      }
    };
  }, []);

  const handleResizeStart = useCallback(
    (e) => {
      e.preventDefault();
      const startY = e.clientY;
      const startExtra = editorExtraHeight;

      // Capture initial non-editor footer height at drag start
      let initialNonEditorHeight = 0;
      if (footerWrapperRef.current) {
        const initialFooterHeight = footerWrapperRef.current.clientHeight;
        initialNonEditorHeight = initialFooterHeight - (MIN_EDITOR_HEIGHT + startExtra);
      }

      setIsResizing(true);

      const onMouseMove = (evt) => {
        // Dragging upward (negative clientY delta) increases the editor height
        const delta = startY - evt.clientY;
        const newExtra = Math.max(0, startExtra + delta);

        // Calculate maximum allowed extra height considering other footer content
        if (!chatSectionRef.current) {
          setEditorExtraHeight(newExtra);
          return;
        }

        const chatHeight = chatSectionRef.current.clientHeight;

        // Total footer (non-editor content + editor) must not exceed 50% of chat section height
        // Use the captured initial non-editor height to avoid flickering from stale measurements
        const maxAllowedExtra = Math.max(
          0,
          chatHeight * 0.5 - initialNonEditorHeight - MIN_EDITOR_HEIGHT
        );

        setEditorExtraHeight(Math.min(newExtra, maxAllowedExtra));
      };

      const onMouseUp = () => {
        setIsResizing(false);
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        dragListenersRef.current = null;
      };

      dragListenersRef.current = { onMouseMove, onMouseUp };
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    },
    [editorExtraHeight]
  );

  const activeRequestRef = useRef(null);
  const kbSectionRef = useRef(null);
  const historyLoadAbortRef = useRef(null);
  const [kbEnabled, setKbEnabled] = useState(false);
  const [selectedKbFileIds, setSelectedKbFileIds] = useState(new Set());
  const [kbSelectedHubId, setKbSelectedHubId] = useState(null);

  const handleKbEnabledChange = useCallback((enabled) => {
    setKbEnabled(enabled);
    if (!enabled) {
      setSelectedKbFileIds(new Set());
      setKbSelectedHubId(null);
    }
  }, []);

  const userMessageCount = messages.filter((msg) => msg.sender === 'user').length;
  const { setLeftSidebarOpen } = useAgentSidebar();
  const { setHideAppHeader } = useHeaderActions();
  const isFlowContext = activeConversationAgent?.isFlow === true;
  const isKbSaveAllowed =
    (activeConversationAgent?.is_owned_by_me == null
      ? true
      : Boolean(activeConversationAgent.is_owned_by_me)) &&
    (activeConversationAgent?.can_save_kb == null
      ? true
      : Boolean(activeConversationAgent.can_save_kb));
  const { vaults: vaultVariables, refetch: refetchVaults } = useVaults();
  const [optimisticVaults, setOptimisticVaults] = useState([]);
  const { t } = useTranslation('agent-chat', { keyPrefix: 'chatSidebar' });
  const configuredDatabaseIds = useMemo(
    () =>
      activeConversationAgent?.database_ids ||
      (activeConversationAgent?.database_id ? [activeConversationAgent.database_id] : []),
    [activeConversationAgent?.database_id, activeConversationAgent?.database_ids]
  );
  const allowedCollectionIds = useMemo(
    () =>
      Array.isArray(activeConversationAgent?.vectordb_collections)
        ? activeConversationAgent.vectordb_collections
        : [],
    [activeConversationAgent?.vectordb_collections]
  );
  const scopedVectorDatabases = useMemo(() => {
    if (configuredDatabaseIds.length === 0) {
      return [];
    }

    const configuredSet = new Set(configuredDatabaseIds);
    return availableVectorDatabases.filter((database) => configuredSet.has(database.id));
  }, [availableVectorDatabases, configuredDatabaseIds]);
  const selectedChatCollectionIds = useMemo(() => {
    if (selectedChatDatabaseIds.length === 0) {
      return [];
    }

    const selectedSet = new Set(selectedChatDatabaseIds);
    const allowedSet = allowedCollectionIds.length > 0 ? new Set(allowedCollectionIds) : null;

    return scopedVectorDatabases
      .filter((database) => selectedSet.has(database.id))
      .flatMap((database) => (Array.isArray(database.collections) ? database.collections : []))
      .map((collection) => collection?.id)
      .filter((collectionId) => {
        if (!collectionId) {
          return false;
        }
        return allowedSet ? allowedSet.has(collectionId) : true;
      });
  }, [allowedCollectionIds, scopedVectorDatabases, selectedChatDatabaseIds]);
  const voice = useVoiceConversation(activeConversationAgent?.id, activeConversationAgent, {
    webSearchEnabled: chatWebSearchEnabled,
    databaseIds: selectedChatDatabaseIds,
    vectordbCollections: selectedChatCollectionIds,
  });
  const hasVectorDbSelector = configuredDatabaseIds.length > 0;
  const selectedVectorDbLabel = useMemo(() => {
    if (!hasVectorDbSelector) {
      return 'Data sources';
    }
    if (selectedChatDatabaseIds.length === 0) {
      return 'No data source';
    }
    if (selectedChatDatabaseIds.length === configuredDatabaseIds.length) {
      return `All sources (${selectedChatDatabaseIds.length})`;
    }
    return `Sources (${selectedChatDatabaseIds.length})`;
  }, [configuredDatabaseIds.length, hasVectorDbSelector, selectedChatDatabaseIds.length]);

  useEffect(() => {
    if (voice?.error) {
      toast.error(voice.error);
    }
  }, [voice?.error]);

  // Auto-close voice panel when voice session is deactivated (not during initial activation)
  useEffect(() => {
    // Only close panel if voice was previously active and now becomes inactive
    if (prevVoiceActiveRef.current && !voice.isActive && voicePanelOpen) {
      setVoicePanelOpen(false);
    }
    // Track previous active state
    prevVoiceActiveRef.current = voice.isActive;
  }, [voice.isActive, voicePanelOpen]);

  useEffect(() => {
    setChatWebSearchEnabled(false);
    setSelectedChatDatabaseIds(configuredDatabaseIds);
  }, [activeConversationAgent?.id, configuredDatabaseIds]);

  useEffect(() => {
    let ignore = false;

    if (configuredDatabaseIds.length === 0) {
      setAvailableVectorDatabases([]);
      setIsLoadingVectorDatabases(false);
      return undefined;
    }

    const loadVectorDatabases = async () => {
      setIsLoadingVectorDatabases(true);
      try {
        const response = await apiClient.get('/api/v1/vectordb');
        if (ignore) {
          return;
        }
        setAvailableVectorDatabases(Array.isArray(response?.data?.data) ? response.data.data : []);
      } catch (error) {
        if (!ignore) {
          console.warn('Failed to load vector databases for chat controls', error);
          setAvailableVectorDatabases([]);
        }
      } finally {
        if (!ignore) {
          setIsLoadingVectorDatabases(false);
        }
      }
    };

    loadVectorDatabases();

    return () => {
      ignore = true;
    };
  }, [configuredDatabaseIds]);

  const handleToggleChatDatabase = useCallback((databaseId) => {
    setSelectedChatDatabaseIds((current) =>
      current.includes(databaseId)
        ? current.filter((id) => id !== databaseId)
        : [...current, databaseId]
    );
  }, []);

  useEffect(() => {
    if (activeTab === 'execute' && !showExecuteTab && typeof onActiveTabChange === 'function') {
      onActiveTabChange('chat');
    }
  }, [activeTab, onActiveTabChange, showExecuteTab]);

  // Merge actual vaults with optimistic vaults (newly created but not yet fetched)
  const allVaults = useMemo(() => {
    const vaultMap = new Map();

    // Add actual vaults first
    vaultVariables.forEach((v) => vaultMap.set(v.key, v));

    // Add optimistic vaults (will be replaced when refetch completes)
    optimisticVaults.forEach((v) => vaultMap.set(v.key, v));

    return Array.from(vaultMap.values());
  }, [vaultVariables, optimisticVaults]);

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

  // Prepare mention data for lexical-beautiful-mentions
  const mentionData = allVaults.map((vault) => ({
    id: vault.key,
    value: vault.key,
    display: vault.key,
  }));

  // Clear optimistic vaults when actual vaults update (refetch completed)
  useEffect(() => {
    if (vaultVariables.length > 0 && optimisticVaults.length > 0) {
      // Check if optimistic vaults are now in actual vaults
      const actualKeys = new Set(vaultVariables.map((v) => v.key));
      const remainingOptimistic = optimisticVaults.filter((v) => !actualKeys.has(v.key));
      if (remainingOptimistic.length !== optimisticVaults.length) {
        setOptimisticVaults(remainingOptimistic);
      }
    }
  }, [vaultVariables, optimisticVaults]);

  // Handle vault creation with optimistic update
  const handleVaultCreated = useCallback(
    async (vaultData) => {
      // Add vault optimistically
      setOptimisticVaults((prev) => [...prev, vaultData]);

      // Trigger refetch in background
      refetchVaults();
    },
    [refetchVaults]
  );

  // Automatically collapse/expand left sidebar based on preview state
  useEffect(() => {
    if (previewData && isExpanded) {
      setLeftSidebarOpen(false);
    }
  }, [previewData, isExpanded, setLeftSidebarOpen]);

  useEffect(() => {
    setHistoryLoadingId(null);
    setHistoryError(null);
    // Clear upload errors when switching agents
    setUploadError(null);
    // Reset all stale UI state so the previous flow's preview, files,
    // KB toggle and open panels don't bleed into the newly selected flow.
    setPreviewData(null);
    setSelectedFiles([]);
    setIsDragging(false);
    setEditorExtraHeight(0);
    setIsHistoryOpen(false);
    setKbEnabled(false);
    setSelectedKbFileIds(new Set());
    setKbSelectedHubId(null);
    setVoicePanelOpen(false);
    setHistoryPage(1);
  }, [activeConversationAgent?.id, authenticatedUserId]);

  // Fetch conversation history for selected agent (server-side paged + sorted)
  useEffect(() => {
    let isMounted = true;

    const fetchHistory = async () => {
      if (!activeConversationAgent?.id || isFlowContext) {
        if (isMounted) {
          setConversationHistory({
            items: [],
            isLoading: false,
            error: null,
            page: 1,
            totalPages: 1,
            pageSize: 10,
          });
        }
        return;
      }

      setConversationHistory((prev) => ({ ...prev, isLoading: true, error: null }));

      try {
        const response = await getConversationHistory(activeConversationAgent.id, {
          page: historyPage,
          pageSize: 10,
          sortBy: 'updated_at',
          sortDir: 'desc',
        });
        if (!isMounted) return;
        const payload = response?.data ?? response;
        const conversationsData = Array.isArray(payload?.conversations)
          ? payload.conversations
          : Array.isArray(payload)
            ? payload
            : [];

        const items = conversationsData.map((c) => ({
          id: c.id,
          agent_id: c.agent_id,
          text: c.title || 'New Chat',
        }));

        setConversationHistory({
          items,
          isLoading: false,
          error: null,
          page: payload?.page ?? historyPage,
          totalPages: payload?.total_pages ?? 1,
          pageSize: payload?.page_size ?? 10,
        });
      } catch (error) {
        if (!isMounted) return;
        console.error('Failed to fetch conversation history', error);
        setConversationHistory({
          items: [],
          isLoading: false,
          error: 'Unable to load conversation history.',
          page: 1,
          totalPages: 1,
          pageSize: 10,
        });
      }
    };

    fetchHistory();

    return () => {
      isMounted = false;
    };
  }, [activeConversationAgent?.id, conversationId, isFlowContext, historyPage]);

  // When all files are removed, reset the editor to its default 2-line height.
  useEffect(() => {
    if (uploadedFiles.length === 0) {
      setEditorExtraHeight(0);
    }
  }, [uploadedFiles.length]);

  // While files are present, observe the footer's rendered height so that any
  // row that grows it (file thumbnails, KB toggle, status rows, etc.) immediately
  // re-applies the 50% cap — not just when the file count changes.
  useEffect(() => {
    if (uploadedFiles.length === 0 || !footerWrapperRef.current) return;

    const el = footerWrapperRef.current;
    const clamp = () => {
      if (!chatSectionRef.current) return;
      const chatHeight = chatSectionRef.current.clientHeight;
      const footerHeight = el.clientHeight;
      setEditorExtraHeight((prevExtra) => {
        const nonEditorHeight = footerHeight - (MIN_EDITOR_HEIGHT + prevExtra);
        const maxAllowedExtra = Math.max(0, chatHeight * 0.5 - nonEditorHeight - MIN_EDITOR_HEIGHT);
        return Math.min(prevExtra, maxAllowedExtra);
      });
    };

    const observer = new ResizeObserver(clamp);
    observer.observe(el);
    return () => observer.disconnect();
  }, [uploadedFiles.length]);

  // Cleanup preview URLs when component unmounts
  useEffect(() => {
    return () => {
      revokeMessageBlobUrls(messages);
      revokeBlobUrls(selectedFiles);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleValidationError = (errorMessage) => {
    setUploadError(errorMessage);
  };

  // Drag and drop handlers
  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounterRef.current = 0;

    if (isSending || awaitingApproval) return;

    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    setUploadError(null);

    if (uploadedFiles.length + files.length > MAX_FILES_PER_UPLOAD) {
      setUploadError(
        `You can upload a maximum of ${MAX_FILES_PER_UPLOAD} files at once. You selected ${uploadedFiles.length + files.length} files.`
      );
      return;
    }

    const result = handleFileDrop(files, uploadedFiles, validateFile, {
      maxSizeMB: MAX_FILE_SIZE_MB,
      allowedMimeTypes: ALLOWED_FILE_TYPES,
      acceptedExtensions: ALLOWED_FILE_EXTENSIONS,
    });

    if (result.sizeError) {
      setUploadError(result.sizeError);
      return;
    }

    if (result.errors.length > 0) {
      setUploadError(result.errors.join('; '));
    }

    // NEW STRATEGY: Upload valid files immediately
    if (result.validFiles.length > 0) {
      try {
        // Extract actual File objects from wrapped file objects
        const filesToUpload = result.validFiles.map((fileObj) => fileObj.file);
        const uploadResult = await dispatch(
          uploadAgentFiles({
            agentId: activeConversationAgent.id,
            files: filesToUpload,
            agent: activeConversationAgent,
          })
        ).unwrap();

        // Check upload results for errors
        const uploadedFiles = uploadResult.files || [];
        const errorFiles = uploadedFiles.filter((f) => f.status === 'error');
        const successFiles = uploadedFiles.filter(
          (f) => f.status === 'uploaded' || f.status === 'completed'
        );

        if (errorFiles.length > 0 && successFiles.length === 0) {
          // All files failed
          const errorMsg = errorFiles[0]?.error || 'File upload failed';
          setUploadError(errorMsg);
          toast.error(`Upload failed: ${errorMsg}`);
        } else if (errorFiles.length > 0) {
          // Some files failed
          toast.warning(`${successFiles.length} file(s) uploaded, ${errorFiles.length} failed`);
          setUploadError(`${errorFiles.length} file(s) failed to upload`);
        } else {
          // All files succeeded - clear any previous errors
          setUploadError(null);
          toast.success(`${successFiles.length} file(s) uploaded successfully`);
        }
      } catch (error) {
        // Extract error message from various possible error structures
        const errorMsg =
          typeof error === 'string'
            ? error
            : error?.message
              ? error.message
              : error?.error
                ? error.error
                : 'File upload failed';
        setUploadError(errorMsg);
        toast.error(`Upload failed: ${errorMsg}`);
      }
    }
  };

  // Message action handlers - must be defined before early return
  const handleEditMessage = useCallback(
    (message) => {
      if (!activeConversationAgent?.id || !message?.id) {
        return;
      }

      // Get the message content
      const content = message.data || message.content || '';

      // Paste the content into the input as a new message
      actions.setCurrentQuery({ agentId: activeConversationAgent.id, query: content });

      // Focus the editor after a short delay to ensure the content is set
      setTimeout(() => {
        if (textareaRef.current?.focus) {
          textareaRef.current.focus();
        }
      }, 50);
    },
    [activeConversationAgent?.id, actions, textareaRef]
  );

  const handleRetryMessage = useCallback(
    (message) => {
      if (!activeConversationAgent?.id || !message?.id) return;

      // Find the user message before this agent message
      const messageIndex = messages.findIndex((m) => m.id === message.id);
      if (messageIndex > 0) {
        // Look backwards to find the user message (skip all agent messages)
        let userMessage = null;
        for (let i = messageIndex - 1; i >= 0; i--) {
          if (messages[i].sender === 'user') {
            userMessage = messages[i];
            break;
          }
        }

        if (userMessage) {
          const content = userMessage.data || userMessage.content || '';
          const fileAttachments = userMessage.fileAttachments || [];
          const hasFiles = Array.isArray(fileAttachments) && fileAttachments.length > 0;

          // Reconstruct File objects from file attachments if they exist
          const files = hasFiles
            ? fileAttachments
                .map((attachment) => {
                  // If we have base64 data, convert it back to a File object
                  if (attachment.data) {
                    // Convert base64 to blob
                    const byteString = window.atob(attachment.data.split(',')[1]);
                    const mimeString = attachment.data.split(',')[0].split(':')[1].split(';')[0];
                    const ab = new ArrayBuffer(byteString.length);
                    const ia = new Uint8Array(ab);
                    for (let i = 0; i < byteString.length; i++) {
                      ia[i] = byteString.charCodeAt(i);
                    }
                    const blob = new Blob([ab], { type: mimeString });
                    return new File([blob], attachment.name, { type: attachment.type });
                  }
                  return null;
                })
                .filter(Boolean)
            : null;

          // Send the previous user message as a new message with files if they existed
          const sendMessageThunk = activeConversationAgent?.isFlow
            ? sendFlowMessage
            : sendAgentMessage;
          const request = dispatch(
            sendMessageThunk({
              agentId: activeConversationAgent.id,
              message: content,
              agent: activeConversationAgent,
              conversationId,
              vaultKeys: allVaults?.map((v) => v.key) || [],
              webSearchEnabled: chatWebSearchEnabled,
              databaseIds: selectedChatDatabaseIds,
              vectordbCollections: selectedChatCollectionIds,
              files,
              fileAttachments: hasFiles ? fileAttachments : null,
              ...(activeConversationAgent?.isFlow && {
                selectedNode: resolvedFlowContext?.selectedNode || null,
                flowVariables: resolvedFlowVariables,
              }),
            })
          );
          activeRequestRef.current = request;

          toast.info('Retrying message...');
        }
      }
    },
    [
      activeConversationAgent,
      messages,
      dispatch,
      allVaults,
      chatWebSearchEnabled,
      conversationId,
      selectedChatCollectionIds,
      selectedChatDatabaseIds,
      resolvedFlowContext?.selectedNode,
      resolvedFlowVariables,
    ]
  );

  const handleShareMessage = useCallback(() => {
    toast.success('Share functionality coming soon!');
  }, []);

  const handleVoiceToggle = useCallback(() => {
    if (voice.isActive) {
      voice.deactivate();
      setVoicePanelOpen(false);
    } else {
      voice.activate();
      setVoicePanelOpen(true);
    }
  }, [voice]);

  const handleFlowStepOpen = useCallback(
    (nodeId) => {
      const normalizedNodeId = String(nodeId || '').trim();
      if (!normalizedNodeId) return;
      resolvedFlowContextRef.current?.onChatNodeInspect?.(normalizedNodeId);
    },
    [] // stable — reads latest context via ref
  );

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

    actions.setCurrentQuery({ agentId: activeConversationAgent.id, query: '' });

    const request = dispatch(
      resumeFlowExecution({
        agentId: activeConversationAgent.id,
        executionId: awaitingApproval.executionId,
        nodeId: awaitingApproval.nodeId,
        inputValue,
      })
    );
    activeRequestRef.current = request;
  };

  const handleSend = async () => {
    const trimmed = message.replace(/[\r\n\t]+/g, ' ').trim();

    // Check if there are any uploaded files with metadata IDs
    const hasUploadedFiles = uploadedFiles.length > 0;
    const anyFileError = uploadedFiles.some((f) => f.status === 'error');
    const anyFileUploading = uploadedFiles.some((f) => f.status === 'uploading');

    // Selected agent context files (already server-side — sent via file_metadata_ids).
    const contextMetadataIds = selectedContextFiles.map((f) => f.id).filter(Boolean);
    const hasContextFiles = contextMetadataIds.length > 0;
    const contextAttachments = selectedContextFiles.map((f) => ({
      name: f.name,
      type: f.type,
      fileMetadataId: f.id,
      uploadStatus: 'completed',
      uploadProgress: 100,
      isContext: true,
    }));
    const clearContextSelection = () =>
      actions.clearSelectedContextFiles({ agentId: activeConversationAgent.id });

    // Validate: cannot send if files are still uploading
    if (hasUploadedFiles && anyFileUploading) {
      toast.error('Please wait for all files to finish uploading');
      return;
    }

    // Validate: cannot send if files have errors
    if (hasUploadedFiles && anyFileError) {
      toast.error(
        'Cannot send message: one or more files failed to upload. Please remove failed files and try again.'
      );
      return;
    }

    // Must have either message or files (or awaiting approval response)
    if (!trimmed && !hasUploadedFiles && !hasContextFiles && !awaitingApproval) return;

    // Handle flow execution approval response
    if (awaitingApproval) {
      if (!trimmed) {
        return;
      }
      submitAwaitingApproval(trimmed);
      return;
    }

    if (activeConversationAgent?.isFlow && hasMissingRequiredFlowVariables(resolvedFlowVariables)) {
      toast.error('Enter required flow values before running.');
      onActiveTabChange?.('values');
      return;
    }

    // Check file status before sending (verify with API)
    if (hasUploadedFiles) {
      try {
        const fileMetadataIds = uploadedFiles.map((f) => f.fileMetadataId).filter(Boolean);

        if (fileMetadataIds.length === 0) {
          toast.error('File metadata missing. Please try re-uploading the files.');
          return;
        }

        // Verify file status with API
        const statusResult = await dispatch(
          checkFilesStatus({
            agentId: activeConversationAgent.id,
            fileMetadataIds,
            agent: activeConversationAgent,
          })
        ).unwrap();

        // Accept 'completed' or 'uploaded' — some backends mark files ready as 'uploaded'
        const allCompleted = statusResult.statusResults.every(
          (s) => s.status === 'completed' || s.status === 'uploaded'
        );

        if (!allCompleted) {
          toast.error('Files are still processing. Please wait.');
          return;
        }

        // Convert files to base64 before sending
        const conversionResult = await dispatch(
          convertFilesToBase64({ agentId: activeConversationAgent.id, fileMetadataIds })
        ).unwrap();

        const convertedFileAttachments = conversionResult.convertedFiles;

        // Send message with converted file attachments
        actions.setCurrentQuery({ agentId: activeConversationAgent.id, query: '' });
        const sendMessageThunk = activeConversationAgent?.isFlow
          ? sendFlowMessage
          : sendAgentMessage;
        const request = dispatch(
          sendMessageThunk({
            agentId: activeConversationAgent.id,
            message: trimmed,
            agent: activeConversationAgent,
            conversationId,
            // Converted uploads (with base64) + display-only context chips
            fileAttachments: [...convertedFileAttachments, ...contextAttachments],
            // Uploaded-file IDs + selected context-file IDs for the backend
            fileMetadataIds: [...fileMetadataIds, ...contextMetadataIds],
            vaultKeys: allVaults.map((v) => v.key),
            webSearchEnabled: chatWebSearchEnabled,
            databaseIds: selectedChatDatabaseIds,
            vectordbCollections: selectedChatCollectionIds,
            ...(activeConversationAgent?.isFlow && {
              selectedNode: resolvedFlowContext?.selectedNode || null,
              flowVariables: resolvedFlowVariables,
            }),
          })
        );
        activeRequestRef.current = request;

        // Clear uploaded files after sending, but preserve registry for abort recovery
        actions.clearUploadedFiles({
          agentId: activeConversationAgent.id,
          preserveRegistry: true,
        });
        clearContextSelection();

        // Clear any upload errors after successful send
        setUploadError(null);
      } catch {
        toast.error('Failed to verify file status. Please try again.');
        return;
      }
    } else if (hasContextFiles) {
      // Context-only send — files already live server-side, no status check / base64 needed.
      actions.setCurrentQuery({ agentId: activeConversationAgent.id, query: '' });
      const sendMessageThunk = activeConversationAgent?.isFlow ? sendFlowMessage : sendAgentMessage;
      const request = dispatch(
        sendMessageThunk({
          agentId: activeConversationAgent.id,
          message: trimmed,
          agent: activeConversationAgent,
          conversationId,
          fileAttachments: contextAttachments,
          fileMetadataIds: contextMetadataIds,
          vaultKeys: allVaults.map((v) => v.key),
          ...(activeConversationAgent?.isFlow && {
            selectedNode: resolvedFlowContext?.selectedNode || null,
            flowVariables: resolvedFlowVariables,
          }),
        })
      );
      activeRequestRef.current = request;
      clearContextSelection();
    } else {
      // No files - simple text message
      actions.setCurrentQuery({ agentId: activeConversationAgent.id, query: '' });
      const sendMessageThunk = activeConversationAgent?.isFlow ? sendFlowMessage : sendAgentMessage;
      const request = dispatch(
        sendMessageThunk({
          agentId: activeConversationAgent.id,
          message: trimmed,
          agent: activeConversationAgent,
          conversationId,
          vaultKeys: allVaults.map((v) => v.key),
          webSearchEnabled: chatWebSearchEnabled,
          databaseIds: selectedChatDatabaseIds,
          vectordbCollections: selectedChatCollectionIds,
          ...(activeConversationAgent?.isFlow && {
            selectedNode: resolvedFlowContext?.selectedNode || null,
            flowVariables: resolvedFlowVariables,
          }),
        })
      );
      activeRequestRef.current = request;
    }

    // Fire KB save alongside message dispatch if the toggle is ON
    kbSectionRef.current?.save();
  };

  const handleStopMessage = () => {
    setKbEnabled(false);

    if (activeRequestRef.current) {
      activeRequestRef.current.abort();
      activeRequestRef.current = null;
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      // Prevent sending if a request is already in progress or a prompt
      // enhancement is in flight.
      if (!isSending && !isHumanApprovalPending && !isEnhancing) {
        handleSend();
      }
    }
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

  const handleAskHumanAnswer = (message, answers) => {
    const pauseId = message?.metadata?.payload?.pause_id ?? message?.id ?? null;
    dispatch(
      resumeAgentHumanInput({
        agentId: activeConversationAgent?.id,
        conversationId,
        pauseId,
        answers,
      })
    );
  };

  const handleQuickPromptClick = (promptText) => {
    // Extract vault variables from the prompt text (both {{VAR}} and /VAR formats)
    const bracePattern = /\{\{([A-Z_][A-Z0-9_]*)\}\}/g;
    const slashPattern = /\/([A-Z_][A-Z0-9_]+)/g;

    const mentionedVars = new Set();
    let match;

    // Find all {{VAR}} mentions
    while ((match = bracePattern.exec(promptText)) !== null) {
      mentionedVars.add(match[1]);
    }

    // Find all /VAR mentions
    while ((match = slashPattern.exec(promptText)) !== null) {
      mentionedVars.add(match[1]);
    }

    // If there are mentioned variables, check if they exist.
    // Only perform this check once vaults have been loaded (i.e., allVaults is non-empty)
    if (mentionedVars.size > 0 && Array.isArray(allVaults) && allVaults.length > 0) {
      const existingVaultKeys = new Set(allVaults.map((v) => v.key));
      const missingVars = Array.from(mentionedVars).filter(
        (varName) => !existingVaultKeys.has(varName)
      );

      if (missingVars.length > 0) {
        // Check if ALL variables are missing (none exist)
        if (missingVars.length === mentionedVars.size) {
          // None of the vault variables exist - show warning but allow selection
          const message = `No vault variables in the selected prompt exist. Please create them in the Vault before using this prompt.`;

          toast.warning(message, {
            duration: 5000,
          });
        } else {
          // Some variables are missing (but not all) - show which ones
          const varList = missingVars.join(', ');
          const message =
            missingVars.length === 1
              ? `Vault variable "${varList}" does not exist. Please create it in the Vault before using this prompt.`
              : `Vault variables (${varList}) do not exist. Please create them in the Vault before using this prompt.`;

          toast.warning(message, {
            duration: 5000,
          });
        }
      }
    }

    actions.setCurrentQuery({ agentId: activeConversationAgent.id, query: promptText });
  };

  const handleHistorySelect = async (historyItem) => {
    if (!activeConversationAgent || !historyItem?.id) {
      return;
    }

    // Cancel any in-flight history load (including file content fetches)
    historyLoadAbortRef.current?.abort();
    const controller = new window.AbortController();
    historyLoadAbortRef.current = controller;

    setHistoryError(null);
    setHistoryLoadingId(historyItem.id);

    try {
      const response = await getConversationDetail(historyItem.id);
      const conversationData = response?.data ?? response;
      // Normalize to string to safely handle API type mismatches (string vs number IDs)
      const isAgentMatch =
        String(conversationData?.agent_id) === String(activeConversationAgent.id);
      const isUserMatch = authenticatedUserId
        ? String(conversationData?.user_id) === String(authenticatedUserId)
        : true;
      if (!conversationData || !isAgentMatch || !isUserMatch) {
        throw new Error('Conversation not available for this agent.');
      }

      const normalizedMessages = normalizeConversationMessages(conversationData);

      // Build a map of userMsgId → fileIds and collect embedded base64 from old format
      const messageFileMap = new Map();
      // Old format: agent metadata contains native_file_inputs with embedded base64
      const nativeFileMap = new Map();
      let lastUserMsgId = null;
      for (const msg of normalizedMessages) {
        if (msg.sender === 'user') {
          lastUserMsgId = msg.id;
        } else if (msg.sender === 'agent') {
          // Old format: native_file_inputs contains {base64_data, file_id, file_name, mime_type}
          const nativeInputs = msg.metadata?.native_file_inputs;
          if (Array.isArray(nativeInputs)) {
            for (const nf of nativeInputs) {
              if (nf.file_id && nf.base64_data && ALLOWED_FILE_TYPES.includes(nf.mime_type)) {
                nativeFileMap.set(nf.file_id, {
                  id: nf.file_id,
                  name: nf.file_name,
                  size: Math.round(nf.base64_data.length * 0.75),
                  type: nf.mime_type,
                  uploadStatus: 'completed',
                  uploadProgress: 100,
                  error: null,
                  data: `data:${nf.mime_type};base64,${nf.base64_data}`,
                  fileRefId: null,
                  fileMetadataId: nf.file_id,
                });
              }
            }
          }
          if (
            msg.metadata?.uploaded_file_ids?.length &&
            lastUserMsgId &&
            !messageFileMap.has(lastUserMsgId)
          ) {
            messageFileMap.set(lastUserMsgId, msg.metadata.uploaded_file_ids);
          }
        }
      }

      const allFileIds = [...new Set([...messageFileMap.values()].flat())];
      // Skip API fetch for IDs already covered by embedded native_file_inputs
      const idsToFetch = allFileIds.filter((id) => !nativeFileMap.has(id));

      if (allFileIds.length > 0) {
        const fileDataMap = new Map(nativeFileMap);

        if (idsToFetch.length > 0) {
          // Fetch remaining file contents concurrently; individual failures do not block others
          const results = await Promise.allSettled(
            idsToFetch.map((fileId) =>
              fileUploadService
                .getFileContent(fileId, controller.signal)
                .then((res) => ({ fileId, ...res }))
            )
          );

          results
            .filter((r) => r.status === 'fulfilled')
            .forEach(({ value: { fileId, base64_content, content_type, filename, size } }) => {
              if (ALLOWED_FILE_TYPES.includes(content_type)) {
                fileDataMap.set(fileId, {
                  id: fileId,
                  name: filename,
                  size,
                  type: content_type,
                  uploadStatus: 'completed',
                  uploadProgress: 100,
                  error: null,
                  data: `data:${content_type};base64,${base64_content}`,
                  fileRefId: null,
                  fileMetadataId: fileId,
                });
              }
            });
        }

        // Attach file attachments to the correct user messages
        for (const msg of normalizedMessages) {
          if (msg.sender !== 'user') continue;
          const fileIds = messageFileMap.get(msg.id);
          if (!fileIds?.length) continue;
          const attachments = fileIds.map((id) => fileDataMap.get(id)).filter(Boolean);
          if (attachments.length > 0) {
            msg.fileAttachments = attachments;
          }
        }
      }

      // Process document/CV preview messages to match the active-chat data shape.
      // agentMessageThunk builds a previewPayload via buildDocumentPreviewPayload so that
      // documentData.data is set — required by handleDocumentDownload/handleDocumentPreview.
      // History messages arrive as raw JSON strings and must go through the same pipeline.
      for (const msg of normalizedMessages) {
        if (msg.sender !== 'agent' || typeof msg.data !== 'string') continue;
        const { documentData } = normalizePreviewContent(msg.data);
        if (documentData?.metadata?.viewType === 'preview') {
          const metadata = documentData.metadata;
          const previewPayload = buildDocumentPreviewPayload({
            documentData,
            metadata,
            fileName: metadata?.title,
            fileType: metadata?.type,
            fileSize: metadata?.size,
          });
          msg.data = JSON.stringify(previewPayload);
        }
      }

      actions.setAgentConversationHistory({
        agentId: activeConversationAgent.id,
        messages: normalizedMessages,
        conversationId: conversationData.id,
      });
      setIsHistoryOpen(false);
      textareaRef.current?.focus();
    } catch (error) {
      if (error.name === 'AbortError' || error.name === 'CanceledError') return;
      console.error('Failed to load conversation history', error);
      setHistoryError('Unable to load conversation. Please try again.');
    } finally {
      setHistoryLoadingId(null);
    }
  };

  const handleNewConversation = () => {
    if (!activeConversationAgent) {
      return;
    }
    actions.resetChat({ agentId: activeConversationAgent.id });
    revokeBlobUrls(selectedFiles);
    setSelectedFiles([]);
    setPreviewData(null);
    setUploadError(null);
    setIsHistoryOpen(false);
    textareaRef.current?.focus();
  };

  const handleDownloadConversation = async () => {
    if (messages.length === 0) return;
    setIsDownloadingConversation(true);
    try {
      await downloadConversation(messages, null, agentName);
    } finally {
      setIsDownloadingConversation(false);
    }
  };

  const handleDownloadHistoryItem = async (historyItem) => {
    setDownloadingHistoryId(historyItem.id);
    try {
      await downloadHistoryConversation(historyItem);
    } finally {
      setDownloadingHistoryId(null);
    }
  };

  const handleFileSelect = async (file) => {
    if (awaitingApproval) {
      return;
    }

    setUploadError(null);

    const { isValid, totalMB } = validateFileSize(uploadedFiles, file);

    if (!isValid) {
      setUploadError(
        `Total file size (${totalMB} MB) exceeds the 5 MB limit. Please remove some files before adding more.`
      );
      return;
    }

    // NEW STRATEGY: Upload file immediately
    try {
      const result = await dispatch(
        uploadAgentFiles({
          agentId: activeConversationAgent.id,
          files: [file],
          agent: activeConversationAgent,
        })
      ).unwrap();

      // Check if the uploaded file has error status
      const uploadedFile = result.files?.[0];
      if (uploadedFile?.status === 'error') {
        const errorMsg = uploadedFile.error || 'File upload failed';
        setUploadError(errorMsg);
        toast.error(`Upload failed: ${errorMsg}`);
      } else {
        // File uploaded successfully - clear any previous errors
        setUploadError(null);
        toast.success(`${file.name} uploaded successfully`);
      }
    } catch (error) {
      // Extract error message from various possible error structures
      const errorMsg =
        typeof error === 'string'
          ? error
          : error?.message
            ? error.message
            : error?.error
              ? error.error
              : 'File upload failed';
      setUploadError(errorMsg);
      toast.error(`Upload failed: ${errorMsg}`);
    }
  };

  const handleFileRemove = (fileId) => {
    // Remove uploaded file from Redux state
    // The useEffect will automatically reset panel size when uploadedFiles.length becomes 0
    actions.removeUploadedFile({ agentId: activeConversationAgent.id, fileId });

    // Clear upload error when removing files
    setUploadError(null);
  };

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

  const handleDocumentPreview = (documentData) => {
    setPreview();
    setPreviewData({
      originalFile: {
        name: documentData.name || 'document.pdf',
        type: documentData.type || 'application/pdf',
        data: documentData.data,
        size: documentData.size,
      },
      convertedData: documentData.data,
      showOriginal: false,
      documentType: documentData.metadata?.type || 'resume',
      documentTemplate: documentData.metadata?.template || 'professional',
    });
  };

  const handleFileAttachmentClick = async (fileAttachment) => {
    const result = await handleFilePreview(fileAttachment, import.meta.env.DEV);

    if (!result.success) {
      toast.error(result.error.title, {
        description: result.error.description,
      });
      return;
    }

    setPreviewData(result.data);
    setPreview();
    setLeftSidebarOpen(false);
  };

  const handleGeneratedImageClick = async ({ image, blob } = {}) => {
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

    setPreviewData(result.data);
    setPreview();
    setLeftSidebarOpen(false);
  };

  const handleImagePreview = async ({ src, alt, mimeType, blob } = {}) => {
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

    setPreviewData(result.data);
    setPreview();
    setLeftSidebarOpen(false);
  };

  const isPreviewEnabled = Boolean(
    activeConversationAgent?.isPreview ?? activeConversationAgent?.is_preview
  );

  const headerContent = (
    <>
      <AgentIcon avatar={avatar} />
      <div className="flex min-w-0 flex-col">
        {/* <span className="text-xs font-medium uppercase text-muted-foreground">Selected Agent</span> */}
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
  const groupedMessages = groupImportantEvents(messages);
  const isVoiceFocusMode = voicePanelOpen && voice.isActive;
  const isNewChatDisabled = anyTrue(
    isHumanApprovalPending,
    isApprovalActionPending,
    status === 'loading',
    status === 'streaming'
  );

  const hasActiveEventGroup =
    groupedMessages.length > 0 &&
    groupedMessages.some(
      (item, index) =>
        item.type?.endsWith('-group') &&
        (status === 'loading' || status === 'streaming') &&
        index >= groupedMessages.length - 2
    );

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
                    onClick={() => {
                      setPreviewData(null);
                    }}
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
            <svg
              xmlns="http://www.w3.org/2000/svg"
              height="24px"
              viewBox="0 0 24 24"
              width="24px"
              fill="currentColor"
              className="w-6 h-6 sm:w-2 sm:h-8 shrink-0 bg-slate-600 rounded-sm"
            >
              <path d="M9 6H9.01M15 6H15.01M15 12H15.01M9 12H9.01M9 18H9.01M15 18H15.01M10 6C10 6.55228 9.55228 7 9 7C8.44772 7 8 6.55228 8 6C8 5.44772 8.44772 5 9 5C9.55228 5 10 5.44772 10 6ZM16 6C16 6.55228 15.5523 7 15 7C14.4477 7 14 6.55228 14 6C14 5.44772 14.4477 5 15 5C15.5523 5 16 5.44772 16 6ZM10 12C10 12.5523 9.55228 13 9 13C8.44772 13 8 12.5523 8 12C8 11.4477 8.44772 11 9 11C9.55228 11 10 11.4477 10 12ZM16 12C16 12.5523 15.5523 13 15 13C14.4477 13 14 12.5523 14 12C14 11.4477 14.4477 11 15 11C15.5523 11 16 11.4477 16 12ZM10 18C10 18.5523 9.55228 19 9 19C8.44772 19 8 18.5523 8 18C8 17.4477 8.44772 17 9 17C9.55228 17 10 17.4477 10 18ZM16 18C16 18.5523 15.5523 19 15 19C14.4477 19 14 18.5523 14 18C14 17.4477 14.4477 17 15 17C15.5523 17 16 17.4477 16 18Z"></path>
            </svg>
          </Separator>
        </>
      )}

      {showLeftPanel(previewData, isMob) && (
        <Panel defaultSize="30%" minSize="30%" maxSize="50%">
          <SidebarRight
            isExpanded={isExpanded}
            onClose={() => {
              setPreviewData(null);
              closePan();
              onClose();
            }}
            onToggleExpand={() => {
              onToggle();
              setPreviewData(null);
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
                <div ref={chatSectionRef} className={cn(classes.chatSection)}>
                  <div className="relative flex-1 min-h-0 flex justify-center items-center flex-col w-full">
                    {/* <VoiceOverlay */}
                    {/*   isOpen={voice.isActive} */}
                    {/*   isListening={voice.isListening} */}
                    {/*   isSpeaking={voice.isSpeaking} */}
                    {/*   transcript={voice.transcript} */}
                    {/*   interimTranscript={voice.interimTranscript} */}
                    {/* /> */}
                    <SidebarContent
                      ref={messagesContainerRef}
                      className={cn(
                        'w-full transition-all duration-200 h-full py-4',
                        isVoiceFocusMode && 'pointer-events-none select-none blur-[3px] opacity-35'
                      )}
                      aria-hidden={isVoiceFocusMode}
                    >
                      <StickToBottom.Content
                        data-testid="agent-chat-messages"
                        className={cn(
                          classes.contentContainer,
                          messages.length === 0 && 'justify-center h-full items-center'
                        )}
                        status={status}
                        messages={messages}
                        followKey={approvalFollowKey}
                      >
                        {messages.length === 0 ? (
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
                        ) : (
                          groupedMessages.map((item, index) => {
                            // Handle event groups (thinking or tool execution)
                            if (item.type && item.type.endsWith('-group')) {
                              return (
                                <div
                                  key={item.id}
                                  className="flex w-full justify-start animate-in slide-in-from-bottom-4 fade-in duration-500 ease-out"
                                >
                                  <div className="w-full max-w-full">
                                    <ChatStatusAccordion
                                      steps={item.eventGroupSteps}
                                      eventType={item.eventType}
                                      isStreaming={
                                        (status === 'loading' || status === 'streaming') &&
                                        index >= groupedMessages.length - 2
                                      }
                                      onFlowStepOpen={handleFlowStepOpen}
                                    />
                                  </div>
                                </div>
                              );
                            }

                            const msg = item;
                            return (
                              <ChatMessageItem
                                key={msg.id}
                                message={msg}
                                isStreaming={
                                  (status === 'loading' || status === 'streaming') &&
                                  index === groupedMessages.length - 1
                                }
                                onDocumentDownload={handleDocumentDownload}
                                onDocumentPreview={handleDocumentPreview}
                                onFileAttachmentClick={handleFileAttachmentClick}
                                onGeneratedImageClick={handleGeneratedImageClick}
                                onImagePreview={handleImagePreview}
                                vaultKeys={allVaults.map((v) => v.key)}
                                onEdit={handleEditMessage}
                                onRetry={handleRetryMessage}
                                onShare={handleShareMessage}
                                allMessages={messages}
                                agentName={agentName}
                                onFlowStepOpen={handleFlowStepOpen}
                                onAskHumanAnswer={handleAskHumanAnswer}
                                approvalControls={
                                  shouldRenderHumanApprovalCard
                                    ? {
                                        awaitingApproval,
                                        disabled: isSending || isApprovalActionPending,
                                        onApprove: handleApprove,
                                        onReject: handleReject,
                                      }
                                    : null
                                }
                              />
                            );
                          })
                        )}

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

                        {status === 'loading' &&
                          !hasActiveEventGroup &&
                          !(isCreateFlowAgent && flowGenerationEvents.length > 0) && (
                            <div
                              className="flex w-full justify-start"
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
                          )}
                      </StickToBottom.Content>
                    </SidebarContent>

                    {(uploadError || fileUploadError) && (
                      <div
                        className={cn(
                          'px-4 pb-2 w-full transition-all duration-200',
                          isExpanded ? 'lg:px-8' : undefined,
                          isVoiceFocusMode &&
                            'pointer-events-none select-none blur-[3px] opacity-35'
                        )}
                        aria-hidden={isVoiceFocusMode}
                      >
                        <div
                          className={cn(
                            'mx-auto w-full max-w-3xl',
                            previewData ? 'lg:mx-0' : undefined
                          )}
                        >
                          <div className="flex items-center gap-2 rounded-lg border border-destructive bg-destructive/10 p-3">
                            <AlertCircle className="h-4 w-4 flex-shrink-0 text-destructive" />
                            <p
                              className="flex-1 text-sm text-destructive"
                              data-testid="upload-error-message"
                            >
                              {uploadError || fileUploadError}
                            </p>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 flex-shrink-0"
                              onClick={() => {
                                setUploadError(null);
                                if (fileUploadError) {
                                  actions.setFileUploadError({
                                    agentId: activeConversationAgent.id,
                                    error: null,
                                  });
                                }
                              }}
                              aria-label="Dismiss error"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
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

                  {/* Drag handle — dragging up grows the editor; dragging down shrinks it back */}
                  <div
                    role="separator"
                    aria-label="Drag to resize chat input"
                    aria-orientation="horizontal"
                    className={cn(
                      'relative h-3 w-full shrink-0 -mb-2 cursor-ns-resize select-none flex items-center justify-center group',
                      isResizing && 'z-10'
                    )}
                    onMouseDown={handleResizeStart}
                  >
                    {/* Full-width border line */}
                    <div
                      className={cn(
                        'absolute inset-x-0 h-px transition-colors duration-150',
                        'bg-border group-hover:bg-border/80'
                      )}
                    />
                  </div>

                  {/* Footer — shrinks to fit its content (file previews + KB + editor + buttons) */}
                  <div ref={footerWrapperRef} className="shrink-0 relative px-2">
                    <ScrollToBottom status={status} messages={messages} />
                    {/* Upload error message */}
                    <SidebarFooter
                      data-testid="chat-drop-zone"
                      className={cn(
                        classes.footer,
                        'flex flex-col relative bg-background backdrop-blur supports-[backdrop-filter]:bg-background max-w-3xl mx-auto border-secondary lg:border-secondary'
                      )}
                      onDragEnter={handleDragEnter}
                      onDragLeave={handleDragLeave}
                      onDragOver={handleDragOver}
                      onDrop={handleDrop}
                    >
                      <Activity mode={!voicePanelOpen && !voice.isActive ? 'visible' : 'hidden'}>
                        <div
                          className={cn(
                            'relative flex flex-col mx-auto w-full max-w-5xl',
                            previewData ? 'lg:mx-0' : undefined
                          )}
                        >
                          {isContextEnabled && (
                            <AgentContextCard
                              sources={contextSources}
                              activeSourceId={activeContextSourceId}
                              selectedFileIds={selectedContextFileIds}
                              onSourceChange={(sourceId) =>
                                actions.setActiveContextSource({
                                  agentId: activeConversationAgent.id,
                                  sourceId,
                                })
                              }
                              onToggleFile={(file) =>
                                actions.toggleContextFile({
                                  agentId: activeConversationAgent.id,
                                  file,
                                })
                              }
                            />
                          )}

                          {uploadedFiles.length > 0 && (
                            <>
                              <div className="w-full flex-shrink-0 px-2 pt-2 pb-1 border-b border-border/40 max-h-[200px] overflow-y-auto">
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between sticky top-0 bg-background pb-2 z-10">
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-medium text-muted-foreground">
                                        {uploadedFiles.length} file
                                        {uploadedFiles.length > 1 ? 's' : ''}
                                      </span>
                                      <span className="text-xs text-muted-foreground/60">
                                        {(() => {
                                          const totalBytes = calculateTotalFileSize(uploadedFiles);
                                          const totalMB = totalBytes / (1024 * 1024);
                                          const display =
                                            totalMB < 0.1
                                              ? `${(totalBytes / 1024).toFixed(1)} KB`
                                              : `${totalMB.toFixed(2)} MB`;
                                          return `(${display})`;
                                        })()}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1">
                                      {kbEnabled && (
                                        <Button
                                          data-testid="kb-select-all-files"
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => {
                                            // Only select files with savable statuses (uploaded/completed)
                                            const savableFiles = uploadedFiles.filter(
                                              (f) =>
                                                f.status === 'uploaded' || f.status === 'completed'
                                            );
                                            const savableIds = savableFiles.map((f) => f.id);
                                            const isAllSavableSelected =
                                              savableIds.length > 0 &&
                                              savableIds.every((id) => selectedKbFileIds.has(id));
                                            setSelectedKbFileIds(
                                              isAllSavableSelected ? new Set() : new Set(savableIds)
                                            );
                                          }}
                                          className={cn(
                                            '!h-auto !py-0 !px-1',
                                            '!text-xs !font-medium !leading-none'
                                          )}
                                          disabled={uploadedFiles.some(
                                            (f) => f.status === 'uploading'
                                          )}
                                        >
                                          {(() => {
                                            const savableFiles = uploadedFiles.filter(
                                              (f) =>
                                                f.status === 'uploaded' || f.status === 'completed'
                                            );
                                            return savableFiles.length > 0 &&
                                              savableFiles.every((f) => selectedKbFileIds.has(f.id))
                                              ? 'Deselect All'
                                              : 'Select All';
                                          })()}
                                        </Button>
                                      )}
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                          actions.clearUploadedFiles({
                                            agentId: activeConversationAgent.id,
                                          });
                                          setUploadError(null);
                                          setEditorExtraHeight(0);
                                          setKbEnabled(false);
                                          setSelectedKbFileIds(new Set());
                                          setKbSelectedHubId(null);
                                        }}
                                        className={cn(
                                          '!h-auto !py-0 !px-1',
                                          '!text-xs !font-medium !leading-none'
                                        )}
                                        disabled={uploadedFiles.some(
                                          (f) => f.status === 'uploading'
                                        )}
                                      >
                                        Clear all
                                      </Button>
                                    </div>
                                  </div>
                                  <div className="flex gap-3 overflow-x-auto pb-1">
                                    {uploadedFiles.map((fileObj) => {
                                      const file = fileObj.fileRefId
                                        ? fileRegistry.get(fileObj.fileRefId)
                                        : null;

                                      return (
                                        <FilePreviewThumbnail
                                          key={fileObj.id}
                                          file={file}
                                          fileObj={fileObj}
                                          onRemove={() => handleFileRemove(fileObj.id)}
                                          showCheckbox={kbEnabled && isKbSaveAllowed}
                                          isChecked={selectedKbFileIds.has(fileObj.id)}
                                          onCheckedChange={(id, checked) =>
                                            setSelectedKbFileIds((prev) => {
                                              const next = new Set(prev);
                                              checked ? next.add(id) : next.delete(id);
                                              return next;
                                            })
                                          }
                                        />
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                              <div className="border-b border-border/40">
                                <SaveToKnowledgeHubSection
                                  ref={kbSectionRef}
                                  uploadedFiles={uploadedFiles}
                                  isExpanded={isExpanded}
                                  selectedFileIds={selectedKbFileIds}
                                  onEnabledChange={handleKbEnabledChange}
                                  setDisableSend={setDisableSend}
                                  setSelectedKbFileIds={setSelectedKbFileIds}
                                  onHubChange={(hubId) => setKbSelectedHubId(hubId)}
                                  disabled={!isKbSaveAllowed}
                                />
                              </div>
                            </>
                          )}

                          <div className="flex flex-col overflow-hidden pt-2">
                            {/* Fixed 2-line height by default; grows only when user drags the handle above */}
                            <div
                              className="overflow-y-auto"
                              style={{ height: MIN_EDITOR_HEIGHT + editorExtraHeight }}
                            >
                              <CustomMentionsEditor
                                ref={textareaRef}
                                testId="agent-chat-input"
                                value={message}
                                onChange={(event) => {
                                  actions.setCurrentQuery({
                                    agentId: activeConversationAgent.id,
                                    query: event.target.value,
                                  });
                                }}
                                onKeyDown={handleKeyDown}
                                placeholder={
                                  isHumanApprovalPending
                                    ? isApprovalActionPending
                                      ? 'Approval is being submitted...'
                                      : 'Choose approve or reject above to continue...'
                                    : awaitingApproval
                                      ? t(
                                          'placeholder.awaitingApproval',
                                          'Respond to the approval request above...'
                                        )
                                      : t(
                                          'placeholder.chat',
                                          `Ask anything, or describe your task…`
                                        )
                                }
                                mentionData={mentionData}
                                menuHeader={'Vault Variables'}
                                mentionTriggers={['/', '{{']}
                                disabled={isHumanApprovalPending || isApprovalActionPending}
                                className={cn('border-0 focus-visible:ring-0')}
                                onVaultCreated={handleVaultCreated}
                              />
                            </div>

                            <div className="flex items-center gap-2 pl-2 pr-4 py-2 flex-shrink-0">
                              <div className="flex flex-1 items-center gap-1 min-w-0">
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      onClick={handleNewConversation}
                                      aria-label="Start new conversation"
                                      data-testid="agent-chat-new"
                                      className="h-8 w-8"
                                      disabled={isNewChatDisabled}
                                    >
                                      <Plus className="h-4 w-4" />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent side="top">Start new conversation</TooltipContent>
                                </Tooltip>

                                {!isFlowContext &&
                                  (conversationHistory.items.length > 0 || conversationId) && (
                                    <HistoryPopover
                                      isHistoryOpen={isHistoryOpen}
                                      setIsHistoryOpen={setIsHistoryOpen}
                                      conversationHistory={conversationHistory}
                                      handleHistorySelect={handleHistorySelect}
                                      historyLoadingId={historyLoadingId}
                                      historyError={historyError}
                                      onDownloadHistoryItem={handleDownloadHistoryItem}
                                      downloadingHistoryId={downloadingHistoryId}
                                      historyPage={historyPage}
                                      setHistoryPage={setHistoryPage}
                                    />
                                  )}

                                {messages.length > 0 && (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        onClick={handleDownloadConversation}
                                        disabled={isDownloadingConversation}
                                        aria-label="Download conversation"
                                        className="h-8 w-8"
                                      >
                                        {isDownloadingConversation ? (
                                          <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                          <Download className="h-4 w-4" />
                                        )}
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent side="top">
                                      Download conversation
                                    </TooltipContent>
                                  </Tooltip>
                                )}
                              </div>

                              <div className="flex flex-shrink-0 items-center gap-2">
                                <WebSearchToggle
                                  enabled={chatWebSearchEnabled}
                                  onToggle={setChatWebSearchEnabled}
                                  className="h-8 w-8"
                                />

                                {hasVectorDbSelector && (
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="h-8 gap-2 rounded-full px-3"
                                        aria-label="Select chat data sources"
                                      >
                                        <Database className="h-4 w-4" />
                                        <span className="text-xs sm:text-sm">
                                          {selectedVectorDbLabel}
                                        </span>
                                      </Button>
                                    </PopoverTrigger>
                                    <PopoverContent
                                      align="center"
                                      side="top"
                                      className="w-[280px] p-3"
                                    >
                                      <div className="space-y-3">
                                        <div>
                                          <div className="text-sm font-medium">
                                            Vector databases
                                          </div>
                                          <p className="text-xs text-muted-foreground">
                                            Choose which attached knowledge sources this chat can
                                            use.
                                          </p>
                                        </div>

                                        {isLoadingVectorDatabases ? (
                                          <div className="text-xs text-muted-foreground">
                                            Loading data sources...
                                          </div>
                                        ) : scopedVectorDatabases.length === 0 ? (
                                          <div className="text-xs text-muted-foreground">
                                            No attached vector databases available for this agent.
                                          </div>
                                        ) : (
                                          <div className="space-y-2">
                                            {scopedVectorDatabases.map((database) => {
                                              const checked = selectedChatDatabaseIds.includes(
                                                database.id
                                              );
                                              const collectionCount = Array.isArray(
                                                database.collections
                                              )
                                                ? database.collections.length
                                                : 0;

                                              return (
                                                <label
                                                  key={database.id}
                                                  className="flex cursor-pointer items-start gap-3 rounded-md border border-border/60 px-3 py-2"
                                                >
                                                  <Checkbox
                                                    checked={checked}
                                                    onCheckedChange={() =>
                                                      handleToggleChatDatabase(database.id)
                                                    }
                                                  />
                                                  <span className="min-w-0 flex-1">
                                                    <span className="block text-sm font-medium">
                                                      {database.name}
                                                    </span>
                                                    <span className="block text-xs text-muted-foreground">
                                                      {collectionCount} collection
                                                      {collectionCount === 1 ? '' : 's'}
                                                    </span>
                                                  </span>
                                                </label>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    </PopoverContent>
                                  </Popover>
                                )}

                                {voicePanelOpen && voice.isActive ? (
                                  <div className="flex items-center gap-2">
                                    <VoiceMicButton
                                      isActive={voice.isActive}
                                      isListening={voice.isListening}
                                      isProcessing={
                                        voice.isConnecting ||
                                        (voice.isSpeaking && !voice.isListening)
                                      }
                                      onClick={handleVoiceToggle}
                                    />
                                    <Popover
                                      open={voiceSettingsOpen}
                                      onOpenChange={setVoiceSettingsOpen}
                                    >
                                      <PopoverTrigger asChild>
                                        <Button
                                          type="button"
                                          size="icon"
                                          variant="ghost"
                                          className="h-8 w-8"
                                          aria-label="Voice options"
                                        >
                                          <ChevronDown className="h-4 w-4" />
                                        </Button>
                                      </PopoverTrigger>
                                      <PopoverContent
                                        align="end"
                                        side="top"
                                        className="w-[340px] p-0 border-0 bg-transparent shadow-none"
                                      >
                                        <VoiceSettingsControl
                                          languageMode={voice.voicePreferences.languageMode}
                                          suppressionProfile={
                                            voice.voicePreferences.suppressionProfile
                                          }
                                          onLanguageModeChange={(languageMode) =>
                                            voice.setVoicePreferences((current) => ({
                                              ...current,
                                              languageMode,
                                            }))
                                          }
                                          onSuppressionProfileChange={(suppressionProfile) =>
                                            voice.setVoicePreferences((current) => ({
                                              ...current,
                                              suppressionProfile,
                                            }))
                                          }
                                        />
                                      </PopoverContent>
                                    </Popover>
                                    <Button
                                      onClick={() => {
                                        voice.deactivate();
                                        setVoicePanelOpen(false);
                                      }}
                                      className="flex items-center gap-1.5 rounded-full bg-primary px-3 h-8 text-primary-foreground hover:bg-primary/90"
                                      aria-label="End voice session"
                                    >
                                      <span className="flex items-end gap-px h-3.5">
                                        {[0.6, 1.0, 0.7, 0.9, 0.5].map((h, i) => (
                                          <span
                                            key={i}
                                            style={{
                                              animationDelay: `${i * 80}ms`,
                                              height: `${Math.round(h * 14)}px`,
                                            }}
                                            className="w-[2px] rounded-full bg-primary-foreground animate-bounce"
                                          />
                                        ))}
                                      </span>
                                      <span className="text-sm font-medium">End</span>
                                    </Button>
                                  </div>
                                ) : (
                                  <div className="flex gap-2">
                                    <PromptEnhanceButton
                                      getValue={() => message}
                                      onLoadingChange={setIsEnhancing}
                                      onEnhanced={(text) =>
                                        actions.setCurrentQuery({
                                          agentId: activeConversationAgent.id,
                                          query: text,
                                        })
                                      }
                                      getMetadata={() =>
                                        composeEnhancePayload(
                                          modelPart({
                                            provider: activeConversationAgent?.provider,
                                            model: activeConversationAgent?.model,
                                          })
                                        )
                                      }
                                      disabled={
                                        isSending ||
                                        isUploading ||
                                        Boolean(awaitingApproval) ||
                                        isHumanApprovalPending ||
                                        !message.trim()
                                      }
                                      label={t('enhancePrompt')}
                                      className="h-8 w-8"
                                    />
                                    <div className="flex items-center gap-1">
                                      <VoiceMicButton
                                        isActive={voice.isActive}
                                        isListening={voice.isListening}
                                        isProcessing={
                                          voice.isConnecting ||
                                          (voice.isSpeaking && !voice.isListening)
                                        }
                                        disabled={isEnhancing}
                                        onClick={() => {
                                          if (voice.isActive) {
                                            voice.deactivate();
                                            setVoicePanelOpen(false);
                                          } else {
                                            voice.activate();
                                            setVoicePanelOpen(true);
                                          }
                                        }}
                                      />
                                      <Popover
                                        open={voiceSettingsOpen}
                                        onOpenChange={setVoiceSettingsOpen}
                                      >
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <PopoverTrigger asChild>
                                              <Button
                                                type="button"
                                                size="icon"
                                                variant="ghost"
                                                className="h-8 w-8"
                                                aria-label="Voice options"
                                              >
                                                <ChevronDown className="h-4 w-4" />
                                              </Button>
                                            </PopoverTrigger>
                                          </TooltipTrigger>
                                          <TooltipContent side="top">Voice options</TooltipContent>
                                        </Tooltip>
                                        <PopoverContent
                                          align="start"
                                          side="top"
                                          className="w-[340px] p-0 border-0 bg-transparent shadow-none"
                                        >
                                          <VoiceSettingsControl
                                            languageMode={voice.voicePreferences.languageMode}
                                            suppressionProfile={
                                              voice.voicePreferences.suppressionProfile
                                            }
                                            onLanguageModeChange={(languageMode) =>
                                              voice.setVoicePreferences((current) => ({
                                                ...current,
                                                languageMode,
                                              }))
                                            }
                                            onSuppressionProfileChange={(suppressionProfile) =>
                                              voice.setVoicePreferences((current) => ({
                                                ...current,
                                                suppressionProfile,
                                              }))
                                            }
                                          />
                                        </PopoverContent>
                                      </Popover>
                                    </div>
                                    <FileUploadPreview
                                      uploadedFiles={uploadedFiles}
                                      onFileSelect={handleFileSelect}
                                      onFileRemove={handleFileRemove}
                                      onValidationError={handleValidationError}
                                      maxFiles={MAX_FILES_PER_UPLOAD}
                                      disabled={isSending}
                                      hidePreview={true}
                                    >
                                      {({ onClick, disabled }) => (
                                        <Tooltip>
                                          <TooltipTrigger asChild>
                                            <Button
                                              onClick={onClick}
                                              disabled={
                                                disabled || isSending || Boolean(awaitingApproval)
                                              }
                                              size="icon"
                                              variant="ghost"
                                              className="h-8 w-8"
                                              aria-label="Attach file"
                                            >
                                              <Paperclip className="h-4 w-4" />
                                            </Button>
                                          </TooltipTrigger>
                                          <TooltipContent side="top">Attach file</TooltipContent>
                                        </Tooltip>
                                      )}
                                    </FileUploadPreview>
                                    <Button
                                      onClick={
                                        isSending || isUploading ? handleStopMessage : handleSend
                                      }
                                      disabled={
                                        !isSending &&
                                        !isUploading &&
                                        (isEnhancing ||
                                          (isHumanApprovalPending
                                            ? true
                                            : awaitingApproval
                                              ? !message.trim() || isApprovalActionPending
                                              : (kbEnabled &&
                                                  selectedKbFileIds.size > 0 &&
                                                  !kbSelectedHubId) ||
                                                (!message.trim() &&
                                                  uploadedFiles.length === 0 &&
                                                  selectedContextFiles.length === 0)))
                                      }
                                      size="icon"
                                      className="h-8 w-8 rounded-full"
                                      data-testid="agent-chat-send"
                                      aria-label={
                                        isSending || isUploading ? 'Stop message' : 'Send message'
                                      }
                                    >
                                      {isSending || isUploading ? (
                                        <Square className="h-4 w-4" fill="currentColor" />
                                      ) : (
                                        <Send className="h-4 w-4" />
                                      )}
                                    </Button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </Activity>

                      <Activity mode={voicePanelOpen && voice.isActive ? 'visible' : 'hidden'}>
                        <div className="flex items-center justify-center h-full max-h-full overflow-hidden py-2">
                          <div className="w-full max-w-[520px]">
                            <VoiceSessionCompact
                              isConnecting={voice.isConnecting}
                              isListening={voice.isListening}
                              isSpeaking={voice.isSpeaking}
                              transcript={voice.transcript}
                              interimTranscript={voice.interimTranscript}
                              noiseGateStatus={voice.noiseGateStatus}
                              onEnd={() => {
                                voice.deactivate();
                                setVoicePanelOpen(false);
                              }}
                            />
                          </div>
                        </div>
                      </Activity>
                      {/* Drag and drop overlay */}
                      {isDragging && (
                        <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-primary/5 backdrop-blur-sm">
                          <div className="flex flex-col items-center gap-2 text-primary">
                            <Paperclip className="h-8 w-8" />
                            <p className="text-sm font-medium">Drop files here</p>
                          </div>
                        </div>
                      )}
                    </SidebarFooter>
                  </div>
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

function HistoryPopover({
  isHistoryOpen,
  setIsHistoryOpen,
  conversationHistory,
  handleHistorySelect,
  historyLoadingId,
  historyError,
  onDownloadHistoryItem,
  downloadingHistoryId,
  historyPage,
  setHistoryPage,
}) {
  const totalPages = conversationHistory.totalPages ?? 1;
  return (
    <Popover open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Show history"
              data-testid="agent-chat-history"
              className="h-8 w-8"
            >
              <History className="h-4 w-4" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top">Show conversation history</TooltipContent>
      </Tooltip>

      <PopoverContent
        align="start"
        side="top"
        className="w-72 p-3"
        aria-label="Recent chat history"
        data-testid="agent-chat-history-panel"
      >
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Recent Topics</p>

          {/* List */}
          {conversationHistory.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading history...</p>
          ) : conversationHistory.error ? (
            <p className="text-sm text-destructive">{conversationHistory.error}</p>
          ) : conversationHistory.items.length > 0 ? (
            <div className="space-y-1">
              {conversationHistory.items.map((historyItem, index) => (
                <div
                  key={`${historyItem.id ?? 'history'}-${index}`}
                  className="flex items-center gap-1 rounded-md border border-transparent hover:border-border hover:bg-muted transition"
                >
                  <button
                    type="button"
                    onClick={() => handleHistorySelect(historyItem)}
                    disabled={historyLoadingId === historyItem.id}
                    className="flex flex-1 items-center min-w-0 p-2 text-left text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="line-clamp-1 flex-1">{historyItem.text}</span>
                    {historyLoadingId === historyItem.id && (
                      <Loader2 className="ml-1 h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`Download ${historyItem.text || 'conversation'}`}
                    disabled={downloadingHistoryId === historyItem.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDownloadHistoryItem?.(historyItem);
                    }}
                    className="shrink-0 p-1.5 rounded hover:bg-background/50 text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  >
                    {downloadingHistoryId === historyItem.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No history yet.</p>
          )}
          {historyError ? <p className="text-xs text-destructive">{historyError}</p> : null}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-1 border-t border-border">
              <button
                type="button"
                onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                disabled={historyPage <= 1 || conversationHistory.isLoading}
                className="text-xs px-2 py-1 rounded hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
              >
                ← Prev
              </button>
              <span className="text-xs text-muted-foreground">
                {historyPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setHistoryPage((p) => Math.min(totalPages, p + 1))}
                disabled={historyPage >= totalPages || conversationHistory.isLoading}
                className="text-xs px-2 py-1 rounded hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next →
              </button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

HistoryPopover.propTypes = {
  isHistoryOpen: PropTypes.bool.isRequired,
  setIsHistoryOpen: PropTypes.func.isRequired,
  conversationHistory: PropTypes.shape({
    items: PropTypes.arrayOf(
      PropTypes.shape({
        id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
        text: PropTypes.string,
      })
    ),
    isLoading: PropTypes.bool,
    error: PropTypes.string,
    page: PropTypes.number,
    totalPages: PropTypes.number,
    pageSize: PropTypes.number,
  }).isRequired,
  handleHistorySelect: PropTypes.func.isRequired,
  historyLoadingId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  historyError: PropTypes.string,
  onDownloadHistoryItem: PropTypes.func,
  downloadingHistoryId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  historyPage: PropTypes.number,
  setHistoryPage: PropTypes.func,
};

function ScrollToBottom({ className, status, messages, ...props }) {
  const { isAtBottom, scrollToBottom } = useStickToBottomContext();
  const [showButton, setShowButton] = useState(false);

  const updateShowButton = useCallback(() => {
    if (status === 'loading' || status === 'streaming' || messages.length === 0) {
      setShowButton(false);
      return;
    }

    const container = document.getElementById('stick-to-bottom-content');
    if (!container) {
      setShowButton(false);
      return;
    }

    const { scrollHeight, clientHeight } = container;
    setShowButton(scrollHeight > clientHeight + 1 && !isAtBottom);
  }, [isAtBottom, messages.length, status]);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(updateShowButton);
    return () => window.cancelAnimationFrame(rafId);
  }, [updateShowButton]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onResize = () => updateShowButton();
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
    };
  }, [updateShowButton]);

  if (status === 'loading' || status === 'streaming') return null;

  if (messages.length === 0) return null;

  return (
    showButton && (
      <Button
        variant="primary"
        className={cn(
          className,
          'h-8 w-8 rounded-full opacity-50 flex items-center justify-center absolute left-[50%] translate-x-[-50%] z-50 -top-8'
        )}
        onClick={scrollToBottom}
        {...props}
      >
        <ChevronDown />
      </Button>
    )
  );
}
