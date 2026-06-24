import { createAsyncThunk } from '@reduxjs/toolkit';

import { loadChatSessionFromSW } from '@/lib/chatSessionBridge';
import { setActiveAgent, restoreChatSnapshot } from '@/redux/slices/chatSlice';

/**
 * Load the persisted chat session for the given agent/flow from the Service
 * Worker and hydrate the unified chat slice.
 */
export const loadChatSession = createAsyncThunk(
  'chat/loadChatSession',
  async (agent, { dispatch }) => {
    const snapshot = await loadChatSessionFromSW(agent?.id);

    dispatch(setActiveAgent({ agent }));

    if (snapshot) {
      dispatch(restoreChatSnapshot(snapshot));
    }
  }
);
