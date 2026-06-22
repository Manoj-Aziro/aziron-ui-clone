import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as invoiceApi from '@/services/invoiceApiService';

export const initialCurrencyState = {
  rates: [],
  currentRate: null,
  loading: false,
  error: null,
};

const extractPayloadData = (payload) => {
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return payload.data;
  }
  return payload;
};

export const fetchCurrencyRates = createAsyncThunk(
  'currency/fetchRates',
  async (params, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getCurrencyRates(params);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchCurrencyRate = createAsyncThunk(
  'currency/fetchRate',
  async ({ month, currency }, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getCurrencyRate(month, currency);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const createCurrencyRate = createAsyncThunk(
  'currency/createRate',
  async (data, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.createCurrencyRate(data);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const updateCurrencyRate = createAsyncThunk(
  'currency/updateRate',
  async ({ id, data }, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.updateCurrencyRate(id, data);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

const currencySlice = createSlice({
  name: 'currency',
  initialState: initialCurrencyState,
  reducers: {
    setCurrentRate: (state, action) => {
      state.currentRate = action.payload;
    },
    clearCurrentRate: (state) => {
      state.currentRate = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCurrencyRates.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCurrencyRates.fulfilled, (state, action) => {
        state.loading = false;
        state.rates = extractPayloadData(action.payload) || [];
      })
      .addCase(fetchCurrencyRates.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchCurrencyRate.fulfilled, (state, action) => {
        state.currentRate = extractPayloadData(action.payload);
      })
      .addCase(createCurrencyRate.fulfilled, (state, action) => {
        const newRate = extractPayloadData(action.payload);
        if (newRate) {
          state.rates.push(newRate);
        }
      })
      .addCase(updateCurrencyRate.fulfilled, (state, action) => {
        let updatedRate = extractPayloadData(action.payload);
        if (!updatedRate?.id && action.meta?.arg?.id) {
          updatedRate = {
            id: action.meta.arg.id,
            ...(action.meta.arg.data || {}),
          };
        }
        if (!updatedRate?.id) {
          return;
        }
        const index = state.rates.findIndex((r) => r.id === updatedRate.id);
        if (index !== -1) {
          state.rates[index] = {
            ...state.rates[index],
            ...updatedRate,
          };
        }
      });
  },
});

export const { setCurrentRate, clearCurrentRate } = currencySlice.actions;
export default currencySlice.reducer;
