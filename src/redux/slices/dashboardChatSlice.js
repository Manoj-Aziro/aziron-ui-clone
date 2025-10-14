import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { sendMessage as sendSearchMessage } from '@/services/searchService';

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
});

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
                createdAt: message.createdAt ?? new Date().toISOString(),
                metadata: message.metadata,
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
      conversation.messages.push({
        id: message.id ?? generateId(),
        role: message.role ?? 'assistant',
        content: message.content ?? '',
        createdAt: message.createdAt ?? new Date().toISOString(),
        metadata: message.metadata,
        error: Boolean(message.error),
      });
      conversation.updatedAt = message.createdAt ?? new Date().toISOString();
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
        conversation.messages.push(agentMessage);
        conversation.updatedAt = agentMessage.createdAt ?? new Date().toISOString();
        conversation.status = 'succeeded';
        conversation.error = null;
      })
      .addCase('dashboardChat/sendMessage/rejected', (state, action) => {
        const { payload } = action;
        const conversationId = payload?.conversationId ?? action.meta?.arg?.conversationId;
        const errorMessage =
          payload?.error ??
          action.error?.message ??
          'Unable to reach the assistant. Please try again.';

        if (!conversationId) {
          return;
        }

        const conversation = getConversation(state, conversationId);
        conversation.messages.push({
          id: generateId(),
          role: 'assistant',
          content: errorMessage,
          createdAt: new Date().toISOString(),
          error: true,
        });
        conversation.updatedAt = new Date().toISOString();
        conversation.status = 'failed';
        conversation.error = errorMessage;
      });
  },
});

export const {
  hydrateFromStorage,
  ensureConversationExists,
  addMessage,
  setConversationStatus,
  setActiveConversation,
  clearConversation,
} = dashboardChatSlice.actions;

export const sendDashboardMessage = createAsyncThunk(
  'dashboardChat/sendMessage',
  async (
    {
      conversationId,
      message,
      provider,
      model,
      databaseId = '',
      toolCategories = [],
      allowedTools = [],
      maxIterations,
      timeout,
    },
    thunkAPI
  ) => {
    const { dispatch, getState, rejectWithValue } = thunkAPI;
    const trimmed = message?.trim();
    const id = conversationId ?? generateId();

    if (!trimmed) {
      return rejectWithValue({ conversationId: id, error: 'Message cannot be empty.' });
    }

    dispatch(ensureConversationExists({ conversationId: id }));
    dispatch(
      addMessage({
        conversationId: id,
        message: {
          id: generateId(),
          role: 'user',
          content: trimmed,
          createdAt: new Date().toISOString(),
        },
      })
    );
    dispatch(setActiveConversation(id));
    dispatch(
      setConversationStatus({
        conversationId: id,
        status: 'loading',
        error: null,
      })
    );

    if (!model) {
      return rejectWithValue({
        conversationId: id,
        error: 'Please select a model before sending a message.',
      });
    }

    const state = getState();
    const userId = getUserIdFromState(state);

    const normalizedToolCategories = Array.isArray(toolCategories)
      ? toolCategories
          .map((category) => (typeof category === 'string' ? category.trim() : ''))
          .filter(Boolean)
      : [];
    const normalizedAllowedTools = Array.isArray(allowedTools)
      ? allowedTools
          .map((tool) => (typeof tool === 'string' ? tool.trim() : ''))
          .filter(Boolean)
      : [];
    const toolsEnabled =
      normalizedToolCategories.length > 0 || normalizedAllowedTools.length > 0;
    const requestId = createRequestId();
    const providerValue = typeof provider === 'string' ? provider.trim() : '';
    const databaseIdValue = typeof databaseId === 'string' ? databaseId.trim() : '';
    const payload = {
      id: requestId,
      conversationId: id,
      userId: userId || 'unknown-user',
      provider: providerValue,
      model,
      message: trimmed,
      config: {
        mcp_tools_enabled: toolsEnabled,
        tool_categories: normalizedToolCategories,
        max_iterations: coercePositiveInteger(maxIterations, DEFAULT_MAX_ITERATIONS),
        timeout: coercePositiveInteger(timeout, DEFAULT_TIMEOUT_SECONDS),
      },
      database_id: databaseIdValue,
      vectordb_collections: [],
    };

    if (normalizedAllowedTools.length > 0) {
      payload.config.allowed_tools = normalizedAllowedTools;
    }

    try {
      const response = await sendSearchMessage(payload);
      const responseContent =
        response?.response?.content ?? response?.content ?? response?.data?.content ?? '';
      const trimmedContent =
        typeof responseContent === 'string' ? responseContent.trim() : '';
      const content =
        trimmedContent.length > 0
          ? responseContent
          : 'The assistant returned an empty response.';
      return {
        conversationId: id,
        agentMessage: {
          id: generateId(),
          role: 'assistant',
          content,
          createdAt: new Date().toISOString(),
          metadata: {
            provider: payload.provider,
            model: payload.model,
            requestId,
            toolCategories: normalizedToolCategories,
            allowedTools: normalizedAllowedTools,
            toolsEnabled,
            databaseId: payload.database_id,
            rawResponse: response,
          },
        },
      };
    } catch (error) {
      const errorMessage =
        error?.response?.data?.message ??
        error?.response?.data?.error ??
        error?.message ??
        'Unable to reach the assistant. Please try again.';

      return rejectWithValue({
        conversationId: id,
        error: errorMessage,
      });
    }
  }
);

export default dashboardChatSlice.reducer;
