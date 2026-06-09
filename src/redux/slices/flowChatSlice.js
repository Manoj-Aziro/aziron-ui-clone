import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { joinBackendUrl } from '@/lib/backendUrl';
import {
  isExecutionConversationUserPrompt,
  mapFlowNodeStatusFromEventType,
  resolveCurrentFlowNode,
  resolveFlowEventType,
} from '@/utils/flow-util';
import { normalizeFlowStreamDisplayEvent } from '@/utils/flow-stream-display';

import { fileRegistry } from './chat/fileRegistry';
import { sendFlowMessage } from '../thunks/flowChatThunk';
import { checkFilesStatus, uploadAgentFiles } from '../thunks/fileThunk';

const generateId = () =>
  typeof globalThis !== 'undefined' &&
  globalThis.crypto &&
  typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;

// Used by resumeFlowExecution thunk — defined after slice so it can reference slice actions
const RESUME_FLOW_EXECUTION_TYPE = 'flowChat/resumeFlowExecution';

const FLOW_APPROVAL_ACTION_TYPES = new Set(['approve_flow', 'reject_flow']);
const activeExecutionConversationStreams = new Map();

const createInitialFlowExecutionState = () => ({
  executionId: null,
  flowStatus: 'idle',
  currentNode: '',
  progress: null,
  nodeStatuses: {},
  nodeDetails: {},
  events: [],
  lastEventType: null,
  updatedAt: null,
  awaitingApproval: null,
  flowGenerationEvents: [],
  approvalActionPending: null,
  resolvedApproval: null,
  createdFlowId: null,
  createdFlowName: null,
});

const isFlowApprovalActionType = (actionType) => FLOW_APPROVAL_ACTION_TYPES.has(actionType);

const normalizeApprovalActionType = ({ actionType = '', inputValue = '' }) => {
  const normalizedActionType = String(actionType || '')
    .trim()
    .toLowerCase();
  if (isFlowApprovalActionType(normalizedActionType)) {
    return normalizedActionType;
  }

  const normalizedInputValue = String(inputValue || '')
    .trim()
    .toLowerCase();
  if (!normalizedInputValue) {
    return '';
  }

  if (normalizedInputValue.includes('reject') || normalizedInputValue.includes('decline')) {
    return 'reject_flow';
  }

  if (normalizedInputValue.includes('approve')) {
    return 'approve_flow';
  }

  return '';
};

const buildApprovalActionMessage = ({ actionType = '', inputValue = '' }) => {
  const resolvedActionType = normalizeApprovalActionType({ actionType, inputValue });
  if (resolvedActionType === 'reject_flow') {
    return 'reject';
  }
  if (resolvedActionType === 'approve_flow') {
    return 'approve';
  }
  return String(inputValue || '').trim();
};

const toIsoTimestamp = (value) => {
  if (!value) {
    return new Date().toISOString();
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }

  return parsed.toISOString();
};

const toEpoch = (value) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
};

const resolveExecutionConversationContent = (message = {}) => {
  const rawContent =
    message?.message ??
    message?.content ??
    message?.metadata?.content ??
    message?.metadata?.message ??
    '';

  if (typeof rawContent === 'string') {
    return rawContent.trim();
  }

  if (rawContent == null) {
    return '';
  }

  try {
    return JSON.stringify(rawContent);
  } catch {
    return String(rawContent);
  }
};

const parseNodeOutputPayload = (value) => {
  if (!value) return null;
  if (typeof value === 'object') return value;
  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!(trimmed.startsWith('{') || trimmed.startsWith('['))) return null;

  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
};

export const findMatchingFlowApprovalAgentId = (chats = {}, executionId, nodeId) => {
  const normalizedExecutionId = String(executionId || '').trim();
  const normalizedNodeId = String(nodeId || '').trim();

  if (!normalizedExecutionId || !normalizedNodeId) {
    return null;
  }

  return (
    Object.entries(chats).find(([, flowState]) => {
      const awaitingApproval = flowState?.flowExecution?.awaitingApproval;
      return (
        String(awaitingApproval?.executionId || '').trim() === normalizedExecutionId &&
        String(awaitingApproval?.nodeId || '').trim() === normalizedNodeId
      );
    })?.[0] || null
  );
};

const buildApprovalPendingState = ({
  executionId,
  nodeId,
  actionType,
  source,
  notificationId,
}) => ({
  executionId: String(executionId || '').trim(),
  nodeId: String(nodeId || '').trim(),
  actionType: String(actionType || '').trim(),
  source: String(source || '').trim() || 'inline',
  notificationId: notificationId ? String(notificationId) : null,
  startedAt: new Date().toISOString(),
});

const buildResolvedApprovalState = ({ executionId, nodeId, actionType, notificationId }) => ({
  executionId: String(executionId || '').trim(),
  nodeId: String(nodeId || '').trim(),
  actionType: String(actionType || '').trim(),
  notificationId: notificationId ? String(notificationId) : null,
  resolvedAt: new Date().toISOString(),
});

const buildAwaitingApprovalStateFromExecutionMessage = (message = {}) => {
  const metadata =
    message?.metadata && typeof message.metadata === 'object' ? message.metadata : {};

  return {
    executionId: message?.execution_id || message?.executionId || '',
    nodeId: message?.node_id || message?.nodeId || '',
    nodeType: metadata.node_type || '',
    nodeName: message?.node_name || message?.nodeName || '',
    inputRequest: {
      prompt: message?.message || '',
      input_type: metadata.input_type || 'text',
      custom_fields: metadata.custom_fields || null,
      default_value: metadata.default_value || null,
      options: Array.isArray(metadata.options) ? metadata.options : [],
    },
    capturedAt: Date.now(),
  };
};

const shouldIgnoreExecutionConversationMessage = (flowExecution, executionMessage) => {
  if (!flowExecution || !executionMessage) {
    return false;
  }

  const resolvedApproval = flowExecution.resolvedApproval;
  if (!resolvedApproval) {
    return false;
  }

  const messageNodeId = String(executionMessage?.node_id || executionMessage?.nodeId || '').trim();
  const messageExecutionId = String(
    executionMessage?.execution_id || executionMessage?.executionId || ''
  ).trim();

  if (
    messageNodeId !== String(resolvedApproval.nodeId || '').trim() ||
    messageExecutionId !== String(resolvedApproval.executionId || '').trim()
  ) {
    return false;
  }

  if (
    String(executionMessage?.event_type || executionMessage?.eventType || '').trim() !==
    'input_required'
  ) {
    return false;
  }

  return (
    toEpoch(executionMessage?.created_at || executionMessage?.createdAt) <=
    toEpoch(resolvedApproval.resolvedAt)
  );
};

const createInitialFlowChatState = () => ({
  messages: [],
  currentQuery: '',
  status: 'idle',
  error: null,
  conversationId: null,
  currentUploadMessageId: null,
  activeRequestId: null,
  flowExecution: createInitialFlowExecutionState(),
  uploadedFiles: [],
  fileUploadError: null,
  lastUploadedFilesSnapshot: [],
  voiceSummary: null,
});

export const ensureFlowChatState = (state, flowId) => {
  if (!state.chats[flowId]) {
    state.chats[flowId] = createInitialFlowChatState();
  }
  if (!state.chats[flowId].flowExecution) {
    state.chats[flowId].flowExecution = createInitialFlowExecutionState();
  }
  if (!state.chats[flowId].uploadedFiles) {
    state.chats[flowId].uploadedFiles = [];
  }
  if (!state.chats[flowId].lastUploadedFilesSnapshot) {
    state.chats[flowId].lastUploadedFilesSnapshot = [];
  }
  if (state.chats[flowId].voiceSummary === undefined) {
    state.chats[flowId].voiceSummary = null;
  }
  return state.chats[flowId];
};

const initialState = {
  chats: {},
};

