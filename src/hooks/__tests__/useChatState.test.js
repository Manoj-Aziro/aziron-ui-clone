import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';

import { useChatState } from '../useChatState';
import agentChatReducer from '@/redux/slices/agentChatSlice';
import flowChatReducer from '@/redux/slices/flowChatSlice';

// ---- Helpers ----------------------------------------------------------------

/**
 * Build a real redux store with the two chat reducers plus an optional
 * preloaded state so we can assert derived chatState selection.
 */
const makeStore = (preloadedState) =>
  configureStore({
    reducer: {
      agentChat: agentChatReducer,
      flowChat: flowChatReducer,
    },
    preloadedState,
    middleware: (getDefault) => getDefault({ serializableCheck: false }),
  });

const wrapperFor = (store) => {
  // JSX is disabled for .js files in this repo's transform, so build the
  // Provider element with React.createElement.
  // eslint-disable-next-line react/display-name, react/prop-types
  return ({ children }) => React.createElement(Provider, { store }, children);
};

const renderChatState = (agent, preloadedState) => {
  const store = makeStore(preloadedState);
  const utils = renderHook(() => useChatState(agent), { wrapper: wrapperFor(store) });
  return { store, ...utils };
};

afterEach(() => {
  vi.restoreAllMocks();
});

// ---- Tests ------------------------------------------------------------------

