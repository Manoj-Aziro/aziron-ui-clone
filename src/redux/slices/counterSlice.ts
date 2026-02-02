import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { fetchCounterValue } from '../actions/counterActions';
import type { CounterState } from '@/types';

const initialState: CounterState = {
  value: 0,
  status: 'idle',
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
      })
      .addCase(fetchCounterValue.fulfilled, (state, action: PayloadAction<number>) => {
        state.status = 'succeeded';
        state.value = action.payload;
      })
      .addCase(fetchCounterValue.rejected, (state, action) => {
        state.status = 'failed';
      });
  },
});

export const { increment, decrement, reset } = counterSlice.actions;

export default counterSlice.reducer;
