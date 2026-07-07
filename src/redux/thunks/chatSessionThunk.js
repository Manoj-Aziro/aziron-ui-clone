import { createAsyncThunk } from '@reduxjs/toolkit';

import { loadChatSessionFromSW } from '@/lib/chatSessionBridge';

/**
 * Load the persisted chat session for the given agent/flow from the Service
 * Worker and return the snapshot. Snapshot restoration is handled by the
 * `loadChatSession.fulfilled` extraReducer in chatSlice.
 *
 * The agent id is attached to the thunk metadata so the fulfilled handler can
 * verify the active agent has not changed while the SW read was in flight.
 */
export const loadChatSession = createAsyncThunk('chat/loadChatSession', async (agent) => {
  const snapshot = await loadChatSessionFromSW(agent?.id);

  return snapshot ?? null;
});
