import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

const { useDispatchMock, useSelectorMock, agentActions, flowActions } = vi.hoisted(() => {
  const makeAction = (name) => vi.fn((payload) => ({ type: name, payload }));
  return {
    useDispatchMock: vi.fn(),
    useSelectorMock: vi.fn(),
    agentActions: {
      resetChat: makeAction('agent/resetChat'),
      setCurrentQuery: makeAction('agent/setCurrentQuery'),
      setUploadingFiles: makeAction('agent/setUploadingFiles'),
      clearUploadedFiles: makeAction('agent/clearUploadedFiles'),
      removeUploadedFile: makeAction('agent/removeUploadedFile'),
      setFileUploadError: makeAction('agent/setFileUploadError'),
      setActiveContextSource: makeAction('agent/setActiveContextSource'),
      toggleContextFile: makeAction('agent/toggleContextFile'),
      removeContextFile: makeAction('agent/removeContextFile'),
      clearSelectedContextFiles: makeAction('agent/clearSelectedContextFiles'),
      updateFileUploadProgress: makeAction('agent/updateFileUploadProgress'),
      setAgentConversationHistory: makeAction('agent/setAgentConversationHistory'),
      addErrorMessage: makeAction('agent/addErrorMessage'),
      stopMessage: makeAction('agent/stopMessage'),
      setAgentConversationId: makeAction('agent/setAgentConversationId'),
    },
    flowActions: {
      resetChat: makeAction('flow/resetChat'),
      setCurrentQuery: makeAction('flow/setCurrentQuery'),
      setUploadingFiles: makeAction('flow/setUploadingFiles'),
      clearUploadedFiles: makeAction('flow/clearUploadedFiles'),
      removeUploadedFile: makeAction('flow/removeUploadedFile'),
      setFileUploadError: makeAction('flow/setFileUploadError'),
      // Context-file actions intentionally absent on the flow slice (mirror the
      // real module which does not export them) — declared as undefined so the
      // hook's optional-chaining guard short-circuits.
      setActiveContextSource: undefined,
      toggleContextFile: undefined,
      removeContextFile: undefined,
      clearSelectedContextFiles: undefined,
      updateFileUploadProgress: makeAction('flow/updateFileUploadProgress'),
      setAgentConversationHistory: makeAction('flow/setAgentConversationHistory'),
      addErrorMessage: makeAction('flow/addErrorMessage'),
      stopMessage: makeAction('flow/stopMessage'),
      setAgentConversationId: makeAction('flow/setAgentConversationId'),
    },
  };
});

vi.mock('react-redux', () => ({
  useDispatch: useDispatchMock,
  useSelector: useSelectorMock,
}));

vi.mock('@/redux/slices/agentChatSlice', () => agentActions);
vi.mock('@/redux/slices/flowChatSlice', () => flowActions);

import { useChatState } from '../useChatState';

