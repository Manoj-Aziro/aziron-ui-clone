import { describe, expect, it } from 'vitest';

import reducer, {
  approveInvoice,
  clearCurrentInvoice,
  clearFilters,
  createInvoice,
  deleteInvoice,
  fetchInvoice,
  fetchInvoices,
  finalizeInvoice,
  initialInvoiceState,
  lockInvoice,
  setCurrentInvoice,
  setFilters,
  setPage,
  setPageSize,
  setPagination,
  submitInvoice,
  unlockInvoice,
  updateInvoice,
  voidInvoice,
} from '../invoiceSlice';

describe('invoiceSlice', () => {
  it('handles basic reducers for filters, invoice and pagination', () => {
    let state = reducer(undefined, { type: '@@INIT' });

    state = reducer(state, setFilters({ status: 'open', division: 'A' }));
    expect(state.filters.status).toBe('open');

    state = reducer(state, clearFilters());
    expect(state.filters).toEqual(initialInvoiceState.filters);

    state = reducer(state, setCurrentInvoice({ id: 'inv-1' }));
    expect(state.currentInvoice.id).toBe('inv-1');

    state = reducer(state, clearCurrentInvoice());
    expect(state.currentInvoice).toBeNull();

    state = reducer(state, setPagination({ total: 100, page: 3 }));
    expect(state.pagination.total).toBe(100);
    expect(state.pagination.page).toBe(3);

    state = reducer(state, setPage(5));
    expect(state.pagination.page).toBe(5);

    state = reducer(state, setPageSize(50));
    expect(state.pagination.limit).toBe(50);
    expect(state.pagination.page).toBe(1);
  });

  it('handles fetchInvoices pending/fulfilled/rejected with pagination coercion', () => {
    let state = reducer(undefined, fetchInvoices.pending('req', { page: '2', limit: '10' }));
    expect(state.loading).toBe(true);

    state = reducer(
      state,
      fetchInvoices.fulfilled(
        {
          data: [{ id: '1' }],
          pagination: { page: '3', total_items: '42', page_count: '5' },
        },
        'req',
        { page: '2', limit: '10' }
      )
    );

    expect(state.loading).toBe(false);
    expect(state.invoices).toEqual([{ id: '1' }]);
    expect(state.pagination).toEqual(
      expect.objectContaining({ page: 3, limit: 10, total: 42, totalPages: 5 })
    );

    state = reducer(state, fetchInvoices.rejected(null, 'req', {}, 'failed'));
    expect(state.error).toBe('failed');
    expect(state.loading).toBe(false);
  });

  it('handles fetch/create/update lifecycle reducers', () => {
    let state = reducer(undefined, fetchInvoice.pending('a', 'inv1'));
    state = reducer(state, fetchInvoice.fulfilled({ data: { id: 'inv1' } }, 'a', 'inv1'));
    expect(state.currentInvoice.id).toBe('inv1');

    state = reducer(state, createInvoice.pending('b', { amount: 1 }));
    state = reducer(state, createInvoice.fulfilled({ data: { id: 'inv2' } }, 'b', { amount: 1 }));
    expect(state.currentInvoice.id).toBe('inv2');

    state = reducer(state, updateInvoice.pending('c', { id: 'inv2', data: { amount: 2 } }));
    state = reducer(
      state,
      updateInvoice.fulfilled({ data: { id: 'inv2', amount: 2 } }, 'c', {
        id: 'inv2',
        data: { amount: 2 },
      })
    );
    expect(state.currentInvoice.amount).toBe(2);

    state = reducer(state, updateInvoice.rejected(null, 'c', {}, 'update failed'));
    expect(state.error).toBe('update failed');
  });

  it('handles delete and workflow fulfilled updates', () => {
    let state = {
      ...initialInvoiceState,
      invoices: [{ id: 'inv1' }, { id: 'inv2' }],
      currentInvoice: { id: 'inv1', status: 'draft' },
    };

    state = reducer(state, deleteInvoice.pending('d', 'inv1'));
    state = reducer(state, deleteInvoice.fulfilled('inv1', 'd', 'inv1'));
    expect(state.invoices).toEqual([{ id: 'inv2' }]);

    state = reducer(state, lockInvoice.pending('l', { id: 'inv2', data: {} }));
    state = reducer(
      state,
      lockInvoice.fulfilled({ data: { id: 'inv2', status: 'locked' } }, 'l', {
        id: 'inv2',
        data: {},
      })
    );
    expect(state.currentInvoice.status).toBe('locked');

    state = reducer(
      state,
      unlockInvoice.fulfilled({ data: { id: 'inv2', status: 'open' } }, 'u', {
        id: 'inv2',
        data: {},
      })
    );
    expect(state.currentInvoice.status).toBe('open');

    state = reducer(
      state,
      submitInvoice.fulfilled({ data: { id: 'inv2', status: 'submitted' } }, 's', 'inv2')
    );
    state = reducer(
      state,
      approveInvoice.fulfilled({ data: { id: 'inv2', status: 'approved' } }, 'a', 'inv2')
    );
    state = reducer(
      state,
      finalizeInvoice.fulfilled({ data: { id: 'inv2', status: 'finalized' } }, 'f', 'inv2')
    );
    state = reducer(
      state,
      voidInvoice.fulfilled({ data: { id: 'inv2', status: 'voided' } }, 'v', 'inv2')
    );

    expect(state.currentInvoice.status).toBe('voided');
  });
});
