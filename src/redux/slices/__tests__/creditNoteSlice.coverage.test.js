import { describe, it, expect, vi, beforeEach } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';

vi.mock('@/services/invoiceApiService', () => ({
  getCreditNotesByInvoice: vi.fn(),
  createCreditNote: vi.fn(),
  updateCreditNote: vi.fn(),
  deleteCreditNote: vi.fn(),
}));

import * as invoiceApi from '@/services/invoiceApiService';
import reducer, {
  initialCreditNoteState,
  clearCreditNotes,
  fetchCreditNotesByInvoice,
  createCreditNote,
  updateCreditNote,
  deleteCreditNote,
} from '@/redux/slices/creditNoteSlice';

const makeStore = (preloadedState) =>
  configureStore({
    reducer: { creditNote: reducer },
    preloadedState: preloadedState ? { creditNote: preloadedState } : undefined,
  });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('creditNoteSlice reducer basics', () => {
  it('returns the initial state', () => {
    const state = reducer(undefined, { type: '@@INIT' });
    expect(state).toEqual(initialCreditNoteState);
    expect(state.creditNotes).toEqual([]);
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.pagination).toEqual({ page: 1, limit: 50, total: 0, totalPages: 0 });
  });

  it('clearCreditNotes resets creditNotes and error', () => {
    const start = {
      ...initialCreditNoteState,
      creditNotes: [{ id: '1' }, { id: '2' }],
      error: 'boom',
    };
    const state = reducer(start, clearCreditNotes());
    expect(state.creditNotes).toEqual([]);
    expect(state.error).toBeNull();
  });
});

describe('fetchCreditNotesByInvoice extraReducers', () => {
  it('pending sets loading true and clears error', () => {
    const state = reducer(
      { ...initialCreditNoteState, error: 'old' },
      { type: fetchCreditNotesByInvoice.pending.type }
    );
    expect(state.loading).toBe(true);
    expect(state.error).toBeNull();
  });

  it('fulfilled sets creditNotes and pagination from payload', () => {
    const payload = {
      data: [{ id: 'a' }],
      pagination: { page: 2, limit: 10, total: 1, totalPages: 1 },
    };
    const state = reducer(
      { ...initialCreditNoteState, loading: true },
      { type: fetchCreditNotesByInvoice.fulfilled.type, payload }
    );
    expect(state.loading).toBe(false);
    expect(state.creditNotes).toEqual([{ id: 'a' }]);
    expect(state.pagination).toEqual(payload.pagination);
  });

  it('fulfilled falls back to defaults when payload lacks data/pagination', () => {
    const state = reducer(
      { ...initialCreditNoteState, loading: true, creditNotes: [{ id: 'x' }] },
      { type: fetchCreditNotesByInvoice.fulfilled.type, payload: {} }
    );
    expect(state.creditNotes).toEqual([]);
    expect(state.pagination).toEqual(initialCreditNoteState.pagination);
  });

  it('rejected sets loading false and error from payload', () => {
    const state = reducer(
      { ...initialCreditNoteState, loading: true },
      { type: fetchCreditNotesByInvoice.rejected.type, payload: 'failure' }
    );
    expect(state.loading).toBe(false);
    expect(state.error).toBe('failure');
  });
});

describe('createCreditNote extraReducers', () => {
  it('fulfilled unshifts new credit note when payload.data present', () => {
    const start = { ...initialCreditNoteState, creditNotes: [{ id: 'old' }] };
    const state = reducer(start, {
      type: createCreditNote.fulfilled.type,
      payload: { data: { id: 'new' } },
    });
    expect(state.creditNotes).toEqual([{ id: 'new' }, { id: 'old' }]);
  });

  it('fulfilled does nothing when payload.data missing', () => {
    const start = { ...initialCreditNoteState, creditNotes: [{ id: 'old' }] };
    const state = reducer(start, {
      type: createCreditNote.fulfilled.type,
      payload: {},
    });
    expect(state.creditNotes).toEqual([{ id: 'old' }]);
  });

  it('rejected sets error', () => {
    const state = reducer(initialCreditNoteState, {
      type: createCreditNote.rejected.type,
      payload: 'create-error',
    });
    expect(state.error).toBe('create-error');
  });
});

