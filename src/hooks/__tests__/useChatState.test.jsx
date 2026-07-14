import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

const { useDispatchMock, useSelectorMock, chatActions } = vi.hoisted(() => {
  const makeAction = (name) => vi.fn((payload) => ({ type: name, payload }));
  return {
    useDispatchMock: vi.fn(),
    useSelectorMock: vi.fn(),
    chatActions: {
      setActiveAgent: makeAction('chat/setActiveAgent'),
      setActiveFlowId: makeAction('chat/setActiveFlowId'),
      setChatWebSearchEnabled: makeAction('chat/setChatWebSearchEnabled'),
      setSelectedDatabaseIds: makeAction('chat/setSelectedDatabaseIds'),
      toggleChatDatabase: makeAction('chat/toggleChatDatabase'),
      resetChat: makeAction('chat/resetChat'),
      setCurrentQuery: makeAction('chat/setCurrentQuery'),
      setUploadingFiles: makeAction('chat/setUploadingFiles'),
      clearUploadedFiles: makeAction('chat/clearUploadedFiles'),
      removeUploadedFile: makeAction('chat/removeUploadedFile'),
      setFileUploadError: makeAction('chat/setFileUploadError'),
      setActiveContextSource: makeAction('chat/setActiveContextSource'),
      toggleContextFile: makeAction('chat/toggleContextFile'),
      removeContextFile: makeAction('chat/removeContextFile'),
      clearSelectedContextFiles: makeAction('chat/clearSelectedContextFiles'),
      updateFileUploadProgress: makeAction('chat/updateFileUploadProgress'),
      setAgentConversationHistory: makeAction('chat/setAgentConversationHistory'),
      addErrorMessage: makeAction('chat/addErrorMessage'),
      stopMessage: makeAction('chat/stopMessage'),
      abortStream: makeAction('chat/abortStream'),
      setAgentConversationId: makeAction('chat/setAgentConversationId'),
    },
  };
});

vi.mock('react-redux', () => ({
  useDispatch: useDispatchMock,
  useSelector: useSelectorMock,
}));

vi.mock('@/redux/slices/chatSlice', () => chatActions);

import { useChatState } from '../useChatState';

describe('useChatState', () => {
  let dispatch;

  beforeEach(() => {
    vi.clearAllMocks();
    dispatch = vi.fn();
    useDispatchMock.mockReturnValue(dispatch);
  });

  it('selects the unified chat state', () => {
    const state = {
      chat: { activeAgent: { id: 'a1' }, activeAgentId: 'a1', chat: { messages: [] } },
    };
    useSelectorMock.mockImplementation((sel) => sel(state));

    const { result } = renderHook(() => useChatState());
    expect(result.current.chatState).toEqual({ messages: [] });
    expect(result.current.activeAgent).toEqual({ id: 'a1' });
    expect(typeof result.current.actions.resetChat).toBe('function');
  });

  it('handles a missing chat slice gracefully', () => {
    useSelectorMock.mockImplementation((sel) => sel({}));
    const { result } = renderHook(() => useChatState());
    expect(result.current.chatState).toBeNull();
  });

  it('routes sync actions to the unified chat slice', () => {
    useSelectorMock.mockReturnValue(null);
    const { result } = renderHook(() => useChatState());

    result.current.actions.setCurrentQuery('q');
    expect(chatActions.setCurrentQuery).toHaveBeenCalledWith('q');
    expect(dispatch).toHaveBeenCalledWith({ type: 'chat/setCurrentQuery', payload: 'q' });

    result.current.actions.setActiveContextSource('s');
    expect(chatActions.setActiveContextSource).toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'chat/setActiveContextSource' })
    );

    result.current.actions.resetChat();
    result.current.actions.stopMessage();
    result.current.actions.setAgentConversationId({ conversationId: 'c' });
    expect(chatActions.resetChat).toHaveBeenCalled();
    expect(chatActions.stopMessage).toHaveBeenCalled();
    expect(chatActions.setAgentConversationId).toHaveBeenCalled();
  });

  it('routes every sync action through dispatch', () => {
    useSelectorMock.mockReturnValue(null);
    const { result } = renderHook(() => useChatState());
    const { actions } = result.current;

    actions.setUploadingFiles({ files: [] });
    actions.clearUploadedFiles();
    actions.removeUploadedFile({ fileId: 'f' });
    actions.setFileUploadError('e');
    actions.toggleContextFile({ id: 'x' });
    actions.removeContextFile({ fileId: 'x' });
    actions.clearSelectedContextFiles();
    actions.updateFileUploadProgress({ fileAttachments: [] });
    actions.setAgentConversationHistory({ messages: [] });
    actions.addErrorMessage({ error: 'boom' });
    actions.setChatWebSearchEnabled(true);
    actions.toggleChatDatabase('db-1');

    expect(chatActions.setUploadingFiles).toHaveBeenCalled();
    expect(chatActions.clearUploadedFiles).toHaveBeenCalled();
    expect(chatActions.removeUploadedFile).toHaveBeenCalled();
    expect(chatActions.setFileUploadError).toHaveBeenCalled();
    expect(chatActions.toggleContextFile).toHaveBeenCalled();
    expect(chatActions.removeContextFile).toHaveBeenCalled();
    expect(chatActions.clearSelectedContextFiles).toHaveBeenCalled();
    expect(chatActions.updateFileUploadProgress).toHaveBeenCalled();
    expect(chatActions.setAgentConversationHistory).toHaveBeenCalled();
    expect(chatActions.addErrorMessage).toHaveBeenCalled();
    expect(chatActions.setChatWebSearchEnabled).toHaveBeenCalledWith(true);
    expect(chatActions.toggleChatDatabase).toHaveBeenCalledWith('db-1');
  });
});
