import { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import * as chatActions from '@/redux/slices/chatSlice';

/**
 * Hook that reads the active chat session from the unified chat slice and
 * exposes the corresponding action creators.
 */
export function useChatState() {
  const chatState = useSelector((state) => state.chat?.chat ?? null);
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
      setChatWebSearchEnabled: (payload) =>
        dispatch(slice.setChatWebSearchEnabled(payload)),
      setSelectedDatabaseIds: (payload) =>
        dispatch(slice.setSelectedDatabaseIds(payload)),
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
      clearSelectedContextFiles: (payload) =>
        dispatch(slice.clearSelectedContextFiles(payload)),
      updateFileUploadProgress: (payload) =>
        dispatch(slice.updateFileUploadProgress(payload)),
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
