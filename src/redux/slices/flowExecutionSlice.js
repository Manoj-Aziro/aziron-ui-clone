import { createSlice } from '@reduxjs/toolkit';

// ─────────────────────────────────────────────────────────────────────────────
// Flow EXECUTION slice — owns the flow execution graph state (node statuses,
// events, flow status, approval gates, generation events) that the canvas, logs,
// dock and approval card read. Split out of chatSlice so the chat conversation
// (messages/streaming/composer) and the flow execution graph are separate domains.
//
// Single active execution at a time. The slice carries its own `activeAgentId`
// purely to mirror chatSlice's same-agent reset guard (so execution state isn't
// wiped on every send to the already-active agent).
// ─────────────────────────────────────────────────────────────────────────────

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

const initialState = {
  activeAgentId: null,
  ...createInitialFlowExecutionState(),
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

// Reset every execution field to its initial value while preserving activeAgentId.
const resetExecution = (state) => {
  Object.assign(state, createInitialFlowExecutionState());
};

const flowExecutionSlice = createSlice({
  name: 'flowExecution',
  initialState,
  reducers: {
    recordFlowExecutionEvent(state, action) {
      const { event } = action.payload ?? {};
      if (!event || typeof event !== 'object') return;

      const eventType = event?.event?.type || event?.type || '';
      const executionId = event?.execution_id || null;
      const timestamp = event?.timestamp || new Date().toISOString();
      const status = event?.status || {};
      const isFlowCompletedEvent = eventType === 'flow_completed';
      const rawFlowStatus = status?.flow_status || state.flowStatus || 'idle';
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

      if (executionId && state.executionId && state.executionId !== executionId) {
        state.nodeStatuses = {};
        state.nodeDetails = {};
        state.events = [];
      }

      state.executionId = executionId || state.executionId;
      state.flowStatus = flowStatus;
      if (isFlowCompletedEvent) {
        state.currentNode = '';
      } else {
        state.currentNode = nodeId || state.currentNode;
      }
      state.progress = status?.progress || state.progress;
      state.lastEventType = eventType;
      state.updatedAt = timestamp;

      if (nodeId) {
        state.nodeStatuses[nodeId] = mapFlowNodeStatusFromEventType(
          eventType,
          state.nodeStatuses[nodeId]
        );
      }

      const eventId =
        event?.event_id || event?.id || `${timestamp}-${eventType}-${nodeId || 'flow'}`;
      state.events.push({
        id: eventId,
        executionId: executionId || state.executionId || null,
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

      if (state.events.length > 150) {
        state.events = state.events.slice(-150);
      }

      if (nodeId) {
        const existingNodeDetails = state.nodeDetails?.[nodeId] || {};
        state.nodeDetails[nodeId] = {
          ...existingNodeDetails,
          eventId,
          executionId: executionId || state.executionId || null,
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
    },

    recordFlowGenerationEvent(state, action) {
      const { event } = action.payload ?? {};
      if (!event || typeof event !== 'object') return;
      if (!Array.isArray(state.flowGenerationEvents)) {
        state.flowGenerationEvents = [];
      }
      state.flowGenerationEvents.push(event);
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

      Object.assign(state, createInitialFlowExecutionState(), {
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
      });
    },

    setFlowApprovalActionPending(state, action) {
      const { executionId, nodeId, actionType, source, notificationId } = action.payload ?? {};
      if (!executionId || !nodeId || !isFlowApprovalActionType(actionType)) {
        return;
      }
      state.approvalActionPending = buildApprovalPendingState({
        executionId,
        nodeId,
        actionType,
        source,
        notificationId,
      });
    },

    clearFlowApprovalActionPending(state, action) {
      const { executionId, nodeId } = action.payload ?? {};
      const pendingApproval = state.approvalActionPending;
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

      state.approvalActionPending = null;
    },

    // Execution-half of chatSlice's addExecutionConversationMessage: on an
    // input_required event, mark the node executing and capture awaitingApproval.
    // The conversation message itself is pushed by chatSlice.
    applyExecutionConversationMessageState(state, action) {
      const { message } = action.payload ?? {};
      if (!message || typeof message !== 'object') return;
      if (String(message?.event_type || message?.eventType || '').trim() !== 'input_required') {
        return;
      }

      const executionMessageTimestamp = toIsoTimestamp(message?.created_at || message?.createdAt);
      const messageContent = resolveExecutionConversationContent(message);
      const nextAwaitingApproval = buildAwaitingApprovalStateFromExecutionMessage(message);

      state.awaitingApproval = nextAwaitingApproval;
      state.currentNode = nextAwaitingApproval.nodeId || state.currentNode;
      state.nodeStatuses[nextAwaitingApproval.nodeId] = 'Executing';
      state.nodeDetails[nextAwaitingApproval.nodeId] = {
        ...(state.nodeDetails[nextAwaitingApproval.nodeId] || {}),
        executionId: nextAwaitingApproval.executionId || state.executionId,
        nodeId: nextAwaitingApproval.nodeId,
        nodeName: nextAwaitingApproval.nodeName,
        nodeType: nextAwaitingApproval.nodeType,
        eventType: 'input_required',
        flowStatus: state.flowStatus || 'running',
        timestamp: executionMessageTimestamp,
        message: messageContent,
      };
      state.lastEventType = 'input_required';
      state.updatedAt = executionMessageTimestamp;
    },

    // Execution-half of chatSlice's syncFlowApprovalFromNotification.
    applyExecutionApprovalSync(state, action) {
      const { executionId, nodeId, actionType, notificationId } = action.payload ?? {};
      if (!executionId || !nodeId || !isFlowApprovalActionType(actionType)) {
        return;
      }

      if (
        String(state.awaitingApproval?.executionId || '').trim() === String(executionId).trim() &&
        String(state.awaitingApproval?.nodeId || '').trim() === String(nodeId).trim()
      ) {
        state.awaitingApproval = null;
      }

      state.executionId = String(executionId).trim() || state.executionId;
      state.currentNode = String(nodeId).trim() || state.currentNode;
      state.nodeStatuses[nodeId] = 'Completed';
      state.approvalActionPending = null;
      state.resolvedApproval = buildResolvedApprovalState({
        executionId,
        nodeId,
        actionType,
        notificationId,
      });
      state.lastEventType = actionType;
      state.updatedAt = state.resolvedApproval.resolvedAt;
    },
  },
  extraReducers: (builder) => {
    builder
      // Reset execution only when the active agent actually changes (mirror the
      // same-agent guard in chatSlice.setActiveAgent).
      .addMatcher(
        (action) => action.type === 'chat/setActiveAgent',
        (state, action) => {
          const { agent } = action.payload ?? {};
          const nextAgentId = agent?.id ?? null;
          const isSameAgent = nextAgentId !== null && state.activeAgentId === nextAgentId;
          state.activeAgentId = nextAgentId;
          if (!isSameAgent) {
            resetExecution(state);
          }
        }
      )
      .addMatcher(
        (action) => action.type === 'chat/resetChat',
        (state) => {
          resetExecution(state);
        }
      )
      .addMatcher(
        (action) => action.type === 'chat/restoreChatSnapshot',
        (state, action) => {
          const snapshot = action.payload ?? {};
          const fe =
            snapshot.flowExecution && typeof snapshot.flowExecution === 'object'
              ? snapshot.flowExecution
              : null;
          Object.assign(state, createInitialFlowExecutionState(), fe || {});
        }
      )
      .addMatcher(
        (action) => action.type === 'chat/sendFlowMessage/pending',
        (state, action) => {
          const { agent } = action.meta.arg;
          resetExecution(state);
          if (agent?.flowChatMode === 'create') {
            state.flowGenerationEvents = [];
          }
        }
      )
      .addMatcher(
        (action) => action.type === 'chat/resumeFlowExecution/pending',
        (state, action) => {
          const { executionId, nodeId, inputValue } = action.meta.arg;
          state.approvalActionPending = buildApprovalPendingState({
            executionId,
            nodeId,
            actionType: normalizeApprovalActionType({ inputValue }),
            source: 'inline',
          });
        }
      )
      .addMatcher(
        (action) => action.type === 'chat/resumeFlowExecution/fulfilled',
        (state, action) => {
          const { awaitingApproval = null } = action.payload ?? {};
          const { nodeId, inputValue } = action.meta.arg;

          state.awaitingApproval = awaitingApproval;
          state.approvalActionPending = null;
          state.resolvedApproval = buildResolvedApprovalState({
            executionId: action.meta.arg.executionId,
            nodeId,
            actionType: normalizeApprovalActionType({ inputValue }),
          });

          if (nodeId && state.nodeStatuses?.[nodeId] === 'Executing') {
            state.nodeStatuses[nodeId] = 'Completed';
          }
        }
      )
      .addMatcher(
        (action) => action.type === 'chat/resumeFlowExecution/rejected',
        (state) => {
          state.approvalActionPending = null;
        }
      )
      .addMatcher(
        (action) => action.type === 'chat/abortStream',
        (state) => {
          state.flowStatus = 'cancelled';
          state.currentNode = '';
          if (state.nodeStatuses && typeof state.nodeStatuses === 'object') {
            Object.keys(state.nodeStatuses).forEach((nodeId) => {
              if (state.nodeStatuses[nodeId] === 'Executing') {
                state.nodeStatuses[nodeId] = 'Stopped';
              }
            });
          }
        }
      )
      .addMatcher(
        (action) => action.type === 'chat/completeExecutionConversationStream',
        (state, action) => {
          const { executionId, status } = action.payload ?? {};
          if (
            executionId &&
            String(state.executionId || '').trim() !== String(executionId || '').trim()
          ) {
            return;
          }
          state.approvalActionPending = null;
          state.updatedAt = new Date().toISOString();
          if (status) {
            state.flowStatus = String(status).trim() || state.flowStatus;
          }
        }
      );
  },
});

export const {
  recordFlowExecutionEvent,
  recordFlowGenerationEvent,
  setFlowExecutionSnapshot,
  setFlowApprovalActionPending,
  clearFlowApprovalActionPending,
  applyExecutionConversationMessageState,
  applyExecutionApprovalSync,
} = flowExecutionSlice.actions;

export const selectFlowExecution = (state) => state.flowExecution;

export default flowExecutionSlice.reducer;
