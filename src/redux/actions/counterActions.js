import { createAsyncThunk } from '@reduxjs/toolkit';

// Simple async example that simulates loading from an API
export const fetchCounterValue = createAsyncThunk(
  'counter/fetchCounterValue',
  async (_, { rejectWithValue }) => {
    try {
      const result = await new Promise((resolve) => {
        setTimeout(() => {
          resolve({ value: Math.floor(Math.random() * 10) });
        }, 400);
      });

      return result.value;
    } catch (error) {
      return rejectWithValue(error?.message ?? 'Failed to load counter value');
    }
  }
);
