import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as invoiceApi from '@/services/invoiceApiService';
import {
  mergePagination,
  setPaginationReducer,
  setPageReducer,
  setPageSizeReducer,
} from './shared/pagination';

export const initialCustomerState = {
  customers: [],
  allCustomers: [],
  currentCustomer: null,
  loading: false,
  allCustomersLoading: false,
  allCustomersError: null,
  error: null,
  pagination: {
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 0,
  },
};

export const fetchCustomers = createAsyncThunk(
  'customer/fetchCustomers',
  async (params, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getCustomers(params);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchAllCustomers = createAsyncThunk(
  'customer/fetchAllCustomers',
  async (_, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getCustomers();
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  },
  {
    condition: (_, { getState }) => {
      const customerState = getState()?.customer;
      const hasAllCustomers =
        Array.isArray(customerState?.allCustomers) && customerState.allCustomers.length > 0;

      return !hasAllCustomers && !customerState?.allCustomersLoading;
    },
  }
);

export const fetchCustomer = createAsyncThunk(
  'customer/fetchCustomer',
  async (id, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getCustomer(id);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const createCustomer = createAsyncThunk(
  'customer/createCustomer',
  async (data, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.createCustomer(data);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const updateCustomer = createAsyncThunk(
  'customer/updateCustomer',
  async ({ id, data }, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.updateCustomer(id, data);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const deleteCustomer = createAsyncThunk(
  'customer/deleteCustomer',
  async (id, { rejectWithValue }) => {
    try {
      await invoiceApi.deleteCustomer(id);
      return id;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

const customerSlice = createSlice({
  name: 'customer',
  initialState: initialCustomerState,
  reducers: {
    setCurrentCustomer: (state, action) => {
      state.currentCustomer = action.payload;
    },
    clearCurrentCustomer: (state) => {
      state.currentCustomer = null;
    },
    setPagination: (state, action) => setPaginationReducer(state, action),
    setPage: (state, action) => setPageReducer(state, action),
    setPageSize: (state, action) => setPageSizeReducer(state, action),
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCustomers.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCustomers.fulfilled, (state, action) => {
        state.loading = false;
        state.customers = action.payload.data || [];
        // Update pagination if provided by backend
        if (action.payload.pagination) {
          state.pagination = mergePagination(state.pagination, action.payload.pagination);
        }
      })
      .addCase(fetchCustomers.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchCustomer.fulfilled, (state, action) => {
        state.currentCustomer = action.payload.data;
      })
      .addCase(fetchAllCustomers.pending, (state) => {
        state.allCustomersLoading = true;
        state.allCustomersError = null;
      })
      .addCase(fetchAllCustomers.fulfilled, (state, action) => {
        state.allCustomersLoading = false;
        const customers = Array.isArray(action.payload?.data)
          ? action.payload.data
          : Array.isArray(action.payload)
            ? action.payload
            : [];
        state.allCustomers = customers;
      })
      .addCase(fetchAllCustomers.rejected, (state, action) => {
        state.allCustomersLoading = false;
        state.allCustomersError = action.payload;
      })
      .addCase(createCustomer.fulfilled, (state, action) => {
        state.customers.push(action.payload.data);
        if (Array.isArray(state.allCustomers)) {
          state.allCustomers.push(action.payload.data);
        } else {
          state.allCustomers = [action.payload.data];
        }
      })
      .addCase(updateCustomer.fulfilled, (state, action) => {
        const index = state.customers.findIndex((c) => c.id === action.payload.data.id);
        if (index !== -1) {
          state.customers[index] = action.payload.data;
        }
        const allIndex = state.allCustomers.findIndex((c) => c.id === action.payload.data.id);
        if (allIndex !== -1) {
          state.allCustomers[allIndex] = action.payload.data;
        }
      })
      .addCase(deleteCustomer.fulfilled, (state, action) => {
        state.customers = state.customers.filter((c) => c.id !== action.payload);
        if (Array.isArray(state.allCustomers)) {
          state.allCustomers = state.allCustomers.filter((c) => c.id !== action.payload);
        } else {
          state.allCustomers = [];
        }
      });
  },
});

export const { setCurrentCustomer, clearCurrentCustomer, setPagination, setPage, setPageSize } =
  customerSlice.actions;
export default customerSlice.reducer;
