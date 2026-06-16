import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';

import { canvasApi } from '@/services/canvasApiService';
import { STUDIO_LAYOUT } from '@/constants/canvas-constants';

// Canvas Studio (agentic builder) state: the live FusionX session attached to the
// project, the agent's running/idle state (derived from the SSE timeline by ChatSlice),
// the chat|split|preview layout, and the warm-pod app readiness used by the preview.
// Project CRUD stays in canvasSlice — this slice only owns the studio session lifecycle.

// Unwrap the { data: ... } envelope (same contract as canvasSlice — see the note there
// about Go nil slices serializing as { data: null }).
const unwrap = (res) => (res && typeof res === 'object' && 'data' in res ? res.data : res);

// POST /canvas/projects/{id}/sessions { task, model, from_version } → the pulse session
// whose id is the studio sessionId. Called with the FIRST prompt when the project has no
// active_session_id; every later user turn rides the steer channel instead. fromVersion
// (a checkpoint tag) restores the GitHub-backed workspace to that version first.
export const startStudioSession = createAsyncThunk(
  'canvasStudio/startSession',
  async ({ projectId, task, fromVersion, resume }, { getState, rejectWithValue }) => {
    try {
      const model = getState().canvas?.model;
      return unwrap(
        await canvasApi.startStudioSession(projectId, { task, model, fromVersion, resume })
      );
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

// GET /sessions/{sid}/app/status → { ready, state: ready|preparing|paused, pod_name, port }.
export const fetchAppStatus = createAsyncThunk(
  'canvasStudio/fetchAppStatus',
  async (sessionId, { rejectWithValue }) => {
    try {
      return unwrap(await canvasApi.getAppStatus(sessionId));
    } catch (error) {
      return rejectWithValue(error.message);
    }
  }
);

// Session statuses that mean "no live runner is polling the steer queue" — a prompt
// sent to a terminal session is silently swallowed, so we must re-create instead.
export const TERMINAL_SESSION_STATUSES = new Set(['completed', 'failed', 'cancelled']);
export const isTerminalSessionStatus = (status) => TERMINAL_SESSION_STATUSES.has(status);

// How many consecutive failed status probes before we downgrade the app to not-ready.
// A single transient blip must not unmount the iframe / drop pod_name.
const APP_STATUS_FAILURE_LIMIT = 3;

const initialState = {
  sessionId: null,
  agentState: 'idle', // running | idle
  layoutMode: STUDIO_LAYOUT.CHAT, // chat | split | preview
  appStatus: null, // { ready, state, pod_name, port }
  appStatusFailures: 0,
  starting: false,
  startError: null,
};

const canvasStudioSlice = createSlice({
  name: 'canvasStudio',
  initialState,
  reducers: {
    // Attach to an existing session (project.active_session_id on page load).
    setStudioSession(state, action) {
      state.sessionId = action.payload || null;
    },
    setAgentState(state, action) {
      state.agentState = action.payload === 'running' ? 'running' : 'idle';
    },
    setLayoutMode(state, action) {
      if (Object.values(STUDIO_LAYOUT).includes(action.payload)) {
        state.layoutMode = action.payload;
      }
    },
    resetStudio() {
      return initialState;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(startStudioSession.pending, (state) => {
        state.starting = true;
        state.startError = null;
      })
      .addCase(startStudioSession.fulfilled, (state, action) => {
        state.starting = false;
        state.sessionId = action.payload?.id || null;
        // A brand-new session means a fresh pod lease — the app is never ready yet.
        state.appStatus = null;
        state.appStatusFailures = 0;
      })
      .addCase(startStudioSession.rejected, (state, action) => {
        state.starting = false;
        state.startError = action.payload;
      })
      .addCase(fetchAppStatus.fulfilled, (state, action) => {
        // A successful probe resets the failure streak. Pod-gone returns 200
        // {ready:false} (fulfilled), so trust the payload as the source of truth.
        if (action.payload) state.appStatus = action.payload;
        state.appStatusFailures = 0;
      })
      .addCase(fetchAppStatus.rejected, (state) => {
        // A failing status probe (network/5xx) might just be a transient blip — keep
        // the previous appStatus (and its pod_name) and only downgrade ready→false
        // after several consecutive failures, so one blip doesn't unmount the iframe.
        state.appStatusFailures += 1;
        if (state.appStatusFailures >= APP_STATUS_FAILURE_LIMIT) {
          state.appStatus = {
            ...(state.appStatus || {}),
            ready: false,
            state: state.appStatus?.state === 'paused' ? 'paused' : 'preparing',
          };
        }
      });
  },
});

export const { setStudioSession, setAgentState, setLayoutMode, resetStudio } =
  canvasStudioSlice.actions;

export default canvasStudioSlice.reducer;
