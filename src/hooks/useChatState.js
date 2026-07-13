import { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import * as chatActions from '@/redux/slices/chatSlice';
import { selectFlowExecution } from '@/redux/slices/flowExecutionSlice';

/**
 * Select a single field from the chat slice. Re-renders only when the selected
 * value actually changes, preventing the cascade caused by reading the entire
 * `chatState` object.
 *
 * @param {Function} selector - (chat: object | null) => selected value
 * @param {Function} [equalityFn] - custom equality (defaults to Object.is)
 */
export function useChatStateField(selector, equalityFn = Object.is) {
  return useSelector(
    (state) => selector(state.chat?.chat ?? null),
    equalityFn
  );
}

/**
 * Stable action creators — only depends on `dispatch`, never re-renders.
 */
export function useChatActions() {
  const dispatch = useDispatch();

  return useMemo(() => {
    const slice = chatActions;

    return {
      setActiveAgent: (payload) => dispatch(slice.setActiveAgent(payload)),
      setActiveFlowId: (payload) => dispatch(slice.setActiveFlowId(payload)),
      setChatWebSearchEnabled: (payload) => dispatch(slice.setChatWebSearchEnabled(payload)),
      setSelectedDatabaseIds: (payload) => dispatch(slice.setSelectedDatabaseIds(payload)),
      toggleChatDatabase: (payload) => dispatch(slice.toggleChatDatabase(payload)),
      resetChat: (payload) => dispatch(slice.resetChat(payload)),
      setCurrentQuery: (payload) => dispatch(slice.setCurrentQuery(payload)),
      setUploadingFiles: (payload) => dispatch(slice.setUploadingFiles(payload)),
      clearUploadedFiles: (payload) => dispatch(slice.clearUploadedFiles(payload)),
      removeUploadedFile: (payload) => dispatch(slice.removeUploadedFile(payload)),
      setFileUploadError: (payload) => dispatch(slice.setFileUploadError(payload)),
      setActiveContextSource: (payload) => dispatch(slice.setActiveContextSource(payload)),
      toggleContextFile: (payload) => dispatch(slice.toggleContextFile(payload)),
      removeContextFile: (payload) => dispatch(slice.removeContextFile(payload)),
      clearSelectedContextFiles: (payload) => dispatch(slice.clearSelectedContextFiles(payload)),
      updateFileUploadProgress: (payload) => dispatch(slice.updateFileUploadProgress(payload)),
      setAgentConversationHistory: (payload) =>
        dispatch(slice.setAgentConversationHistory(payload)),
      addErrorMessage: (payload) => dispatch(slice.addErrorMessage(payload)),
      stopMessage: (payload) => dispatch(slice.stopMessage(payload)),
      abortStream: (payload) => dispatch(slice.abortStream(payload)),
      setAgentConversationId: (payload) => dispatch(slice.setAgentConversationId(payload)),
    };
  }, [dispatch]);
}

/**
 * Select the active agent from the top-level `state.chat` (stable when
 * `currentQuery` inside `state.chat.chat` changes).
 */
export function useActiveAgent() {
  return useSelector((state) => state.chat?.activeAgent ?? null);
}

/**
 * Select the selected database IDs from the top-level `state.chat`.
 */
export function useSelectedDatabaseIds() {
  return useSelector((state) => state.chat?.selectedDatabaseIds ?? []);
}

/**
 * Hook that reads the active chat session from the unified chat slice and
 * exposes the corresponding action creators.
 *
 * Flow execution lives in its own `flowExecution` slice; we merge it into the
 * returned `chatState` so existing `chatState.flowExecution` reads keep working.
 *
 * Prefer `useChatStateField` for components that only need a subset of fields —
 * it avoids re-renders when unrelated fields change.
 */
export function useChatState() {
  const baseChat = useSelector((state) => state.chat?.chat ?? null);
  const flowExecution = useSelector(selectFlowExecution);
  const chatState = useMemo(
    () => (baseChat ? { ...baseChat, flowExecution } : baseChat),
    [baseChat, flowExecution]
  );
  const activeAgent = useSelector((state) => state.chat?.activeAgent ?? null);
  const activeFlowId = useSelector((state) => state.chat?.activeFlowId ?? null);
  const webSearchEnabled = useSelector((state) => state.chat?.webSearchEnabled ?? false);
  const selectedDatabaseIds = useSelector((state) => state.chat?.selectedDatabaseIds ?? []);
  const dispatch = useDispatch();

  const actions = useMemo(() => {
    const slice = chatActions;

    return {
      setActiveAgent: (payload) => dispatch(slice.setActiveAgent(payload)),
      setActiveFlowId: (payload) => dispatch(slice.setActiveFlowId(payload)),
      setChatWebSearchEnabled: (payload) => dispatch(slice.setChatWebSearchEnabled(payload)),
      setSelectedDatabaseIds: (payload) => dispatch(slice.setSelectedDatabaseIds(payload)),
      toggleChatDatabase: (payload) => dispatch(slice.toggleChatDatabase(payload)),
      resetChat: (payload) => dispatch(slice.resetChat(payload)),
      setCurrentQuery: (payload) => dispatch(slice.setCurrentQuery(payload)),
      setUploadingFiles: (payload) => dispatch(slice.setUploadingFiles(payload)),
      clearUploadedFiles: (payload) => dispatch(slice.clearUploadedFiles(payload)),
      removeUploadedFile: (payload) => dispatch(slice.removeUploadedFile(payload)),
      setFileUploadError: (payload) => dispatch(slice.setFileUploadError(payload)),
      setActiveContextSource: (payload) => dispatch(slice.setActiveContextSource(payload)),
      toggleContextFile: (payload) => dispatch(slice.toggleContextFile(payload)),
      removeContextFile: (payload) => dispatch(slice.removeContextFile(payload)),
      clearSelectedContextFiles: (payload) => dispatch(slice.clearSelectedContextFiles(payload)),
      updateFileUploadProgress: (payload) => dispatch(slice.updateFileUploadProgress(payload)),
      setAgentConversationHistory: (payload) =>
        dispatch(slice.setAgentConversationHistory(payload)),
      addErrorMessage: (payload) => dispatch(slice.addErrorMessage(payload)),
      stopMessage: (payload) => dispatch(slice.stopMessage(payload)),
      abortStream: (payload) => dispatch(slice.abortStream(payload)),
      setAgentConversationId: (payload) => dispatch(slice.setAgentConversationId(payload)),
    };
  }, [dispatch]);

  return {
    chatState,
    activeAgent,
    activeFlowId,
    webSearchEnabled,
    selectedDatabaseIds,
    actions,
  };
}
