import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import {
  clearDismissalState,
  getDismissalState,
  setDismissedAt,
  setPermanentlyDismissed,
} from '@/lib/pwa-idb';

export const fetchPwaDismissalState = createAsyncThunk(
  'pwa/fetchDismissalState',
  async () => {
    return await getDismissalState();
  }
);

export const dismissPwaTemporarily = createAsyncThunk(
  'pwa/dismissTemporarily',
  async () => {
    const timestamp = Date.now();
    await setDismissedAt(timestamp);
    return timestamp;
  }
);

export const dismissPwaPermanently = createAsyncThunk(
  'pwa/dismissPermanently',
  async () => {
    await setPermanentlyDismissed(true);
    return true;
  }
);

export const clearPwaDismissal = createAsyncThunk(
  'pwa/clearDismissal',
  async () => {
    await clearDismissalState();
    return true;
  }
);

const pwaSlice = createSlice({
  name: 'pwa',
  initialState: {
    dismissedAt: 0,
    permanentlyDismissed: false,
    isLoading: true,
    isError: false,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchPwaDismissalState.pending, (state) => {
        state.isLoading = true;
        state.isError = false;
      })
      .addCase(fetchPwaDismissalState.fulfilled, (state, action) => {
        state.isLoading = false;
        if (action.payload) {
          state.dismissedAt = action.payload.dismissedAt || 0;
          state.permanentlyDismissed = action.payload.permanentlyDismissed || false;
        }
      })
      .addCase(fetchPwaDismissalState.rejected, (state) => {
        state.isLoading = false;
        state.isError = true;
      })
      .addCase(dismissPwaTemporarily.fulfilled, (state, action) => {
        state.dismissedAt = action.payload;
      })
      .addCase(dismissPwaPermanently.fulfilled, (state) => {
        state.permanentlyDismissed = true;
        state.dismissedAt = Date.now();
      })
      .addCase(clearPwaDismissal.fulfilled, (state) => {
        state.dismissedAt = 0;
        state.permanentlyDismissed = false;
      });
  },
});

export default pwaSlice.reducer;
