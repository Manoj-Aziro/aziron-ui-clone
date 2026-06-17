import { configureStore } from '@reduxjs/toolkit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Mock the API service so we can drive thunk success/error paths.
vi.mock('@/services/invoiceApiService', () => ({
  getInvoices: vi.fn(),
  getInvoice: vi.fn(),
  createInvoice: vi.fn(),
  updateInvoice: vi.fn(),
  deleteInvoice: vi.fn(),
  getNextInvoiceNumber: vi.fn(),
  submitInvoice: vi.fn(),
  approveInvoice: vi.fn(),
  finalizeInvoice: vi.fn(),
  voidInvoice: vi.fn(),
  lockInvoice: vi.fn(),
  unlockInvoice: vi.fn(),
  bulkUploadInvoices: vi.fn(),
}));

import * as invoiceApi from '@/services/invoiceApiService';
import invoiceReducer, {
  approveInvoice,
  bulkUploadInvoices,
  createInvoice,
  deleteInvoice,
  fetchInvoice,
  fetchInvoices,
  finalizeInvoice,
  getNextInvoiceNumber,
  lockInvoice,
  submitInvoice,
  unlockInvoice,
  updateInvoice,
  voidInvoice,
} from '../invoiceSlice';

const makeStore = () =>
  configureStore({
    reducer: { invoice: invoiceReducer },
  });

