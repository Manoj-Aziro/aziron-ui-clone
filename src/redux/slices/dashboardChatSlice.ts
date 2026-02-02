import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { sendMessage as sendSearchMessage } from '@/services/searchService';
import type { DashboardChatState, DashboardMessage, Conversation } from '@/types';
import type { RootState } from '@/redux/reducer';

export const DASHBOARD_CHAT_STORAGE_KEY = 'aziron:dashboard-chat';

const getCrypto = (): Crypto | undefined =>
  typeof globalThis !== 'undefined' && globalThis.crypto ? globalThis.crypto : undefined;

const generateId = (): string => {
  const cryptoInstance = getCrypto();
  return cryptoInstance?.randomUUID
    ? cryptoInstance.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;
};

const createEmptyConversation = (conversationId: string): Conversation => ({
  id: conversationId,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  messages: [],
  status: 'idle',
  error: null,
});

const getConversation = (state: DashboardChatState, conversationId: string): Conversation => {
  if (!state.conversations[conversationId]) {
    state.conversations[conversationId] = createEmptyConversation(conversationId);
    if (!state.conversationOrder.includes(conversationId)) {
      state.conversationOrder.unshift(conversationId);
    }
  }

  return state.conversations[conversationId];
};

const initialState: DashboardChatState = {
  conversations: {},
  conversationOrder: [],
  activeConversationId: null,
  hydrated: false,
};

const DEFAULT_MAX_ITERATIONS = 5;
const DEFAULT_TIMEOUT_SECONDS = 60;

const getUserIdFromState = (state: RootState): string => {
  const user = state?.auth?.user;

  return (
    user?.id ??
    (user as { user_id?: string })?.user_id ??
    (user as { userId?: string })?.userId ??
    (user as { uuid?: string })?.uuid ??
    (user as { userID?: string })?.userID ?? // accommodate alternate casing
    ''
  );
};

const coercePositiveInteger = (value: unknown, fallback: number): number => {
  const parsed = Number(value);
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.floor(parsed);
  }
  return fallback;
};

const createRequestId = (): string => {
  const cryptoInstance = getCrypto();
  return cryptoInstance?.randomUUID ? cryptoInstance.randomUUID() : generateId();
};

interface HydratePayload {
  conversations?: Record<string, Partial<Conversation>>;
  conversationOrder?: string[];
  activeConversationId?: string | null;
}

interface AddMessagePayload {
  conversationId: string;
  message: Partial<DashboardMessage> & { content: string };
}

interface SetConversationStatusPayload {
  conversationId: string;
  status: Conversation['status'];
  error?: string | null;
}

const dashboardChatSlice = createSlice({
  name: 'dashboardChat',
  initialState,
  reducers: {
    hydrateFromStorage(state, action: PayloadAction<HydratePayload | null>) {
      if (state.hydrated) {
        return;
      }

      const payload = action.payload;

      if (!payload || typeof payload !== 'object') {
        state.hydrated = true;
        return;
      }

      const { conversations = {}, conversationOrder = [], activeConversationId = null } = payload;

      state.conversations = Object.keys(conversations).reduce<Record<string, Conversation>>((acc, key) => {
        const conv = conversations[key];
        acc[key] = {
          ...createEmptyConversation(key),
          ...conv,
          messages: Array.isArray(conv?.messages)
            ? conv.messages.map((message): DashboardMessage => ({
                id: message.id ?? generateId(),
                role: message.role ?? 'assistant',
                content: message.content ?? '',
                timestamp: message.timestamp ?? new Date().toISOString(),
                metadata: message.metadata,
              }))
            : [],
          status: conv?.status ?? 'idle',
          error: conv?.error ?? null,
        };
        return acc;
      }, {});

      state.conversationOrder = Array.isArray(conversationOrder) ? [...conversationOrder] : [];
      state.activeConversationId = activeConversationId ?? null;
      state.hydrated = true;
    },
    ensureConversationExists(state, action: PayloadAction<{ conversationId: string }>) {
      const { conversationId } = action.payload;
      if (!conversationId) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      conversation.status = conversation.status ?? 'idle';
    },
    addMessage(state, action: PayloadAction<AddMessagePayload>) {
      const { conversationId, message } = action.payload;
      if (!conversationId || !message) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      conversation.messages.push({
        id: message.id ?? generateId(),
        role: message.role ?? 'assistant',
        content: message.content ?? '',
        timestamp: message.timestamp ?? new Date().toISOString(),
        metadata: message.metadata,
      });
      conversation.updatedAt = message.timestamp ?? new Date().toISOString();
    },
    setConversationStatus(state, action: PayloadAction<SetConversationStatusPayload>) {
      const { conversationId, status, error = null } = action.payload;
      if (!conversationId) {
        return;
      }

      const conversation = getConversation(state, conversationId);
      conversation.status = status ?? conversation.status;
      conversation.error = error;
    },
    setActiveConversation(state, action: PayloadAction<string | null>) {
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
    clearConversation(state, action: PayloadAction<{ conversationId: string } | undefined>) {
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
      .addCase('dashboardChat/sendMessage/fulfilled', (state, action: PayloadAction<SendMessageResult>) => {
        const { conversationId, agentMessage } = action.payload;
        const conversation = getConversation(state, conversationId);
        conversation.messages.push(agentMessage);
        conversation.updatedAt = agentMessage.timestamp ?? new Date().toISOString();
        conversation.status = 'succeeded';
        conversation.error = null;
      })
      .addCase('dashboardChat/sendMessage/rejected', (state, action) => {
        const { payload } = action as { payload?: { conversationId?: string; error?: string }; meta?: { arg?: { conversationId?: string } }; error?: { message?: string } };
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
          timestamp: new Date().toISOString(),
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

interface SendDashboardMessageArgs {
  conversationId?: string;
  message: string;
  provider: string;
  model: string;
  databaseId?: string;
  toolCategories?: string[];
  allowedTools?: string[];
  maxIterations?: number;
  timeout?: number;
}

interface SendMessageResult {
  conversationId: string;
  agentMessage: DashboardMessage;
}

export const sendDashboardMessage = createAsyncThunk<
  SendMessageResult,
  SendDashboardMessageArgs,
  { state: RootState; rejectValue: { conversationId: string; error: string } }
>(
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
          timestamp: new Date().toISOString(),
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
    const payload: Record<string, unknown> = {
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
      (payload.config as Record<string, unknown>).allowed_tools = normalizedAllowedTools;
    }

    try {
      const response = await sendSearchMessage(payload);
      const responseContent =
        (response as { response?: { content?: string }; content?: string; data?: { content?: string } })?.response?.content ??
        (response as { content?: string })?.content ??
        (response as { data?: { content?: string } })?.data?.content ??
        '';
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
          timestamp: new Date().toISOString(),
          metadata: {
            provider: providerValue,
            model: model,
            requestId,
            toolCategories: normalizedToolCategories,
            allowedTools: normalizedAllowedTools,
            toolsEnabled,
            databaseId: databaseIdValue,
            rawResponse: response,
          },
        },
      };
    } catch (error) {
      const axiosError = error as { response?: { data?: { message?: string; error?: string } }; message?: string };
      const errorMessage =
        axiosError?.response?.data?.message ??
        axiosError?.response?.data?.error ??
        axiosError?.message ??
        'Unable to reach the assistant. Please try again.';

      return rejectWithValue({
        conversationId: id,
        error: errorMessage,
      });
    }
  }
);

export default dashboardChatSlice.reducer;