describe('useChatState', () => {
  describe('derived chatState selection', () => {
    it('selects the agent chat slice entry for a non-flow agent', () => {
      const chatEntry = { messages: [{ id: 'm1' }], currentQuery: 'hello' };
      const { result } = renderChatState(
        { id: 'agent-1', isFlow: false },
        { agentChat: { chats: { 'agent-1': chatEntry } }, flowChat: { chats: {} } }
      );

      expect(result.current.chatState).toEqual(chatEntry);
    });

    it('selects the flow chat slice entry when agent.isFlow === true', () => {
      const flowEntry = { messages: [{ id: 'f1' }], currentQuery: 'flow query' };
      const { result } = renderChatState(
        { id: 'flow-1', isFlow: true },
        { agentChat: { chats: {} }, flowChat: { chats: { 'flow-1': flowEntry } } }
      );

      expect(result.current.chatState).toEqual(flowEntry);
    });

    it('returns undefined chatState when there is no entry for the agent id', () => {
      const { result } = renderChatState(
        { id: 'missing', isFlow: false },
        { agentChat: { chats: {} }, flowChat: { chats: {} } }
      );

      expect(result.current.chatState).toBeUndefined();
    });

    it('handles a null/undefined agent (no id, treated as non-flow)', () => {
      const { result } = renderChatState(
        undefined,
        { agentChat: { chats: {} }, flowChat: { chats: {} } }
      );

      // isFlow defaults to false, agentId undefined => undefined entry
      expect(result.current.chatState).toBeUndefined();
      expect(typeof result.current.actions.resetChat).toBe('function');
    });

    it('does not treat a truthy-but-non-strict isFlow value as flow', () => {
      // isFlow !== true (string 'true') must read from agentChat, not flowChat
      const agentEntry = { messages: [{ id: 'a' }] };
      const { result } = renderChatState(
        { id: 'x', isFlow: 'true' },
        { agentChat: { chats: { x: agentEntry } }, flowChat: { chats: { x: { messages: [] } } } }
      );

      expect(result.current.chatState).toEqual(agentEntry);
    });
  });

  describe('agent (non-flow) actions dispatch to the agent slice', () => {
    it('resetChat / setCurrentQuery mutate the agent slice', () => {
      const { result, store } = renderChatState(
        { id: 'agent-2', isFlow: false },
        { agentChat: { chats: {} }, flowChat: { chats: {} } }
      );

      act(() => {
        result.current.actions.setCurrentQuery({ agentId: 'agent-2', query: 'typed text' });
      });

      expect(store.getState().agentChat.chats['agent-2'].currentQuery).toBe('typed text');

      act(() => {
        result.current.actions.resetChat({ agentId: 'agent-2' });
      });

      expect(store.getState().agentChat.chats['agent-2'].currentQuery).toBe('');
    });

    it('context-file actions ARE dispatched for agent slice (action defined branch)', () => {
      const { result, store } = renderChatState(
        { id: 'agent-3', isFlow: false },
        { agentChat: { chats: {} }, flowChat: { chats: {} } }
      );

      act(() => {
        result.current.actions.setActiveContextSource({
          agentId: 'agent-3',
          sourceId: 'src-99',
        });
      });

      expect(store.getState().agentChat.chats['agent-3'].activeContextSourceId).toBe('src-99');
    });

    it('toggleContextFile, removeContextFile, clearSelectedContextFiles run on agent slice', () => {
      const { result, store } = renderChatState(
        { id: 'agent-4', isFlow: false },
        { agentChat: { chats: {} }, flowChat: { chats: {} } }
      );

      act(() => {
        result.current.actions.toggleContextFile({
          agentId: 'agent-4',
          file: { id: 'cf1', name: 'a.pdf' },
        });
      });
      let state = store.getState().agentChat.chats['agent-4'];
      expect(state.selectedContextFiles.some((f) => f.id === 'cf1')).toBe(true);

      act(() => {
        result.current.actions.removeContextFile({ agentId: 'agent-4', fileId: 'cf1' });
      });
      state = store.getState().agentChat.chats['agent-4'];
      expect(state.selectedContextFiles.some((f) => f.id === 'cf1')).toBe(false);

      act(() => {
        result.current.actions.toggleContextFile({
          agentId: 'agent-4',
          file: { id: 'cf2', name: 'b.pdf' },
        });
        result.current.actions.clearSelectedContextFiles({ agentId: 'agent-4' });
      });
      state = store.getState().agentChat.chats['agent-4'];
      expect(state.selectedContextFiles).toEqual([]);
    });

    it('covers the remaining sync action creators without throwing', () => {
      const { result, store } = renderChatState(
        { id: 'agent-5', isFlow: false },
        { agentChat: { chats: {} }, flowChat: { chats: {} } }
      );

      act(() => {
        result.current.actions.setUploadingFiles({ agentId: 'agent-5', files: [] });
        result.current.actions.setFileUploadError({ agentId: 'agent-5', error: 'too big' });
        result.current.actions.removeUploadedFile({ agentId: 'agent-5', fileId: 'nope' });
        result.current.actions.clearUploadedFiles({ agentId: 'agent-5' });
        result.current.actions.updateFileUploadProgress({
          agentId: 'agent-5',
          fileAttachments: [],
        });
        result.current.actions.setAgentConversationHistory({
          agentId: 'agent-5',
          messages: [],
        });
        result.current.actions.addErrorMessage({ agentId: 'agent-5', error: 'boom' });
        result.current.actions.stopMessage({ agentId: 'agent-5' });
        result.current.actions.setAgentConversationId({
          agentId: 'agent-5',
          conversationId: 'conv-1',
        });
      });

      const state = store.getState().agentChat.chats['agent-5'];
      // clearUploadedFiles resets fileUploadError to null after setFileUploadError ran.
      expect(state.fileUploadError).toBeNull();
      // addErrorMessage records the error; stopMessage later resets status to 'idle'.
      expect(state.error).toBe('boom');
      expect(state.status).toBe('idle');
      expect(state.conversationId).toBe('conv-1');
    });
  });

  describe('flow actions dispatch to the flow slice', () => {
    it('flow sync actions mutate the flow slice', () => {
      const { result, store } = renderChatState(
        { id: 'flow-2', isFlow: true },
        { agentChat: { chats: {} }, flowChat: { chats: {} } }
      );

      act(() => {
        result.current.actions.setCurrentQuery({ agentId: 'flow-2', query: 'flow text' });
        result.current.actions.setAgentConversationId({
          agentId: 'flow-2',
          conversationId: 'flow-conv',
        });
      });

      const state = store.getState().flowChat.chats['flow-2'];
      expect(state.currentQuery).toBe('flow text');
      expect(state.conversationId).toBe('flow-conv');
    });

    it('context-file actions are NO-OPS for flow agents (guard false branch)', () => {
      const { result, store } = renderChatState(
        { id: 'flow-3', isFlow: true },
        { agentChat: { chats: {} }, flowChat: { chats: {} } }
      );

      const before = JSON.stringify(store.getState().flowChat.chats);

      // These action creators don't exist on the flow slice; the hook's
      // optional-chaining guards must prevent any dispatch/throw.
      expect(() => {
        act(() => {
          result.current.actions.setActiveContextSource({ agentId: 'flow-3', sourceId: 's' });
          result.current.actions.toggleContextFile({
            agentId: 'flow-3',
            file: { id: 'cf' },
          });
          result.current.actions.removeContextFile({ agentId: 'flow-3', fileId: 'cf' });
          result.current.actions.clearSelectedContextFiles({ agentId: 'flow-3' });
        });
      }).not.toThrow();

      // No flow-chat state was created/changed by those guarded no-ops.
      expect(JSON.stringify(store.getState().flowChat.chats)).toBe(before);
    });
  });

  describe('actions memoization', () => {
    it('returns a stable actions object across re-renders with the same agent', () => {
      const store = makeStore({ agentChat: { chats: {} }, flowChat: { chats: {} } });
      const agent = { id: 'agent-stable', isFlow: false };
      const { result, rerender } = renderHook((a) => useChatState(a), {
        wrapper: wrapperFor(store),
        initialProps: agent,
      });

      const first = result.current.actions;
      rerender(agent);
      expect(result.current.actions).toBe(first);
    });

    it('recomputes actions when isFlow changes', () => {
      const store = makeStore({ agentChat: { chats: {} }, flowChat: { chats: {} } });
      const { result, rerender } = renderHook((a) => useChatState(a), {
        wrapper: wrapperFor(store),
        initialProps: { id: 'switch', isFlow: false },
      });

      const agentActions = result.current.actions;
      rerender({ id: 'switch', isFlow: true });
      expect(result.current.actions).not.toBe(agentActions);
    });
  });
});
