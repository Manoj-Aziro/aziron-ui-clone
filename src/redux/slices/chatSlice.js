import { createSlice } from '@reduxjs/toolkit';

import { fileRegistry } from './chat/fileRegistry';
import { checkFilesStatus, uploadAgentFiles } from '../thunks/fileThunk';
import { loadChatSession } from '../thunks/chatSessionThunk';

const generateId = () =>
  typeof globalThis !== 'undefined' &&
  globalThis.crypto &&
  typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;

// TODO: move activestream and streamCommand to separate slice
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
  activeContextSourceId: null,
  selectedContextFiles: [],
  _historyLoaded: false,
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
      state.chat._historyLoaded = true;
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
                : 'running');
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
              ...normalizedNodeOutput,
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
            ...existing.metadata?.nodeOutput,
            panels: [...prevPanels, panel],
          },
        },
      };
    },

    addExecutionConversationMessage(state, action) {
      const { message } = action.payload ?? {};
      if (!message || typeof message !== 'object') return;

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

      // The flowExecution slice handles the input_required execution state via
      // applyExecutionConversationMessageState; here we only reflect chat status.
      if (String(message?.event_type || message?.eventType || '').trim() === 'input_required') {
        state.chat.status = 'idle';
      }
    },

    syncFlowApprovalFromNotification(state, action) {
      const { executionId, nodeId, actionType, notificationId } = action.payload ?? {};
      if (!executionId || !nodeId || !isFlowApprovalActionType(actionType)) {
        return;
      }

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

      // The flowExecution slice resolves the approval graph state via
      // applyExecutionApprovalSync; here we only reflect chat status.
      state.chat.status = 'loading';
      state.chat.error = null;
    },

    completeExecutionConversationStream(state, action) {
      // Execution graph state is updated by the flowExecution slice's matcher.
      // The dispatcher enriches the payload with the (pre-dispatch) awaitingApproval
      // and an executionMatches guard so we can decide chat status without flowExecution.
      const { status, awaitingApproval = null, executionMatches = true } = action.payload ?? {};

      if (executionMatches === false) {
        return;
      }

      if (status === 'failed' || status === 'cancelled') {
        state.chat.status = 'failed';
      } else if (!awaitingApproval) {
        state.chat.status = 'succeeded';
      } else {
        state.chat.status = 'idle';
      }
    },
  },
  extraReducers: (builder) => {
    builder
      // --- loadChatSession: restore snapshot on fulfilled ---
      .addCase(loadChatSession.fulfilled, (state, action) => {
        const snapshot = action.payload;
        if (!snapshot) return;

        // Skip if the active agent changed while the SW read was in flight.
        // Without this guard, switching agents quickly can restore a stale
        // snapshot from the previous agent on top of the current one.
        const requestAgentId = action.meta.arg?.id ?? null;
        if (requestAgentId !== state.activeAgentId) return;

        // Skip overwriting if messages were already loaded from conversation history.
        // This prevents a race condition where loadChatSession (async) resolves after
        // setAgentConversationHistory has already set the correct messages.
        if (state.chat._historyLoaded) {
          state.chat._historyLoaded = false;
          return;
        }

        state.chat = {
          ...createInitialChatState(),
          messages: Array.isArray(snapshot.messages) ? snapshot.messages : [],
          currentQuery: typeof snapshot.currentQuery === 'string' ? snapshot.currentQuery : '',
          conversationId: snapshot.conversationId ?? null,
          uploadedFiles: Array.isArray(snapshot.uploadedFiles) ? snapshot.uploadedFiles : [],
          voiceSummary: snapshot.voiceSummary ?? null,
          activeContextSourceId: snapshot.activeContextSourceId ?? null,
          selectedContextFiles: Array.isArray(snapshot.selectedContextFiles)
            ? snapshot.selectedContextFiles
            : [],
        };
      })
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
        (state) => {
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
          const { inputValue } = action.meta.arg;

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
          state.chat.status = awaitingApproval ? 'idle' : 'succeeded';
        }
      )
      .addMatcher(
        (action) => action.type === 'chat/resumeFlowExecution/rejected',
        (state, action) => {
          const { aborted } = action.meta;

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
  addFlowNotification,
  upsertFlowProgressEvent,
  addFlowNodeResult,
  appendNodePanel,
  addExecutionConversationMessage,
  syncFlowApprovalFromNotification,
  completeExecutionConversationStream,
} = chatSlice.actions;

export default chatSlice.reducer;
