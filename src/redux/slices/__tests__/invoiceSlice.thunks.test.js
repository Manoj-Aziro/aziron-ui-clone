import { describe, it, expect, beforeEach, vi } from 'vitest';

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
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
  },
}));

vi.mock('@/services/invoiceApiService', () => apiMock);

import reducer, {
  fetchInvoices,
  fetchInvoice,
  createInvoice,
  updateInvoice,
  deleteInvoice,
  getNextInvoiceNumber,
  submitInvoice,
  approveInvoice,
  finalizeInvoice,
  voidInvoice,
  lockInvoice,
  unlockInvoice,
  bulkUploadInvoices,
} from '../invoiceSlice';

const run = (thunk, arg) => thunk(arg)(vi.fn(), () => ({}), undefined);

describe('invoiceSlice async thunk bodies', () => {
  beforeEach(() => vi.clearAllMocks());

  it('fetchInvoices resolves and forwards params', async () => {
    apiMock.getInvoices.mockResolvedValue({ data: [{ id: '1' }] });
    const action = await run(fetchInvoices, { page: 2 });
    expect(apiMock.getInvoices).toHaveBeenCalledWith({ page: 2 });
    expect(action.type).toBe(fetchInvoices.fulfilled.type);
    expect(action.payload).toEqual({ data: [{ id: '1' }] });
  });

  it('fetchInvoices rejects with response.data', async () => {
    apiMock.getInvoices.mockRejectedValue({ response: { data: 'srv' } });
    const action = await run(fetchInvoices, {});
    expect(action.type).toBe(fetchInvoices.rejected.type);
    expect(action.payload).toBe('srv');
  });

  it('fetchInvoices rejects with error.message fallback', async () => {
    apiMock.getInvoices.mockRejectedValue(new Error('network'));
    const action = await run(fetchInvoices, {});
    expect(action.payload).toBe('network');
  });

  it('fetchInvoice resolves', async () => {
    apiMock.getInvoice.mockResolvedValue({ data: { id: 'x' } });
    const action = await run(fetchInvoice, 'x');
    expect(apiMock.getInvoice).toHaveBeenCalledWith('x');
    expect(action.type).toBe(fetchInvoice.fulfilled.type);
  });

  it('fetchInvoice rejects', async () => {
    apiMock.getInvoice.mockRejectedValue(new Error('nf'));
    const action = await run(fetchInvoice, 'x');
    expect(action.payload).toBe('nf');
  });

  it('createInvoice resolves', async () => {
    apiMock.createInvoice.mockResolvedValue({ data: { id: 'c' } });
    await run(createInvoice, { amount: 5 });
    expect(apiMock.createInvoice).toHaveBeenCalledWith({ amount: 5 });
  });

  it('createInvoice rejects', async () => {
    apiMock.createInvoice.mockRejectedValue(new Error('bad'));
    const action = await run(createInvoice, {});
    expect(action.payload).toBe('bad');
  });

  it('updateInvoice passes id + data', async () => {
    apiMock.updateInvoice.mockResolvedValue({ data: {} });
    await run(updateInvoice, { id: 'u', data: { x: 1 } });
    expect(apiMock.updateInvoice).toHaveBeenCalledWith('u', { x: 1 });
  });

  it('updateInvoice rejects', async () => {
    apiMock.updateInvoice.mockRejectedValue(new Error('e'));
    const action = await run(updateInvoice, { id: 'u', data: {} });
    expect(action.payload).toBe('e');
  });

  it('deleteInvoice returns id', async () => {
    apiMock.deleteInvoice.mockResolvedValue(undefined);
    const action = await run(deleteInvoice, 'd1');
    expect(apiMock.deleteInvoice).toHaveBeenCalledWith('d1');
    expect(action.payload).toBe('d1');
  });

  it('deleteInvoice rejects', async () => {
    apiMock.deleteInvoice.mockRejectedValue(new Error('e'));
    const action = await run(deleteInvoice, 'd1');
    expect(action.payload).toBe('e');
  });

  it('getNextInvoiceNumber uses default division', async () => {
    apiMock.getNextInvoiceNumber.mockResolvedValue({ next: 'INV-1' });
    await run(getNextInvoiceNumber, undefined);
    expect(apiMock.getNextInvoiceNumber).toHaveBeenCalledWith('Aziro India');
  });

  it('getNextInvoiceNumber honours explicit division and rejects', async () => {
    apiMock.getNextInvoiceNumber.mockResolvedValue({});
    await run(getNextInvoiceNumber, 'Aziro US');
    expect(apiMock.getNextInvoiceNumber).toHaveBeenCalledWith('Aziro US');
    apiMock.getNextInvoiceNumber.mockRejectedValue(new Error('e'));
    const action = await run(getNextInvoiceNumber, 'X');
    expect(action.payload).toBe('e');
  });

  it('submitInvoice / approve / finalize / void resolve', async () => {
    apiMock.submitInvoice.mockResolvedValue({ data: {} });
    apiMock.approveInvoice.mockResolvedValue({ data: {} });
    apiMock.finalizeInvoice.mockResolvedValue({ data: {} });
    apiMock.voidInvoice.mockResolvedValue({ data: {} });
    await run(submitInvoice, 's');
    await run(approveInvoice, 'a');
    await run(finalizeInvoice, 'f');
    await run(voidInvoice, 'v');
    expect(apiMock.submitInvoice).toHaveBeenCalledWith('s');
    expect(apiMock.approveInvoice).toHaveBeenCalledWith('a');
    expect(apiMock.finalizeInvoice).toHaveBeenCalledWith('f');
    expect(apiMock.voidInvoice).toHaveBeenCalledWith('v');
  });

  it('submit / approve / finalize / void reject', async () => {
    apiMock.submitInvoice.mockRejectedValue(new Error('s'));
    apiMock.approveInvoice.mockRejectedValue(new Error('a'));
    apiMock.finalizeInvoice.mockRejectedValue(new Error('f'));
    apiMock.voidInvoice.mockRejectedValue(new Error('v'));
    expect((await run(submitInvoice, 's')).payload).toBe('s');
    expect((await run(approveInvoice, 'a')).payload).toBe('a');
    expect((await run(finalizeInvoice, 'f')).payload).toBe('f');
    expect((await run(voidInvoice, 'v')).payload).toBe('v');
  });

  it('lockInvoice / unlockInvoice pass id + data and reject', async () => {
    apiMock.lockInvoice.mockResolvedValue({ data: {} });
    apiMock.unlockInvoice.mockResolvedValue({ data: {} });
    await run(lockInvoice, { id: 'l', data: { r: 1 } });
    await run(unlockInvoice, { id: 'u', data: { r: 2 } });
    expect(apiMock.lockInvoice).toHaveBeenCalledWith('l', { r: 1 });
    expect(apiMock.unlockInvoice).toHaveBeenCalledWith('u', { r: 2 });

    apiMock.lockInvoice.mockRejectedValue(new Error('le'));
    apiMock.unlockInvoice.mockRejectedValue(new Error('ue'));
    expect((await run(lockInvoice, { id: 'l', data: {} })).payload).toBe('le');
    expect((await run(unlockInvoice, { id: 'u', data: {} })).payload).toBe('ue');
  });

  it('fetchInvoices.fulfilled covers camelCase pagination keys and zero-total totalPages', () => {
    const base = reducer(undefined, { type: '@@INIT' });
    const state = reducer(base, {
      type: fetchInvoices.fulfilled.type,
      payload: {
        data: [{ id: 'z' }],
        pagination: { page: 2, limit: 10, total: 0, total_pages: undefined },
      },
      meta: { arg: {} },
    });
    expect(state.pagination.page).toBe(2);
    expect(state.pagination.limit).toBe(10);
    expect(state.pagination.total).toBe(0);
    expect(state.pagination.totalPages).toBe(0);
  });

  it('fetchInvoices.fulfilled uses requested limit and derived totalPages when api omits them', () => {
    const base = reducer(undefined, { type: '@@INIT' });
    const state = reducer(base, {
      type: fetchInvoices.fulfilled.type,
      payload: { data: null, pagination: { total_items: 30 } },
      meta: { arg: { limit: 10 } },
    });
    expect(state.invoices).toEqual([]);
    expect(state.pagination.limit).toBe(10);
    expect(state.pagination.total).toBe(30);
    expect(state.pagination.totalPages).toBe(3);
  });

  it('bulkUploadInvoices resolves and rejects', async () => {
    apiMock.bulkUploadInvoices.mockResolvedValue({ jobId: 'j1' });
    const ok = await run(bulkUploadInvoices, new File(['x'], 'a.csv'));
    expect(ok.type).toBe(bulkUploadInvoices.fulfilled.type);
    expect(ok.payload).toEqual({ jobId: 'j1' });

    apiMock.bulkUploadInvoices.mockRejectedValue(new Error('upload failed'));
    const bad = await run(bulkUploadInvoices, {});
    expect(bad.type).toBe(bulkUploadInvoices.rejected.type);
    expect(bad.payload).toBe('upload failed');
  });
});
