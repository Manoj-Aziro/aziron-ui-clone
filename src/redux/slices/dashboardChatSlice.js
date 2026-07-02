import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { buildVoiceModeRequestMessage } from '@/lib/live-voice-config';
import { sendAgentStreamMessage } from '@/services/agentStreamService';
import {
  sendMessage as sendSearchMessage,
  getDashboardConversationMessages,
} from '@/services/searchService';
import { convertVaultMentions } from '@/utils/vault-mentions';
import { extractErrorMessage, isAbortError } from '@/utils/chat-error-utils';
import { normalizeFlowStreamDisplayEvent } from '@/utils/flow-stream-display';

export const DASHBOARD_CHAT_STORAGE_KEY = 'aziron:dashboard-chat';

const getCrypto = () =>
  typeof globalThis !== 'undefined' && globalThis.crypto ? globalThis.crypto : undefined;

const generateId = () => {
  const cryptoInstance = getCrypto();
  return cryptoInstance?.randomUUID
    ? cryptoInstance.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;
};

const createEmptyConversation = (conversationId) => ({
  id: conversationId,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  messages: [],
  status: 'idle',
  error: null,
  voiceSummary: null,
});

// Map a server-persisted message (models.ConversationMessage) into the UI shape.
// For user messages we prefer the original `message`; for assistant messages the
// final `content` sent to/produced by the LLM.
const mapServerMessageToUi = (msg) => {
  const role = msg?.role === 'user' ? 'user' : 'assistant';
  const content =
    role === 'user'
      ? msg?.message || msg?.content || ''
      : msg?.content || msg?.message || '';

  return {
    id: msg?.id ?? generateId(),
    role,
    content,
    model: msg?.metadata?.model,
    createdAt: msg?.created_at ?? new Date().toISOString(),
    metadata: msg?.metadata ?? undefined,
    error: false,
  };
};

const getConversation = (state, conversationId) => {
  if (!state.conversations[conversationId]) {
    state.conversations[conversationId] = createEmptyConversation(conversationId);
    if (!state.conversationOrder.includes(conversationId)) {
      state.conversationOrder.unshift(conversationId);
    }
  }

  return state.conversations[conversationId];
};

const initialState = {
  conversations: {},
  conversationOrder: [],
  activeConversationId: null,
  hydrated: false,
};

const DEFAULT_MAX_ITERATIONS = 5;
const DEFAULT_TIMEOUT_SECONDS = 60;

const getUserIdFromState = (state) => {
  const user = state?.auth?.user;

  return (
    user?.id ??
    user?.user_id ??
    user?.userId ??
    user?.uuid ??
    user?.userID ?? // accommodate alternate casing
    ''
  );
};

const getAuthTokenFromState = (state) => state?.auth?.token ?? null;

const coercePositiveInteger = (value, fallback) => {
  const parsed = Number(value);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.floor(parsed);
  }
  return fallback;
};

const createRequestId = () => {
  const cryptoInstance = getCrypto();
  return cryptoInstance?.randomUUID ? cryptoInstance.randomUUID() : generateId();
};

const extractJsonFenceContent = (content) => {
  if (typeof content !== 'string' || !content.includes('```')) {
    return content;
  }

  const match = /```(?:json)?\s*([\s\S]*?)```/.exec(content);
  return match ? match[1].trim() : content;
};

const getDashboardStreamEventContent = (eventType, content) => {
  if (eventType !== 'thinking') {
    return content;
  }

  const jsonContent = extractJsonFenceContent(content);
  if (jsonContent === content) {
    return content;
  }

  try {
    const parsed = JSON.parse(jsonContent);
    return parsed.tool_calls && parsed.reasoning ? parsed.reasoning : content;
  } catch {
    return content;
  }
};

const isDashboardToolEvent = (eventType) =>
  eventType === 'tool_execution_start' || eventType === 'tool_execution_complete';

const getDashboardStreamToolName = (eventType, event, content) => {
  if (!isDashboardToolEvent(eventType)) {
    return undefined;
  }

  if (event.metadata?.tool_name) {
    return event.metadata.tool_name;
  }

  try {
    const parsed = JSON.parse(extractJsonFenceContent(content));
    return parsed.tool_name || parsed.metadata?.tool_name || parsed.result?.tool_name;
  } catch {
    return undefined;
  }
};

const resolveDashboardFlowStatus = (flowStatus, displayStatus) => {
  const explicitStatus = String(flowStatus || '').trim();
  if (explicitStatus) {
    return explicitStatus;
  }

  switch (displayStatus) {
    case 'completed':
    case 'failed':
    case 'pending':
      return displayStatus;
    default:
      return 'running';
  }
};

