import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getCreditNotesByInvoice: vi.fn(),
  createCreditNote: vi.fn(),
  updateCreditNote: vi.fn(),
  deleteCreditNote: vi.fn(),
}));

vi.mock('@/services/invoiceApiService', () => ({
  getCreditNotesByInvoice: (...a) => mocks.getCreditNotesByInvoice(...a),
  createCreditNote: (...a) => mocks.createCreditNote(...a),
  updateCreditNote: (...a) => mocks.updateCreditNote(...a),
  deleteCreditNote: (...a) => mocks.deleteCreditNote(...a),
}));

import creditNoteReducer, {
  initialCreditNoteState,
  clearCreditNotes,
  fetchCreditNotesByInvoice,
  createCreditNote,
  updateCreditNote,
  deleteCreditNote,
} from '../creditNoteSlice';

const dispatch = vi.fn();
const noopGetState = () => ({});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('creditNoteSlice — initial state & clear reducer', () => {
  it('returns the initial state', () => {
    expect(creditNoteReducer(undefined, { type: '@@INIT' })).toEqual(initialCreditNoteState);
  });

  it('clears credit notes and error', () => {
    const seeded = { ...initialCreditNoteState, creditNotes: [{ id: 'c1' }], error: 'x' };
    const state = creditNoteReducer(seeded, clearCreditNotes());
    expect(state.creditNotes).toEqual([]);
    expect(state.error).toBeNull();
  });
});

describe('creditNoteSlice — fetchCreditNotesByInvoice thunk', () => {
  it('resolves with the response', async () => {
    mocks.getCreditNotesByInvoice.mockResolvedValue({ data: [{ id: 'c1' }] });
    const action = await fetchCreditNotesByInvoice('inv-1')(dispatch, noopGetState, undefined);
    expect(action.type).toBe('creditNote/fetchCreditNotesByInvoice/fulfilled');
    expect(mocks.getCreditNotesByInvoice).toHaveBeenCalledWith('inv-1');
  });

  it('rejects with response.data', async () => {
    mocks.getCreditNotesByInvoice.mockRejectedValue({ response: { data: { e: 1 } } });
    const action = await fetchCreditNotesByInvoice('inv-1')(dispatch, noopGetState, undefined);
    expect(action.payload).toEqual({ e: 1 });
  });

  it('rejects with error.message', async () => {
    mocks.getCreditNotesByInvoice.mockRejectedValue(new Error('boom'));
    const action = await fetchCreditNotesByInvoice('inv-1')(dispatch, noopGetState, undefined);
    expect(action.payload).toBe('boom');
  });
});

describe('creditNoteSlice — fetch reducer cases', () => {
  it('handles pending/fulfilled (with & without pagination)/rejected', () => {
    let state = creditNoteReducer(undefined, fetchCreditNotesByInvoice.pending('', 'inv'));
    expect(state.loading).toBe(true);

    state = creditNoteReducer(
      state,
      fetchCreditNotesByInvoice.fulfilled(
        { data: [{ id: 'c1' }], pagination: { page: 2 } },
        '',
        'inv'
      )
    );
    expect(state.loading).toBe(false);
    expect(state.creditNotes).toEqual([{ id: 'c1' }]);
    expect(state.pagination.page).toBe(2);

    // fulfilled without data/pagination falls back to defaults
    const fallback = creditNoteReducer(
      undefined,
      fetchCreditNotesByInvoice.fulfilled({}, '', 'inv')
    );
    expect(fallback.creditNotes).toEqual([]);
    expect(fallback.pagination).toEqual(initialCreditNoteState.pagination);

    state = creditNoteReducer(state, fetchCreditNotesByInvoice.rejected(null, '', 'inv', 'err'));
    expect(state.error).toBe('err');
    expect(state.loading).toBe(false);
  });
});