describe('updateCreditNote extraReducers', () => {
  it('fulfilled replaces matching credit note', () => {
    const start = {
      ...initialCreditNoteState,
      creditNotes: [
        { id: '1', amount: 10 },
        { id: '2', amount: 20 },
      ],
    };
    const state = reducer(start, {
      type: updateCreditNote.fulfilled.type,
      payload: { data: { id: '2', amount: 99 } },
    });
    expect(state.creditNotes).toEqual([
      { id: '1', amount: 10 },
      { id: '2', amount: 99 },
    ]);
  });

  it('fulfilled leaves state unchanged when id not found', () => {
    const start = { ...initialCreditNoteState, creditNotes: [{ id: '1' }] };
    const state = reducer(start, {
      type: updateCreditNote.fulfilled.type,
      payload: { data: { id: 'missing' } },
    });
    expect(state.creditNotes).toEqual([{ id: '1' }]);
  });

  it('fulfilled does nothing when payload.data is falsy', () => {
    const start = { ...initialCreditNoteState, creditNotes: [{ id: '1' }] };
    const state = reducer(start, {
      type: updateCreditNote.fulfilled.type,
      payload: { data: null },
    });
    expect(state.creditNotes).toEqual([{ id: '1' }]);
  });
});

describe('deleteCreditNote extraReducers', () => {
  it('fulfilled marks matching credit note as cancelled', () => {
    const start = {
      ...initialCreditNoteState,
      creditNotes: [
        { id: '1', status: 'active' },
        { id: '2', status: 'active' },
      ],
    };
    const state = reducer(start, {
      type: deleteCreditNote.fulfilled.type,
      payload: '1',
    });
    expect(state.creditNotes[0]).toEqual({ id: '1', status: 'cancelled' });
    expect(state.creditNotes[1]).toEqual({ id: '2', status: 'active' });
  });

  it('fulfilled does nothing when id not found', () => {
    const start = {
      ...initialCreditNoteState,
      creditNotes: [{ id: '1', status: 'active' }],
    };
    const state = reducer(start, {
      type: deleteCreditNote.fulfilled.type,
      payload: 'nope',
    });
    expect(state.creditNotes).toEqual([{ id: '1', status: 'active' }]);
  });
});