const markDashboardConversationAborted = (conversation, streamingMessageId) => {
  conversation.status = 'idle';
  conversation.error = null;
  conversation.voiceSummary = null;

  if (streamingMessageId != null) {
    conversation.messages = conversation.messages.filter(
      (message) => !(message.id === streamingMessageId && message.role === 'assistant')
    );
  }

  if (conversation.messages.length > 0) {
    const lastMessage = conversation.messages[conversation.messages.length - 1];
    if (lastMessage.role === 'user') {
      lastMessage.aborted = true;
    }
  }
};

const createDashboardErrorMessage = (errorMessage) => ({
  id: generateId(),
  role: 'assistant',
  content: errorMessage,
  createdAt: new Date().toISOString(),
  error: true,
});

const addDashboardRejectedMessage = (conversation, streamingMessageId, errorMessage) => {
  const streamingMessageIndex =
    streamingMessageId != null
      ? conversation.messages.findIndex(
          (message) => message.id === streamingMessageId && message.role === 'assistant'
        )
      : -1;

  if (streamingMessageIndex < 0) {
    conversation.messages.push(createDashboardErrorMessage(errorMessage));
    return;
  }

  const existingContent = conversation.messages[streamingMessageIndex]?.content ?? '';
  if (typeof existingContent === 'string' && existingContent.trim().length === 0) {
    conversation.messages[streamingMessageIndex] = {
      ...conversation.messages[streamingMessageIndex],
      content: errorMessage,
      error: true,
    };
    return;
  }

  conversation.messages.push(createDashboardErrorMessage(errorMessage));
};

const findLatestAgentConversationId = (conversation, agentId) => {
  if (!conversation || !agentId || !Array.isArray(conversation.messages)) {
    return null;
  }

  for (let index = conversation.messages.length - 1; index >= 0; index -= 1) {
    const metadata = conversation.messages[index]?.metadata;
    if (metadata?.attachedAgentId === agentId && metadata?.conversationId) {
      return metadata.conversationId;
    }
  }

  return null;
};

const buildAttachedDisplayMessage = ({ message, attachedName, skillNames = [] }) => {
  const baseMessage = typeof message === 'string' ? message.trim() : '';
  if (!baseMessage) {
    return baseMessage;
  }

  const labels = [
    typeof attachedName === 'string' ? attachedName.trim() : '',
    ...normalizeStringList(skillNames),
  ]
    .filter(Boolean)
    .map((name) => `/${name}`)
    .filter((label, index, values) => values.indexOf(label) === index);

  if (labels.length === 0) {
    return baseMessage;
  }

  const missingLabels = labels.filter((label) => !baseMessage.includes(label));
  if (missingLabels.length === 0) {
    return baseMessage;
  }

  return `${missingLabels.join(' ')} ${baseMessage}`;
};

const normalizeStringList = (values) =>
  Array.isArray(values)
    ? values.map((value) => (typeof value === 'string' ? value.trim() : '')).filter(Boolean)
    : [];

const normalizeSkillFilesPayload = (values) =>
  Array.isArray(values)
    ? values
        .map((value) => {
          const filePath = value?.file_path ?? value?.filePath ?? value?.path ?? value?.name;
          if (!filePath) {
            return null;
          }

          return {
            file_path: String(filePath),
            content: String(value?.content ?? value?.body ?? ''),
          };
        })
        .filter(Boolean)
    : [];

const normalizeSkillMetadataPayload = (values, skillNames = []) => {
  const metadata = Array.isArray(values)
    ? values
        .map((value) => {
          const id = value?.id ?? value?.skill_id ?? value?.uuid;
          const name = value?.name ?? value?.title ?? value?.slug;
          const slug = value?.slug;

          if (!id && !name && !slug) {
            return null;
          }

          return {
            ...(id ? { id: String(id) } : {}),
            ...(name ? { name: String(name) } : {}),
            ...(slug ? { slug: String(slug) } : {}),
          };
        })
        .filter(Boolean)
    : [];

  if (metadata.length > 0) {
    return metadata;
  }

  return normalizeStringList(skillNames).map((name) => ({ name }));
};

const buildSkillContextBlock = (skills) => {
  const normalizedSkills = normalizeSkillFilesPayload(skills);
  if (normalizedSkills.length === 0) {
    return '';
  }

  const skillBlocks = normalizedSkills.map(
    (skill, index) =>
      `Skill file ${index + 1}\nfile_path: ${skill.file_path}\ncontent:\n${
        skill.content || '(empty file content)'
      }`
  );

  return ['Attached skill files:', ...skillBlocks].join('\n\n---\n\n');
};

const prependSkillContextToMessage = (message, skills) => {
  const baseMessage = typeof message === 'string' ? message.trim() : '';
  const skillContext = buildSkillContextBlock(skills);

  if (!skillContext) {
    return baseMessage;
  }

  return `${skillContext}\n\nUser message:\n${baseMessage}`;
};

