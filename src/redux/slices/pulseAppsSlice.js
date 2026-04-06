import { createSlice, createAsyncThunk, nanoid } from '@reduxjs/toolkit';
import * as api from '@/services/pulseAppApiService';

// ──────────────────────────────────────────────────────────────────────────────
// Async thunks
// ──────────────────────────────────────────────────────────────────────────────

export const fetchApps = createAsyncThunk(
  'pulseApps/fetchApps',
  async (params, { rejectWithValue }) => {
    try {
      return await api.listApps(params);
    } catch (err) {
      return rejectWithValue(err.response?.data || err.message);
    }
  }
);

export const fetchApp = createAsyncThunk(
  'pulseApps/fetchApp',
  async (id, { rejectWithValue }) => {
    try {
      return await api.getApp(id);
    } catch (err) {
      return rejectWithValue(err.response?.data || err.message);
    }
  }
);

export const fetchAppVersions = createAsyncThunk(
  'pulseApps/fetchAppVersions',
  async (id, { rejectWithValue }) => {
    try {
      return await api.getAppVersions(id);
    } catch (err) {
      return rejectWithValue(err.response?.data || err.message);
    }
  }
);

export const deleteApp = createAsyncThunk(
  'pulseApps/deleteApp',
  async (id, { rejectWithValue }) => {
    try {
      await api.deleteApp(id);
      return id;
    } catch (err) {
      return rejectWithValue(err.response?.data || err.message);
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
// Slice
// ──────────────────────────────────────────────────────────────────────────────

const initialState = {
  // Gallery
  apps: [],
  pagination: { limit: 20, offset: 0, total: 0 },
  listLoading: false,
  listError: null,

  // Currently viewed app
  currentApp: null,
  currentLoading: false,
  currentError: null,

  // Versions list
  versions: [],
  versionsLoading: false,

  // Generation state (driven by generateAppSSE — not an async thunk)
  generationStatus: 'idle', // idle | generating | done | error
  generationAppId: null,
  generationProgress: [],   // array of progress event objects
  generationQAScore: null,
  generationIterations: 0,

  // Screenshot review events captured during BuildCanvas generation
  screenshotEvents: [],     // [{id, stage, data, score, observations, suggestions}]
  appVersionScreenshots: {}, // { [versionNumber]: screenshotEvents[] }
};

const pulseAppsSlice = createSlice({
  name: 'pulseApps',
  initialState,
  reducers: {
    startGeneration(state) {
      state.generationStatus = 'generating';
      state.generationAppId = null;
      state.generationProgress = [];
      state.generationQAScore = null;
      state.generationIterations = 0;
      state.screenshotEvents = [];
    },
    addGenerationProgress(state, { payload }) {
      state.generationProgress.push(payload);
    },
    generationDone(state, { payload }) {
      state.generationStatus = 'done';
      state.generationAppId = payload.app_id ?? null;
      state.generationQAScore = payload.qa_score ?? null;
      state.generationIterations = payload.iterations ?? 0;
      // Snapshot screenshot events by version number for history
      if (state.screenshotEvents.length > 0) {
        const ver = payload.iterations ?? 1;
        state.appVersionScreenshots[ver] = [...state.screenshotEvents];
      }
    },
    generationError(state, { payload }) {
      state.generationStatus = 'error';
      state.generationProgress.push({ type: 'error', message: payload?.error || 'Unknown error' });
    },
    resetGeneration(state) {
      state.generationStatus = 'idle';
      state.generationAppId = null;
      state.generationProgress = [];
      state.generationQAScore = null;
      state.generationIterations = 0;
      state.screenshotEvents = [];
    },
    generationPaused(state) {
      // Pipeline paused waiting for user input (e.g. credentials); preserve chat progress
      state.generationStatus = 'idle';
    },
    addScreenshotEvent(state, { payload }) {
      state.screenshotEvents.push({ ...payload, id: nanoid() });
    },
    updateLastScreenshotResult(state, { payload }) {
      const last = state.screenshotEvents[state.screenshotEvents.length - 1];
      if (last) Object.assign(last, payload);
    },
    appendSuggestionToLastScreenshot(state, { payload }) {
      const last = state.screenshotEvents[state.screenshotEvents.length - 1];
      if (last) last.suggestions.push(payload);
    },
  },
  extraReducers: (builder) => {
    // fetchApps
    builder
      .addCase(fetchApps.pending, (state) => {
        state.listLoading = true;
        state.listError = null;
      })
      .addCase(fetchApps.fulfilled, (state, { payload }) => {
        state.listLoading = false;
        state.apps = payload.apps ?? payload.data ?? [];
        state.pagination = payload.pagination ?? state.pagination;
      })
      .addCase(fetchApps.rejected, (state, { payload }) => {
        state.listLoading = false;
        state.listError = payload;
      });

    // fetchApp
    builder
      .addCase(fetchApp.pending, (state) => {
        state.currentLoading = true;
        state.currentError = null;
      })
      .addCase(fetchApp.fulfilled, (state, { payload }) => {
        state.currentLoading = false;
        state.currentApp = payload;
      })
      .addCase(fetchApp.rejected, (state, { payload }) => {
        state.currentLoading = false;
        state.currentError = payload;
      });

    // fetchAppVersions
    builder
      .addCase(fetchAppVersions.pending, (state) => {
        state.versionsLoading = true;
      })
      .addCase(fetchAppVersions.fulfilled, (state, { payload }) => {
        state.versionsLoading = false;
        state.versions = payload.data ?? [];
      })
      .addCase(fetchAppVersions.rejected, (state) => {
        state.versionsLoading = false;
      });

    // deleteApp
    builder.addCase(deleteApp.fulfilled, (state, { payload: id }) => {
      state.apps = state.apps.filter((a) => a.id !== id);
      if (state.currentApp?.id === id) state.currentApp = null;
    });
  },
});

export const {
  startGeneration,
  addGenerationProgress,
  generationDone,
  generationError,
  resetGeneration,
  generationPaused,
  addScreenshotEvent,
  updateLastScreenshotResult,
  appendSuggestionToLastScreenshot,
} = pulseAppsSlice.actions;

export default pulseAppsSlice.reducer;
