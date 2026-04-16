import { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import * as agentChatActions from '@/redux/slices/agentChatSlice';
import * as flowChatActions from '@/redux/slices/flowChatSlice';

/**
 * Routing hook that transparently reads from and dispatches to the correct
 * chat slice (agentChatSlice or flowChatSlice) based on whether the agent is
 * a flow agent.
 *
 * Usage in components:
 *   const { chatState, actions } = useChatState(agent);
 *
 * NOTE: Thunks (sendAgentMessage for regular agents, sendFlowMessage for flow agents,
 * uploadAgentFiles, resumeFlowExecution, etc.) are dispatched directly — callers
 * choose the right thunk based on agent.isFlow. Only sync action creators go through this hook.
 */
export function useChatState(agent) {
  const isFlow = agent?.isFlow === true;
  const agentId = agent?.id;

  const chatState = useSelector((state) =>
    isFlow
      ? state.flowChat?.chats?.[agentId]
      : state.agentChat?.chats?.[agentId]
  );

  const dispatch = useDispatch();

  const actions = useMemo(() => {
    const slice = isFlow ? flowChatActions : agentChatActions;

    return {
      resetChat: (payload) => dispatch(slice.resetChat(payload)),
      setCurrentQuery: (payload) => dispatch(slice.setCurrentQuery(payload)),
      setUploadingFiles: (payload) => dispatch(slice.setUploadingFiles(payload)),
      clearUploadedFiles: (payload) => dispatch(slice.clearUploadedFiles(payload)),
      removeUploadedFile: (payload) => dispatch(slice.removeUploadedFile(payload)),
      setFileUploadError: (payload) => dispatch(slice.setFileUploadError(payload)),
      updateFileUploadProgress: (payload) => dispatch(slice.updateFileUploadProgress(payload)),
      setAgentConversationHistory: (payload) =>
        dispatch(slice.setAgentConversationHistory(payload)),
      addErrorMessage: (payload) => dispatch(slice.addErrorMessage(payload)),
      stopMessage: (payload) => dispatch(slice.stopMessage(payload)),
      setAgentConversationId: (payload) => dispatch(slice.setAgentConversationId(payload)),
    };
  }, [isFlow, dispatch]);

  return { chatState, actions };
}