const flowChatSlice = createSlice({
  name: 'flowChat',
  initialState,
  reducers: {
    // ── Shared reducers ──────────────────────────────────────────────────────
    addUserMessage(state, action) {
      const { agentId, message, fileAttachments } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);
      flowState.messages.push({
        id: generateId(),
        sender: 'user',
        data: message,
        model: null,
        error: false,
        fileAttachments: fileAttachments || [],
      });
    },
    addAgentMessage(state, action) {
      const { agentId, response } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);
      flowState.messages.push({
        id: response?.id ?? generateId(),
        sender: 'agent',
        data: response?.content ?? '',
        model: response?.model ?? undefined,
        error: false,
        metadata: response?.metadata ?? undefined,
      });
      flowState.currentQuery = '';
      flowState.status = 'succeeded';
      flowState.error = null;

      const nextConversationId = response?.conversation_id ?? response?.conversationId;
      if (nextConversationId) {
        flowState.conversationId = nextConversationId;
      }
    },
    addAgentStreamEvent(state, action) {
      const { agentId, requestId, event } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);

      if (requestId && flowState.activeRequestId !== requestId) {
        return;
      }

      const eventType = event?.event_type || '';
      let content = event?.content || '';
      const visualStatus = event?.visual_status || '';

      if (eventType === 'thinking' || eventType === 'agent_thinking') {
        if (content) {
          const jsonMatch = content.match(/```json\n([\s\S]*?)\n```/);
          if (jsonMatch) {
            try {
              const thinkingData = JSON.parse(jsonMatch[1]);
              if (thinkingData.tool_calls && thinkingData.reasoning) {
                content = thinkingData.reasoning;
              }
            } catch {
              // Failed to parse JSON, keep the full content
            }
          }
        }
      }

      const importantEvents = [
        'thinking',
        'agent_thinking',
        'tool_execution_start',
        'tool_execution_complete',
        'vector_search_complete',
      ];

      if (importantEvents.includes(eventType) && content) {
        const metadata = {
          eventType,
          visualStatus,
          progressPct: event?.progress_pct,
          eventContext: event?.event_context,
          timestamp: event?.timestamp || new Date().toISOString(),
        };

        if (eventType === 'tool_execution_start' || eventType === 'tool_execution_complete') {
          if (event?.metadata?.tool_name) {
            metadata.tool_name = event.metadata.tool_name;
          } else if (event?.tool_name) {
            metadata.tool_name = event.tool_name;
          } else {
            try {
              let contentToParse = content;
              if (typeof contentToParse === 'string' && contentToParse.includes('```')) {
                const jsonMatch = contentToParse.match(/```(?:json)?\s*([\s\S]*?)```/);
                if (jsonMatch && jsonMatch[1]) {
                  contentToParse = jsonMatch[1].trim();
                }
              }
              const parsed = JSON.parse(contentToParse);
              metadata.tool_name =
                parsed.tool_name ||
                parsed.metadata?.tool_name ||
                parsed.result?.tool_name ||
                parsed.result?.metadata?.tool_name;
            } catch {
              // If parsing fails, tool_name will remain undefined
            }
          }
        }

        flowState.messages.push({
          id: event?.card_id || event?.id || generateId(),
          sender: 'agent',
          data: content,
          model: 'stream-event',
          error: false,
          metadata,
        });
      }
    },
    updateAgentStreamingMessage(state, action) {
      const { agentId, requestId, content, id, model } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);

      if (requestId && flowState.activeRequestId !== requestId) {
        return;
      }

      const streamingMessage = flowState.messages.find(
        (msg) => msg.sender === 'agent' && msg.id === id
      );

      if (streamingMessage) {
        streamingMessage.data = content;
        streamingMessage.model = model;
      } else {
        flowState.messages.push({
          id: id || generateId(),
          sender: 'agent',
          data: content,
          model: model || 'streaming',
          error: false,
          metadata: {
            streaming: true,
            timestamp: new Date().toISOString(),
          },
        });
      }
    },
    updateFileUploadProgress(state, action) {
      const { agentId, fileAttachments } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);

      const currentUploadMessageId = flowState.currentUploadMessageId;
      let targetMessage = null;
      if (currentUploadMessageId) {
        targetMessage = flowState.messages.find((msg) => msg.id === currentUploadMessageId) || null;
      }

      if (!targetMessage) {
        targetMessage =
          [...flowState.messages]
            .reverse()
            .find(
              (msg) =>
                msg.sender === 'user' &&
                Array.isArray(msg.fileAttachments) &&
                msg.fileAttachments.length > 0
            ) || null;
      }

      if (targetMessage && targetMessage.fileAttachments) {
        targetMessage.fileAttachments = fileAttachments;
      }
    },
    addErrorMessage(state, action) {
      const { agentId, error } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);
      flowState.messages.push({
        id: generateId(),
        sender: 'agent',
        data: error ?? 'Something went wrong. Please try again.',
        model: undefined,
        error: true,
      });
      flowState.status = 'failed';
      flowState.error = error ?? 'Something went wrong. Please try again.';
    },
    setCurrentQuery(state, action) {
      const { agentId, query } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);
      flowState.currentQuery = query;
    },
    setUploadingFiles(state, action) {
      const { agentId, files } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);
      flowState.uploadedFiles = [...flowState.uploadedFiles, ...files];
    },
    updateFilesUploadProgress(state, action) {
      const { agentId, fileIds, progress } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);
      flowState.uploadedFiles = flowState.uploadedFiles.map((file) =>
        fileIds.includes(file.id) ? { ...file, progress } : file
      );
    },
    clearUploadedFiles(state, action) {
      const { agentId, preserveRegistry = false } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);

      if (!preserveRegistry) {
        flowState.uploadedFiles.forEach((file) => {
          if (file.fileRefId) {
            fileRegistry.remove(file.fileRefId);
          }
        });
      }

      flowState.uploadedFiles = [];
      flowState.fileUploadError = null;
    },
    removeUploadedFile(state, action) {
      const { agentId, fileId } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);

      const fileToRemove = flowState.uploadedFiles.find((f) => f.id === fileId);
      if (fileToRemove?.fileRefId) {
        fileRegistry.remove(fileToRemove.fileRefId);
      }

      flowState.uploadedFiles = flowState.uploadedFiles.filter((f) => f.id !== fileId);
    },
    setFileUploadError(state, action) {
      const { agentId, error } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);
      flowState.fileUploadError = error;
    },
    setAgentConversationHistory(state, action) {
      const { agentId, messages = [], conversationId = null } = action.payload ?? {};
      if (!agentId) {
        return;
      }
      const flowState = ensureFlowChatState(state, agentId);
      flowState.messages = Array.isArray(messages) ? messages : [];
      flowState.currentQuery = '';
      flowState.status = 'idle';
      flowState.error = null;
      flowState.conversationId = conversationId;
    },
    resetChat(state, action) {
      const { agentId } = action.payload;
      const flowState = state.chats[agentId];

      if (flowState?.uploadedFiles) {
        flowState.uploadedFiles.forEach((file) => {
          if (file.fileRefId) {
            fileRegistry.remove(file.fileRefId);
          }
        });
      }
      if (flowState?.lastUploadedFilesSnapshot) {
        flowState.lastUploadedFilesSnapshot.forEach((file) => {
          if (file.fileRefId) {
            fileRegistry.remove(file.fileRefId);
          }
        });
      }

      state.chats[agentId] = createInitialFlowChatState();
    },
    stopMessage(state, action) {
      const { agentId } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);
      flowState.status = 'idle';
      flowState.voiceSummary = null;
    },
    setVoiceSummary(state, action) {
      const { agentId, summary } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);
      flowState.voiceSummary = summary;
    },
    setAgentConversationId(state, action) {
      const { agentId, conversationId = null } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);
      flowState.conversationId = conversationId;
    },

    // ── Flow-exclusive reducers ───────────────────────────────────────────────
    recordFlowExecutionEvent(state, action) {
      const { agentId, event } = action.payload ?? {};
      if (!agentId || !event || typeof event !== 'object') {
        return;
      }

      const flowState = ensureFlowChatState(state, agentId);
      const flowExecution = flowState.flowExecution || createInitialFlowExecutionState();

      const eventType = resolveFlowEventType(event);
      const eventActionType = eventType;

      const executionId = event?.execution_id || null;
      const timestamp = event?.timestamp || new Date().toISOString();
      const status = event?.status || {};
      // Detect backend flow_completed event — overrides any status value
      const isFlowCompletedEvent = eventActionType === 'flow_completed';
      const rawFlowStatus = status?.flow_status || flowExecution.flowStatus || 'idle';
      const flowStatus = isFlowCompletedEvent ? 'completed' : rawFlowStatus;
      const nodeId = event?.event?.node_id || event?.node_id || '';
      const nodeName = event?.event?.node_name || event?.node_name || '';
      const nodeType = event?.event?.node_type || event?.node_type || '';
      const prevNodeId =
        event?.event?.prev_node_id || event?.prev_node_id || event?.event?.prevNodeId || '';
      const priority = event?.event?.priority || event?.priority || 'low';
      const rawMessage = event?.message;
      let messageContent = '';
      if (typeof rawMessage === 'string') {
        messageContent = rawMessage;
      } else if (rawMessage && typeof rawMessage === 'object') {
        if (typeof rawMessage.content === 'string') {
          messageContent = rawMessage.content;
        }
      }
      const streamEventPayload = event?.event && typeof event.event === 'object' ? event.event : {};
      const hasNodeInput =
        Object.prototype.hasOwnProperty.call(streamEventPayload, 'node_input') ||
        Object.prototype.hasOwnProperty.call(event, 'node_input');
      const hasNodeOutput =
        Object.prototype.hasOwnProperty.call(streamEventPayload, 'node_output') ||
        Object.prototype.hasOwnProperty.call(event, 'node_output');
      const nodeInput = hasNodeInput
        ? (streamEventPayload?.node_input ?? event?.node_input)
        : undefined;
      const nodeOutput = hasNodeOutput
        ? (streamEventPayload?.node_output ?? event?.node_output)
        : undefined;

      if (executionId && flowExecution.executionId && flowExecution.executionId !== executionId) {
        flowExecution.nodeStatuses = {};
        flowExecution.nodeDetails = {};
        flowExecution.events = [];
      }

      flowExecution.executionId = executionId || flowExecution.executionId;
      flowExecution.flowStatus = flowStatus;
      // Clear the running node immediately on completion so UI resets without waiting for further events
      if (isFlowCompletedEvent) {
        flowExecution.currentNode = '';
      } else {
        flowExecution.currentNode = resolveCurrentFlowNode({
          status,
          eventType,
          nodeId,
          existingCurrentNode: flowExecution.currentNode,
        });
      }
      flowExecution.progress = status?.progress || flowExecution.progress;
      flowExecution.lastEventType = eventActionType || eventType;
      flowExecution.updatedAt = timestamp;

      if (nodeId) {
        flowExecution.nodeStatuses[nodeId] = mapFlowNodeStatusFromEventType(
          eventType,
          flowExecution.nodeStatuses[nodeId]
        );
      }

      const eventId =
        event?.event_id || event?.id || `${timestamp}-${eventType}-${nodeId || 'flow'}`;
      flowExecution.events.push({
        id: eventId,
        executionId: executionId || flowExecution.executionId || null,
        eventType,
        prevNodeId,
        nodeId,
        nodeName,
        nodeType,
        priority,
        flowStatus,
        timestamp,
        message: messageContent,
        nodeInput,
        nodeOutput,
      });

      if (flowExecution.events.length > 150) {
        flowExecution.events = flowExecution.events.slice(-150);
      }

      if (nodeId) {
        const existingNodeDetails = flowExecution.nodeDetails?.[nodeId] || {};
        const nextNodeDetails = {
          ...existingNodeDetails,
          eventId,
          executionId: executionId || flowExecution.executionId || null,
          eventType,
          prevNodeId,
          nodeId,
          nodeName: nodeName || existingNodeDetails.nodeName || '',
          nodeType: nodeType || existingNodeDetails.nodeType || '',
          priority,
          flowStatus,
          timestamp,
          message: messageContent || existingNodeDetails.message || '',
        };

        if (hasNodeInput) {
          nextNodeDetails.nodeInput = nodeInput;
        }

        if (hasNodeOutput) {
          nextNodeDetails.nodeOutput = nodeOutput;
        }

        flowExecution.nodeDetails[nodeId] = nextNodeDetails;
      }

      flowState.flowExecution = flowExecution;
    },
    upsertFlowProgressEvent(state, action) {
      const {
        agentId,
        displayEvent,
        executionId = null,
        flowStatus = null,
        progress = null,
      } = action.payload ?? {};
      if (!agentId || !displayEvent || typeof displayEvent !== 'object') {
        return;
      }

      const flowState = ensureFlowChatState(state, agentId);
      const flowExecution = flowState.flowExecution || createInitialFlowExecutionState();
      const eventId =
        displayEvent.id ||
        `${displayEvent.eventType || 'flow-event'}-${displayEvent.timestamp || Date.now()}`;
      const nextEvent = {
        ...displayEvent,
        id: eventId,
        executionId: executionId || displayEvent.executionId || flowExecution.executionId || null,
      };
      const existingIndex = flowExecution.events.findIndex((event) => event.id === eventId);

      if (existingIndex >= 0) {
        flowExecution.events[existingIndex] = {
          ...flowExecution.events[existingIndex],
          ...nextEvent,
        };
      } else {
        flowExecution.events.push(nextEvent);
      }

      if (flowExecution.events.length > 150) {
        flowExecution.events = flowExecution.events.slice(-150);
      }

      flowExecution.executionId = executionId || flowExecution.executionId;
      flowExecution.flowStatus = flowStatus || flowExecution.flowStatus;
      flowExecution.progress = progress || flowExecution.progress;
      flowExecution.lastEventType = displayEvent.eventType || flowExecution.lastEventType;
      flowExecution.updatedAt = displayEvent.timestamp || new Date().toISOString();
      flowState.flowExecution = flowExecution;
    },
    appendNodePanel(state, action) {
      const {
        agentId,
        nodeId,
        nodeName = '',
        nodeType = '',
        panel,
        executionId = null,
      } = action.payload ?? {};
      if (!agentId || !nodeId || !panel) {
        return;
      }

      const flowState = ensureFlowChatState(state, agentId);
      const flowExecution = flowState.flowExecution || createInitialFlowExecutionState();
      const existingNodeDetails = flowExecution.nodeDetails?.[nodeId] || {};
      const panels = Array.isArray(existingNodeDetails.panels)
        ? [...existingNodeDetails.panels, panel]
        : [panel];

      flowExecution.nodeDetails[nodeId] = {
        ...existingNodeDetails,
        executionId: executionId || existingNodeDetails.executionId || flowExecution.executionId,
        nodeId,
        nodeName: nodeName || existingNodeDetails.nodeName || '',
        nodeType: nodeType || existingNodeDetails.nodeType || '',
        panels,
      };
      flowState.flowExecution = flowExecution;
    },
    addFlowNodeResult(state, action) {
      const {
        agentId,
        nodeId,
        nodeName = '',
        nodeType = '',
        nodeOutput,
        executionId = null,
      } = action.payload ?? {};
      if (!agentId || !nodeId) {
        return;
      }

      const flowState = ensureFlowChatState(state, agentId);
      const flowExecution = flowState.flowExecution || createInitialFlowExecutionState();
      const existingNodeDetails = flowExecution.nodeDetails?.[nodeId] || {};

      flowExecution.nodeDetails[nodeId] = {
        ...existingNodeDetails,
        executionId: executionId || existingNodeDetails.executionId || flowExecution.executionId,
        nodeId,
        nodeName: nodeName || existingNodeDetails.nodeName || '',
        nodeType: nodeType || existingNodeDetails.nodeType || '',
        nodeOutput,
      };
      flowState.flowExecution = flowExecution;
    },
    recordFlowGenerationEvent(state, action) {
      const { agentId, event } = action.payload ?? {};
      if (!agentId || !event || typeof event !== 'object') return;

      const flowState = ensureFlowChatState(state, agentId);
      if (!flowState.flowExecution) {
        flowState.flowExecution = createInitialFlowExecutionState();
      }
      if (!Array.isArray(flowState.flowExecution.flowGenerationEvents)) {
        flowState.flowExecution.flowGenerationEvents = [];
      }
      flowState.flowExecution.flowGenerationEvents.push(event);
    },
    setFlowExecutionSnapshot(state, action) {
      const {
        agentId,
        executionId = null,
        flowStatus = 'idle',
        currentNode = '',
        progress = null,
        nodeStatuses = {},
        nodeDetails = {},
        events = [],
        lastEventType = null,
        updatedAt = null,
        awaitingApproval = null,
      } = action.payload ?? {};
      if (!agentId) {
        return;
      }

      const flowState = ensureFlowChatState(state, agentId);
      const nowIso = new Date().toISOString();
      const safeEvents = Array.isArray(events) ? events.slice(-150) : [];

      flowState.flowExecution = {
        ...createInitialFlowExecutionState(),
        executionId,
        flowStatus,
        currentNode: currentNode ? String(currentNode) : '',
        progress: progress && typeof progress === 'object' ? progress : null,
        nodeStatuses: nodeStatuses && typeof nodeStatuses === 'object' ? nodeStatuses : {},
        nodeDetails: nodeDetails && typeof nodeDetails === 'object' ? nodeDetails : {},
        events: safeEvents,
        lastEventType: lastEventType || safeEvents.at(-1)?.eventType || null,
        updatedAt: updatedAt || nowIso,
        awaitingApproval:
          awaitingApproval && typeof awaitingApproval === 'object'
            ? {
                executionId: String(awaitingApproval.executionId || '').trim(),
                nodeId: String(awaitingApproval.nodeId || '').trim(),
                nodeType: String(awaitingApproval.nodeType || '').trim(),
                nodeName: String(awaitingApproval.nodeName || '').trim(),
                inputRequest:
                  awaitingApproval.inputRequest && typeof awaitingApproval.inputRequest === 'object'
                    ? {
                        prompt: awaitingApproval.inputRequest.prompt ?? '',
                        input_type:
                          awaitingApproval.inputRequest.input_type ??
                          awaitingApproval.inputRequest.inputType ??
                          'text',
                        custom_fields:
                          awaitingApproval.inputRequest.custom_fields ??
                          awaitingApproval.inputRequest.customFields ??
                          null,
                        default_value:
                          awaitingApproval.inputRequest.default_value ??
                          awaitingApproval.inputRequest.defaultValue ??
                          null,
                        options: Array.isArray(awaitingApproval.inputRequest.options)
                          ? awaitingApproval.inputRequest.options
                          : [],
                      }
                    : null,
                capturedAt:
                  awaitingApproval.capturedAt &&
                  Number.isFinite(Number(awaitingApproval.capturedAt))
                    ? Number(awaitingApproval.capturedAt)
                    : Date.now(),
              }
            : null,
      };
    },
    addFlowNotification(state, action) {
      const { agentId, notification } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);

      const eventType = notification?.event?.type || notification?.type || 'notification';
      const executionId = String(notification?.execution_id || '').trim();
      const showInConversation =
        notification?.message?.show_in_conversation === true ||
        notification?.event?.show_in_conversation === true;

      if (eventType === 'resume_json_preview' || eventType === 'agent_input') {
        return;
      }

      if (executionId && showInConversation) {
        const hasProgressMessage = (flowState.messages || []).some(
          (message) =>
            message?.model === 'flow-progress' && message?.metadata?.executionId === executionId
        );
        if (hasProgressMessage) {
          return;
        }
      }

      const messageContent =
        notification?.message?.content ||
        notification?.event?.message ||
        'Flow notification received';
      const nodeId = notification?.event?.node_id || notification?.node_id || '';
      const nodeName = notification?.event?.node_name || notification?.node_name || '';

      const messageId = notification?.event_id || notification?.id;
      if (messageId && flowState.messages.some((m) => m.id === messageId)) {
        return;
      }

      flowState.messages.push({
        id: messageId || generateId(),
        sender: 'agent',
        data: messageContent,
        model: 'flow-notification',
        error: false,
        metadata: {
          eventType,
          nodeId,
          nodeName,
          timestamp: notification?.timestamp || new Date().toISOString(),
          flowId: notification?.flow_id,
          executionId: executionId || notification?.execution_id,
        },
      });
    },
    upsertFlowProgressEvent(state, action) {
      const { agentId, displayEvent, executionId, flowStatus, progress } = action.payload ?? {};
      if (!agentId || !displayEvent || typeof displayEvent !== 'object') {
        return;
      }

      const flowState = ensureFlowChatState(state, agentId);
      const resolvedExecutionId =
        String(executionId || displayEvent?.raw?.executionId || '').trim() || null;
      const resolvedFlowStatus =
        String(flowStatus || '').trim() ||
        (displayEvent.status === 'completed'
          ? 'completed'
          : displayEvent.status === 'failed'
            ? 'failed'
            : displayEvent.status === 'pending'
              ? 'pending'
              : displayEvent.status === 'running'
                ? 'running'
                : flowState.flowExecution?.flowStatus || 'running');
      const resolvedProgress = progress || displayEvent.progress || null;

      const existingIdx = (flowState.messages || []).findIndex(
        (message) =>
          message?.model === 'flow-progress' &&
          (resolvedExecutionId
            ? message?.metadata?.executionId === resolvedExecutionId
            : !message?.metadata?.executionId)
      );

      const nextStep = {
        ...displayEvent,
        id: String(displayEvent.id || generateId()),
      };

      if (existingIdx === -1) {
        flowState.messages.push({
          id: `flow-progress-${resolvedExecutionId || nextStep.id}`,
          sender: 'agent',
          role: 'assistant',
          data: '',
          model: 'flow-progress',
          error: false,
          metadata: {
            eventType: 'flow_progress',
            executionId: resolvedExecutionId,
            flowStatus: resolvedFlowStatus,
            progress: resolvedProgress,
            steps: [nextStep],
            timestamp: nextStep.timestamp || new Date().toISOString(),
          },
        });
        return;
      }

      const existing = flowState.messages[existingIdx];
      const existingSteps = Array.isArray(existing?.metadata?.steps) ? existing.metadata.steps : [];
      const stepIdx = existingSteps.findIndex((step) => step?.id === nextStep.id);
      const nextSteps =
        stepIdx === -1
          ? [...existingSteps, nextStep]
          : existingSteps.map((step, index) =>
              index === stepIdx ? { ...step, ...nextStep } : step
            );

      flowState.messages[existingIdx] = {
        ...existing,
        metadata: {
          ...(existing.metadata || {}),
          flowStatus: resolvedFlowStatus,
          progress: resolvedProgress || existing.metadata?.progress || null,
          steps: nextSteps.slice(-120),
          timestamp: nextStep.timestamp || existing.metadata?.timestamp || new Date().toISOString(),
        },
      };
    },
    addFlowNodeResult(state, action) {
      const { agentId, nodeId, nodeName, nodeType, nodeOutput, executionId } = action.payload;
      const flowState = ensureFlowChatState(state, agentId);
      const normalizedNodeOutput = parseNodeOutputPayload(nodeOutput) || nodeOutput || {};

      // If a flow-node-result message was already created for this nodeId by an
      // earlier streaming panel (appendNodePanel), update it in place — merging
      // the final node_output over the live-accumulated one — instead of pushing
      // a duplicate card.
      const existingIdx = (flowState.messages || []).findIndex(
        (m) =>
          m?.model === 'flow-node-result' &&
          m?.metadata?.nodeId === nodeId &&
          (executionId == null || m?.metadata?.executionId === executionId)
      );
      if (existingIdx !== -1) {
        const existing = flowState.messages[existingIdx];
        const livePanels = existing?.metadata?.nodeOutput?.panels;
        const finalPanels = normalizedNodeOutput?.panels;
        // Live-emitted panels are the truth for ordering and content; the final
        // payload typically carries the same set but may include additional keys.
        const mergedPanels =
          Array.isArray(livePanels) && livePanels.length ? livePanels : finalPanels;
        flowState.messages[existingIdx] = {
          ...existing,
          metadata: {
            ...existing.metadata,
            eventType: 'node_completed',
            nodeName: nodeName || existing.metadata?.nodeName || '',
            nodeType: nodeType || existing.metadata?.nodeType || '',
            nodeOutput: {
              ...(normalizedNodeOutput || {}),
              ...(mergedPanels ? { panels: mergedPanels } : {}),
            },
          },
        };
        return;
      }

      flowState.messages.push({
        id: generateId(),
        sender: 'agent',
        data: `Node **${nodeName || nodeId}** completed`,
        model: 'flow-node-result',
        error: false,
        metadata: {
          eventType: 'node_completed',
          nodeId: nodeId || '',
          nodeName: nodeName || '',
          nodeType: nodeType || '',
          nodeOutput: normalizedNodeOutput,
          executionId: executionId || null,
          timestamp: new Date().toISOString(),
        },
      });
    },
    // appendNodePanel: append a single live-streamed panel (chart/table/etc.)
    // to the flow-node-result card for `nodeId`. If no card exists yet for that
    // node, create a stub one and push the first panel onto it. Subsequent
    // panels mutate the same card in place, so the chat shows panels arriving
    // one by one while the node is still running.
    appendNodePanel(state, action) {
      const { agentId, nodeId, nodeName, nodeType, panel, executionId } = action.payload || {};
      if (!agentId || !nodeId || !panel || typeof panel !== 'object') return;
      const flowState = ensureFlowChatState(state, agentId);

      const idx = (flowState.messages || []).findIndex(
        (m) =>
          m?.model === 'flow-node-result' &&
          m?.metadata?.nodeId === nodeId &&
          (executionId == null || m?.metadata?.executionId === executionId)
      );

      if (idx === -1) {
        flowState.messages.push({
          id: generateId(),
          sender: 'agent',
          data: `Node **${nodeName || nodeId}** running…`,
          model: 'flow-node-result',
          error: false,
          metadata: {
            eventType: 'node_progress',
            nodeId,
            nodeName: nodeName || '',
            nodeType: nodeType || '',
            executionId: executionId || null,
            timestamp: new Date().toISOString(),
            nodeOutput: {
              status: 'running',
              panels: [panel],
            },
          },
        });
        return;
      }

      const existing = flowState.messages[idx];
      const prevPanels = Array.isArray(existing?.metadata?.nodeOutput?.panels)
        ? existing.metadata.nodeOutput.panels
        : [];
      flowState.messages[idx] = {
        ...existing,
        metadata: {
          ...existing.metadata,
          nodeOutput: {
            ...(existing.metadata?.nodeOutput || {}),
            panels: [...prevPanels, panel],
          },
        },
      };
    },
    addExecutionConversationMessage(state, action) {
      const { agentId, message } = action.payload ?? {};
      if (!agentId || !message || typeof message !== 'object') {
        return;
      }

      const flowState = ensureFlowChatState(state, agentId);
      const flowExecution = flowState.flowExecution || createInitialFlowExecutionState();

      if (shouldIgnoreExecutionConversationMessage(flowExecution, message)) {
        return;
      }

      const executionMessageId = String(message?.id || '').trim();
      const messageContent = resolveExecutionConversationContent(message);
      const executionMessageTimestamp = toIsoTimestamp(message?.created_at || message?.createdAt);
      const messageNodeId = String(message?.node_id || message?.nodeId || '').trim();
      const messageExecutionId = String(message?.execution_id || message?.executionId || '').trim();
      const sender = isExecutionConversationUserPrompt(message) ? 'user' : 'agent';
      const role = sender === 'user' ? 'user' : 'assistant';

      const alreadyExists = flowState.messages.some((existingMessage) => {
        const metadata = existingMessage?.metadata || {};
        if (executionMessageId && metadata.executionMessageId === executionMessageId) {
          return true;
        }

        return (
          existingMessage.sender === sender &&
          String(existingMessage.data || '').trim() === messageContent &&
          String(metadata.executionId || '').trim() === messageExecutionId &&
          String(metadata.nodeId || '').trim() === messageNodeId &&
          toIsoTimestamp(metadata.timestamp) === executionMessageTimestamp
        );
      });

      if (!alreadyExists) {
        flowState.messages.push({
          id: executionMessageId || generateId(),
          sender,
          role,
          data: messageContent,
          model: 'flow',
          error: false,
          metadata: {
            ...(message?.metadata && typeof message.metadata === 'object' ? message.metadata : {}),
            eventType: message?.event_type || message?.eventType || 'message',
            executionId: messageExecutionId || null,
            nodeId: messageNodeId || null,
            nodeName: message?.node_name || message?.nodeName || '',
            executionMessageId: executionMessageId || null,
            timestamp: executionMessageTimestamp,
          },
        });

        // For node_completed events, the backend (sse_stream.go enrichMessage)
        // attaches the node's full output under metadata.node_output. Mirror
        // the live SSE branch in flowChatThunk: when the output is "rich"
        // (artifact_path / metrics / panels / …) emit a separate
        // flow-node-result message so FlowNodeResultCard renders the
        // <video>/<chart>/<table> inline. Without this the chat shows only
        // plain "Completed: …" text for runs triggered outside the chat
        // (e.g. via aziron-cli flows execute).
        const incomingMetadata =
          message?.metadata && typeof message.metadata === 'object' ? message.metadata : {};
        const nodeOutputRaw =
          parseNodeOutputPayload(incomingMetadata.node_output ?? incomingMetadata.nodeOutput) ||
          null;
        // code_block-style envelopes wrap the real return value under .output.
        const effectiveNodeOutput =
          nodeOutputRaw && typeof nodeOutputRaw === 'object'
            ? nodeOutputRaw.output && typeof nodeOutputRaw.output === 'object'
              ? parseNodeOutputPayload(nodeOutputRaw.output) || nodeOutputRaw.output
              : nodeOutputRaw
            : null;
        const eventType = String(message?.event_type || message?.eventType || '').trim();
        const isRichOutput =
          effectiveNodeOutput &&
          (effectiveNodeOutput.inference_metrics ||
            effectiveNodeOutput.metrics ||
            effectiveNodeOutput.artifact_path ||
            effectiveNodeOutput.artifact_url ||
            effectiveNodeOutput.training_metrics ||
            effectiveNodeOutput.result ||
            effectiveNodeOutput.adaptive_card ||
            effectiveNodeOutput.media_type ||
            (Array.isArray(effectiveNodeOutput.panels) && effectiveNodeOutput.panels.length));
        if (eventType === 'node_completed' && isRichOutput) {
          flowState.messages.push({
            id: `${executionMessageId || generateId()}-result`,
            sender: 'agent',
            role: 'assistant',
            data: `Node **${message?.node_name || messageNodeId}** completed`,
            model: 'flow-node-result',
            error: false,
            metadata: {
              eventType: 'node_completed',
              nodeId: messageNodeId || '',
              nodeName: message?.node_name || message?.nodeName || '',
              nodeType: incomingMetadata?.node_type || incomingMetadata?.nodeType || '',
              nodeOutput: effectiveNodeOutput,
              executionId: messageExecutionId || null,
              timestamp: executionMessageTimestamp,
            },
          });
        }
      }

      if (String(message?.event_type || message?.eventType || '').trim() === 'input_required') {
        const nextAwaitingApproval = buildAwaitingApprovalStateFromExecutionMessage(message);
        flowExecution.awaitingApproval = nextAwaitingApproval;
        flowExecution.currentNode = nextAwaitingApproval.nodeId || flowExecution.currentNode;
        flowExecution.nodeStatuses[nextAwaitingApproval.nodeId] = 'Executing';
        flowExecution.nodeDetails[nextAwaitingApproval.nodeId] = {
          ...(flowExecution.nodeDetails[nextAwaitingApproval.nodeId] || {}),
          executionId: nextAwaitingApproval.executionId || flowExecution.executionId,
          nodeId: nextAwaitingApproval.nodeId,
          nodeName: nextAwaitingApproval.nodeName,
          nodeType: nextAwaitingApproval.nodeType,
          eventType: 'input_required',
          flowStatus: flowExecution.flowStatus || 'running',
          timestamp: executionMessageTimestamp,
          message: messageContent,
        };
        flowExecution.lastEventType = 'input_required';
        flowExecution.updatedAt = executionMessageTimestamp;
        flowState.status = 'idle';
      }

      flowState.flowExecution = flowExecution;
    },
    setFlowApprovalActionPending(state, action) {
      const { agentId, executionId, nodeId, actionType, source, notificationId } =
        action.payload ?? {};
      if (!agentId || !executionId || !nodeId || !isFlowApprovalActionType(actionType)) {
        return;
      }

      const flowState = ensureFlowChatState(state, agentId);
      const flowExecution = flowState.flowExecution || createInitialFlowExecutionState();
      flowExecution.approvalActionPending = buildApprovalPendingState({
        executionId,
        nodeId,
        actionType,
        source,
        notificationId,
      });
      flowState.flowExecution = flowExecution;
    },
    clearFlowApprovalActionPending(state, action) {
      const { agentId, executionId, nodeId } = action.payload ?? {};
      if (!agentId) {
        return;
      }

      const flowState = ensureFlowChatState(state, agentId);
      const flowExecution = flowState.flowExecution || createInitialFlowExecutionState();
      const pendingApproval = flowExecution.approvalActionPending;

      if (!pendingApproval) {
        return;
      }

      if (
        executionId &&
        String(pendingApproval.executionId || '').trim() !== String(executionId || '').trim()
      ) {
        return;
      }

      if (nodeId && String(pendingApproval.nodeId || '').trim() !== String(nodeId || '').trim()) {
        return;
      }

      flowExecution.approvalActionPending = null;
      flowState.flowExecution = flowExecution;
    },
    syncFlowApprovalFromNotification(state, action) {
      const { agentId, executionId, nodeId, actionType, notificationId } = action.payload ?? {};
      if (!agentId || !executionId || !nodeId || !isFlowApprovalActionType(actionType)) {
        return;
      }

      const flowState = ensureFlowChatState(state, agentId);
      const flowExecution = flowState.flowExecution || createInitialFlowExecutionState();
      const approvalMessage = buildApprovalActionMessage({ actionType });
      const approvalMessageId = `notification-action:${executionId}:${nodeId}:${actionType}`;
      const hasApprovalMessage = flowState.messages.some(
        (message) => message.id === approvalMessageId
      );

      if (!hasApprovalMessage) {
        flowState.messages.push({
          id: approvalMessageId,
          sender: 'user',
          data: approvalMessage,
          model: null,
          error: false,
          metadata: {
            notificationId: notificationId ? String(notificationId) : null,
            executionId,
            nodeId,
            approvalActionType: actionType,
            timestamp: new Date().toISOString(),
          },
        });
      }

      if (
        String(flowExecution.awaitingApproval?.executionId || '').trim() ===
          String(executionId).trim() &&
        String(flowExecution.awaitingApproval?.nodeId || '').trim() === String(nodeId).trim()
      ) {
        flowExecution.awaitingApproval = null;
      }

      flowExecution.executionId = String(executionId).trim() || flowExecution.executionId;
      flowExecution.currentNode = String(nodeId).trim() || flowExecution.currentNode;
      flowExecution.nodeStatuses[nodeId] = 'Completed';
      flowExecution.approvalActionPending = null;
      flowExecution.resolvedApproval = buildResolvedApprovalState({
        executionId,
        nodeId,
        actionType,
        notificationId,
      });
      flowExecution.lastEventType = actionType;
      flowExecution.updatedAt = flowExecution.resolvedApproval.resolvedAt;
      flowState.flowExecution = flowExecution;
      flowState.status = 'loading';
      flowState.error = null;
    },
    completeExecutionConversationStream(state, action) {
      const { agentId, executionId, status } = action.payload ?? {};
      if (!agentId) {
        return;
      }

      const flowState = ensureFlowChatState(state, agentId);
      const flowExecution = flowState.flowExecution || createInitialFlowExecutionState();

      if (
        executionId &&
        String(flowExecution.executionId || '').trim() !== String(executionId || '').trim()
      ) {
        return;
      }

      flowExecution.approvalActionPending = null;
      flowExecution.updatedAt = new Date().toISOString();
      if (status) {
        flowExecution.flowStatus = String(status).trim() || flowExecution.flowStatus;
      }
      flowState.flowExecution = flowExecution;

      if (status === 'failed' || status === 'cancelled') {
        flowState.status = 'failed';
      } else if (!flowExecution.awaitingApproval) {
        flowState.status = 'succeeded';
      } else {
        flowState.status = 'idle';
      }
    },
  },
  extraReducers: (builder) => {
    builder
      // ── sendFlowMessage ────────────────────────────────────────────────────
      .addCase(sendFlowMessage.pending, (state, action) => {
        const { agentId, message, fileAttachments, fileMetadataIds, agent } = action.meta.arg;

        const flowState = ensureFlowChatState(state, agentId);
        const isCreateFlow = agent?.flowChatMode === 'create';

        flowState.activeRequestId = action.meta.requestId;
        flowState.flowExecution = createInitialFlowExecutionState();

        if (isCreateFlow) {
          flowState.flowExecution.flowGenerationEvents = [];
        }

        flowState.lastUploadedFilesSnapshot = [...flowState.uploadedFiles];

        let messageFileAttachments = fileAttachments;

        if (!messageFileAttachments && fileMetadataIds && fileMetadataIds.length > 0) {
          messageFileAttachments = flowState.uploadedFiles
            .filter((f) => fileMetadataIds.includes(f.fileMetadataId))
            .map((f) => ({
              name: f.name,
              size: f.size,
              type: f.type,
              fileMetadataId: f.fileMetadataId,
              uploadStatus: 'completed',
              uploadProgress: 100,
              fileRefId: f.fileRefId,
              preview: f.preview,
            }));
        }

        if (message?.trim() || messageFileAttachments) {
          const messageId = generateId();
          flowState.messages.push({
            id: messageId,
            sender: 'user',
            data: message || '',
            model: null,
            error: false,
            fileAttachments: messageFileAttachments || undefined,
          });
          flowState.currentUploadMessageId = messageId;
        }

        flowState.status = 'loading';
        flowState.error = null;
      })
      .addCase(sendFlowMessage.fulfilled, (state, action) => {
        const { agentId, response, conversationId } = action.payload;

        const flowState = ensureFlowChatState(state, agentId);
        const requestedConversationId = action.meta?.arg?.conversationId ?? null;
        const targetConversationId = conversationId ?? requestedConversationId ?? null;

        flowState.currentUploadMessageId = null;
        flowState.lastUploadedFilesSnapshot = [];

        if (action.meta.requestId !== flowState.activeRequestId) {
          return;
        }

        flowState.activeRequestId = null;

        const currentConversationId = flowState.conversationId ?? null;

        if (
          currentConversationId &&
          targetConversationId &&
          currentConversationId !== targetConversationId
        ) {
          return;
        }

        if (response?.awaitingApproval) {
          flowState.flowExecution = flowState.flowExecution || createInitialFlowExecutionState();
          flowState.flowExecution.awaitingApproval = response.awaitingApproval;
          flowState.status = 'idle';
          flowState.error = null;
        } else if (response?.model === 'flow-generation-done') {
          if (!flowState.flowExecution) {
            flowState.flowExecution = createInitialFlowExecutionState();
          }
          flowState.flowExecution.createdFlowId = response?.flowId ?? null;
          flowState.flowExecution.createdFlowName = response?.flowName ?? null;
          flowState.status = 'succeeded';
          flowState.error = null;
        } else {
          // Mark execution as completed so timer freezes and header badge updates
          if (flowState.flowExecution) {
            const currentStatus = flowState.flowExecution.flowStatus;
            const isStillRunning =
              !currentStatus || currentStatus === 'running' || currentStatus === 'idle';
            if (isStillRunning) {
              flowState.flowExecution.flowStatus = 'completed';
              flowState.flowExecution.currentNode = '';
            }
          }
          flowState.messages.push({
            id: response?.id ?? generateId(),
            sender: 'agent',
            data: response?.content ?? '',
            model: response?.model ?? undefined,
            error: false,
          });
          flowState.status = 'succeeded';
          flowState.error = null;
        }

        if (targetConversationId !== null) {
          flowState.conversationId = targetConversationId;
        }
      })
      .addCase(sendFlowMessage.rejected, (state, action) => {
        const {
          payload,
          meta: {
            arg: { agentId, message, agent },
            aborted,
            requestId,
          },
          error,
        } = action;

        const flowState = ensureFlowChatState(state, agentId);

        if (requestId !== flowState.activeRequestId) {
          return;
        }

        flowState.activeRequestId = null;

        if (aborted) {
          flowState.status = 'idle';
          flowState.currentQuery = message || '';
          flowState.currentUploadMessageId = null;

          const flowExecution = flowState.flowExecution;
          if (flowExecution) {
            flowExecution.flowStatus = 'cancelled';
            flowExecution.currentNode = '';

            if (flowExecution.nodeStatuses && typeof flowExecution.nodeStatuses === 'object') {
              Object.keys(flowExecution.nodeStatuses).forEach((nodeId) => {
                if (flowExecution.nodeStatuses[nodeId] === 'Executing') {
                  flowExecution.nodeStatuses[nodeId] = 'Stopped';
                }
              });
            }
          }

          if (
            flowState.lastUploadedFilesSnapshot &&
            flowState.lastUploadedFilesSnapshot.length > 0
          ) {
            flowState.uploadedFiles = flowState.lastUploadedFilesSnapshot;
            flowState.lastUploadedFilesSnapshot = [];
          }

          if (flowState.messages.length > 0) {
            const lastMessage = flowState.messages[flowState.messages.length - 1];
            if (lastMessage.sender === 'user') {
              lastMessage.aborted = true;
            }
          }
          return;
        }

        const errorMessage =
          payload?.error || error?.message || 'Something went wrong. Please try again.';
        const isCreateFlowGenerationError =
          agent?.flowChatMode === 'create' && payload?.isFlowGenerationError === true;

        flowState.currentUploadMessageId = null;
        flowState.status = 'failed';
        flowState.error = errorMessage;

        if (!isCreateFlowGenerationError) {
          flowState.messages.push({
            id: generateId(),
            sender: 'agent',
            data: errorMessage,
            model: undefined,
            error: true,
          });
        }
      })
      // ── uploadAgentFiles ────────────────────────────────────────────────────
      .addCase(uploadAgentFiles.pending, (state, action) => {
        const { agentId, files, agent } = action.meta.arg;
        if (agent?.isFlow !== true) return;

        const flowState = ensureFlowChatState(state, agentId);
        flowState.fileUploadError = null;

        const fileEntries = files.map((file, index) => {
          const fileId = `${action.meta.requestId}-${index}-${file.name}`;
          const fileRefId = fileRegistry.register(file, fileId);
          return {
            id: fileId,
            name: file.name,
            size: file.size,
            type: file.type,
            status: 'uploading',
            progress: 0,
            fileMetadataId: null,
            error: null,
            fileRefId,
          };
        });

        flowState.uploadedFiles = [...flowState.uploadedFiles, ...fileEntries];
      })
      .addCase(uploadAgentFiles.fulfilled, (state, action) => {
        const { agentId, files } = action.payload;
        if (action.meta.arg.agent?.isFlow !== true) return;

        const requestId = action.meta.requestId;
        const flowState = ensureFlowChatState(state, agentId);

        files.forEach((uploadedFile) => {
          const index = flowState.uploadedFiles.findIndex(
            (f) =>
              f.id.startsWith(requestId + '-') &&
              f.status === 'uploading' &&
              f.name === uploadedFile.name
          );
          if (index !== -1) {
            flowState.uploadedFiles[index] = {
              ...flowState.uploadedFiles[index],
              status: uploadedFile.status,
              fileMetadataId: uploadedFile.fileMetadataId,
              progress: 100,
              error: uploadedFile.error,
              preview: uploadedFile.preview,
            };
          }
        });
        flowState.fileUploadError = null;
      })
      .addCase(uploadAgentFiles.rejected, (state, action) => {
        const { agentId, error } = action.payload || {};
        if (action.meta.arg.agent?.isFlow !== true) return;

        const flowState = ensureFlowChatState(state, agentId);
        flowState.fileUploadError = error || 'File upload failed';
        flowState.uploadedFiles = flowState.uploadedFiles.map((f) => ({
          ...f,
          status: f.status === 'uploading' ? 'error' : f.status,
          error: error || 'Upload failed',
        }));
      })
      .addCase(checkFilesStatus.fulfilled, (state, action) => {
        const { agentId, statusResults } = action.payload;
        if (action.meta.arg.agent?.isFlow !== true) return;

        const flowState = ensureFlowChatState(state, agentId);
        flowState.uploadedFiles = flowState.uploadedFiles.map((file) => {
          const statusInfo = statusResults.find((s) => s.file_metadata_id === file.fileMetadataId);
          if (statusInfo) {
            return {
              ...file,
              status: statusInfo.status === 'completed' ? 'completed' : 'processing',
              error: statusInfo.error_message || null,
            };
          }
          return file;
        });
      })
      .addCase(checkFilesStatus.rejected, (state, action) => {
        if (action.meta.arg.agent?.isFlow !== true) return;
        const { agentId } = action.meta.arg;
        const flowState = ensureFlowChatState(state, agentId);
        const errorMsg = action.payload?.error || 'Status check failed';
        // Only mark individual files as errored — the caller (handleSend) shows the toast.
        flowState.uploadedFiles = flowState.uploadedFiles.map((f) =>
          f.status === 'processing' ? { ...f, status: 'error', error: errorMsg } : f
        );
      })
      // ── resumeFlowExecution lifecycle (matched by action type string) ──────
      .addMatcher(
        (action) => action.type === `${RESUME_FLOW_EXECUTION_TYPE}/pending`,
        (state, action) => {
          const { agentId, inputValue } = action.meta.arg;
          const flowState = ensureFlowChatState(state, agentId);
          const flowExecution = flowState.flowExecution || createInitialFlowExecutionState();

          flowExecution.approvalActionPending = buildApprovalPendingState({
            executionId: action.meta.arg.executionId,
            nodeId: action.meta.arg.nodeId,
            actionType: normalizeApprovalActionType({ inputValue }),
            source: 'inline',
          });
          flowState.flowExecution = flowExecution;

          flowState.messages.push({
            id: generateId(),
            sender: 'user',
            data: inputValue || '',
            model: null,
            error: false,
          });
          flowState.status = 'loading';
          flowState.error = null;
        }
      )
      .addMatcher(
        (action) => action.type === `${RESUME_FLOW_EXECUTION_TYPE}/fulfilled`,
        (state, action) => {
          const { agentId, awaitingApproval = null } = action.payload;
          const { nodeId } = action.meta.arg;
          const flowState = ensureFlowChatState(state, agentId);
          if (flowState.flowExecution) {
            flowState.flowExecution.awaitingApproval = awaitingApproval;
            flowState.flowExecution.approvalActionPending = null;
            flowState.flowExecution.resolvedApproval = buildResolvedApprovalState({
              executionId: action.meta.arg.executionId,
              nodeId,
              actionType: normalizeApprovalActionType({ inputValue: action.meta.arg.inputValue }),
            });
            if (nodeId && flowState.flowExecution.nodeStatuses?.[nodeId] === 'Executing') {
              flowState.flowExecution.nodeStatuses[nodeId] = 'Completed';
            }
          }
          flowState.status = awaitingApproval ? 'idle' : 'succeeded';
        }
      )
      .addMatcher(
        (action) => action.type === `${RESUME_FLOW_EXECUTION_TYPE}/rejected`,
        (state, action) => {
          const { agentId } = action.meta.arg;
          const { aborted } = action.meta;
          const flowState = ensureFlowChatState(state, agentId);
          if (flowState.flowExecution) {
            flowState.flowExecution.approvalActionPending = null;
          }
          if (aborted) {
            flowState.status = 'idle';
            return;
          }
          flowState.status = 'failed';
          flowState.messages.push({
            id: generateId(),
            sender: 'agent',
            data: '⚠️ Failed to submit response. Please try again.',
            model: 'flow',
            error: true,
          });
        }
      )
      // Mirror progress updates dispatched by fileThunk (which still uses chat/ action types).
      // Defensive: only runs if this flow's chat already exists; does not create new state.
      .addMatcher(
        (action) => action.type === 'agentChat/updateFilesUploadProgress',
        (state, action) => {
          const { agentId, fileIds, progress } = action.payload;
          if (!state.chats[agentId]) return;
          state.chats[agentId].uploadedFiles = state.chats[agentId].uploadedFiles.map((file) =>
            fileIds.includes(file.id) ? { ...file, progress } : file
          );
        }
      );
  },
});