describe('invoiceSlice async thunks (payload creators)', () => {
  let store;

  beforeEach(() => {
    store = makeStore();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('success paths return API response', () => {
    it('fetchInvoices resolves with the API response', async () => {
      const response = { data: [{ id: 'inv-1' }], pagination: { page: 2 } };
      invoiceApi.getInvoices.mockResolvedValue(response);

      const result = await store.dispatch(fetchInvoices({ page: 2, limit: 10 }));

      expect(invoiceApi.getInvoices).toHaveBeenCalledWith({ page: 2, limit: 10 });
      expect(result.type).toBe('invoice/fetchInvoices/fulfilled');
      expect(result.payload).toEqual(response);
      expect(store.getState().invoice.invoices).toEqual([{ id: 'inv-1' }]);
    });

    it('fetchInvoice resolves with the API response', async () => {
      invoiceApi.getInvoice.mockResolvedValue({ data: { id: 'inv-1' } });

      const result = await store.dispatch(fetchInvoice('inv-1'));

      expect(invoiceApi.getInvoice).toHaveBeenCalledWith('inv-1');
      expect(result.type).toBe('invoice/fetchInvoice/fulfilled');
      expect(store.getState().invoice.currentInvoice).toEqual({ id: 'inv-1' });
    });

    it('createInvoice resolves with the API response', async () => {
      invoiceApi.createInvoice.mockResolvedValue({ data: { id: 'new' } });

      const result = await store.dispatch(createInvoice({ amount: 5 }));

      expect(invoiceApi.createInvoice).toHaveBeenCalledWith({ amount: 5 });
      expect(result.type).toBe('invoice/createInvoice/fulfilled');
      expect(store.getState().invoice.currentInvoice).toEqual({ id: 'new' });
    });

    it('updateInvoice forwards id and data and resolves', async () => {
      invoiceApi.updateInvoice.mockResolvedValue({ data: { id: 'inv-1', amount: 9 } });

      const result = await store.dispatch(updateInvoice({ id: 'inv-1', data: { amount: 9 } }));

      expect(invoiceApi.updateInvoice).toHaveBeenCalledWith('inv-1', { amount: 9 });
      expect(result.type).toBe('invoice/updateInvoice/fulfilled');
      expect(store.getState().invoice.currentInvoice.amount).toBe(9);
    });

    it('deleteInvoice resolves with the id', async () => {
      invoiceApi.deleteInvoice.mockResolvedValue(undefined);

      const result = await store.dispatch(deleteInvoice('inv-1'));

      expect(invoiceApi.deleteInvoice).toHaveBeenCalledWith('inv-1');
      expect(result.type).toBe('invoice/deleteInvoice/fulfilled');
      expect(result.payload).toBe('inv-1');
    });

    it('getNextInvoiceNumber uses provided division', async () => {
      invoiceApi.getNextInvoiceNumber.mockResolvedValue({ next: 'INV-100' });

      const result = await store.dispatch(getNextInvoiceNumber('Aziro US'));

      expect(invoiceApi.getNextInvoiceNumber).toHaveBeenCalledWith('Aziro US');
      expect(result.type).toBe('invoice/getNextInvoiceNumber/fulfilled');
      expect(result.payload).toEqual({ next: 'INV-100' });
    });

    it('getNextInvoiceNumber falls back to default division when undefined', async () => {
      invoiceApi.getNextInvoiceNumber.mockResolvedValue({ next: 'INV-1' });

      const result = await store.dispatch(getNextInvoiceNumber());

      expect(invoiceApi.getNextInvoiceNumber).toHaveBeenCalledWith('Aziro India');
      expect(result.type).toBe('invoice/getNextInvoiceNumber/fulfilled');
    });

    it('submitInvoice resolves with the API response', async () => {
      invoiceApi.submitInvoice.mockResolvedValue({ data: { id: 'inv-1', status: 'submitted' } });

      const result = await store.dispatch(submitInvoice('inv-1'));

      expect(invoiceApi.submitInvoice).toHaveBeenCalledWith('inv-1');
      expect(result.type).toBe('invoice/submitInvoice/fulfilled');
      expect(store.getState().invoice.currentInvoice.status).toBe('submitted');
    });

    it('approveInvoice resolves with the API response', async () => {
      invoiceApi.approveInvoice.mockResolvedValue({ data: { id: 'inv-1', status: 'approved' } });

      const result = await store.dispatch(approveInvoice('inv-1'));

      expect(invoiceApi.approveInvoice).toHaveBeenCalledWith('inv-1');
      expect(result.type).toBe('invoice/approveInvoice/fulfilled');
      expect(store.getState().invoice.currentInvoice.status).toBe('approved');
    });

    it('finalizeInvoice resolves with the API response', async () => {
      invoiceApi.finalizeInvoice.mockResolvedValue({ data: { id: 'inv-1', status: 'finalized' } });

      const result = await store.dispatch(finalizeInvoice('inv-1'));

      expect(invoiceApi.finalizeInvoice).toHaveBeenCalledWith('inv-1');
      expect(result.type).toBe('invoice/finalizeInvoice/fulfilled');
      expect(store.getState().invoice.currentInvoice.status).toBe('finalized');
    });

    it('voidInvoice resolves with the API response', async () => {
      invoiceApi.voidInvoice.mockResolvedValue({ data: { id: 'inv-1', status: 'voided' } });

      const result = await store.dispatch(voidInvoice('inv-1'));

      expect(invoiceApi.voidInvoice).toHaveBeenCalledWith('inv-1');
      expect(result.type).toBe('invoice/voidInvoice/fulfilled');
      expect(store.getState().invoice.currentInvoice.status).toBe('voided');
    });

    it('lockInvoice forwards id and data and resolves', async () => {
      invoiceApi.lockInvoice.mockResolvedValue({ data: { id: 'inv-1', status: 'locked' } });

      const result = await store.dispatch(lockInvoice({ id: 'inv-1', data: { reason: 'x' } }));

      expect(invoiceApi.lockInvoice).toHaveBeenCalledWith('inv-1', { reason: 'x' });
      expect(result.type).toBe('invoice/lockInvoice/fulfilled');
      expect(store.getState().invoice.currentInvoice.status).toBe('locked');
    });

    it('unlockInvoice forwards id and data and resolves', async () => {
      invoiceApi.unlockInvoice.mockResolvedValue({ data: { id: 'inv-1', status: 'open' } });

      const result = await store.dispatch(unlockInvoice({ id: 'inv-1', data: { reason: 'y' } }));

      expect(invoiceApi.unlockInvoice).toHaveBeenCalledWith('inv-1', { reason: 'y' });
      expect(result.type).toBe('invoice/unlockInvoice/fulfilled');
      expect(store.getState().invoice.currentInvoice.status).toBe('open');
    });

    it('bulkUploadInvoices resolves with the API response', async () => {
      const file = new File(['a,b,c'], 'invoices.csv', { type: 'text/csv' });
      invoiceApi.bulkUploadInvoices.mockResolvedValue({ jobId: 'job-1' });

      const result = await store.dispatch(bulkUploadInvoices(file));

      expect(invoiceApi.bulkUploadInvoices).toHaveBeenCalledWith(file);
      expect(result.type).toBe('invoice/bulkUploadInvoices/fulfilled');
      expect(result.payload).toEqual({ jobId: 'job-1' });
    });
  });

  describe('error paths use rejectWithValue', () => {
    it('fetchInvoices rejects with error.response.data when present', async () => {
      invoiceApi.getInvoices.mockRejectedValue({ response: { data: { message: 'boom' } } });

      const result = await store.dispatch(fetchInvoices({}));

      expect(result.type).toBe('invoice/fetchInvoices/rejected');
      expect(result.payload).toEqual({ message: 'boom' });
      expect(store.getState().invoice.error).toEqual({ message: 'boom' });
      expect(store.getState().invoice.loading).toBe(false);
    });

    it('fetchInvoice rejects with error.message when no response', async () => {
      invoiceApi.getInvoice.mockRejectedValue(new Error('network down'));

      const result = await store.dispatch(fetchInvoice('inv-1'));

      expect(result.type).toBe('invoice/fetchInvoice/rejected');
      expect(result.payload).toBe('network down');
      expect(store.getState().invoice.error).toBe('network down');
    });

    it('createInvoice rejects with error.response.data', async () => {
      invoiceApi.createInvoice.mockRejectedValue({ response: { data: 'invalid' } });

      const result = await store.dispatch(createInvoice({}));

      expect(result.type).toBe('invoice/createInvoice/rejected');
      expect(result.payload).toBe('invalid');
    });

    it('updateInvoice rejects with error.message fallback', async () => {
      invoiceApi.updateInvoice.mockRejectedValue(new Error('update failed'));

      const result = await store.dispatch(updateInvoice({ id: 'inv-1', data: {} }));

      expect(result.type).toBe('invoice/updateInvoice/rejected');
      expect(result.payload).toBe('update failed');
    });

    it('deleteInvoice rejects with error.response.data', async () => {
      invoiceApi.deleteInvoice.mockRejectedValue({ response: { data: { error: 'nope' } } });

      const result = await store.dispatch(deleteInvoice('inv-1'));

      expect(result.type).toBe('invoice/deleteInvoice/rejected');
      expect(result.payload).toEqual({ error: 'nope' });
    });

    it('getNextInvoiceNumber rejects with error.message', async () => {
      invoiceApi.getNextInvoiceNumber.mockRejectedValue(new Error('no number'));

      const result = await store.dispatch(getNextInvoiceNumber('Aziro India'));

      expect(result.type).toBe('invoice/getNextInvoiceNumber/rejected');
      expect(result.payload).toBe('no number');
    });

    it('submitInvoice rejects with error.message', async () => {
      invoiceApi.submitInvoice.mockRejectedValue(new Error('submit failed'));

      const result = await store.dispatch(submitInvoice('inv-1'));

      expect(result.type).toBe('invoice/submitInvoice/rejected');
      expect(result.payload).toBe('submit failed');
    });

    it('approveInvoice rejects with error.response.data', async () => {
      invoiceApi.approveInvoice.mockRejectedValue({ response: { data: 'denied' } });

      const result = await store.dispatch(approveInvoice('inv-1'));

      expect(result.type).toBe('invoice/approveInvoice/rejected');
      expect(result.payload).toBe('denied');
    });

    it('finalizeInvoice rejects with error.message', async () => {
      invoiceApi.finalizeInvoice.mockRejectedValue(new Error('finalize failed'));

      const result = await store.dispatch(finalizeInvoice('inv-1'));

      expect(result.type).toBe('invoice/finalizeInvoice/rejected');
      expect(result.payload).toBe('finalize failed');
    });

    it('voidInvoice rejects with error.message', async () => {
      invoiceApi.voidInvoice.mockRejectedValue(new Error('void failed'));

      const result = await store.dispatch(voidInvoice('inv-1'));

      expect(result.type).toBe('invoice/voidInvoice/rejected');
      expect(result.payload).toBe('void failed');
    });

    it('lockInvoice rejects with error.response.data', async () => {
      invoiceApi.lockInvoice.mockRejectedValue({
        response: { data: { message: 'locked already' } },
      });

      const result = await store.dispatch(lockInvoice({ id: 'inv-1', data: {} }));

      expect(result.type).toBe('invoice/lockInvoice/rejected');
      expect(result.payload).toEqual({ message: 'locked already' });
      expect(store.getState().invoice.error).toEqual({ message: 'locked already' });
    });

    it('unlockInvoice rejects with error.message fallback', async () => {
      invoiceApi.unlockInvoice.mockRejectedValue(new Error('unlock failed'));

      const result = await store.dispatch(unlockInvoice({ id: 'inv-1', data: {} }));

      expect(result.type).toBe('invoice/unlockInvoice/rejected');
      expect(result.payload).toBe('unlock failed');
      expect(store.getState().invoice.error).toBe('unlock failed');
    });

    it('bulkUploadInvoices rejects with error.response.data', async () => {
      const file = new File(['bad'], 'bad.csv', { type: 'text/csv' });
      invoiceApi.bulkUploadInvoices.mockRejectedValue({ response: { data: 'parse error' } });

      const result = await store.dispatch(bulkUploadInvoices(file));

      expect(result.type).toBe('invoice/bulkUploadInvoices/rejected');
      expect(result.payload).toBe('parse error');
    });
  });
});

describe('invoiceSlice fetchInvoices pagination fallbacks (extra branches)', () => {
  it('uses requested page/limit and derives totalPages when API omits them', () => {
    const initial = invoiceReducer(undefined, { type: '@@INIT' });

    const state = invoiceReducer(
      initial,
      fetchInvoices.fulfilled(
        { data: undefined, pagination: { total: 50 } },
        'reqid',
        { page: 4, limit: 10 }
      )
    );

    expect(state.invoices).toEqual([]);
    expect(state.pagination).toEqual(
      expect.objectContaining({ page: 4, limit: 10, total: 50, totalPages: 5 })
    );
  });

  it('falls back to existing state values when API and args give nothing usable', () => {
    const initial = invoiceReducer(undefined, { type: '@@INIT' });

    const state = invoiceReducer(
      initial,
      fetchInvoices.fulfilled(
        { data: [{ id: 'x' }], pagination: {} },
        'reqid',
        { page: 'not-a-number', limit: -3 }
      )
    );

    expect(state.pagination.page).toBe(1);
    expect(state.pagination.limit).toBe(25);
    expect(state.pagination.total).toBe(0);
    expect(state.pagination.totalPages).toBe(0);
  });

  it('handles fulfilled with no pagination object at all', () => {
    const initial = invoiceReducer(undefined, { type: '@@INIT' });

    const state = invoiceReducer(
      initial,
      fetchInvoices.fulfilled({ data: [{ id: 'y' }] }, 'reqid', undefined)
    );

    expect(state.invoices).toEqual([{ id: 'y' }]);
    expect(state.pagination.page).toBe(1);
    expect(state.pagination.limit).toBe(25);
  });

  it('prefers snake_case current_page/page_size/total_items/total_pages aliases', () => {
    const initial = invoiceReducer(undefined, { type: '@@INIT' });

    const state = invoiceReducer(
      initial,
      fetchInvoices.fulfilled(
        {
          data: [],
          pagination: {
            current_page: 7,
            page_size: 15,
            total_items: 90,
            total_pages: 6,
          },
        },
        'reqid',
        {}
      )
    );

    expect(state.pagination).toEqual(
      expect.objectContaining({ page: 7, limit: 15, total: 90, totalPages: 6 })
    );
  });
});
