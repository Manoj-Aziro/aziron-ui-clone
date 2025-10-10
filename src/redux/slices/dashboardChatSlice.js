import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

const FLOW_AGENT_ID = 'b2c84389-353b-4027-9f58-06141ccffa02';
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

const extractNotificationMessage = (notification) =>
  notification?.message?.content ??
  notification?.event?.message ??
  notification?.event?.data ??
  notification?.event?.payload?.message ??
  notification?.event?.payload?.content ??
  notification?.event?.payload?.text ??
  notification?.event?.payload ??
  notification?.message ??
  'Flow notification received';

const flowExecution = async ({ agentId, message, token }) => {
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080';
  const fetchFn = typeof globalThis !== 'undefined' ? globalThis.fetch : undefined;
  if (typeof fetchFn !== 'function') {
    throw new Error('Flow execution failed: fetch API is not available in this environment');
  }

  const response = await fetchFn(`${baseUrl}/api/v1/flows/${agentId}/execute/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ variables: { user_prompt: message } }),
  });

  if (!response.ok) {
    throw new Error(`Flow execution failed: ${response.statusText}`);
  }

  const reader = response.body?.getReader();

  if (!reader) {
    throw new Error('Flow execution failed: unable to read response stream');
  }

  const Decoder = typeof globalThis !== 'undefined' ? globalThis.TextDecoder : undefined;
  if (typeof Decoder !== 'function') {
    throw new Error('Flow execution failed: text decoding not supported in this environment');
  }

  const decoder = new Decoder();
  let buffer = '';
  let hasReceivedData = false;
  const collected = [];
  let completionMessage = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith(':')) {
        continue;
      }

      if (!line.startsWith('data:')) {
        continue;
      }

      const data = line.substring(5).trim();

      try {
        const parsed = JSON.parse(data);
        hasReceivedData = true;

        if (parsed.type === 'notification') {
          const priority = parsed.event?.priority ?? parsed.priority ?? '';
          if (priority === 'high' || priority === 'medium') {
            collected.push({
              content: extractNotificationMessage(parsed),
              raw: parsed,
            });
          }
        } else if (parsed.type === 'complete' || parsed.status === 'completed') {
          completionMessage =
            parsed.message?.content ??
            parsed.event?.message ??
            parsed.statusMessage ??
            '✅ Flow execution completed';
        } else if (parsed.type === 'error') {
          throw new Error(parsed.error ?? 'Flow execution failed');
        }
      } catch {
        // Ignore malformed SSE chunk and continue consuming stream
      }
    }
  }

  const content =
    collected.length > 0
      ? collected.map((entry) => entry.content).join('\n\n')
      : (completionMessage ??
        (hasReceivedData
          ? '✅ Flow execution completed'
          : '⚠️ Flow execution completed without notifications'));

  return {
    content,
    model: 'flow',
    rawNotifications: collected.map((entry) => entry.raw),
    hasNotifications: collected.length > 0,
  };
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
  async ({ conversationId, message }, thunkAPI) => {
    const { dispatch, getState, rejectWithValue } = thunkAPI;
    const trimmed = message?.trim();

    if (!trimmed) {
      return rejectWithValue({ conversationId, error: 'Message cannot be empty.' });
    }

    const id = conversationId ?? generateId();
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

    try {
      const token = getState().auth?.token ?? null;
      const flowResponse = await flowExecution({
        agentId: FLOW_AGENT_ID,
        message: trimmed,
        token,
      });

      return {
        conversationId: id,
        agentMessage: {
          id: generateId(),
          role: 'assistant',
          content: flowResponse.content,
          createdAt: new Date().toISOString(),
          metadata: {
            model: flowResponse.model,
            notifications: flowResponse.rawNotifications,
            hasNotifications: flowResponse.hasNotifications,
          },
        },
      };
    } catch (error) {
      return rejectWithValue({
        conversationId: id,
        error: error?.message ?? 'Unable to reach the assistant. Please try again.',
      });
    }
  }
);

export default dashboardChatSlice.reducer;
