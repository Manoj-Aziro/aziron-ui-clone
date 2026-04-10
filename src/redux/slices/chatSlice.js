import { createSlice } from '@reduxjs/toolkit';

import { joinBackendUrl } from '@/lib/backendUrl';

// ── URL builders used by agentMessageThunk ───────────────────────────────────

// ── Flow approval state builder used by agentMessageThunk ───────────────────

// ── Flow generation error details used by agentMessageThunk ─────────────────

// ── Minimal slice — only kept for the updateFilesUploadProgress action type ──
// fileThunk dispatches 'chat/updateFilesUploadProgress'; agentChatSlice and
// flowChatSlice mirror it via addMatcher. The reducer here is never called
// (this slice is not registered in the store).

const chatSlice = createSlice({
  name: 'chat',
  initialState: {},
  reducers: {
    updateFilesUploadProgress: () => {},
  },
});

export const { updateFilesUploadProgress } = chatSlice.actions;

export default chatSlice.reducer;
