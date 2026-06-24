import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import apiClient from '@/lib/apiClient';

export const loadVectorDatabases = createAsyncThunk(
  'vectorDb/loadVectorDatabases',
  async (_, { rejectWithValue }) => {
    try {
      const response = await apiClient.get('/api/v1/vectordb');
      return Array.isArray(response?.data?.data) ? response.data.data : [];
    } catch (error) {
      return rejectWithValue(error?.message || 'Failed to load vector databases');
    }
  }
);

const initialState = {
  availableVectorDatabases: [],
  isLoading: false,
  error: null,
};

const vectorDbSlice = createSlice({
  name: 'vectorDb',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadVectorDatabases.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(loadVectorDatabases.fulfilled, (state, action) => {
        state.isLoading = false;
        state.availableVectorDatabases = action.payload;
      })
      .addCase(loadVectorDatabases.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload ?? 'Failed to load vector databases';
        state.availableVectorDatabases = [];
      });
  },
});

export const selectVectorDbState = (state) => state.vectorDb ?? initialState;

export const selectAvailableVectorDatabases = (state) =>
  selectVectorDbState(state).availableVectorDatabases;

export const selectIsLoadingVectorDatabases = (state) =>
  selectVectorDbState(state).isLoading;

export const selectScopedVectorDatabases = (state, configuredDatabaseIds = []) => {
  const all = selectAvailableVectorDatabases(state);
  if (configuredDatabaseIds.length === 0) return [];
  const configuredSet = new Set(configuredDatabaseIds);
  return all.filter((database) => configuredSet.has(database.id));
};

export default vectorDbSlice.reducer;