describe('async thunks (dispatched through store)', () => {
  it('fetchCreditNotesByInvoice success path returns response and updates store', async () => {
    const response = {
      data: [{ id: 'cn1' }],
      pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
    };
    invoiceApi.getCreditNotesByInvoice.mockResolvedValueOnce(response);
    const store = makeStore();
    const result = await store.dispatch(fetchCreditNotesByInvoice('inv-1'));
    expect(invoiceApi.getCreditNotesByInvoice).toHaveBeenCalledWith('inv-1');
    expect(result.type).toBe(fetchCreditNotesByInvoice.fulfilled.type);
    expect(result.payload).toEqual(response);
    expect(store.getState().creditNote.creditNotes).toEqual([{ id: 'cn1' }]);
  });

  it('fetchCreditNotesByInvoice failure uses error.response.data', async () => {
    invoiceApi.getCreditNotesByInvoice.mockRejectedValueOnce({
      response: { data: { message: 'bad' } },
    });
    const store = makeStore();
    const result = await store.dispatch(fetchCreditNotesByInvoice('inv-2'));
    expect(result.type).toBe(fetchCreditNotesByInvoice.rejected.type);
    expect(result.payload).toEqual({ message: 'bad' });
    expect(store.getState().creditNote.error).toEqual({ message: 'bad' });
  });

  it('fetchCreditNotesByInvoice failure falls back to error.message', async () => {
    invoiceApi.getCreditNotesByInvoice.mockRejectedValueOnce(new Error('network down'));
    const store = makeStore();
    const result = await store.dispatch(fetchCreditNotesByInvoice('inv-3'));
    expect(result.type).toBe(fetchCreditNotesByInvoice.rejected.type);
    expect(result.payload).toBe('network down');
  });

  it('createCreditNote success path adds to store', async () => {
    invoiceApi.createCreditNote.mockResolvedValueOnce({ data: { id: 'new-cn' } });
    const store = makeStore();
    const result = await store.dispatch(
      createCreditNote({ invoiceId: 'inv-1', data: { amount: 5 } })
    );
    expect(invoiceApi.createCreditNote).toHaveBeenCalledWith('inv-1', { amount: 5 });
    expect(result.type).toBe(createCreditNote.fulfilled.type);
    expect(store.getState().creditNote.creditNotes).toEqual([{ id: 'new-cn' }]);
  });

  it('createCreditNote failure uses error.response.data', async () => {
    invoiceApi.createCreditNote.mockRejectedValueOnce({
      response: { data: 'create failed' },
    });
    const store = makeStore();
    const result = await store.dispatch(createCreditNote({ invoiceId: 'inv-1', data: {} }));
    expect(result.type).toBe(createCreditNote.rejected.type);
    expect(result.payload).toBe('create failed');
    expect(store.getState().creditNote.error).toBe('create failed');
  });

  it('createCreditNote failure falls back to error.message', async () => {
    invoiceApi.createCreditNote.mockRejectedValueOnce(new Error('boom-create'));
    const store = makeStore();
    const result = await store.dispatch(createCreditNote({ invoiceId: 'inv-1', data: {} }));
    expect(result.payload).toBe('boom-create');
  });

  it('updateCreditNote success path replaces in store', async () => {
    invoiceApi.updateCreditNote.mockResolvedValueOnce({ data: { id: 'u1', amount: 7 } });
    const store = makeStore({
      ...initialCreditNoteState,
      creditNotes: [{ id: 'u1', amount: 1 }],
    });
    const result = await store.dispatch(updateCreditNote({ id: 'u1', data: { amount: 7 } }));
    expect(invoiceApi.updateCreditNote).toHaveBeenCalledWith('u1', { amount: 7 });
    expect(result.type).toBe(updateCreditNote.fulfilled.type);
    expect(store.getState().creditNote.creditNotes).toEqual([{ id: 'u1', amount: 7 }]);
  });

  it('updateCreditNote failure uses error.message fallback', async () => {
    invoiceApi.updateCreditNote.mockRejectedValueOnce(new Error('update boom'));
    const store = makeStore();
    const result = await store.dispatch(updateCreditNote({ id: 'u1', data: {} }));
    expect(result.type).toBe(updateCreditNote.rejected.type);
    expect(result.payload).toBe('update boom');
  });

  it('updateCreditNote failure uses error.response.data', async () => {
    invoiceApi.updateCreditNote.mockRejectedValueOnce({
      response: { data: { err: 'nope' } },
    });
    const store = makeStore();
    const result = await store.dispatch(updateCreditNote({ id: 'u1', data: {} }));
    expect(result.payload).toEqual({ err: 'nope' });
  });

  it('deleteCreditNote success path marks cancelled in store and returns id', async () => {
    invoiceApi.deleteCreditNote.mockResolvedValueOnce(undefined);
    const store = makeStore({
      ...initialCreditNoteState,
      creditNotes: [{ id: 'd1', status: 'active' }],
    });
    const result = await store.dispatch(deleteCreditNote('d1'));
    expect(invoiceApi.deleteCreditNote).toHaveBeenCalledWith('d1');
    expect(result.type).toBe(deleteCreditNote.fulfilled.type);
    expect(result.payload).toBe('d1');
    expect(store.getState().creditNote.creditNotes[0].status).toBe('cancelled');
  });

  it('deleteCreditNote failure uses error.message fallback', async () => {
    invoiceApi.deleteCreditNote.mockRejectedValueOnce(new Error('delete boom'));
    const store = makeStore();
    const result = await store.dispatch(deleteCreditNote('d1'));
    expect(result.type).toBe(deleteCreditNote.rejected.type);
    expect(result.payload).toBe('delete boom');
  });

  it('deleteCreditNote failure uses error.response.data', async () => {
    invoiceApi.deleteCreditNote.mockRejectedValueOnce({
      response: { data: 'delete err' },
    });
    const store = makeStore();
    const result = await store.dispatch(deleteCreditNote('d1'));
    expect(result.payload).toBe('delete err');
  });
});