export const {
  addUserMessage,
  addAgentMessage,
  addAgentStreamEvent,
  updateAgentStreamingMessage,
  updateFileUploadProgress,
  addErrorMessage,
  setCurrentQuery,
  setUploadingFiles,
  updateFilesUploadProgress,
  clearUploadedFiles,
  removeUploadedFile,
  setFileUploadError,
  setAgentConversationHistory,
  resetChat,
  stopMessage,
  setVoiceSummary,
  setAgentConversationId,
  recordFlowExecutionEvent,
  upsertFlowProgressEvent,
  appendNodePanel,
  addFlowNodeResult,
  recordFlowGenerationEvent,
  setFlowExecutionSnapshot,
  addFlowNotification,
  upsertFlowProgressEvent,
  addFlowNodeResult,
  appendNodePanel,
  addExecutionConversationMessage,
  setFlowApprovalActionPending,
  clearFlowApprovalActionPending,
  syncFlowApprovalFromNotification,
  completeExecutionConversationStream,
} = flowChatSlice.actions;

// Defined after slice so it can reference slice action creators via module-level exports
export const resumeFlowExecution = createAsyncThunk(
  RESUME_FLOW_EXECUTION_TYPE,
  async ({ agentId, executionId, nodeId, inputValue }, { dispatch, getState, signal }) => {
    const state = getState();
    const token = state.auth.token;

    const resumeStreamUrl = joinBackendUrl(
      `/api/v1/executions/${executionId}/resume/${nodeId}/stream`
    );

    const streamResp = await fetch(resumeStreamUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ input_value: inputValue }),
      signal,
    });

    if (!streamResp.ok) {
      throw new Error(`Failed to resume execution: ${streamResp.statusText}`);
    }

    let awaitingApproval = null;

    try {
      const reader = streamResp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      outerLoop: while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.trim()) continue;

          if (line.startsWith('data:')) {
            const data = line.substring(5).trim();
            if (!data || data === '[DONE]' || data === '{}') {
              if (data === '[DONE]') break outerLoop;
              continue;
            }

            try {
              const parsed = JSON.parse(data);
              const flowEventType = resolveFlowEventType(parsed);
              const flowProgressEvent = normalizeFlowStreamDisplayEvent(parsed);
              if (flowProgressEvent) {
                dispatch(
                  upsertFlowProgressEvent({
                    agentId,
                    displayEvent: flowProgressEvent,
                    executionId: parsed.execution_id || null,
                    flowStatus: parsed.status?.flow_status || null,
                    progress: parsed.status?.progress || null,
                  })
                );
              }

              if (parsed.type === 'event') {
                if (flowEventType === 'input_required') {
                  const inputReq = parsed.event?.input_request;
                  // buildAwaitingApprovalState equivalent inline
                  awaitingApproval = {
                    executionId: parsed.execution_id || executionId,
                    nodeId: parsed.event?.node_id || nodeId,
                    nodeType: parsed.event?.node_type || '',
                    nodeName: parsed.event?.node_name || '',
                    inputRequest: inputReq
                      ? {
                          prompt: inputReq.prompt,
                          input_type: inputReq.input_type,
                          custom_fields: inputReq.custom_fields,
                          default_value: inputReq.default_value,
                          options: inputReq.options,
                        }
                      : null,
                    capturedAt: Date.now(),
                  };
                  if (inputReq?.prompt) {
                    dispatch(
                      addAgentMessage({
                        agentId,
                        response: { id: generateId(), content: inputReq.prompt, model: 'flow' },
                      })
                    );
                  }
                }
                if (parsed.event?.node_id) {
                  dispatch(recordFlowExecutionEvent({ agentId, event: parsed }));
                } else if (flowEventType === 'flow_completed') {
                  // flow_completed has no node_id — dispatch explicitly so reducer marks status
                  dispatch(recordFlowExecutionEvent({ agentId, event: parsed }));
                }
              } else if (parsed.type === 'notification') {
                const priority = parsed.event?.priority || '';
                const showInConversation =
                  parsed.message?.show_in_conversation === true ||
                  parsed.event?.show_in_conversation === true;

                if (priority === 'high' || priority === 'medium' || showInConversation) {
                  dispatch(addFlowNotification({ agentId, notification: parsed }));
                }

                if (flowEventType === 'input_required') {
                  const inputReq = parsed.event?.input_request;
                  awaitingApproval = {
                    executionId: parsed.execution_id || executionId,
                    nodeId: parsed.event?.node_id || nodeId,
                    nodeType: parsed.event?.node_type || '',
                    nodeName: parsed.event?.node_name || '',
                    inputRequest: inputReq
                      ? {
                          prompt: inputReq.prompt,
                          input_type: inputReq.input_type,
                          custom_fields: inputReq.custom_fields,
                          default_value: inputReq.default_value,
                          options: inputReq.options,
                        }
                      : null,
                    capturedAt: Date.now(),
                  };
                  if (inputReq?.prompt) {
                    dispatch(
                      addAgentMessage({
                        agentId,
                        response: { id: generateId(), content: inputReq.prompt, model: 'flow' },
                      })
                    );
                  }
                }

                if (parsed.event?.node_id) {
                  dispatch(recordFlowExecutionEvent({ agentId, event: parsed }));
                } else if (flowEventType === 'flow_completed') {
                  dispatch(recordFlowExecutionEvent({ agentId, event: parsed }));
                }
              }
            } catch {
              // ignore parse errors
            }
          }
        }
      }
    } catch (streamError) {
      if (signal.aborted || streamError?.name === 'AbortError') {
        throw streamError;
      }
      console.error('Resume stream error:', streamError);
    }

    return { agentId, awaitingApproval };
  }
);