describe('useChatState', () => {
  let dispatch;

  beforeEach(() => {
    vi.clearAllMocks();
    dispatch = vi.fn();
    useDispatchMock.mockReturnValue(dispatch);
  });

  it('selects agent chat state for a non-flow agent', () => {
    const state = { agentChat: { chats: { a1: { messages: [] } } }, flowChat: { chats: {} } };
    useSelectorMock.mockImplementation((sel) => sel(state));

    const { result } = renderHook(() => useChatState({ id: 'a1', isFlow: false }));
    expect(result.current.chatState).toEqual({ messages: [] });
    expect(typeof result.current.actions.resetChat).toBe('function');
  });

  it('selects flow chat state for a flow agent', () => {
    const state = { agentChat: { chats: {} }, flowChat: { chats: { f1: { messages: ['hi'] } } } };
    useSelectorMock.mockImplementation((sel) => sel(state));

    const { result } = renderHook(() => useChatState({ id: 'f1', isFlow: true }));
    expect(result.current.chatState).toEqual({ messages: ['hi'] });
  });

  it('handles a missing/undefined agent gracefully', () => {
    useSelectorMock.mockImplementation((sel) => sel({ agentChat: { chats: {} } }));
    const { result } = renderHook(() => useChatState(undefined));
    expect(result.current.chatState).toBeUndefined();
  });

  it('routes sync actions to the agent slice for a non-flow agent', () => {
    useSelectorMock.mockReturnValue(undefined);
    const { result } = renderHook(() => useChatState({ id: 'a1', isFlow: false }));

    result.current.actions.setCurrentQuery({ agentId: 'a1', query: 'q' });
    expect(agentActions.setCurrentQuery).toHaveBeenCalledWith({ agentId: 'a1', query: 'q' });
    expect(dispatch).toHaveBeenCalledWith({ type: 'agent/setCurrentQuery', payload: { agentId: 'a1', query: 'q' } });

    result.current.actions.setActiveContextSource({ agentId: 'a1', sourceId: 's' });
    expect(agentActions.setActiveContextSource).toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'agent/setActiveContextSource' })
    );

    result.current.actions.resetChat({ agentId: 'a1' });
    result.current.actions.stopMessage({ agentId: 'a1' });
    result.current.actions.setAgentConversationId({ agentId: 'a1', conversationId: 'c' });
    expect(agentActions.resetChat).toHaveBeenCalled();
    expect(agentActions.stopMessage).toHaveBeenCalled();
    expect(agentActions.setAgentConversationId).toHaveBeenCalled();
  });

  it('routes every non-context sync action through dispatch', () => {
    useSelectorMock.mockReturnValue(undefined);
    const { result } = renderHook(() => useChatState({ id: 'a1', isFlow: false }));
    const { actions } = result.current;

    actions.setUploadingFiles({ agentId: 'a1', files: [] });
    actions.clearUploadedFiles({ agentId: 'a1' });
    actions.removeUploadedFile({ agentId: 'a1', fileId: 'f' });
    actions.setFileUploadError({ agentId: 'a1', error: 'e' });
    actions.toggleContextFile({ agentId: 'a1', file: { id: 'x' } });
    actions.removeContextFile({ agentId: 'a1', fileId: 'x' });
    actions.clearSelectedContextFiles({ agentId: 'a1' });
    actions.updateFileUploadProgress({ agentId: 'a1', fileAttachments: [] });
    actions.setAgentConversationHistory({ agentId: 'a1', messages: [] });
    actions.addErrorMessage({ agentId: 'a1', error: 'boom' });

    expect(agentActions.setUploadingFiles).toHaveBeenCalled();
    expect(agentActions.clearUploadedFiles).toHaveBeenCalled();
    expect(agentActions.removeUploadedFile).toHaveBeenCalled();
    expect(agentActions.setFileUploadError).toHaveBeenCalled();
    expect(agentActions.toggleContextFile).toHaveBeenCalled();
    expect(agentActions.removeContextFile).toHaveBeenCalled();
    expect(agentActions.clearSelectedContextFiles).toHaveBeenCalled();
    expect(agentActions.updateFileUploadProgress).toHaveBeenCalled();
    expect(agentActions.setAgentConversationHistory).toHaveBeenCalled();
    expect(agentActions.addErrorMessage).toHaveBeenCalled();
  });

  it('guards context-file actions when the flow slice lacks them', () => {
    useSelectorMock.mockReturnValue(undefined);
    const { result } = renderHook(() => useChatState({ id: 'f1', isFlow: true }));

    const before = dispatch.mock.calls.length;
    // Flow slice has no setActiveContextSource -> guard short-circuits, no dispatch.
    result.current.actions.setActiveContextSource({ agentId: 'f1', sourceId: 's' });
    result.current.actions.toggleContextFile({ agentId: 'f1', file: {} });
    result.current.actions.removeContextFile({ agentId: 'f1', fileId: 'x' });
    result.current.actions.clearSelectedContextFiles({ agentId: 'f1' });
    expect(dispatch.mock.calls.length).toBe(before);

    // Non-context actions still route to the flow slice.
    result.current.actions.setCurrentQuery({ agentId: 'f1', query: 'q' });
    expect(flowActions.setCurrentQuery).toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'flow/setCurrentQuery' })
    );
  });
});
