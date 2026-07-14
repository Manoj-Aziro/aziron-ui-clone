import { describe, expect, it, vi, beforeEach } from 'vitest';

const { invoiceApiMock } = vi.hoisted(() => ({
  invoiceApiMock: {
    getPayments: vi.fn(),
    getPayment: vi.fn(),
    recordPayment: vi.fn(),
    allocatePayment: vi.fn(),
    reversePayment: vi.fn(),
    updatePayment: vi.fn(),
    deletePayment: vi.fn(),
    getAdvancePayments: vi.fn(),
  },
}));

vi.mock('@/services/invoiceApiService', () => invoiceApiMock);

import reducer, {
  initialPaymentState,
  fetchPayments,
  fetchPayment,
  recordPayment,
  allocatePayment,
  reversePayment,
  updatePayment,
  deletePayment,
  fetchAdvancePayments,
  setCurrentPayment,
  clearCurrentPayment,
  setPagination,
  setPage,
  setPageSize,
} from '../paymentSlice';

describe('paymentSlice reducer', () => {
  it('returns the initial state', () => {
    const state = reducer(undefined, { type: '@@INIT' });
    expect(state).toEqual(initialPaymentState);
  });

  it('handles sync reducers', () => {
    let state = reducer(undefined, setCurrentPayment({ id: 'p1' }));
    expect(state.currentPayment).toEqual({ id: 'p1' });

    state = reducer(state, clearCurrentPayment());
    expect(state.currentPayment).toBeNull();

    state = reducer(state, setPagination({ total: 99 }));
    expect(state.pagination.total).toBe(99);
    expect(state.pagination.page).toBe(1);

    state = reducer(state, setPage(5));
    expect(state.pagination.page).toBe(5);

    state = reducer(state, setPageSize(25));
    expect(state.pagination.limit).toBe(25);
    expect(state.pagination.page).toBe(1);
  });

  it('handles fetchPayments lifecycle (pending/fulfilled/rejected)', () => {
    let state = reducer(undefined, fetchPayments.pending('', {}));
    expect(state.loading).toBe(true);
    expect(state.error).toBeNull();

    state = reducer(
      state,
      fetchPayments.fulfilled({ data: [{ id: 'p1' }], pagination: { total: 1 } }, '', {})
    );
    expect(state.loading).toBe(false);
    expect(state.payments).toEqual([{ id: 'p1' }]);
    expect(state.pagination.total).toBe(1);

    state = reducer(state, fetchPayments.rejected(null, '', {}, 'boom'));
    expect(state.loading).toBe(false);
    expect(state.error).toBe('boom');
  });

  it('uses fallback empty/pagination when fulfilled payload lacks data', () => {
    const state = reducer(undefined, fetchPayments.fulfilled({}, '', {}));
    expect(state.payments).toEqual([]);
    expect(state.pagination).toEqual(initialPaymentState.pagination);
  });

  it('handles fetchPayment/record/update/delete/allocate/reverse/advance', () => {
    let state = reducer(undefined, fetchPayment.fulfilled({ data: { id: 'p1' } }, '', 'p1'));
    expect(state.currentPayment).toEqual({ id: 'p1' });

    state = reducer(state, recordPayment.fulfilled({ data: { id: 'p2' } }, '', {}));
    expect(state.payments[0].id).toBe('p2');

    state = reducer(state, updatePayment.fulfilled({ data: { id: 'p2', amount: 5 } }, '', {}));
    expect(state.payments.find((p) => p.id === 'p2').amount).toBe(5);

    // update with missing payload data — no-op branch
    state = reducer(state, updatePayment.fulfilled({}, '', {}));
    expect(state.payments.find((p) => p.id === 'p2').amount).toBe(5);

    // update for an id not present — findIndex returns -1
    state = reducer(state, updatePayment.fulfilled({ data: { id: 'nope' } }, '', {}));
    expect(state.payments.some((p) => p.id === 'nope')).toBe(false);

    state = reducer(
      state,
      allocatePayment.fulfilled({ data: { id: 'p2', allocated: true } }, '', {})
    );
    expect(state.currentPayment.allocated).toBe(true);

    state = reducer(
      state,
      reversePayment.fulfilled({ data: { id: 'p2', reversed: true } }, '', {})
    );
    expect(state.currentPayment.reversed).toBe(true);

    state = reducer(state, fetchAdvancePayments.fulfilled({ data: [{ id: 'a1' }] }, '', 'c'));
    expect(state.advancePayments).toEqual([{ id: 'a1' }]);

    // advance fallback empty branch
    state = reducer(state, fetchAdvancePayments.fulfilled({}, '', 'c'));
    expect(state.advancePayments).toEqual([]);

    state = reducer(state, deletePayment.fulfilled('p2', '', 'p2'));
    expect(state.payments.some((p) => p.id === 'p2')).toBe(false);
  });
});

