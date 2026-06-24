import { createSlice } from '@reduxjs/toolkit';

import { fileRegistry } from './chat/fileRegistry';
import { checkFilesStatus, uploadAgentFiles } from '../thunks/fileThunk';

const generateId = () =>
  typeof globalThis !== 'undefined' &&
  globalThis.crypto &&
  typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;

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

const createInitialChatState = () => ({
  messages: [],
  currentQuery: '',
  status: 'idle',
  error: null,
  conversationId: null,
  currentUploadMessageId: null,
  activeStream: null,
  streamCommand: null,
  uploadedFiles: [],
  fileUploadError: null,
  lastUploadedFilesSnapshot: [],
  voiceSummary: null,
  flowExecution: createInitialFlowExecutionState(),
  activeContextSourceId: null,
  selectedContextFiles: [],
});

const initialState = {
  activeAgentId: null,
  activeAgent: null,
  activeFlowId: null,
  webSearchEnabled: false,
  selectedDatabaseIds: [],
  chat: createInitialChatState(),
};

const FLOW_APPROVAL_ACTION_TYPES = new Set(['approve_flow', 'reject_flow']);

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

// Map a raw flow stream event type to the semantic node status label the canvas
// renders (the `data-status` attribute that drives the rotating "Executing"
// border). Unknown/progress events keep the node's existing status.
const mapFlowNodeStatusFromEventType = (eventType, existingStatus) => {
  switch (eventType) {
    case 'node_started':
      return 'Executing';
    case 'node_completed':
      return 'Completed';
    case 'node_failed':
    case 'node_error':
      return 'Failed';
    default:
      return existingStatus || 'Idle';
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

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    // --- agent / conversation lifecycle ---
    setActiveAgent(state, action) {
      const { agent, flowId } = action.payload ?? {};
      const nextAgentId = agent?.id ?? null;
      // Only reset the conversation when switching to a *different* agent.
      // Re-activating the already-active agent (which happens on every send via
      // sendAgentMessage, on session reload, and on component re-renders) must
      // preserve the existing messages — otherwise continuous chat gets wiped and
      // each new message would replace the prior conversation.
      const isSameAgent = nextAgentId !== null && state.activeAgentId === nextAgentId;

      state.activeAgent = agent ?? null;
      state.activeAgentId = nextAgentId;
      state.activeFlowId = flowId ?? null;

      if (!isSameAgent) {
        state.webSearchEnabled = false;
        state.selectedDatabaseIds = [];
        state.chat = createInitialChatState();
      }
    },

    setActiveFlowId(state, action) {
      state.activeFlowId = action.payload ?? null;
    },

    setChatWebSearchEnabled(state, action) {
      state.webSearchEnabled = action.payload === true;
    },

    setSelectedDatabaseIds(state, action) {
      state.selectedDatabaseIds = Array.isArray(action.payload) ? action.payload : [];
    },

    toggleChatDatabase(state, action) {
      const databaseId = action.payload;
      const current = state.selectedDatabaseIds;
      if (current.includes(databaseId)) {
        state.selectedDatabaseIds = current.filter((id) => id !== databaseId);
      } else {
        state.selectedDatabaseIds = [...current, databaseId];
      }
    },

    resetChat(state) {
      const currentChat = state.chat;

      if (currentChat?.uploadedFiles) {
        currentChat.uploadedFiles.forEach((file) => {
          if (file.fileRefId) {
            fileRegistry.remove(file.fileRefId);
          }
        });
      }
      if (currentChat?.lastUploadedFilesSnapshot) {
        currentChat.lastUploadedFilesSnapshot.forEach((file) => {
          if (file.fileRefId) {
            fileRegistry.remove(file.fileRefId);
          }
        });
      }

      state.chat = createInitialChatState();
    },

    setAgentConversationHistory(state, action) {
      const { messages = [], conversationId = null } = action.payload ?? {};
      state.chat.messages = Array.isArray(messages) ? messages : [];
      state.chat.currentQuery = '';
      state.chat.status = 'idle';
      state.chat.error = null;
      state.chat.conversationId = conversationId;
      state.chat.selectedContextFiles = [];
    },

    restoreChatSnapshot(state, action) {
      const snapshot = action.payload ?? {};

      state.chat = {
        ...createInitialChatState(),
        messages: Array.isArray(snapshot.messages) ? snapshot.messages : [],
        currentQuery: typeof snapshot.currentQuery === 'string' ? snapshot.currentQuery : '',
        conversationId: snapshot.conversationId ?? null,
        uploadedFiles: Array.isArray(snapshot.uploadedFiles) ? snapshot.uploadedFiles : [],
        voiceSummary: snapshot.voiceSummary ?? null,
        flowExecution:
          snapshot.flowExecution && typeof snapshot.flowExecution === 'object'
            ? {
                ...createInitialFlowExecutionState(),
                ...snapshot.flowExecution,
              }
            : createInitialFlowExecutionState(),
        activeContextSourceId: snapshot.activeContextSourceId ?? null,
        selectedContextFiles: Array.isArray(snapshot.selectedContextFiles)
          ? snapshot.selectedContextFiles
          : [],
      };
    },

    // --- input ---
    setCurrentQuery(state, action) {
      state.chat.currentQuery = action.payload ?? '';
    },

    // --- streaming lifecycle ---
    setActiveStream(state, action) {
      const activeStream = action.payload ?? null;
      state.chat.activeStream = activeStream;
      state.chat.status = 'loading';
      state.chat.error = null;
      state.chat.voiceSummary = null;
    },

    clearActiveStream(state) {
      state.chat.activeStream = null;
      state.chat.streamCommand = null;
    },

    setStreamingStatus(state, action) {
      state.chat.status = action.payload ?? 'idle';
    },

    setStreamCommand(state, action) {
      state.chat.streamCommand = action.payload ?? null;
    },

    clearStreamCommand(state) {
      state.chat.streamCommand = null;
    },

    addUserMessage(state, action) {
      const { message, fileAttachments } = action.payload ?? {};
      const messageId = generateId();
      state.chat.messages.push({
        id: messageId,
        sender: 'user',
        data: message || '',
        model: null,
        error: false,
        fileAttachments: fileAttachments || [],
      });
      state.chat.currentUploadMessageId = messageId;
    },

    addStreamBlock(state, action) {
      const { block } = action.payload ?? {};
      if (!block) return;
      state.chat.messages.push({
        id: block.id ?? generateId(),
        sender: 'agent',
        data: block.data ?? '',
        model: block.model ?? 'stream-event',
        error: false,
        metadata: block.metadata ?? undefined,
      });
    },

    addAgentMessage(state, action) {
      const { response } = action.payload ?? {};
      state.chat.messages.push({
        id: response?.id ?? generateId(),
        sender: 'agent',
        data: response?.content ?? '',
        model: response?.model ?? undefined,
        error: false,
        metadata: response?.metadata ?? undefined,
      });
      state.chat.currentQuery = '';
      state.chat.status = 'succeeded';
      state.chat.error = null;

      const nextConversationId = response?.conversation_id ?? response?.conversationId;
      if (nextConversationId) {
        state.chat.conversationId = nextConversationId;
      }
    },

    addErrorMessage(state, action) {
      const { error } = action.payload ?? {};
      state.chat.messages.push({
        id: generateId(),
        sender: 'agent',
        data: error ?? 'Something went wrong. Please try again.',
        model: undefined,
        error: true,
      });
      state.chat.status = 'failed';
      state.chat.error = error ?? 'Something went wrong. Please try again.';
    },

    stopMessage(state) {
      state.chat.status = 'idle';
      state.chat.voiceSummary = null;
    },

    abortStream(state, action) {
      const { restoreQuery = true } = action.payload ?? {};
      const lastMessage = state.chat.messages[state.chat.messages.length - 1];
      const wasUser = lastMessage?.sender === 'user';

      state.chat.status = 'idle';
      state.chat.currentUploadMessageId = null;
      state.chat.voiceSummary = null;

      if (restoreQuery && wasUser) {
        state.chat.currentQuery = lastMessage.data || '';
        lastMessage.aborted = true;
      }

      if (state.chat.lastUploadedFilesSnapshot?.length > 0) {
        state.chat.uploadedFiles = state.chat.lastUploadedFilesSnapshot;
        state.chat.lastUploadedFilesSnapshot = [];
      }

      const flowExecution = state.chat.flowExecution;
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
    },

    setVoiceSummary(state, action) {
      state.chat.voiceSummary = action.payload ?? null;
    },

    // --- uploads ---
    setUploadingFiles(state, action) {
      const { files } = action.payload ?? {};
      state.chat.uploadedFiles = [...state.chat.uploadedFiles, ...(files || [])];
    },

    clearUploadedFiles(state, action) {
      const { preserveRegistry = false } = action.payload ?? {};

      if (!preserveRegistry) {
        state.chat.uploadedFiles.forEach((file) => {
          if (file.fileRefId) {
            fileRegistry.remove(file.fileRefId);
          }
        });
      }

      import('@/lib/agentUploadStorage').then((m) => m.clearAgentUploads(state.activeAgentId));

      state.chat.uploadedFiles = [];
      state.chat.fileUploadError = null;
    },

    removeUploadedFile(state, action) {
      const { fileId } = action.payload ?? {};
      const fileToRemove = state.chat.uploadedFiles.find((f) => f.id === fileId);
      if (fileToRemove?.fileRefId) {
        fileRegistry.remove(fileToRemove.fileRefId);
      }

      import('@/lib/agentUploadStorage').then((m) => m.removeAgentUpload(fileId));

      state.chat.uploadedFiles = state.chat.uploadedFiles.filter((f) => f.id !== fileId);
    },

    setFileUploadError(state, action) {
      state.chat.fileUploadError = action.payload ?? null;
    },

    updateFileUploadProgress(state, action) {
      const { fileAttachments } = action.payload ?? {};
      const currentUploadMessageId = state.chat.currentUploadMessageId;
      let targetMessage = null;

      if (currentUploadMessageId) {
        targetMessage =
          state.chat.messages.find((msg) => msg.id === currentUploadMessageId) || null;
      }

      if (!targetMessage) {
        targetMessage =
          [...state.chat.messages]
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

    updateFilesUploadProgress(state, action) {
      const { fileIds, progress } = action.payload ?? {};
      state.chat.uploadedFiles = state.chat.uploadedFiles.map((file) =>
        fileIds?.includes(file.id) ? { ...file, progress } : file
      );
    },

    // --- context (agent only) ---
    setActiveContextSource(state, action) {
      state.chat.activeContextSourceId = action.payload ?? null;
    },

    toggleContextFile(state, action) {
      const file = action.payload;
      if (!file?.id) return;

      const exists = state.chat.selectedContextFiles.some((f) => f.id === file.id);
      if (exists) {
        state.chat.selectedContextFiles = state.chat.selectedContextFiles.filter(
          (f) => f.id !== file.id
        );
      } else {
        state.chat.selectedContextFiles.push({
          id: file.id,
          name: file.name,
          type: file.type,
          extension: file.extension,
          sourceId: file.sourceId,
        });
      }
    },

    removeContextFile(state, action) {
      const { fileId } = action.payload ?? {};
      state.chat.selectedContextFiles = state.chat.selectedContextFiles.filter(
        (f) => f.id !== fileId
      );
    },

    clearSelectedContextFiles(state) {
      state.chat.selectedContextFiles = [];
    },

    rehydrateAgentUploads(state, action) {
      const { files } = action.payload ?? {};
      if (!Array.isArray(files) || !files.length) return;

      const existingIds = new Set(state.chat.uploadedFiles.map((f) => f.id));
      const newEntries = files
        .filter((f) => !existingIds.has(f.fileId))
        .map((f) => ({
          id: f.fileId,
          name: f.name,
          size: f.size,
          type: f.type,
          status: f.status,
          progress: f.progress ?? 100,
          fileMetadataId: f.fileMetadataId ?? null,
          error: f.error ?? null,
          preview: f.preview ?? null,
          fileRefId: f.fileRefId ?? null,
        }));

      state.chat.uploadedFiles = [...state.chat.uploadedFiles, ...newEntries];
    },

    setAgentConversationId(state, action) {
      state.chat.conversationId = action.payload ?? null;
    },

    // --- flow execution ---
    recordFlowExecutionEvent(state, action) {
      const { event } = action.payload ?? {};
      if (!event || typeof event !== 'object') return;

      const flowExecution = state.chat.flowExecution || createInitialFlowExecutionState();

      const eventType = event?.event?.type || event?.type || '';
      const executionId = event?.execution_id || null;
      const timestamp = event?.timestamp || new Date().toISOString();
      const status = event?.status || {};
      const isFlowCompletedEvent = eventType === 'flow_completed';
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
      } else if (
        rawMessage &&
        typeof rawMessage === 'object' &&
        typeof rawMessage.content === 'string'
      ) {
        messageContent = rawMessage.content;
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
      if (isFlowCompletedEvent) {
        flowExecution.currentNode = '';
      } else {
        flowExecution.currentNode = nodeId || flowExecution.currentNode;
      }
      flowExecution.progress = status?.progress || flowExecution.progress;
      flowExecution.lastEventType = eventType;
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
        flowExecution.nodeDetails[nodeId] = {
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
          ...(hasNodeInput && { nodeInput }),
          ...(hasNodeOutput && { nodeOutput }),
        };
      }

      state.chat.flowExecution = flowExecution;
    },

    recordFlowGenerationEvent(state, action) {
      const { event } = action.payload ?? {};
      if (!event || typeof event !== 'object') return;

      const flowExecution = state.chat.flowExecution || createInitialFlowExecutionState();
      if (!Array.isArray(flowExecution.flowGenerationEvents)) {
        flowExecution.flowGenerationEvents = [];
      }
      flowExecution.flowGenerationEvents.push(event);
      state.chat.flowExecution = flowExecution;
    },

    setFlowExecutionSnapshot(state, action) {
      const {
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

      const nowIso = new Date().toISOString();
      const safeEvents = Array.isArray(events) ? events.slice(-150) : [];

      state.chat.flowExecution = {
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
      const { notification } = action.payload ?? {};
      const eventType = notification?.event?.type || notification?.type || 'notification';

      if (eventType === 'resume_json_preview' || eventType === 'agent_input') {
        return;
      }

      const messageContent =
        notification?.message?.content ||
        notification?.event?.message ||
        'Flow notification received';
      const nodeId = notification?.event?.node_id || notification?.node_id || '';
      const nodeName = notification?.event?.node_name || notification?.node_name || '';
      const executionId = String(notification?.execution_id || '').trim();
      const showInConversation =
        notification?.message?.show_in_conversation === true ||
        notification?.event?.show_in_conversation === true;

      if (executionId && showInConversation) {
        const hasProgressMessage = state.chat.messages.some(
          (message) =>
            message?.model === 'flow-progress' && message?.metadata?.executionId === executionId
        );
        if (hasProgressMessage) {
          return;
        }
      }

      const messageId = notification?.event_id || notification?.id;
      if (messageId && state.chat.messages.some((m) => m.id === messageId)) {
        return;
      }

      state.chat.messages.push({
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
      const { displayEvent, executionId, flowStatus, progress } = action.payload ?? {};
      if (!displayEvent || typeof displayEvent !== 'object') return;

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
                : state.chat.flowExecution?.flowStatus || 'running');
      const resolvedProgress = progress || displayEvent.progress || null;

      const existingIdx = state.chat.messages.findIndex(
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
        state.chat.messages.push({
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

      const existing = state.chat.messages[existingIdx];
      const existingSteps = Array.isArray(existing?.metadata?.steps) ? existing.metadata.steps : [];
      const stepIdx = existingSteps.findIndex((step) => step?.id === nextStep.id);
      const nextSteps =
        stepIdx === -1
          ? [...existingSteps, nextStep]
          : existingSteps.map((step, index) =>
              index === stepIdx ? { ...step, ...nextStep } : step
            );

      state.chat.messages[existingIdx] = {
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
      const { nodeId, nodeName, nodeType, nodeOutput, executionId } = action.payload ?? {};
      const normalizedNodeOutput = parseNodeOutputPayload(nodeOutput) || nodeOutput || {};

      const existingIdx = state.chat.messages.findIndex(
        (m) =>
          m?.model === 'flow-node-result' &&
          m?.metadata?.nodeId === nodeId &&
          (executionId == null || m?.metadata?.executionId === executionId)
      );

      if (existingIdx !== -1) {
        const existing = state.chat.messages[existingIdx];
        const livePanels = existing?.metadata?.nodeOutput?.panels;
        const finalPanels = normalizedNodeOutput?.panels;
        const mergedPanels =
          Array.isArray(livePanels) && livePanels.length ? livePanels : finalPanels;

        state.chat.messages[existingIdx] = {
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

      state.chat.messages.push({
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

    appendNodePanel(state, action) {
      const { nodeId, nodeName, nodeType, panel, executionId } = action.payload || {};
      if (!nodeId || !panel || typeof panel !== 'object') return;

      const idx = state.chat.messages.findIndex(
        (m) =>
          m?.model === 'flow-node-result' &&
          m?.metadata?.nodeId === nodeId &&
          (executionId == null || m?.metadata?.executionId === executionId)
      );

      if (idx === -1) {
        state.chat.messages.push({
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

      const existing = state.chat.messages[idx];
      const prevPanels = Array.isArray(existing?.metadata?.nodeOutput?.panels)
        ? existing.metadata.nodeOutput.panels
        : [];

      state.chat.messages[idx] = {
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
      const { message } = action.payload ?? {};
      if (!message || typeof message !== 'object') return;

      const flowExecution = state.chat.flowExecution || createInitialFlowExecutionState();

      if (shouldIgnoreExecutionConversationMessage(flowExecution, message)) {
        return;
      }

      const executionMessageId = String(message?.id || '').trim();
      const messageContent = resolveExecutionConversationContent(message);
      const executionMessageTimestamp = toIsoTimestamp(message?.created_at || message?.createdAt);
      const messageNodeId = String(message?.node_id || message?.nodeId || '').trim();
      const messageExecutionId = String(message?.execution_id || message?.executionId || '').trim();
      const sender =
        message?.sender === 'user' ||
        message?.role === 'user' ||
        (message?.event_type || message?.eventType) === 'user_prompt'
          ? 'user'
          : 'agent';
      const role = sender === 'user' ? 'user' : 'assistant';

      const alreadyExists = state.chat.messages.some((existingMessage) => {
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
        const incomingMetadata =
          message?.metadata && typeof message.metadata === 'object' ? message.metadata : {};
        const nodeOutputRaw =
          parseNodeOutputPayload(incomingMetadata.node_output ?? incomingMetadata.nodeOutput) ||
          null;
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

        state.chat.messages.push({
          id: executionMessageId || generateId(),
          sender,
          role,
          data: messageContent,
          model: 'flow',
          error: false,
          metadata: {
            ...incomingMetadata,
            eventType: message?.event_type || message?.eventType || 'message',
            executionId: messageExecutionId || null,
            nodeId: messageNodeId || null,
            nodeName: message?.node_name || message?.nodeName || '',
            executionMessageId: executionMessageId || null,
            timestamp: executionMessageTimestamp,
          },
        });

        if (eventType === 'node_completed' && isRichOutput) {
          state.chat.messages.push({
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
        state.chat.status = 'idle';
      }

      state.chat.flowExecution = flowExecution;
    },

    setFlowApprovalActionPending(state, action) {
      const { executionId, nodeId, actionType, source, notificationId } = action.payload ?? {};
      if (!executionId || !nodeId || !isFlowApprovalActionType(actionType)) {
        return;
      }

      const flowExecution = state.chat.flowExecution || createInitialFlowExecutionState();
      flowExecution.approvalActionPending = buildApprovalPendingState({
        executionId,
        nodeId,
        actionType,
        source,
        notificationId,
      });
      state.chat.flowExecution = flowExecution;
    },

    clearFlowApprovalActionPending(state, action) {
      const { executionId, nodeId } = action.payload ?? {};
      const flowExecution = state.chat.flowExecution || createInitialFlowExecutionState();
      const pendingApproval = flowExecution.approvalActionPending;

      if (!pendingApproval) return;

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
      state.chat.flowExecution = flowExecution;
    },

    syncFlowApprovalFromNotification(state, action) {
      const { executionId, nodeId, actionType, notificationId } = action.payload ?? {};
      if (!executionId || !nodeId || !isFlowApprovalActionType(actionType)) {
        return;
      }

      const flowExecution = state.chat.flowExecution || createInitialFlowExecutionState();
      const approvalMessage = buildApprovalActionMessage({ actionType });
      const approvalMessageId = `notification-action:${executionId}:${nodeId}:${actionType}`;

      if (!state.chat.messages.some((m) => m.id === approvalMessageId)) {
        state.chat.messages.push({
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
      state.chat.flowExecution = flowExecution;
      state.chat.status = 'loading';
      state.chat.error = null;
    },

    completeExecutionConversationStream(state, action) {
      const { executionId, status } = action.payload ?? {};
      const flowExecution = state.chat.flowExecution || createInitialFlowExecutionState();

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
      state.chat.flowExecution = flowExecution;

      if (status === 'failed' || status === 'cancelled') {
        state.chat.status = 'failed';
      } else if (!flowExecution.awaitingApproval) {
        state.chat.status = 'succeeded';
      } else {
        state.chat.status = 'idle';
      }
    },
  },
  extraReducers: (builder) => {
    builder
      // --- file uploads ---
      .addCase(uploadAgentFiles.pending, (state, action) => {
        const { files } = action.meta.arg;
        state.chat.fileUploadError = null;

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

        state.chat.uploadedFiles = [...state.chat.uploadedFiles, ...fileEntries];
      })
      .addCase(uploadAgentFiles.fulfilled, (state, action) => {
        const { files } = action.payload ?? {};
        const requestId = action.meta.requestId;

        (files || []).forEach((uploadedFile) => {
          const index = state.chat.uploadedFiles.findIndex(
            (f) =>
              f.id.startsWith(requestId + '-') &&
              f.status === 'uploading' &&
              f.name === uploadedFile.name
          );
          if (index !== -1) {
            state.chat.uploadedFiles[index] = {
              ...state.chat.uploadedFiles[index],
              status: uploadedFile.status,
              fileMetadataId: uploadedFile.fileMetadataId,
              progress: 100,
              error: uploadedFile.error,
              preview: uploadedFile.preview,
            };
          }
        });
        state.chat.fileUploadError = null;
      })
      .addCase(uploadAgentFiles.rejected, (state, action) => {
        const { error } = action.payload || {};
        state.chat.fileUploadError = error || 'File upload failed';
        state.chat.uploadedFiles = state.chat.uploadedFiles.map((f) => ({
          ...f,
          status: f.status === 'uploading' ? 'error' : f.status,
          error: error || 'Upload failed',
        }));
      })
      .addCase(checkFilesStatus.fulfilled, (state, action) => {
        const { statusResults } = action.payload ?? {};
        state.chat.uploadedFiles = state.chat.uploadedFiles.map((file) => {
          const statusInfo = (statusResults || []).find(
            (s) => s.file_metadata_id === file.fileMetadataId
          );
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
        const errorMsg = action.payload?.error || 'Status check failed';
        state.chat.uploadedFiles = state.chat.uploadedFiles.map((f) =>
          f.status === 'processing' ? { ...f, status: 'error', error: errorMsg } : f
        );
      });

    // --- sendAgentMessage lifecycle ---
    builder
      .addMatcher(
        (action) => action.type === 'chat/sendAgentMessage/pending',
        (state) => {
          state.chat.lastUploadedFilesSnapshot = [...state.chat.uploadedFiles];
          state.chat.status = 'loading';
          state.chat.error = null;
          state.chat.voiceSummary = null;
        }
      )
      .addMatcher(
        (action) => action.type === 'chat/sendAgentMessage/rejected',
        (state, action) => {
          const { payload, error } = action;
          const errorMessage =
            payload?.error || error?.message || 'Something went wrong. Please try again.';

          state.chat.currentUploadMessageId = null;
          state.chat.status = 'failed';
          state.chat.error = errorMessage;

          state.chat.messages.push({
            id: generateId(),
            sender: 'agent',
            data: errorMessage,
            model: undefined,
            error: true,
          });
        }
      );

    // --- sendFlowMessage lifecycle ---
    builder
      .addMatcher(
        (action) => action.type === 'chat/sendFlowMessage/pending',
        (state, action) => {
          const { agent } = action.meta.arg;
          const isCreateFlow = agent?.flowChatMode === 'create';

          state.chat.flowExecution = createInitialFlowExecutionState();
          if (isCreateFlow) {
            state.chat.flowExecution.flowGenerationEvents = [];
          }

          state.chat.lastUploadedFilesSnapshot = [...state.chat.uploadedFiles];
          state.chat.status = 'loading';
          state.chat.error = null;
        }
      )
      .addMatcher(
        (action) => action.type === 'chat/sendFlowMessage/rejected',
        (state, action) => {
          const { payload, meta, error } = action;
          const { agent } = meta.arg;
          const errorMessage =
            payload?.error || error?.message || 'Something went wrong. Please try again.';
          const isCreateFlowGenerationError =
            agent?.flowChatMode === 'create' && payload?.isFlowGenerationError === true;

          state.chat.currentUploadMessageId = null;
          state.chat.status = 'failed';
          state.chat.error = errorMessage;

          if (!isCreateFlowGenerationError) {
            state.chat.messages.push({
              id: generateId(),
              sender: 'agent',
              data: errorMessage,
              model: undefined,
              error: true,
            });
          }
        }
      );

    // --- resumeFlowExecution lifecycle ---
    builder
      .addMatcher(
        (action) => action.type === 'chat/resumeFlowExecution/pending',
        (state, action) => {
          const { executionId, nodeId, inputValue } = action.meta.arg;
          const flowExecution = state.chat.flowExecution || createInitialFlowExecutionState();

          flowExecution.approvalActionPending = buildApprovalPendingState({
            executionId,
            nodeId,
            actionType: normalizeApprovalActionType({ inputValue }),
            source: 'inline',
          });
          state.chat.flowExecution = flowExecution;

          state.chat.messages.push({
            id: generateId(),
            sender: 'user',
            data: inputValue || '',
            model: null,
            error: false,
          });
          state.chat.status = 'loading';
          state.chat.error = null;
        }
      )
      .addMatcher(
        (action) => action.type === 'chat/resumeFlowExecution/fulfilled',
        (state, action) => {
          const { awaitingApproval = null } = action.payload ?? {};
          const { nodeId, inputValue } = action.meta.arg;
          const flowExecution = state.chat.flowExecution || createInitialFlowExecutionState();

          flowExecution.awaitingApproval = awaitingApproval;
          flowExecution.approvalActionPending = null;
          flowExecution.resolvedApproval = buildResolvedApprovalState({
            executionId: action.meta.arg.executionId,
            nodeId,
            actionType: normalizeApprovalActionType({ inputValue }),
          });

          if (nodeId && flowExecution.nodeStatuses?.[nodeId] === 'Executing') {
            flowExecution.nodeStatuses[nodeId] = 'Completed';
          }

          state.chat.flowExecution = flowExecution;
          state.chat.status = awaitingApproval ? 'idle' : 'succeeded';
        }
      )
      .addMatcher(
        (action) => action.type === 'chat/resumeFlowExecution/rejected',
        (state, action) => {
          const { aborted } = action.meta;
          const flowExecution = state.chat.flowExecution || createInitialFlowExecutionState();
          flowExecution.approvalActionPending = null;

          if (aborted) {
            state.chat.status = 'idle';
          } else {
            state.chat.status = 'failed';
            state.chat.messages.push({
              id: generateId(),
              sender: 'agent',
              data: '⚠️ Failed to submit response. Please try again.',
              model: 'flow',
              error: true,
            });
          }
        }
      );
  },
});

export const {
  setActiveAgent,
  setActiveFlowId,
  setChatWebSearchEnabled,
  setSelectedDatabaseIds,
  toggleChatDatabase,
  resetChat,
  setAgentConversationHistory,
  restoreChatSnapshot,
  setCurrentQuery,
  setActiveStream,
  clearActiveStream,
  setStreamingStatus,
  setStreamCommand,
  clearStreamCommand,
  addUserMessage,
  addStreamBlock,
  addAgentMessage,
  addErrorMessage,
  stopMessage,
  abortStream,
  setVoiceSummary,
  setUploadingFiles,
  clearUploadedFiles,
  removeUploadedFile,
  setFileUploadError,
  updateFileUploadProgress,
  updateFilesUploadProgress,
  setActiveContextSource,
  toggleContextFile,
  removeContextFile,
  clearSelectedContextFiles,
  rehydrateAgentUploads,
  setAgentConversationId,
  recordFlowExecutionEvent,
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
} = chatSlice.actions;

export default chatSlice.reducer;
