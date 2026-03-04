export const PREVIEW_VIEW_TYPE = 'preview';
export const DEFAULT_DOCUMENT_TYPE = 'application/pdf';
export const DEFAULT_DOCUMENT_NAME = 'document.pdf';
export const EMPTY_RESPONSE_FALLBACK =
  '⚠️ The agent did not return any content. Please try again or adjust your request.';

export const createMessageId = () => {
  const cryptoInstance = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  return cryptoInstance?.randomUUID
    ? cryptoInstance.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2)}`;
};

export const createInitialAgentChatState = () => ({
  messages: [],
  currentQuery: '',
  status: 'idle',
  error: null,
  conversationId: null,
  currentUploadMessageId: null,
  activeRequestId: null, // Track active request to prevent stale responses
});

export const initialState = {
  agentChats: {}, // { [agentId]: { messages: [], currentQuery: '', status: 'idle', error: null, conversationId: null } }
};

export const ensureAgentState = (state, agentId) => {
  if (!state.agentChats[agentId]) {
    state.agentChats[agentId] = createInitialAgentChatState();
  }
  return state.agentChats[agentId];
};