describe('paymentSlice thunks', () => {
  const dispatch = vi.fn();
  const getState = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetchPayments fulfilled returns service response', async () => {
    invoiceApiMock.getPayments.mockResolvedValue({ data: [{ id: 'x' }] });
    const result = await fetchPayments({ page: 1 })(dispatch, getState, undefined);
    expect(invoiceApiMock.getPayments).toHaveBeenCalledWith({ page: 1 });
    expect(result.type).toBe(fetchPayments.fulfilled.type);
    expect(result.payload).toEqual({ data: [{ id: 'x' }] });
  });

  it('fetchPayments rejected uses error.response.data', async () => {
    invoiceApiMock.getPayments.mockRejectedValue({ response: { data: 'server-error' } });
    const result = await fetchPayments({})(dispatch, getState, undefined);
    expect(result.type).toBe(fetchPayments.rejected.type);
    expect(result.payload).toBe('server-error');
  });

  it('fetchPayments rejected falls back to error.message', async () => {
    invoiceApiMock.getPayments.mockRejectedValue(new Error('network down'));
    const result = await fetchPayments({})(dispatch, getState, undefined);
    expect(result.payload).toBe('network down');
  });

  it('fetchPayment passes id through', async () => {
    invoiceApiMock.getPayment.mockResolvedValue({ data: { id: 'p' } });
    await fetchPayment('p')(dispatch, getState, undefined);
    expect(invoiceApiMock.getPayment).toHaveBeenCalledWith('p');
  });

  it('recordPayment forwards data', async () => {
    invoiceApiMock.recordPayment.mockResolvedValue({ data: {} });
    await recordPayment({ amount: 1 })(dispatch, getState, undefined);
    expect(invoiceApiMock.recordPayment).toHaveBeenCalledWith({ amount: 1 });
  });

  it('allocatePayment forwards id and allocations', async () => {
    invoiceApiMock.allocatePayment.mockResolvedValue({ data: {} });
    await allocatePayment({ id: 'p1', allocations: [1] })(dispatch, getState, undefined);
    expect(invoiceApiMock.allocatePayment).toHaveBeenCalledWith('p1', [1]);
  });

  it('reversePayment forwards id and reason', async () => {
    invoiceApiMock.reversePayment.mockResolvedValue({ data: {} });
    await reversePayment({ id: 'p1', reason: 'dup' })(dispatch, getState, undefined);
    expect(invoiceApiMock.reversePayment).toHaveBeenCalledWith('p1', 'dup');
  });

  it('updatePayment forwards id and data', async () => {
    invoiceApiMock.updatePayment.mockResolvedValue({ data: {} });
    await updatePayment({ id: 'p1', data: { x: 1 } })(dispatch, getState, undefined);
    expect(invoiceApiMock.updatePayment).toHaveBeenCalledWith('p1', { x: 1 });
  });

  it('deletePayment returns the id on success', async () => {
    invoiceApiMock.deletePayment.mockResolvedValue(undefined);
    const result = await deletePayment('p1')(dispatch, getState, undefined);
    expect(invoiceApiMock.deletePayment).toHaveBeenCalledWith('p1');
    expect(result.payload).toBe('p1');
  });

  it('deletePayment rejected returns error data', async () => {
    invoiceApiMock.deletePayment.mockRejectedValue({ response: { data: 'denied' } });
    const result = await deletePayment('p1')(dispatch, getState, undefined);
    expect(result.type).toBe(deletePayment.rejected.type);
    expect(result.payload).toBe('denied');
  });

  it('fetchAdvancePayments forwards customerId', async () => {
    invoiceApiMock.getAdvancePayments.mockResolvedValue({ data: [] });
    await fetchAdvancePayments('cust-1')(dispatch, getState, undefined);
    expect(invoiceApiMock.getAdvancePayments).toHaveBeenCalledWith('cust-1');
  });

  it('every thunk maps rejections via response.data and message fallbacks', async () => {
    const cases = [
      [() => fetchPayment('p')(dispatch, getState), invoiceApiMock.getPayment],
      [() => recordPayment({})(dispatch, getState), invoiceApiMock.recordPayment],
      [
        () => allocatePayment({ id: 'p', allocations: [] })(dispatch, getState),
        invoiceApiMock.allocatePayment,
      ],
      [
        () => reversePayment({ id: 'p', reason: 'r' })(dispatch, getState),
        invoiceApiMock.reversePayment,
      ],
      [
        () => updatePayment({ id: 'p', data: {} })(dispatch, getState),
        invoiceApiMock.updatePayment,
      ],
      [() => fetchAdvancePayments('c')(dispatch, getState), invoiceApiMock.getAdvancePayments],
    ];

    for (const [invoke, mockFn] of cases) {
      mockFn.mockRejectedValueOnce({ response: { data: 'data-err' } });
      const r1 = await invoke();
      expect(r1.payload).toBe('data-err');

      mockFn.mockRejectedValueOnce(new Error('msg-err'));
      const r2 = await invoke();
      expect(r2.payload).toBe('msg-err');
    }
  });
});
