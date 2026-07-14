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

// GET /canvas/projects/{id}/flow-run → { flow_run_id, status, title } or null. Resolves the
// project's current multi-agent flow run on page load / navigation (the start-build response that
// originally set flowRunId is gone after a reload), so a reopened project lights up the nested flow
// timeline + the shared flow-memory panel. Null when the project has no flow run (classic path).
export const loadActiveFlowRun = createAsyncThunk(
  'canvasStudio/loadActiveFlowRun',
  async (projectId, { rejectWithValue }) => {
    try {
      return unwrap(await canvasApi.getActiveFlowRun(projectId));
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
  // Multi-agent Canvas flow (PULSE_CANVAS_GO_FLOW_ENABLED): when the start response is
  // { kind:'flow', flow_run_id, ... } the build runs as a multi-stage flow run instead of a
  // single flat session. We track the run id (+ status) so the studio renders the nested
  // flow timeline + the shared flow-memory panel. Null on the classic single-session path.
  flowRunId: null,
  flowRuns: [],
  flowStatus: null,
  flowLookupPending: false,
  flowLookupComplete: false,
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
    // Attach to an existing session (project.active_session_id on page load). By default this is
    // the single-agent path and clears any flow run. Flow-mode preview/resume sessions pass
    // preserveFlow so the live nested flow timeline is not replaced by a flat session card.
    setStudioSession(state, action) {
      const payload = action.payload;
      const preserveFlow = Boolean(payload && typeof payload === 'object' && payload.preserveFlow);
      state.sessionId =
        payload && typeof payload === 'object' ? payload.sessionId || null : payload || null;
      if (!preserveFlow) {
        state.flowRunId = null;
        state.flowStatus = null;
      }
    },
    // Track the live flow-run status as ChatSlice polls it (so the page can stop polling on terminal).
    setFlowStatus(state, action) {
      state.flowStatus = action.payload || null;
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
        // Two response shapes (backend PULSE_CANVAS_GO_FLOW_ENABLED):
        //   • flat session  → { id, ... }          → drive the single-agent timeline by sessionId
        //   • multi-agent   → { kind:'flow', flow_run_id, status, ... } → drive the flow timeline
        const payload = action.payload || {};
        if (payload.kind === 'flow') {
          state.flowRunId = payload.flow_run_id || null;
          state.flowStatus = payload.status || 'queued';
          state.flowRuns = state.flowRunId
            ? [
                {
                  flow_run_id: state.flowRunId,
                  status: state.flowStatus,
                  title: payload.title || null,
                  created_at: new Date().toISOString(),
                },
              ]
            : [];
          // The flow's stage sessions are spawned by the orchestrator — there is no top-level
          // session id to attach to (the flow timeline reads per-stage session ids itself).
          state.sessionId = null;
        } else {
          state.sessionId = payload.id || null;
          // A RESUME (serve-the-preview) session must NOT clear an active flow run: it only powers the
          // preview workspace + app-status via sessionId, while the chat timeline stays bound to the
          // flow (flowRunId). Clearing it on reconnect was hiding the prior flow's nested timeline +
          // shared memory and showing a bare single-session card. Only a genuine NEW single-agent build
          // (non-resume, flow disabled) drops the flow binding.
          if (!action.meta?.arg?.resume) {
            state.flowRunId = null;
            state.flowStatus = null;
          }
        }
        // A brand-new session/flow means a fresh pod lease — the app is never ready yet.
        state.appStatus = null;
        state.appStatusFailures = 0;
      })
      .addCase(startStudioSession.rejected, (state, action) => {
        state.starting = false;
        state.startError = action.payload;
      })
      .addCase(loadActiveFlowRun.fulfilled, (state, action) => {
        state.flowLookupPending = false;
        state.flowLookupComplete = true;
        // Adopt the resolved flow run so a reload/navigation re-attaches the flow timeline.
        // A null payload (no flow run) must NOT clear a flowRunId a just-started build already set —
        // the start-build response wins over the load probe (it may resolve before the row is queryable).
        const payload = action.payload;
        if (payload?.flow_run_id) {
          state.flowRunId = payload.flow_run_id;
          state.flowStatus = payload.status || 'queued';
          state.flowRuns = Array.isArray(payload.runs)
            ? payload.runs
            : [
                {
                  flow_run_id: payload.flow_run_id,
                  status: payload.status || 'queued',
                  title: payload.title || null,
                },
              ];
        }
      })
      .addCase(loadActiveFlowRun.pending, (state) => {
        state.flowLookupPending = true;
        state.flowLookupComplete = false;
      })
      .addCase(loadActiveFlowRun.rejected, (state) => {
        state.flowLookupPending = false;
        state.flowLookupComplete = true;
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

export const { setStudioSession, setFlowStatus, setAgentState, setLayoutMode, resetStudio } =
  canvasStudioSlice.actions;

export default canvasStudioSlice.reducer;