export const watchExecutionConversationStream = createAsyncThunk(
  'flowChat/watchExecutionConversationStream',
  async ({ agentId, executionId }, { dispatch, getState, rejectWithValue, signal }) => {
    const normalizedAgentId = String(agentId || '').trim();
    const normalizedExecutionId = String(executionId || '').trim();

    if (!normalizedAgentId || !normalizedExecutionId) {
      return rejectWithValue({
        agentId: normalizedAgentId,
        executionId: normalizedExecutionId,
        error: 'Execution stream requires agentId and executionId',
      });
    }

    const streamKey = `${normalizedAgentId}:${normalizedExecutionId}`;
    if (activeExecutionConversationStreams.has(streamKey)) {
      return { agentId: normalizedAgentId, executionId: normalizedExecutionId, reused: true };
    }

    const state = getState();
    const token = state.auth?.token;

    const controller = new AbortController();
    activeExecutionConversationStreams.set(streamKey, controller);

    if (signal) {
      signal.addEventListener('abort', () => {
        controller.abort();
      });
    }

    try {
      const streamUrl = joinBackendUrl(`/api/v1/executions/${normalizedExecutionId}/stream`);
      const response = await fetch(streamUrl, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Failed to watch execution: ${response.statusText}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEventType = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.trim()) {
            currentEventType = '';
            continue;
          }

          if (line.startsWith('event:')) {
            currentEventType = line.slice(6).trim();
            continue;
          }

          if (!line.startsWith('data:')) {
            continue;
          }

          const rawData = line.slice(5).trim();
          if (!rawData) {
            continue;
          }

          try {
            const parsed = JSON.parse(rawData);

            if (currentEventType === 'message') {
              const msgEventType = String(parsed?.event_type || parsed?.eventType || '').trim();
              if (msgEventType === 'agent_input') {
                // raw LLM prompt — never useful in chat UI
              } else if (msgEventType === 'notification') {
                dispatch(
                  addFlowNotification({
                    agentId: normalizedAgentId,
                    notification: {
                      id: parsed?.id,
                      event_id: parsed?.id,
                      type: 'notification',
                      message: { content: parsed?.message },
                      event: {
                        type: 'notification',
                        node_id: parsed?.node_id,
                        node_name: parsed?.node_name,
                        message: parsed?.message,
                      },
                      execution_id: parsed?.execution_id,
                      flow_id: parsed?.flow_id,
                      timestamp: parsed?.created_at,
                    },
                  })
                );
              } else {
                dispatch(
                  addExecutionConversationMessage({
                    agentId: normalizedAgentId,
                    message: parsed,
                  })
                );
              }
            }

            if (currentEventType === 'done') {
              dispatch(
                completeExecutionConversationStream({
                  agentId: normalizedAgentId,
                  executionId: normalizedExecutionId,
                  status: parsed?.status || 'completed',
                })
              );
            }
          } catch (parseError) {
            console.error('Failed to parse execution conversation event:', parseError, rawData);
          }
        }
      }

      return { agentId: normalizedAgentId, executionId: normalizedExecutionId, reused: false };
    } catch (error) {
      if (controller.signal.aborted || error?.name === 'AbortError') {
        return { agentId: normalizedAgentId, executionId: normalizedExecutionId, aborted: true };
      }

      console.error('Execution conversation stream error:', error);
      dispatch(
        completeExecutionConversationStream({
          agentId: normalizedAgentId,
          executionId: normalizedExecutionId,
          status: 'failed',
        })
      );
      return rejectWithValue({
        agentId: normalizedAgentId,
        executionId: normalizedExecutionId,
        error: error?.message || 'Execution conversation stream failed',
      });
    } finally {
      activeExecutionConversationStreams.delete(streamKey);
    }
  }
);

export default flowChatSlice.reducer;
