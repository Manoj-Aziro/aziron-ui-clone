import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

const generateId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;

const initialState = {
  agentChats: {}, // { [agentId]: { messages: [], currentQuery: '', status: 'idle', error: null } }
};

const ensureAgentState = (state, agentId) => {
  if (!state.agentChats[agentId]) {
    state.agentChats[agentId] = { messages: [], currentQuery: '', status: 'idle', error: null };
  }
  return state.agentChats[agentId];
};

let chatServiceCache;

const getChatService = async () => {
  if (chatServiceCache) {
    return chatServiceCache;
  }

  const module = await import('@/services/chatService');
  chatServiceCache = module.default ?? module;
  return chatServiceCache;
};

export const sendAgentMessage = createAsyncThunk(
  'chat/sendAgentMessage',
  async ({ agentId, message, orchestration_mode = 'buffer' }, { rejectWithValue }) => {
    try {
      const chatService = await getChatService();
      const response = await chatService.sendMessage({ agentId, message, orchestration_mode });
      return { agentId, response };
    } catch (error) {
      const messageText =
        error?.response?.data?.message ??
        error?.message ??
        'Unable to send message. Please try again.';
      return rejectWithValue({ agentId, error: messageText });
    }
  }
);

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    addUserMessage(state, action) {
      const { agentId, message } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: generateId(),
        sender: 'user',
        data: message,
        model: null,
        error: false,
      });
    },
    addAgentMessage(state, action) {
      const { agentId, response } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: response?.id ?? generateId(),
        sender: 'agent',
        data: response?.content ?? '',
        model: response?.model ?? undefined,
        error: false,
      });
      agentState.currentQuery = '';
      agentState.status = 'succeeded';
      agentState.error = null;
    },
    addErrorMessage(state, action) {
      const { agentId, error } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.messages.push({
        id: generateId(),
        sender: 'agent',
        data: error ?? 'Something went wrong. Please try again.',
        model: undefined,
        error: true,
      });
      agentState.status = 'failed';
      agentState.error = error ?? 'Something went wrong. Please try again.';
    },
    setCurrentQuery(state, action) {
      const { agentId, query } = action.payload;
      const agentState = ensureAgentState(state, agentId);
      agentState.currentQuery = query;
    },
    resetChat(state, action) {
      const { agentId } = action.payload;
      state.agentChats[agentId] = { messages: [], currentQuery: '', status: 'idle', error: null };
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(sendAgentMessage.pending, (state, action) => {
        const { agentId, message } = action.meta.arg;
        const agentState = ensureAgentState(state, agentId);

        if (message?.trim()) {
          agentState.messages.push({
            id: generateId(),
            sender: 'user',
            data: message,
            model: null,
            error: false,
          });
        }

        agentState.status = 'loading';
        agentState.error = null;
      })
      .addCase(sendAgentMessage.fulfilled, (state, action) => {
        const { agentId, response } = action.payload;
        const agentState = ensureAgentState(state, agentId);

        agentState.messages.push({
          id: response?.id ?? generateId(),
          sender: 'agent',
          data: response?.content ?? '',
          model: response?.model ?? undefined,
          error: false,
        });
        agentState.currentQuery = '';
        agentState.status = 'succeeded';
        agentState.error = null;
      })
      .addCase(sendAgentMessage.rejected, (state, action) => {
        const {
          payload,
          meta: {
            arg: { agentId },
          },
          error,
        } = action;
        const agentState = ensureAgentState(state, agentId);
        const errorMessage =
          payload?.error ?? error?.message ?? 'Something went wrong. Please try again.';

        agentState.messages.push({
          id: generateId(),
          sender: 'agent',
          data: errorMessage,
          model: undefined,
          error: true,
        });
        agentState.status = 'failed';
        agentState.error = errorMessage;
      });
  },
});

export const { addUserMessage, addAgentMessage, addErrorMessage, setCurrentQuery, resetChat } =
  chatSlice.actions;

export default chatSlice.reducer;
