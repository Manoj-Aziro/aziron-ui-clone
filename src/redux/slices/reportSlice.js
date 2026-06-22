import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as invoiceApi from '@/services/invoiceApiService';
import {
  mergePagination,
  setPaginationReducer,
  setPageReducer,
  setPageSizeReducer,
} from './shared/pagination';

export const initialReportState = {
  dashboard: null,
  aging: null,
  receivables: null,
  revenue: null,
  projectTotalRevenue: null,
  pendingInvoicesReport: null,
  overdue: null,
  paymentTrends: null,
  msaExpirationReport: null,
  sowExpirationReport: null,
  loading: false,
  error: null,
  agingPagination: {
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 0,
  },
  overduePagination: {
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 0,
  },
};

export const fetchDashboardReport = createAsyncThunk(
  'report/fetchDashboard',
  async (params = {}, { rejectWithValue }) => {
    try {
      // Support both old (currency string) and new (params object) formats
      const currency = typeof params === 'string' ? params : params.currency || 'USD';
      const queryParams = typeof params === 'string' ? { currency } : params;
      const response = await invoiceApi.getDashboardReport(queryParams);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchAgingReport = createAsyncThunk(
  'report/fetchAging',
  async (params, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getAgingReport(params);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchReceivablesReport = createAsyncThunk(
  'report/fetchReceivables',
  async (params, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getReceivablesReport(params);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchRevenueReport = createAsyncThunk(
  'report/fetchRevenue',
  async (params, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getRevenueReport(params);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchProjectTotalRevenueReport = createAsyncThunk(
  'report/fetchProjectTotalRevenue',
  async (params, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getProjectTotalRevenueReport(params);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchPendingInvoicesReport = createAsyncThunk(
  'report/fetchPendingInvoices',
  async (params, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getPendingInvoicesReport(params);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchOverdueReport = createAsyncThunk(
  'report/fetchOverdue',
  async (params, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getOverdueReport(params);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchPaymentTrendsReport = createAsyncThunk(
  'report/fetchPaymentTrends',
  async (params, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getPaymentTrendsReport(params);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchMsaExpirationReport = createAsyncThunk(
  'report/fetchMsaExpiration',
  async (_, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getMsaExpirationReport();
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchSowExpirationReport = createAsyncThunk(
  'report/fetchSowExpiration',
  async (_, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getSowExpirationReport();
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

const reportSlice = createSlice({
  name: 'report',
  initialState: initialReportState,
  reducers: {
    clearReports: (state) => {
      state.dashboard = null;
      state.aging = null;
      state.receivables = null;
      state.revenue = null;
      state.projectTotalRevenue = null;
      state.pendingInvoicesReport = null;
      state.overdue = null;
      state.paymentTrends = null;
      state.msaExpirationReport = null;
      state.sowExpirationReport = null;
    },
    setAgingPagination: (state, action) => setPaginationReducer(state, action, 'agingPagination'),
    setAgingPage: (state, action) => setPageReducer(state, action, 'agingPagination'),
    setAgingPageSize: (state, action) => setPageSizeReducer(state, action, 'agingPagination'),
    setOverduePagination: (state, action) =>
      setPaginationReducer(state, action, 'overduePagination'),
    setOverduePage: (state, action) => setPageReducer(state, action, 'overduePagination'),
    setOverduePageSize: (state, action) => setPageSizeReducer(state, action, 'overduePagination'),
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchDashboardReport.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchDashboardReport.fulfilled, (state, action) => {
        state.loading = false;
        state.dashboard = action.payload.data;
      })
      .addCase(fetchDashboardReport.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchAgingReport.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchAgingReport.fulfilled, (state, action) => {
        state.loading = false;
        state.aging = action.payload.data;
        // Update pagination if provided by backend
        if (action.payload.pagination) {
          state.agingPagination = mergePagination(state.agingPagination, action.payload.pagination);
        }
      })
      .addCase(fetchAgingReport.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchReceivablesReport.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchReceivablesReport.fulfilled, (state, action) => {
        state.loading = false;
        state.receivables = action.payload.data;
      })
      .addCase(fetchReceivablesReport.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchRevenueReport.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchRevenueReport.fulfilled, (state, action) => {
        state.loading = false;
        state.revenue = action.payload.data;
      })
      .addCase(fetchRevenueReport.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchProjectTotalRevenueReport.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchProjectTotalRevenueReport.fulfilled, (state, action) => {
        state.loading = false;
        state.projectTotalRevenue = action.payload.data;
      })
      .addCase(fetchProjectTotalRevenueReport.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchPendingInvoicesReport.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchPendingInvoicesReport.fulfilled, (state, action) => {
        state.loading = false;
        state.pendingInvoicesReport = action.payload.data;
      })
      .addCase(fetchPendingInvoicesReport.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchOverdueReport.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchOverdueReport.fulfilled, (state, action) => {
        state.loading = false;
        state.overdue = action.payload.data;
        // Update pagination if provided by backend
        if (action.payload.pagination) {
          state.overduePagination = mergePagination(
            state.overduePagination,
            action.payload.pagination
          );
        }
      })
      .addCase(fetchOverdueReport.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchPaymentTrendsReport.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchPaymentTrendsReport.fulfilled, (state, action) => {
        state.loading = false;
        state.paymentTrends = action.payload.data;
      })
      .addCase(fetchPaymentTrendsReport.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchMsaExpirationReport.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchMsaExpirationReport.fulfilled, (state, action) => {
        state.loading = false;
        state.msaExpirationReport = action.payload;
      })
      .addCase(fetchMsaExpirationReport.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchSowExpirationReport.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchSowExpirationReport.fulfilled, (state, action) => {
        state.loading = false;
        state.sowExpirationReport = action.payload;
      })
      .addCase(fetchSowExpirationReport.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export const {
  clearReports,
  setAgingPagination,
  setAgingPage,
  setAgingPageSize,
  setOverduePagination,
  setOverduePage,
  setOverduePageSize,
} = reportSlice.actions;
export default reportSlice.reducer;
