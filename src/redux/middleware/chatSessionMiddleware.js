import { saveChatSessionToSW, clearChatSessionsFromSW } from '@/lib/chatSessionBridge';
import { DEV_ENV } from '@/constants';

const EXCLUDED_CHAT_ACTION_TYPES = new Set([
  // Switching agents resets state; the restore action that follows will
  // persist the loaded snapshot if one exists.
  'chat/setActiveAgent',
  // Typing updates the editor draft but should not persist until a message is sent.
  'chat/setCurrentQuery',
  // Stream-only transient state should not trigger persistence.
  'chat/setActiveStream',
  'chat/clearActiveStream',
  'chat/setStreamingStatus',
  'chat/setStreamCommand',
  'chat/clearStreamCommand',
]);

function shouldPersistChatState(action) {
  if (typeof action?.type !== 'string') return false;
  // Flow execution lives in its own slice now; persist on its updates too so a
  // reload restores the in-progress execution state alongside the conversation.
  if (!action.type.startsWith('chat/') && !action.type.startsWith('flowExecution/')) return false;
  return !EXCLUDED_CHAT_ACTION_TYPES.has(action.type);
}

function buildChatSnapshot(chatState, flowExecution) {
  if (!chatState) return null;

  return {
    messages: chatState.messages,
    currentQuery: chatState.currentQuery,
    conversationId: chatState.conversationId,
    uploadedFiles: chatState.uploadedFiles,
    voiceSummary: chatState.voiceSummary,
    flowExecution,
    activeContextSourceId: chatState.activeContextSourceId,
    selectedContextFiles: chatState.selectedContextFiles,
  };
}

export const chatSessionMiddleware = (store) => (next) => (action) => {
  const result = next(action);

  if (action?.type === 'auth/logout' || action?.type === 'auth/logoutSession/fulfilled') {
    clearChatSessionsFromSW();
    return result;
  }

  if (!shouldPersistChatState(action)) {
    return result;
  }

  const state = store.getState();
  const activeAgentId = state.chat?.activeAgentId;

  if (!activeAgentId) {
    return result;
  }

  const snapshot = buildChatSnapshot(state.chat?.chat, state.flowExecution);

  if (!snapshot) {
    return result;
  }

  if (DEV_ENV) {
    // eslint-disable-next-line no-console
    console.debug(
      '[chatSessionMiddleware] persist',
      action.type,
      activeAgentId,
      snapshot.messages.length
    );
  }

  // Offload persistence to the Service Worker so the main thread never blocks.
  saveChatSessionToSW(activeAgentId, snapshot).catch((error) => {
    if (DEV_ENV) {
      // eslint-disable-next-line no-console
      console.debug('[chatSessionMiddleware] save failed', error);
    }
  });

  return result;
};
