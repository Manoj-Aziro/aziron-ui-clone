import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as invoiceApi from '@/services/invoiceApiService';

const toPositiveInt = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : null;
};

export const initialInvoiceState = {
  invoices: [],
  currentInvoice: null,
  loading: false,
  error: null,
  pagination: {
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 0,
  },
  filters: {
    status: '',
    customerId: '',
    projectId: '',
    division: '',
    team: '',
    dateFrom: '',
    dateTo: '',
  },
};

// Async Thunks
export const fetchInvoices = createAsyncThunk(
  'invoice/fetchInvoices',
  async (params, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getInvoices(params);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchInvoice = createAsyncThunk(
  'invoice/fetchInvoice',
  async (id, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getInvoice(id);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const createInvoice = createAsyncThunk(
  'invoice/createInvoice',
  async (data, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.createInvoice(data);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const updateInvoice = createAsyncThunk(
  'invoice/updateInvoice',
  async ({ id, data }, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.updateInvoice(id, data);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const deleteInvoice = createAsyncThunk(
  'invoice/deleteInvoice',
  async (id, { rejectWithValue }) => {
    try {
      await invoiceApi.deleteInvoice(id);
      return id;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const getNextInvoiceNumber = createAsyncThunk(
  'invoice/getNextInvoiceNumber',
  async (division = 'Aziro India', { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getNextInvoiceNumber(division);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const submitInvoice = createAsyncThunk(
  'invoice/submitInvoice',
  async (id, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.submitInvoice(id);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const approveInvoice = createAsyncThunk(
  'invoice/approveInvoice',
  async (id, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.approveInvoice(id);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const finalizeInvoice = createAsyncThunk(
  'invoice/finalizeInvoice',
  async (id, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.finalizeInvoice(id);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const voidInvoice = createAsyncThunk(
  'invoice/voidInvoice',
  async (id, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.voidInvoice(id);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const lockInvoice = createAsyncThunk(
  'invoice/lockInvoice',
  async ({ id, data }, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.lockInvoice(id, data);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const unlockInvoice = createAsyncThunk(
  'invoice/unlockInvoice',
  async ({ id, data }, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.unlockInvoice(id, data);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const bulkUploadInvoices = createAsyncThunk(
  'invoice/bulkUploadInvoices',
  async (file, { rejectWithValue }) => {
    try {
      return await invoiceApi.bulkUploadInvoices(file);
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

const invoiceSlice = createSlice({
  name: 'invoice',
  initialState: initialInvoiceState,
  reducers: {
    setFilters: (state, action) => {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearFilters: (state) => {
      state.filters = initialInvoiceState.filters;
    },
    setCurrentInvoice: (state, action) => {
      state.currentInvoice = action.payload;
    },
    clearCurrentInvoice: (state) => {
      state.currentInvoice = null;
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
      // Fetch Invoices
      .addCase(fetchInvoices.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchInvoices.fulfilled, (state, action) => {
        state.loading = false;
        state.invoices = action.payload.data || [];

        const apiPagination = action.payload.pagination || {};
        const requestedPage = toPositiveInt(action.meta.arg?.page);
        const requestedLimit = toPositiveInt(action.meta.arg?.limit);

        const nextPage =
          toPositiveInt(apiPagination.page ?? apiPagination.current_page) ??
          requestedPage ??
          state.pagination.page;
        const nextLimit =
          requestedLimit ??
          toPositiveInt(apiPagination.limit ?? apiPagination.page_size) ??
          state.pagination.limit;
        const nextTotal =
          toPositiveInt(apiPagination.total ?? apiPagination.total_items) ?? state.pagination.total;

        const nextTotalPagesRaw =
          apiPagination.totalPages ?? apiPagination.total_pages ?? apiPagination.page_count ??
          null;
        const derivedTotalPages = Math.ceil(nextTotal / nextLimit) || 0;
        const nextTotalPages = toPositiveInt(nextTotalPagesRaw) ?? derivedTotalPages;

        state.pagination = {
          ...state.pagination,
          page: nextPage,
          limit: nextLimit,
          total: nextTotal,
          totalPages: nextTotalPages,
        };
      })
      .addCase(fetchInvoices.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Fetch Single Invoice
      .addCase(fetchInvoice.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchInvoice.fulfilled, (state, action) => {
        state.loading = false;
        state.currentInvoice = action.payload.data;
      })
      .addCase(fetchInvoice.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Create Invoice
      .addCase(createInvoice.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(createInvoice.fulfilled, (state, action) => {
        state.loading = false;
        state.currentInvoice = action.payload.data;
      })
      .addCase(createInvoice.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Update Invoice
      .addCase(updateInvoice.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(updateInvoice.fulfilled, (state, action) => {
        state.loading = false;
        state.currentInvoice = action.payload.data;
      })
      .addCase(updateInvoice.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Delete Invoice
      .addCase(deleteInvoice.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(deleteInvoice.fulfilled, (state, action) => {
        state.loading = false;
        state.invoices = state.invoices.filter((inv) => inv.id !== action.payload);
      })
      .addCase(deleteInvoice.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      // Workflow Actions
      .addCase(lockInvoice.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(lockInvoice.fulfilled, (state, action) => {
        state.loading = false;
        state.currentInvoice = action.payload.data;
      })
      .addCase(lockInvoice.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(unlockInvoice.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(unlockInvoice.fulfilled, (state, action) => {
        state.loading = false;
        state.currentInvoice = action.payload.data;
      })
      .addCase(unlockInvoice.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(submitInvoice.fulfilled, (state, action) => {
        state.currentInvoice = action.payload.data;
      })
      .addCase(approveInvoice.fulfilled, (state, action) => {
        state.currentInvoice = action.payload.data;
      })
      .addCase(finalizeInvoice.fulfilled, (state, action) => {
        state.currentInvoice = action.payload.data;
      })
      .addCase(voidInvoice.fulfilled, (state, action) => {
        state.currentInvoice = action.payload.data;
      });
  },
});

export const {
  setFilters,
  clearFilters,
  setCurrentInvoice,
  clearCurrentInvoice,
  setPagination,
  setPage,
  setPageSize,
} = invoiceSlice.actions;
export default invoiceSlice.reducer;
