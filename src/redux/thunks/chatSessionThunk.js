import { createAsyncThunk } from '@reduxjs/toolkit';

import { loadChatSessionFromSW } from '@/lib/chatSessionBridge';

/**
 * Load the persisted chat session for the given agent/flow from the Service
 * Worker and return the snapshot. Snapshot restoration is handled by the
 * `loadChatSession.fulfilled` extraReducer in chatSlice.
 *
 * Note: `setActiveAgent` is NOT dispatched here — it is already called in
 * AgentChatConversation on mount. Dispatching it here caused a redundant
 * state reset on every agent switch.
 */
export const loadChatSession = createAsyncThunk(
  'chat/loadChatSession',
  async (agent) => {
    const snapshot = await loadChatSessionFromSW(agent?.id);

    if (snapshot) {
      return snapshot;
    }
    return null;
  }
);