const getAttachedAgentInfo = (attachedAgent) => ({
  id: attachedAgent?.id || attachedAgent?.agent_id || attachedAgent?.uuid || null,
  name: attachedAgent?.name || attachedAgent?.title || attachedAgent?.display_name || '',
});

const createDashboardUserMessage = ({ content, fileAttachments, metadata }) => {
  const message = {
    id: generateId(),
    role: 'user',
    content,
    createdAt: new Date().toISOString(),
  };

  if (fileAttachments.length > 0) {
    message.fileAttachments = fileAttachments;
  }

  if (metadata && typeof metadata === 'object') {
    message.metadata = metadata;
  }

  return message;
};

const dispatchDashboardUserMessage = ({
  dispatch,
  conversationId,
  content,
  fileAttachments,
  metadata,
}) => {
  dispatch(ensureConversationExists({ conversationId }));
  dispatch(
    addMessage({
      conversationId,
      message: createDashboardUserMessage({ content, fileAttachments, metadata }),
    })
  );
  dispatch(setActiveConversation(conversationId));
  dispatch(setConversationVoiceSummary({ conversationId, summary: null }));
  dispatch(
    setConversationStatus({
      conversationId,
      status: 'loading',
      error: null,
    })
  );
};

const createDashboardMessagePayload = ({
  conversationId,
  requestId,
  userId,
  provider,
  model,
  apiMessage,
  webSearchEnabled,
  toolCategories,
  allowedTools,
  maxIterations,
  timeout,
  databaseId,
  vectordbCollections,
}) => {
  const toolsEnabled = toolCategories.length > 0 || allowedTools.length > 0;
  const payload = {
    id: requestId,
    conversationId,
    userId: userId || 'unknown-user',
    provider: typeof provider === 'string' ? provider.trim() : '',
    model,
    message: apiMessage,
    web_search_enabled: Boolean(webSearchEnabled),
    config: {
      mcp_tools_enabled: toolsEnabled,
      tool_categories: toolCategories,
      max_iterations: coercePositiveInteger(maxIterations, DEFAULT_MAX_ITERATIONS),
      timeout: coercePositiveInteger(timeout, DEFAULT_TIMEOUT_SECONDS),
      web_search_enabled: Boolean(webSearchEnabled),
    },
    database_id: typeof databaseId === 'string' ? databaseId.trim() : '',
    vectordb_collections: Array.isArray(vectordbCollections) ? vectordbCollections : [],
  };

  if (allowedTools.length > 0) {
    payload.config.allowed_tools = allowedTools;
  }

  return { payload, toolsEnabled };
};

const getDashboardChunkEventType = (chunk) =>
  chunk?.eventType || chunk?.raw?.event_type || chunk?.raw?.type || '';

const getDashboardChunkVoiceContent = (chunk) => {
  if (typeof chunk?.raw?.content === 'string') {
    return chunk.raw.content;
  }

  return typeof chunk?.content === 'string' ? chunk.content : '';
};

const dispatchDashboardFlowChunk = ({ dispatch, conversationId, chunk }) => {
  const displayEvent = normalizeFlowStreamDisplayEvent(chunk.flowEvent || chunk.raw);
  if (!displayEvent) {
    return;
  }

  dispatch(
    upsertDashboardFlowProgressEvent({
      conversationId,
      displayEvent,
      executionId: chunk.flowEvent?.execution_id || displayEvent?.raw?.executionId,
      flowStatus: chunk.flowEvent?.status?.flow_status || null,
      progress: chunk.flowEvent?.status?.progress || null,
    })
  );
};

const buildDashboardStreamMetadata = ({
  payload,
  streamState,
  requestId,
  attachedAgentId,
  attachedAgentName,
  toolCategories,
  allowedTools,
  toolsEnabled,
  skillMetadata,
}) => ({
  provider: payload.provider,
  model: streamState.model || payload.model,
  requestId,
  attachedAgentId,
  attachedAgentName,
  toolCategories,
  allowedTools,
  toolsEnabled,
  skills: skillMetadata,
  webSearchEnabled: payload.web_search_enabled,
  databaseId: payload.database_id,
  streaming: true,
  conversationId: streamState.conversationId,
  usage: streamState.usage,
  backendMessageId: streamState.backendMessageId,
  streamMetadata: streamState.metadata,
});

const updateDashboardStreamState = ({ streamState, chunk }) => {
  const chunkContent =
    typeof chunk?.content === 'string' ? chunk.content : streamState.content || '';

  streamState.content = chunkContent;
  streamState.model = chunk?.model || streamState.model;
  streamState.conversationId = chunk?.conversationId || streamState.conversationId;
  streamState.usage = chunk?.usage || streamState.usage;
  streamState.metadata = chunk?.metadata || streamState.metadata;
  streamState.backendMessageId = chunk?.id || streamState.backendMessageId;

  return chunkContent;
};

