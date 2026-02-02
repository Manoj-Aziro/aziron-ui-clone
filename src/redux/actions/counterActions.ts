import { createAsyncThunk } from '@reduxjs/toolkit';

export const fetchCounterValue = createAsyncThunk<number, void, { rejectValue: string }>(
  'counter/fetchValue',
  async (_, { rejectWithValue }) => {
    try {
      // Simulate API call
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return Math.floor(Math.random() * 100);
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch counter value');
    }
  }
);
