import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useDispatch, useSelector } from 'react-redux';

import { useChatState } from '../useChatState';

vi.mock('react-redux', () => ({
  useDispatch: vi.fn(),
  useSelector: vi.fn(),
}));

vi.mock('@/redux/slices/agentChatSlice', () => ({
  resetChat: vi.fn((payload) => ({ type: 'agent/resetChat', payload })),
  setCurrentQuery: vi.fn((payload) => ({ type: 'agent/setCurrentQuery', payload })),
  setUploadingFiles: vi.fn((payload) => ({ type: 'agent/setUploadingFiles', payload })),
  clearUploadedFiles: vi.fn((payload) => ({ type: 'agent/clearUploadedFiles', payload })),
  removeUploadedFile: vi.fn((payload) => ({ type: 'agent/removeUploadedFile', payload })),
  setFileUploadError: vi.fn((payload) => ({ type: 'agent/setFileUploadError', payload })),
  updateFileUploadProgress: vi.fn((payload) => ({
    type: 'agent/updateFileUploadProgress',
    payload,
  })),
  setAgentConversationHistory: vi.fn((payload) => ({
    type: 'agent/setAgentConversationHistory',
    payload,
  })),
  addErrorMessage: vi.fn((payload) => ({ type: 'agent/addErrorMessage', payload })),
  stopMessage: vi.fn((payload) => ({ type: 'agent/stopMessage', payload })),
  setAgentConversationId: vi.fn((payload) => ({ type: 'agent/setAgentConversationId', payload })),
}));

vi.mock('@/redux/slices/flowChatSlice', () => ({
  resetChat: vi.fn((payload) => ({ type: 'flow/resetChat', payload })),
  setCurrentQuery: vi.fn((payload) => ({ type: 'flow/setCurrentQuery', payload })),
  setUploadingFiles: vi.fn((payload) => ({ type: 'flow/setUploadingFiles', payload })),
  clearUploadedFiles: vi.fn((payload) => ({ type: 'flow/clearUploadedFiles', payload })),
  removeUploadedFile: vi.fn((payload) => ({ type: 'flow/removeUploadedFile', payload })),
  setFileUploadError: vi.fn((payload) => ({ type: 'flow/setFileUploadError', payload })),
  updateFileUploadProgress: vi.fn((payload) => ({
    type: 'flow/updateFileUploadProgress',
    payload,
  })),
  setAgentConversationHistory: vi.fn((payload) => ({
    type: 'flow/setAgentConversationHistory',
    payload,
  })),
  addErrorMessage: vi.fn((payload) => ({ type: 'flow/addErrorMessage', payload })),
  stopMessage: vi.fn((payload) => ({ type: 'flow/stopMessage', payload })),
  setAgentConversationId: vi.fn((payload) => ({ type: 'flow/setAgentConversationId', payload })),
}));

describe('useChatState', () => {
  it('reads regular agent chat state and dispatches agent slice actions', () => {
    const dispatch = vi.fn();
    vi.mocked(useDispatch).mockReturnValue(dispatch);
    vi.mocked(useSelector).mockImplementation((selector) =>
      selector({
        agentChat: { chats: { a1: { messages: ['agent'] } } },
        flowChat: { chats: {} },
      })
    );

    const { result } = renderHook(() => useChatState({ id: 'a1', isFlow: false }));

    expect(result.current.chatState).toEqual({ messages: ['agent'] });
    result.current.actions.resetChat({ id: 'a1' });
    expect(dispatch).toHaveBeenCalledWith({ type: 'agent/resetChat', payload: { id: 'a1' } });
  });

  it('reads flow chat state and dispatches flow slice actions', () => {
    const dispatch = vi.fn();
    vi.mocked(useDispatch).mockReturnValue(dispatch);
    vi.mocked(useSelector).mockImplementation((selector) =>
      selector({
        agentChat: { chats: {} },
        flowChat: { chats: { f1: { messages: ['flow'] } } },
      })
    );

    const { result } = renderHook(() => useChatState({ id: 'f1', isFlow: true }));

    expect(result.current.chatState).toEqual({ messages: ['flow'] });
    result.current.actions.setCurrentQuery({ id: 'f1', query: 'hello' });
    expect(dispatch).toHaveBeenCalledWith({
      type: 'flow/setCurrentQuery',
      payload: { id: 'f1', query: 'hello' },
    });
  });
});