const createDashboardChunkHandler = ({
  dispatch,
  conversationId,
  assistantMessageId,
  payload,
  streamState,
  requestId,
  attachedAgentId,
  attachedAgentName,
  toolCategories,
  allowedTools,
  toolsEnabled,
  skillMetadata,
}) => {
  const metadataContext = {
    payload,
    streamState,
    requestId,
    attachedAgentId,
    attachedAgentName,
    toolCategories,
    allowedTools,
    toolsEnabled,
    skillMetadata,
  };

  return (chunk) => {
    const chunkEventType = getDashboardChunkEventType(chunk);
    const chunkVoiceContent = getDashboardChunkVoiceContent(chunk);

    if (chunkEventType === 'voice_summary' && chunkVoiceContent) {
      dispatch(setConversationVoiceSummary({ conversationId, summary: chunkVoiceContent }));
      return;
    }

    if (chunk?.isFlowEvent) {
      dispatchDashboardFlowChunk({ dispatch, conversationId, chunk });
      return;
    }

    if (chunk?.isStreamEvent) {
      dispatch(addDashboardStreamEvent({ conversationId, event: chunk }));
      return;
    }

    dispatch(
      upsertStreamingAssistantMessage({
        conversationId,
        messageId: assistantMessageId,
        content: updateDashboardStreamState({ streamState, chunk }),
        metadata: buildDashboardStreamMetadata(metadataContext),
      })
    );
  };
};

const sendDashboardStreamingRequest = ({
  attachedAgentId,
  apiMessage,
  existingAgentConversationId,
  payload,
  databaseIdValue,
  voiceMode,
  token,
  signal,
  onChunk,
}) => {
  if (attachedAgentId) {
    return sendAgentStreamMessage(
      {
        agentId: attachedAgentId,
        message: apiMessage,
        conversationId: existingAgentConversationId,
        webSearchEnabled: payload.web_search_enabled,
        databaseIds: databaseIdValue ? [databaseIdValue] : [],
        vectordbCollections: payload.vectordb_collections,
        voiceMode,
      },
      {
        token,
        signal,
        onChunk,
      }
    );
  }

  return sendSearchMessage(payload, {
    token,
    signal,
    onChunk,
  });
};

const resolveDashboardResponseContent = ({ response, streamState }) => {
  const responseContent =
    streamState.content ||
    response?.response?.content ||
    response?.content ||
    response?.data?.content ||
    '';
  const trimmedContent = typeof responseContent === 'string' ? responseContent.trim() : '';

  return trimmedContent.length > 0 ? responseContent : 'The assistant returned an empty response.';
};

const createDashboardAssistantPayload = ({
  conversationId,
  assistantMessageId,
  response,
  streamState,
  payload,
  requestId,
  attachedAgentId,
  attachedAgentName,
  toolCategories,
  allowedTools,
  toolsEnabled,
  skills: skillMetadata,
}) => ({
  conversationId,
  agentMessage: {
    id: assistantMessageId,
    role: 'assistant',
    content: resolveDashboardResponseContent({ response, streamState }),
    createdAt: new Date().toISOString(),
    metadata: {
      provider: payload.provider,
      model: response?.model || streamState.model || payload.model,
      requestId,
      attachedAgentId,
      attachedAgentName,
      toolCategories,
      allowedTools,
      toolsEnabled,
      skills: skillMetadata,
      webSearchEnabled: payload.web_search_enabled,
      databaseId: payload.database_id,
      conversationId:
        response?.conversation_id || response?.conversationId || streamState.conversationId || null,
      usage: response?.usage || streamState.usage || null,
      backendMessageId: streamState.backendMessageId || response?.id || null,
      streaming: Boolean(response?.streaming || streamState.content),
    },
  },
});

