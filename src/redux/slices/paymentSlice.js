import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as invoiceApi from '@/services/invoiceApiService';

export const initialPaymentState = {
  payments: [],
  currentPayment: null,
  advancePayments: [],
  loading: false,
  error: null,
  pagination: {
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 0,
  },
};

export const fetchPayments = createAsyncThunk(
  'payment/fetchPayments',
  async (params, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getPayments(params);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchPayment = createAsyncThunk(
  'payment/fetchPayment',
  async (id, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getPayment(id);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const recordPayment = createAsyncThunk(
  'payment/recordPayment',
  async (data, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.recordPayment(data);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const allocatePayment = createAsyncThunk(
  'payment/allocatePayment',
  async ({ id, allocations }, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.allocatePayment(id, allocations);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const reversePayment = createAsyncThunk(
  'payment/reversePayment',
  async ({ id, reason }, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.reversePayment(id, reason);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchAdvancePayments = createAsyncThunk(
  'payment/fetchAdvancePayments',
  async (customerId, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getAdvancePayments(customerId);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

const paymentSlice = createSlice({
  name: 'payment',
  initialState: initialPaymentState,
  reducers: {
    setCurrentPayment: (state, action) => {
      state.currentPayment = action.payload;
    },
    clearCurrentPayment: (state) => {
      state.currentPayment = null;
    },
    setPagination: (state, action) => {
      state.pagination = { ...state.pagination, ...action.payload };
    },
    setPage: (state, action) => {
      state.pagination.page = action.payload;
    },
    setPageSize: (state, action) => {
      state.pagination.limit = action.payload;
      state.pagination.page = 1; // Reset to first page on size change
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchPayments.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchPayments.fulfilled, (state, action) => {
        state.loading = false;
        state.payments = action.payload.data || [];
        state.pagination = action.payload.pagination || initialPaymentState.pagination;
      })
      .addCase(fetchPayments.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchPayment.fulfilled, (state, action) => {
        state.currentPayment = action.payload.data;
      })
      .addCase(recordPayment.fulfilled, (state, action) => {
        state.payments.unshift(action.payload.data);
      })
      .addCase(allocatePayment.fulfilled, (state, action) => {
        state.currentPayment = action.payload.data;
      })
      .addCase(reversePayment.fulfilled, (state, action) => {
        state.currentPayment = action.payload.data;
      })
      .addCase(fetchAdvancePayments.fulfilled, (state, action) => {
        state.advancePayments = action.payload.data || [];
      });
  },
});

export const { setCurrentPayment, clearCurrentPayment, setPagination, setPage, setPageSize } =
  paymentSlice.actions;
export default paymentSlice.reducer;