describe('creditNoteSlice — createCreditNote thunk + reducer', () => {
  it('resolves and unshifts the new credit note', async () => {
    mocks.createCreditNote.mockResolvedValue({ data: { id: 'c2' } });
    const action = await createCreditNote({ invoiceId: 'inv', data: { amount: 5 } })(
      dispatch,
      noopGetState,
      undefined
    );
    expect(mocks.createCreditNote).toHaveBeenCalledWith('inv', { amount: 5 });
    const state = creditNoteReducer(
      { ...initialCreditNoteState, creditNotes: [{ id: 'c1' }] },
      action
    );
    expect(state.creditNotes[0].id).toBe('c2');
  });

  it('does not unshift when payload has no data', () => {
    const state = creditNoteReducer(
      { ...initialCreditNoteState, creditNotes: [{ id: 'c1' }] },
      createCreditNote.fulfilled({}, '', {})
    );
    expect(state.creditNotes).toEqual([{ id: 'c1' }]);
  });

  it('rejected sets error', async () => {
    mocks.createCreditNote.mockRejectedValue({ response: { data: 'create err' } });
    const action = await createCreditNote({ invoiceId: 'inv', data: {} })(
      dispatch,
      noopGetState,
      undefined
    );
    const state = creditNoteReducer(undefined, action);
    expect(state.error).toBe('create err');
  });
});

describe('creditNoteSlice — updateCreditNote thunk + reducer', () => {
  it('resolves and replaces the matching credit note', async () => {
    mocks.updateCreditNote.mockResolvedValue({ data: { id: 'c1', status: 'ok' } });
    const action = await updateCreditNote({ id: 'c1', data: { status: 'ok' } })(
      dispatch,
      noopGetState,
      undefined
    );
    expect(mocks.updateCreditNote).toHaveBeenCalledWith('c1', { status: 'ok' });
    const state = creditNoteReducer(
      { ...initialCreditNoteState, creditNotes: [{ id: 'c1', status: 'pending' }] },
      action
    );
    expect(state.creditNotes[0].status).toBe('ok');
  });

  it('does nothing when no matching id', () => {
    const seeded = { ...initialCreditNoteState, creditNotes: [{ id: 'c1' }] };
    const state = creditNoteReducer(
      seeded,
      updateCreditNote.fulfilled({ data: { id: 'zzz' } }, '', {})
    );
    expect(state.creditNotes).toEqual([{ id: 'c1' }]);
  });

  it('does nothing when payload has no data', () => {
    const seeded = { ...initialCreditNoteState, creditNotes: [{ id: 'c1' }] };
    const state = creditNoteReducer(seeded, updateCreditNote.fulfilled({}, '', {}));
    expect(state.creditNotes).toEqual([{ id: 'c1' }]);
  });

  it('rejects with message', async () => {
    mocks.updateCreditNote.mockRejectedValue(new Error('upd err'));
    const action = await updateCreditNote({ id: 'c1', data: {} })(
      dispatch,
      noopGetState,
      undefined
    );
    expect(action.payload).toBe('upd err');
  });
});

describe('creditNoteSlice — deleteCreditNote thunk + reducer', () => {
  it('resolves with the id and marks the note cancelled', async () => {
    mocks.deleteCreditNote.mockResolvedValue(undefined);
    const action = await deleteCreditNote('c1')(dispatch, noopGetState, undefined);
    expect(action.payload).toBe('c1');
    const state = creditNoteReducer(
      { ...initialCreditNoteState, creditNotes: [{ id: 'c1', status: 'active' }] },
      action
    );
    expect(state.creditNotes[0].status).toBe('cancelled');
  });

  it('does nothing when id not found', () => {
    const seeded = { ...initialCreditNoteState, creditNotes: [{ id: 'c1' }] };
    const state = creditNoteReducer(seeded, deleteCreditNote.fulfilled('zzz', '', 'zzz'));
    expect(state.creditNotes).toEqual([{ id: 'c1' }]);
  });

  it('rejects with message', async () => {
    mocks.deleteCreditNote.mockRejectedValue(new Error('del err'));
    const action = await deleteCreditNote('c1')(dispatch, noopGetState, undefined);
    expect(action.payload).toBe('del err');
  });
});
