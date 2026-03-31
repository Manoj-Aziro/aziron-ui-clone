import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as pulseApi from '@/services/pulseApiService';

// ──────────────────────────────────────────────
// Async thunks
// ──────────────────────────────────────────────

export const fetchDashboards = createAsyncThunk(
  'pulse/fetchDashboards',
  async (params, { rejectWithValue }) => {
    try {
      return await pulseApi.listDashboards(params);
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchDashboard = createAsyncThunk(
  'pulse/fetchDashboard',
  async (id, { rejectWithValue }) => {
    try {
      return await pulseApi.getDashboard(id);
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const deleteDashboard = createAsyncThunk(
  'pulse/deleteDashboard',
  async (id, { rejectWithValue }) => {
    try {
      await pulseApi.deleteDashboard(id);
      return id;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const runDashboard = createAsyncThunk(
  'pulse/runDashboard',
  async ({ id, credentials }, { rejectWithValue }) => {
    try {
      return await pulseApi.runDashboard(id, credentials);
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

// ──────────────────────────────────────────────
// Slice
// ──────────────────────────────────────────────

const initialState = {
  // Gallery
  dashboards: [],
  pagination: { page: 1, limit: 20, total: 0 },
  listLoading: false,
  listError: null,

  // Current dashboard being viewed / built
  currentDashboard: null,
  currentLoading: false,
  currentError: null,

  // Live widget data returned by /run
  widgetData: {},
  runLoading: false,
  runError: null,

  // Generation status (used by PulseBuilder via SSE hook, not an async thunk)
  generationStatus: 'idle', // idle | generating | done | error
  generationEvents: [], // raw SSE event objects — PulseGenerationProgress reads event.action
};

const pulseDashboardSlice = createSlice({
  name: 'pulse',
  initialState,
  reducers: {
    setCurrentDashboard(state, { payload }) {
      state.currentDashboard = payload;
      state.widgetData = {};
    },
    setGenerationStatus(state, { payload }) {
      state.generationStatus = payload;
    },
    addGenerationEvent(state, { payload }) {
      state.generationEvents.push(payload);
    },
    clearGenerationEvents(state) {
      state.generationEvents = [];
      state.generationStatus = 'idle';
    },
    mergeWidgetData(state, { payload }) {
      state.widgetData = { ...state.widgetData, ...payload };
    },
  },
  extraReducers: (builder) => {
    // fetchDashboards
    builder
      .addCase(fetchDashboards.pending, (state) => {
        state.listLoading = true;
        state.listError = null;
      })
      .addCase(fetchDashboards.fulfilled, (state, { payload }) => {
        state.listLoading = false;
        state.dashboards = payload.data ?? [];
        state.pagination = payload.pagination ?? state.pagination;
      })
      .addCase(fetchDashboards.rejected, (state, { payload }) => {
        state.listLoading = false;
        state.listError = payload;
      });

    // fetchDashboard
    builder
      .addCase(fetchDashboard.pending, (state) => {
        state.currentLoading = true;
        state.currentError = null;
      })
      .addCase(fetchDashboard.fulfilled, (state, { payload }) => {
        state.currentLoading = false;
        state.currentDashboard = payload;
        state.widgetData = {};
      })
      .addCase(fetchDashboard.rejected, (state, { payload }) => {
        state.currentLoading = false;
        state.currentError = payload;
      });

    // deleteDashboard
    builder.addCase(deleteDashboard.fulfilled, (state, { payload: id }) => {
      state.dashboards = state.dashboards.filter((d) => d.id !== id);
    });

    // runDashboard
    builder
      .addCase(runDashboard.pending, (state) => {
        state.runLoading = true;
        state.runError = null;
      })
      .addCase(runDashboard.fulfilled, (state, { payload }) => {
        state.runLoading = false;
        state.widgetData = payload.widget_data ?? {};
      })
      .addCase(runDashboard.rejected, (state, { payload }) => {
        state.runLoading = false;
        state.runError = payload;
      });
  },
});

export const {
  setCurrentDashboard,
  setGenerationStatus,
  addGenerationEvent,
  clearGenerationEvents,
  mergeWidgetData,
} = pulseDashboardSlice.actions;

export default pulseDashboardSlice.reducer;
