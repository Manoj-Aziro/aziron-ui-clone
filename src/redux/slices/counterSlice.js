import { createSlice } from '@reduxjs/toolkit';
import { fetchCounterValue } from '../actions/counterActions';

const initialState = {
  value: 0,
  status: 'idle',
  error: null,
};

const counterSlice = createSlice({
  name: 'counter',
  initialState,
  reducers: {
    increment(state) {
      state.value += 1;
    },
    decrement(state) {
      state.value -= 1;
    },
    reset(state) {
      state.value = 0;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCounterValue.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(fetchCounterValue.fulfilled, (state, action) => {
        state.status = 'succeeded';
        state.value = action.payload;
      })
      .addCase(fetchCounterValue.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload ?? 'Unknown error';
      });
  },
});

export const { increment, decrement, reset } = counterSlice.actions;

export default counterSlice.reducer;
