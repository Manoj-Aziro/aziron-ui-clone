import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as invoiceApi from '@/services/invoiceApiService';

export const initialCreditNoteState = {
  creditNotes: [],
  loading: false,
  error: null,
  pagination: {
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 0,
  },
  filters: {
    customer_id: '',
    project_id: '',
    invoice_id: '',
    status: '',
    credit_type: '',
  },
};

const toPositiveInt = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : null;
};

const normalizePagination = (payload, requestedParams = {}, statePagination) => {
  const pagination = payload?.pagination || {};
  const page =
    toPositiveInt(pagination.page ?? pagination.current_page) ??
    toPositiveInt(requestedParams.page) ??
    statePagination.page;
  const limit =
    toPositiveInt(requestedParams.limit) ??
    toPositiveInt(pagination.limit ?? pagination.page_size) ??
    statePagination.limit;
  const total =
    toPositiveInt(pagination.total ?? pagination.total_items) ?? toPositiveInt(payload?.count) ?? 0;
  const totalPages =
    toPositiveInt(pagination.totalPages ?? pagination.total_pages ?? pagination.page_count) ??
    (Math.ceil(total / limit) || 0);

  return { page, limit, total, totalPages };
};

export const fetchCreditNotes = createAsyncThunk(
  'creditNote/fetchCreditNotes',
  async (params = {}, { rejectWithValue }) => {
    try {
      return { response: await invoiceApi.getCreditNotes(params), params };
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const fetchCreditNotesByInvoice = createAsyncThunk(
  'creditNote/fetchCreditNotesByInvoice',
  async (invoiceId, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.getCreditNotesByInvoice(invoiceId);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const createCreditNote = createAsyncThunk(
  'creditNote/createCreditNote',
  async ({ invoiceId, data }, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.createCreditNote(invoiceId, data);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const updateCreditNote = createAsyncThunk(
  'creditNote/updateCreditNote',
  async ({ id, data }, { rejectWithValue }) => {
    try {
      const response = await invoiceApi.updateCreditNote(id, data);
      return response;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

export const deleteCreditNote = createAsyncThunk(
  'creditNote/deleteCreditNote',
  async (id, { rejectWithValue }) => {
    try {
      await invoiceApi.deleteCreditNote(id);
      return id;
    } catch (error) {
      return rejectWithValue(error.response?.data || error.message);
    }
  }
);

const creditNoteSlice = createSlice({
  name: 'creditNote',
  initialState: initialCreditNoteState,
  reducers: {
    clearCreditNotes: (state) => {
      state.creditNotes = [];
      state.error = null;
    },
    setFilters: (state, action) => {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearFilters: (state) => {
      state.filters = initialCreditNoteState.filters;
    },
    setPagination: (state, action) => {
      state.pagination = { ...state.pagination, ...action.payload };
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCreditNotes.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCreditNotes.fulfilled, (state, action) => {
        state.loading = false;
        const { response, params } = action.payload;
        state.creditNotes = Array.isArray(response?.data) ? response.data : [];
        state.pagination = normalizePagination(response, params, state.pagination);
      })
      .addCase(fetchCreditNotes.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchCreditNotesByInvoice.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCreditNotesByInvoice.fulfilled, (state, action) => {
        state.loading = false;
        state.creditNotes = action.payload.data || [];
        state.pagination = action.payload.pagination || initialCreditNoteState.pagination;
      })
      .addCase(fetchCreditNotesByInvoice.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(createCreditNote.fulfilled, (state, action) => {
        if (action.payload?.data) {
          state.creditNotes.unshift(action.payload.data);
        }
      })
      .addCase(createCreditNote.rejected, (state, action) => {
        state.error = action.payload;
      })
      .addCase(updateCreditNote.fulfilled, (state, action) => {
        const updated = action.payload.data;
        if (updated) {
          const idx = state.creditNotes.findIndex((cn) => cn.id === updated.id);
          if (idx !== -1) state.creditNotes[idx] = updated;
        }
      })
      .addCase(deleteCreditNote.fulfilled, (state, action) => {
        const deletedId = action.payload;
        const idx = state.creditNotes.findIndex((cn) => cn.id === deletedId);
        if (idx !== -1) state.creditNotes[idx] = { ...state.creditNotes[idx], status: 'cancelled' };
      });
  },
});

export const { clearCreditNotes, setFilters, clearFilters, setPagination } =
  creditNoteSlice.actions;
export default creditNoteSlice.reducer;
