import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';

import { useChatState } from '../useChatState';
import chatReducer from '@/redux/slices/chatSlice';

// ---- Helpers ----------------------------------------------------------------

const createInitialChatEntry = () => ({
  messages: [],
  currentQuery: '',
  status: 'idle',
  error: null,
  conversationId: null,
  currentUploadMessageId: null,
  activeStream: null,
  uploadedFiles: [],
  fileUploadError: null,
  lastUploadedFilesSnapshot: [],
  voiceSummary: null,
  flowExecution: {},
  activeContextSourceId: null,
  selectedContextFiles: [],
});

const makeStore = (preloadedState) =>
  configureStore({
    reducer: {
      chat: chatReducer,
      ...(preloadedState?._extraReducers ?? {}),
    },
    preloadedState,
    middleware: (getDefault) => getDefault({ serializableCheck: false }),
  });

const wrapperFor = (store) => {
  return ({ children }) => React.createElement(Provider, { store }, children);
};

const renderChatState = (preloadedState) => {
  const store = makeStore(preloadedState);
  const utils = renderHook(() => useChatState(), { wrapper: wrapperFor(store) });
  return { store, ...utils };
};

afterEach(() => {
  vi.restoreAllMocks();
});

// ---- Tests ------------------------------------------------------------------

describe('useChatState', () => {
  describe('chat state selection', () => {
    it('selects the unified chat slice', () => {
      const chatEntry = {
        ...createInitialChatEntry(),
        messages: [{ id: 'm1' }],
        currentQuery: 'hello',
      };
      const { result } = renderChatState({
        chat: {
          activeAgent: { id: 'agent-1' },
          activeAgentId: 'agent-1',
          chat: chatEntry,
        },
      });

      expect(result.current.chatState).toEqual(chatEntry);
      expect(result.current.activeAgent).toEqual({ id: 'agent-1' });
    });

    it('returns null chatState when the slice is absent', () => {
      const store = configureStore({
        reducer: { dummy: () => 'x' },
      });
      const { result } = renderHook(() => useChatState(), { wrapper: wrapperFor(store) });
      expect(result.current.chatState).toBeNull();
    });
  });

  describe('actions dispatch to the unified chat slice', () => {
    it('resetChat / setCurrentQuery mutate the chat slice', () => {
      const { result, store } = renderChatState({
        chat: {
          activeAgent: { id: 'agent-2' },
          activeAgentId: 'agent-2',
          chat: createInitialChatEntry(),
        },
      });

      act(() => {
        result.current.actions.setCurrentQuery('typed text');
      });

      expect(store.getState().chat.chat.currentQuery).toBe('typed text');

      act(() => {
        result.current.actions.resetChat();
      });

      expect(store.getState().chat.chat.currentQuery).toBe('');
    });

    it('context-file actions mutate the chat slice', () => {
      const { result, store } = renderChatState({
        chat: {
          activeAgent: { id: 'agent-3' },
          activeAgentId: 'agent-3',
          chat: createInitialChatEntry(),
        },
      });

      act(() => {
        result.current.actions.setActiveContextSource('src-99');
      });

      expect(store.getState().chat.chat.activeContextSourceId).toBe('src-99');
    });

    it('toggleContextFile, removeContextFile, clearSelectedContextFiles run on the chat slice', () => {
      const { result, store } = renderChatState({
        chat: {
          activeAgent: { id: 'agent-4' },
          activeAgentId: 'agent-4',
          chat: createInitialChatEntry(),
        },
      });

      act(() => {
        result.current.actions.toggleContextFile({ id: 'cf1', name: 'a.pdf' });
      });
      let state = store.getState().chat.chat;
      expect(state.selectedContextFiles.some((f) => f.id === 'cf1')).toBe(true);

      act(() => {
        result.current.actions.removeContextFile({ fileId: 'cf1' });
      });
      state = store.getState().chat.chat;
      expect(state.selectedContextFiles.some((f) => f.id === 'cf1')).toBe(false);

      act(() => {
        result.current.actions.toggleContextFile({ id: 'cf2', name: 'b.pdf' });
        result.current.actions.clearSelectedContextFiles();
      });
      state = store.getState().chat.chat;
      expect(state.selectedContextFiles).toEqual([]);
    });

    it('covers the remaining sync action creators without throwing', () => {
      const { result, store } = renderChatState({
        chat: {
          activeAgent: { id: 'agent-5' },
          activeAgentId: 'agent-5',
          chat: createInitialChatEntry(),
        },
      });

      act(() => {
        result.current.actions.setUploadingFiles({ files: [] });
        result.current.actions.setFileUploadError('too big');
        result.current.actions.removeUploadedFile({ fileId: 'nope' });
        result.current.actions.clearUploadedFiles();
        result.current.actions.updateFileUploadProgress({ fileAttachments: [] });
        result.current.actions.setAgentConversationHistory({
          agentId: 'agent-5',
          messages: [],
        });
        result.current.actions.addErrorMessage({ error: 'boom' });
        result.current.actions.stopMessage();
        result.current.actions.setAgentConversationId('conv-1');
      });

      const state = store.getState().chat.chat;
      expect(state.fileUploadError).toBeNull();
      expect(state.error).toBe('boom');
      expect(state.status).toBe('idle');
      expect(state.conversationId).toBe('conv-1');
    });
  });

  describe('actions memoization', () => {
    it('returns a stable actions object across re-renders', () => {
      const store = makeStore({
        chat: { activeAgent: null, activeAgentId: null, chat: createInitialChatEntry() },
      });
      const { result, rerender } = renderHook(() => useChatState(), {
        wrapper: wrapperFor(store),
      });

      const first = result.current.actions;
      rerender();
      expect(result.current.actions).toBe(first);
    });
  });
});
