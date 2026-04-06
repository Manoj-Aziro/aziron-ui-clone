import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as ideApi from '@/services/ideApiService';

// ──────────────────────────────────────────────
// Async thunks
// ──────────────────────────────────────────────

export const fetchIDEPods = createAsyncThunk(
  'pulseIDE/fetchPods',
  async (_, { rejectWithValue }) => {
    try {
      return await ideApi.listPods();
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchIDEPod = createAsyncThunk(
  'pulseIDE/fetchPod',
  async (pulseId, { rejectWithValue }) => {
    try {
      return await ideApi.getPod(pulseId);
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const provisionIDEPod = createAsyncThunk(
  'pulseIDE/provision',
  async (payload, { rejectWithValue }) => {
    try {
      return await ideApi.provisionPod(payload);
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const deleteIDEPod = createAsyncThunk(
  'pulseIDE/delete',
  async (pulseId, { rejectWithValue }) => {
    try {
      await ideApi.deletePod(pulseId);
      return pulseId;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchPodActivities = createAsyncThunk(
  'pulseIDE/fetchActivities',
  async (pulseId, { rejectWithValue }) => {
    try {
      return await ideApi.listActivities(pulseId);
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

// ──────────────────────────────────────────────
// Slice
// ──────────────────────────────────────────────

const initialState = {
  // Pod list
  pods: [],
  listLoading: false,
  listError: null,

  // Currently open pod
  activePod: null,
  activePodLoading: false,
  activePodError: null,

  // Pod provisioning
  provisioning: false,
  provisionError: null,

  // Activity log for active pod
  activities: [],
  activitiesLoading: false,
};

const pulseIDESlice = createSlice({
  name: 'pulseIDE',
  initialState,
  reducers: {
    setActivePod(state, action) {
      state.activePod = action.payload;
      state.activePodError = null;
    },
    clearProvisionError(state) {
      state.provisionError = null;
    },
    clearActivities(state) {
      state.activities = [];
    },
  },
  extraReducers: (builder) => {
    // fetchIDEPods
    builder
      .addCase(fetchIDEPods.pending, (state) => {
        state.listLoading = true;
        state.listError = null;
      })
      .addCase(fetchIDEPods.fulfilled, (state, action) => {
        state.listLoading = false;
        state.pods = action.payload.pods || [];
      })
      .addCase(fetchIDEPods.rejected, (state, action) => {
        state.listLoading = false;
        state.listError = action.payload || 'Failed to load workspaces';
      });

    // fetchIDEPod
    builder
      .addCase(fetchIDEPod.pending, (state) => {
        state.activePodLoading = true;
        state.activePodError = null;
      })
      .addCase(fetchIDEPod.fulfilled, (state, action) => {
        state.activePodLoading = false;
        state.activePod = action.payload;
        // Also update the pod in the list if present
        const idx = state.pods.findIndex((p) => p.pulse_id === action.payload.pulse_id);
        if (idx !== -1) state.pods[idx] = action.payload;
      })
      .addCase(fetchIDEPod.rejected, (state, action) => {
        state.activePodLoading = false;
        state.activePodError = action.payload || 'Failed to load workspace';
      });

    // provisionIDEPod
    builder
      .addCase(provisionIDEPod.pending, (state) => {
        state.provisioning = true;
        state.provisionError = null;
      })
      .addCase(provisionIDEPod.fulfilled, (state, action) => {
        state.provisioning = false;
        state.pods.unshift(action.payload);
        state.activePod = action.payload;
      })
      .addCase(provisionIDEPod.rejected, (state, action) => {
        state.provisioning = false;
        state.provisionError = action.payload || 'Failed to create workspace';
      });

    // deleteIDEPod
    builder
      .addCase(deleteIDEPod.fulfilled, (state, action) => {
        state.pods = state.pods.filter((p) => p.pulse_id !== action.payload);
        if (state.activePod?.pulse_id === action.payload) {
          state.activePod = null;
        }
      });

    // fetchPodActivities
    builder
      .addCase(fetchPodActivities.pending, (state) => {
        state.activitiesLoading = true;
      })
      .addCase(fetchPodActivities.fulfilled, (state, action) => {
        state.activitiesLoading = false;
        state.activities = action.payload.activities || [];
      })
      .addCase(fetchPodActivities.rejected, (state) => {
        state.activitiesLoading = false;
      });
  },
});

export const { setActivePod, clearProvisionError, clearActivities } = pulseIDESlice.actions;
export default pulseIDESlice.reducer;