const dashboardChatSlice = createSlice({
  name: 'dashboardChat',
  initialState,
  reducers: {
    hydrateFromStorage(state, action) {
      if (state.hydrated) {
        return;
      }

      const payload = action.payload;

      if (!payload || typeof payload !== 'object') {
        state.hydrated = true;
        return;
      }

      const { conversations = {}, conversationOrder = [], activeConversationId = null } = payload;

      state.conversations = Object.keys(conversations).reduce((acc, key) => {
        acc[key] = {
          ...createEmptyConversation(key),
          ...conversations[key],
          messages: Array.isArray(conversations[key]?.messages)
            ? conversations[key].messages.map((message) => ({
                id: message.id ?? generateId(),
                role: message.role ?? 'assistant',
                content: message.content ?? '',
                model: message.model,
                createdAt: message.createdAt ?? new Date().toISOString(),
                metadata: message.metadata,
                ...(Array.isArray(message.fileAttachments) && message.fileAttachments.length > 0
                  ? { fileAttachments: message.fileAttachments }
                  : {}),
                error: message.error ?? false,
              }))
            : [],
          status: conversations[key]?.status ?? 'idle',
          error: conversations[key]?.error ?? null,
        };
        return acc;
      }, {});

      state.conversationOrder = Array.isArray(conversationOrder) ? [...conversationOrder] : [];
      state.activeConversationId = activeConversationId ?? null;
      state.hydrated = true;
    },
    ensureConversationExists(state, action) {
      const { conversationId } = action.payload;
      if (!conversationId) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      conversation.status = conversation.status ?? 'idle';
    },
    addMessage(state, action) {
      const { conversationId, message } = action.payload;
      if (!conversationId || !message) {
        return;
      }

      const conversation = getConversation(state, conversationId);

      const nextMessage = {
        id: message.id ?? generateId(),
        role: message.role ?? 'assistant',
        content: message.content ?? '',
        model: message.model,
        createdAt: message.createdAt ?? new Date().toISOString(),
        metadata: message.metadata,
        error: Boolean(message.error),
      };
      if (Array.isArray(message.fileAttachments) && message.fileAttachments.length > 0) {
        nextMessage.fileAttachments = message.fileAttachments;
      }
      conversation.messages.push(nextMessage);
      conversation.updatedAt = message.createdAt ?? new Date().toISOString();
    },
    upsertStreamingAssistantMessage(state, action) {
      const { conversationId, messageId, content, metadata } = action.payload ?? {};
      if (!conversationId || !messageId) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      const existingMessage = conversation.messages.find(
        (message) => message.id === messageId && message.role === 'assistant'
      );

      if (existingMessage) {
        if (typeof content === 'string') {
          existingMessage.content = content;
        }
        existingMessage.metadata = {
          ...existingMessage.metadata,
          ...metadata,
        };
        existingMessage.error = false;
      } else {
        conversation.messages.push({
          id: messageId,
          role: 'assistant',
          content: typeof content === 'string' ? content : '',
          model: metadata?.model,
          createdAt: new Date().toISOString(),
          metadata: metadata ?? undefined,
          error: false,
        });
      }

      conversation.updatedAt = new Date().toISOString();
    },
    setConversationVoiceSummary(state, action) {
      const { conversationId, summary } = action.payload;
      if (!conversationId) return;
      const conversation = getConversation(state, conversationId);
      conversation.voiceSummary = summary ?? null;
    },
    addDashboardStreamEvent(state, action) {
      const { conversationId, event } = action.payload ?? {};
      if (!conversationId || !event) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      const eventType = event.eventType;
      const content = getDashboardStreamEventContent(eventType, event.content || '');

      if (!content) {
        return;
      }

      const tool_name = getDashboardStreamToolName(eventType, event, content);

      conversation.messages.push({
        id: event.id || generateId(),
        role: 'stream-event',
        content,
        createdAt: event.timestamp || new Date().toISOString(),
        metadata: {
          eventType,
          tool_name,
        },
        error: false,
      });
    },
    upsertDashboardFlowProgressEvent(state, action) {
      const { conversationId, displayEvent, executionId, flowStatus, progress } =
        action.payload ?? {};
      if (!conversationId || !displayEvent || typeof displayEvent !== 'object') {
        return;
      }

      const conversation = getConversation(state, conversationId);
      const resolvedExecutionId =
        String(executionId || displayEvent?.raw?.executionId || '').trim() || null;
      const resolvedFlowStatus = resolveDashboardFlowStatus(flowStatus, displayEvent.status);
      const resolvedProgress = progress || displayEvent.progress || null;

      const existingIdx = conversation.messages.findIndex(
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
        conversation.messages.push({
          id: `flow-progress-${resolvedExecutionId || nextStep.id}`,
          role: 'assistant',
          content: '',
          model: 'flow-progress',
          createdAt: nextStep.timestamp || new Date().toISOString(),
          metadata: {
            eventType: 'flow_progress',
            executionId: resolvedExecutionId,
            flowStatus: resolvedFlowStatus,
            progress: resolvedProgress,
            steps: [nextStep],
            timestamp: nextStep.timestamp || new Date().toISOString(),
          },
          error: false,
        });
      } else {
        const existing = conversation.messages[existingIdx];
        const existingSteps = Array.isArray(existing?.metadata?.steps)
          ? existing.metadata.steps
          : [];
        const stepIdx = existingSteps.findIndex((step) => step?.id === nextStep.id);
        const nextSteps =
          stepIdx === -1
            ? [...existingSteps, nextStep]
            : existingSteps.map((step, index) =>
                index === stepIdx ? { ...step, ...nextStep } : step
              );

        conversation.messages[existingIdx] = {
          ...existing,
          role: 'assistant',
          content: '',
          model: 'flow-progress',
          metadata: {
            ...existing.metadata,
            eventType: 'flow_progress',
            executionId: resolvedExecutionId,
            flowStatus: resolvedFlowStatus,
            progress: resolvedProgress || existing.metadata?.progress || null,
            steps: nextSteps.slice(-120),
            timestamp:
              nextStep.timestamp || existing.metadata?.timestamp || new Date().toISOString(),
          },
          error: false,
        };
      }

      conversation.updatedAt = nextStep.timestamp || new Date().toISOString();
    },
    setConversationStatus(state, action) {
      const { conversationId, status, error = null } = action.payload;
      if (!conversationId) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      conversation.status = status ?? conversation.status;
      conversation.error = error;
    },
    setActiveConversation(state, action) {
      const conversationId = action.payload;
      if (!conversationId) {
        state.activeConversationId = null;
        return;
      }

      if (!state.conversations[conversationId]) {
        state.conversations[conversationId] = createEmptyConversation(conversationId);
        state.conversationOrder.unshift(conversationId);
      }

      state.activeConversationId = conversationId;
    },
    clearConversation(state, action) {
      const { conversationId } = action.payload ?? {};
      if (!conversationId) {
        return;
      }

      delete state.conversations[conversationId];
      state.conversationOrder = state.conversationOrder.filter((id) => id !== conversationId);

      if (state.activeConversationId === conversationId) {
        state.activeConversationId = state.conversationOrder[0] ?? null;
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase('dashboardChat/sendMessage/fulfilled', (state, action) => {
        const { conversationId, agentMessage } = action.payload;
        const conversation = getConversation(state, conversationId);
        const existingMessageIndex = conversation.messages.findIndex(
          (message) => message.id === agentMessage?.id && message.role === 'assistant'
        );

        if (existingMessageIndex >= 0) {
          conversation.messages[existingMessageIndex] = {
            ...conversation.messages[existingMessageIndex],
            ...agentMessage,
            error: false,
          };
        } else {
          conversation.messages.push(agentMessage);
        }
        conversation.updatedAt = agentMessage.createdAt ?? new Date().toISOString();
        conversation.status = 'succeeded';
        conversation.error = null;
      })
      .addCase('dashboardChat/sendMessage/rejected', (state, action) => {
        const { payload, meta } = action;
        const conversationId = payload?.conversationId ?? meta?.arg?.conversationId;
        const streamingMessageId = payload?.agentMessageId ?? null;
        const aborted = Boolean(meta?.aborted);
        const errorMessage =
          payload?.error ||
          action.error?.message ||
          'Unable to reach the assistant. Please try again.';

        if (!conversationId) {
          return;
        }

        const conversation = getConversation(state, conversationId);

        if (aborted) {
          markDashboardConversationAborted(conversation, streamingMessageId);
          return;
        }

        addDashboardRejectedMessage(conversation, streamingMessageId, errorMessage);
        conversation.updatedAt = new Date().toISOString();
        conversation.status = 'failed';
        conversation.error = errorMessage;
      })
      .addCase('dashboardChat/loadConversation/pending', (state, action) => {
        const conversationId = action.meta?.arg;
        if (!conversationId) {
          return;
        }
        const conversation = getConversation(state, conversationId);
        conversation.status = 'loading';
        conversation.error = null;
      })
      .addCase('dashboardChat/loadConversation/fulfilled', (state, action) => {
        const { conversationId, messages, title, updatedAt } = action.payload ?? {};
        if (!conversationId) {
          return;
        }
        const conversation = getConversation(state, conversationId);
        conversation.messages = Array.isArray(messages) ? messages : [];
        conversation.status = 'idle';
        conversation.error = null;
        if (title) {
          conversation.title = title;
        }
        if (updatedAt) {
          conversation.updatedAt = updatedAt;
        }
        state.activeConversationId = conversationId;
      })
      .addCase('dashboardChat/loadConversation/rejected', (state, action) => {
        const conversationId = action.payload?.conversationId ?? action.meta?.arg;
        if (!conversationId) {
          return;
        }
        const conversation = getConversation(state, conversationId);
        conversation.status = 'failed';
        conversation.error = action.payload?.error ?? 'Failed to load conversation.';
      });
  },
});

export const sendDashboardMessage = createAsyncThunk(
  'dashboardChat/sendMessage',
  async (
    {
      conversationId,
      message,
      displayMessage,
      provider,
      model,
      databaseId = '',
      vectordbCollections = [],
      toolCategories = [],
      allowedTools = [],
      skills = [],
      skillNames = [],
      skillMetadata = [],
      webSearchEnabled = false,
      maxIterations,
      timeout,
      vaultKeys = null,
      voiceMode = false,
      fileAttachments = [],
      attachedAgent = null,
      skipUserMessage = false,
    },
    thunkAPI
  ) => {
    const { dispatch, getState, rejectWithValue, signal } = thunkAPI;
    const trimmed = message?.trim();
    const id = conversationId ?? generateId();

    if (!trimmed) {
      return rejectWithValue({ conversationId: id, error: 'Message cannot be empty.' });
    }

    const normalizedSkills = voiceMode ? [] : normalizeSkillFilesPayload(skills);
    const normalizedSkillMetadata = voiceMode
      ? []
      : normalizeSkillMetadataPayload(skillMetadata, skillNames);
    // Convert display format (/VARIABLE) to API format ({{VARIABLE}})
    // Only converts valid vault mentions, not URLs or file paths
    const rawApiMessage = convertVaultMentions(trimmed, vaultKeys);
    const messageWithSkillContext = prependSkillContextToMessage(rawApiMessage, normalizedSkills);
    const apiMessage = voiceMode
      ? buildVoiceModeRequestMessage(rawApiMessage)
      : messageWithSkillContext;
    const { id: attachedAgentId, name: attachedAgentName } = getAttachedAgentInfo(attachedAgent);
    const uiMessage = buildAttachedDisplayMessage({
      message: displayMessage?.trim() || trimmed,
      attachedName: attachedAgentName,
      skillNames,
    });
    const userMessageMetadata =
      attachedAgentName || skillNames.length > 0
        ? {
            attachedAgentName,
            skillNames,
            originalContent: displayMessage?.trim() || trimmed,
          }
        : undefined;

    const normalizedFileAttachments = Array.isArray(fileAttachments) ? fileAttachments : [];
    if (!skipUserMessage) {
      dispatchDashboardUserMessage({
        dispatch,
        conversationId: id,
        content: uiMessage,
        fileAttachments: normalizedFileAttachments,
        metadata: userMessageMetadata,
      });
    }

    if (!attachedAgentId && !model) {
      return rejectWithValue({
        conversationId: id,
        error: 'Please select a model before sending a message.',
      });
    }

    const state = getState();
    const userId = getUserIdFromState(state);
    const token = getAuthTokenFromState(state);
    const currentConversation = state?.dashboardChat?.conversations?.[id] ?? null;
    const existingAgentConversationId = findLatestAgentConversationId(
      currentConversation,
      attachedAgentId
    );

    const normalizedToolCategories = normalizeStringList(toolCategories);
    const normalizedAllowedTools = normalizeStringList(allowedTools);
    const requestId = createRequestId();
    const assistantMessageId = generateId();
    const { payload, toolsEnabled } = createDashboardMessagePayload({
      conversationId: id,
      requestId,
      userId,
      provider,
      model,
      message: apiMessage,
      source: 'dashboard',
      web_search_enabled: Boolean(webSearchEnabled),
      config: {
        mcp_tools_enabled: toolsEnabled,
        tool_categories: normalizedToolCategories,
        max_iterations: coercePositiveInteger(maxIterations, DEFAULT_MAX_ITERATIONS),
        timeout: coercePositiveInteger(timeout, DEFAULT_TIMEOUT_SECONDS),
        web_search_enabled: Boolean(webSearchEnabled),
      },
      database_id: databaseIdValue,
      vectordb_collections: Array.isArray(vectordbCollections) ? vectordbCollections : [],
    };

    if (normalizedAllowedTools.length > 0) {
      payload.config.allowed_tools = normalizedAllowedTools;
    }

    try {
      let streamedContent = '';
      let streamedModel = null;
      let streamedConversationId = null;
      let streamedUsage = null;
      let streamedMetadata = null;
      let streamedBackendMessageId = null;

      const handleChunk = (chunk) => {
        const chunkEventType = chunk?.eventType || chunk?.raw?.event_type || chunk?.raw?.type || '';
        const chunkVoiceContent =
          typeof chunk?.raw?.content === 'string'
            ? chunk.raw.content
            : typeof chunk?.content === 'string'
              ? chunk.content
              : '';

        // voice_summary events are forwarded to Redux for Realtime TTS injection
        if (chunkEventType === 'voice_summary' && chunkVoiceContent) {
          dispatch(setConversationVoiceSummary({ conversationId: id, summary: chunkVoiceContent }));
          return;
        }

        if (chunk?.isFlowEvent) {
          const displayEvent = normalizeFlowStreamDisplayEvent(chunk.flowEvent || chunk.raw);
          if (displayEvent) {
            dispatch(
              upsertDashboardFlowProgressEvent({
                conversationId: id,
                displayEvent,
                executionId: chunk.flowEvent?.execution_id || displayEvent?.raw?.executionId,
                flowStatus: chunk.flowEvent?.status?.flow_status || null,
                progress: chunk.flowEvent?.status?.progress || null,
              })
            );
          }
          return;
        }

        // Stream events (thinking, tool_execution_*) — store separately for accordion rendering
        if (chunk?.isStreamEvent) {
          dispatch(
            addDashboardStreamEvent({
              conversationId: id,
              event: chunk,
            })
          );
          return;
        }

        const chunkContent =
          typeof chunk?.content === 'string' ? chunk.content : streamedContent || '';

        streamedContent = chunkContent;
        streamedModel = chunk?.model || streamedModel;
        streamedConversationId = chunk?.conversationId || streamedConversationId;
        streamedUsage = chunk?.usage || streamedUsage;
        streamedMetadata = chunk?.metadata || streamedMetadata;
        streamedBackendMessageId = chunk?.id || streamedBackendMessageId;

        dispatch(
          upsertStreamingAssistantMessage({
            conversationId: id,
            messageId: assistantMessageId,
            content: chunkContent,
            metadata: {
              provider: payload.provider,
              model: streamedModel || payload.model,
              requestId,
              attachedAgentId,
              attachedAgentName,
              toolCategories: normalizedToolCategories,
              allowedTools: normalizedAllowedTools,
              toolsEnabled,
              webSearchEnabled: payload.web_search_enabled,
              databaseId: payload.database_id,
              streaming: true,
              conversationId: streamedConversationId,
              usage: streamedUsage,
              backendMessageId: streamedBackendMessageId,
              streamMetadata: streamedMetadata,
            },
          })
        );
      };

      const response = attachedAgentId
        ? await sendAgentStreamMessage(
            {
              agentId: attachedAgentId,
              message: apiMessage,
              conversationId: existingAgentConversationId,
              webSearchEnabled: payload.web_search_enabled,
              databaseIds: databaseIdValue ? [databaseIdValue] : [],
              vectordbCollections: payload.vectordb_collections,
              voiceMode,
              source: 'dashboard',
            },
            {
              token,
              signal,
              onChunk: handleChunk,
            }
          )
        : await sendSearchMessage(payload, {
            token,
            signal,
            onChunk: handleChunk,
          });
      const responseContent =
        streamedContent ||
        response?.response?.content ||
        response?.content ||
        response?.data?.content ||
        '';
      const trimmedContent = typeof responseContent === 'string' ? responseContent.trim() : '';
      const content =
        trimmedContent.length > 0 ? responseContent : 'The assistant returned an empty response.';
      const resolvedModel = response?.model || streamedModel || payload.model;
      const resolvedConversationId =
        response?.conversation_id || response?.conversationId || streamedConversationId || null;
      const resolvedUsage = response?.usage || streamedUsage || null;

      return {
        conversationId: id,
        assistantMessageId,
        response,
        streamState,
        payload,
        requestId,
        attachedAgentId,
        attachedAgentName,
        toolCategories: normalizedToolCategories,
        allowedTools: normalizedAllowedTools,
        toolsEnabled,
        skills: normalizedSkillMetadata,
      });
    } catch (error) {
      if (isAbortError(error)) {
        return rejectWithValue({
          conversationId: id,
          agentMessageId: assistantMessageId,
          error: null,
        });
      }
      return rejectWithValue({
        conversationId: id,
        agentMessageId: assistantMessageId,
        error: extractErrorMessage(error, 'Unable to reach the assistant. Please try again.'),
      });
    }
  }
);

// Load a persisted dashboard conversation's messages from the server into chat state.
// Used by the history sidebar (on select) and on mount to restore the active
// conversation across refresh / other devices, since the server is the source of truth.
export const loadDashboardConversation = createAsyncThunk(
  'dashboardChat/loadConversation',
  async (conversationId, { rejectWithValue }) => {
    if (!conversationId) {
      return rejectWithValue({ error: 'conversationId is required' });
    }

    try {
      const result = await getDashboardConversationMessages(conversationId);
      const data = result?.data ?? result ?? {};
      const serverMessages = Array.isArray(data?.messages) ? data.messages : [];
      const messages = serverMessages
        .filter((message) => message?.role === 'user' || message?.role === 'assistant')
        .map(mapServerMessageToUi);

      return {
        conversationId,
        title: data?.title || null,
        updatedAt: data?.updated_at ?? data?.last_message_at ?? null,
        messages,
      };
    } catch (error) {
      return rejectWithValue({
        conversationId,
        error: extractErrorMessage(error, 'Failed to load conversation.'),
      });
    }
  }
);

export const {
  hydrateFromStorage,
  ensureConversationExists,
  addMessage,
  upsertStreamingAssistantMessage,
  setConversationVoiceSummary,
  addDashboardStreamEvent,
  upsertDashboardFlowProgressEvent,
  setConversationStatus,
  setActiveConversation,
  clearConversation,
} = dashboardChatSlice.actions;

export default dashboardChatSlice.reducer;
