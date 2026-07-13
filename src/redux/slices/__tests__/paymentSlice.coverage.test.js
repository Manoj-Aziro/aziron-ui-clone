import { configureStore } from '@reduxjs/toolkit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Mock the API service so we can drive thunk success/error paths.
vi.mock('@/services/invoiceApiService', () => ({
  getPayments: vi.fn(),
  getPayment: vi.fn(),
  recordPayment: vi.fn(),
  allocatePayment: vi.fn(),
  reversePayment: vi.fn(),
  updatePayment: vi.fn(),
  deletePayment: vi.fn(),
  getAdvancePayments: vi.fn(),
}));

import * as invoiceApi from '@/services/invoiceApiService';
import paymentReducer, {
  allocatePayment,
  clearCurrentPayment,
  deletePayment,
  fetchAdvancePayments,
  fetchPayment,
  fetchPayments,
  initialPaymentState,
  recordPayment,
  reversePayment,
  setCurrentPayment,
  setPage,
  setPageSize,
  setPagination,
  updatePayment,
} from '../paymentSlice';

const makeStore = (preloadedState) =>
  configureStore({
    reducer: { payment: paymentReducer },
    preloadedState: preloadedState ? { payment: preloadedState } : undefined,
  });

afterEach(() => {
  vi.clearAllMocks();
});

describe('paymentSlice initial state + plain reducers', () => {
  it('returns the initial state for an unknown action', () => {
    const state = paymentReducer(undefined, { type: '@@INIT' });
    expect(state).toEqual(initialPaymentState);
    expect(state.payments).toEqual([]);
    expect(state.currentPayment).toBeNull();
    expect(state.advancePayments).toEqual([]);
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.pagination).toEqual({ page: 1, limit: 50, total: 0, totalPages: 0 });
  });

  it('setCurrentPayment sets the current payment', () => {
    const state = paymentReducer(undefined, setCurrentPayment({ id: 'p-1' }));
    expect(state.currentPayment).toEqual({ id: 'p-1' });
  });

  it('clearCurrentPayment resets the current payment to null', () => {
    const seeded = { ...initialPaymentState, currentPayment: { id: 'p-1' } };
    const state = paymentReducer(seeded, clearCurrentPayment());
    expect(state.currentPayment).toBeNull();
  });

  it('setPagination merges partial pagination into existing pagination', () => {
    const state = paymentReducer(undefined, setPagination({ total: 100, totalPages: 2 }));
    expect(state.pagination).toEqual({ page: 1, limit: 50, total: 100, totalPages: 2 });
  });

  it('setPage updates only the page field', () => {
    const state = paymentReducer(undefined, setPage(4));
    expect(state.pagination.page).toBe(4);
    expect(state.pagination.limit).toBe(50);
  });

  it('setPageSize updates limit and resets page to 1', () => {
    const seeded = {
      ...initialPaymentState,
      pagination: { ...initialPaymentState.pagination, page: 7 },
    };
    const state = paymentReducer(seeded, setPageSize(25));
    expect(state.pagination.limit).toBe(25);
    expect(state.pagination.page).toBe(1);
  });
});

describe('paymentSlice async thunks - success paths', () => {
  let store;
  beforeEach(() => {
    store = makeStore();
  });

  it('fetchPayments fulfilled stores payments and pagination', async () => {
    const response = {
      data: [{ id: 'pay-1' }],
      pagination: { page: 2, limit: 10, total: 1, totalPages: 1 },
    };
    invoiceApi.getPayments.mockResolvedValue(response);

    const result = await store.dispatch(fetchPayments({ page: 2, limit: 10 }));

    expect(invoiceApi.getPayments).toHaveBeenCalledWith({ page: 2, limit: 10 });
    expect(result.type).toBe('payment/fetchPayments/fulfilled');
    expect(result.payload).toEqual(response);
    const state = store.getState().payment;
    expect(state.loading).toBe(false);
    expect(state.payments).toEqual([{ id: 'pay-1' }]);
    expect(state.pagination).toEqual(response.pagination);
  });

  it('fetchPayments fulfilled falls back to defaults when payload omits data/pagination', async () => {
    invoiceApi.getPayments.mockResolvedValue({});

    await store.dispatch(fetchPayments());

    const state = store.getState().payment;
    expect(state.payments).toEqual([]);
    expect(state.pagination).toEqual(initialPaymentState.pagination);
  });

  it('fetchPayments pending sets loading true and clears error', () => {
    const seeded = { ...initialPaymentState, error: 'boom' };
    const state = paymentReducer(seeded, { type: fetchPayments.pending.type });
    expect(state.loading).toBe(true);
    expect(state.error).toBeNull();
  });

  it('fetchPayment fulfilled sets currentPayment from payload data', async () => {
    invoiceApi.getPayment.mockResolvedValue({ data: { id: 'pay-9' } });

    const result = await store.dispatch(fetchPayment('pay-9'));

    expect(invoiceApi.getPayment).toHaveBeenCalledWith('pay-9');
    expect(result.type).toBe('payment/fetchPayment/fulfilled');
    expect(store.getState().payment.currentPayment).toEqual({ id: 'pay-9' });
  });

  it('recordPayment fulfilled unshifts new payment to the list', async () => {
    store = makeStore({ ...initialPaymentState, payments: [{ id: 'old' }] });
    invoiceApi.recordPayment.mockResolvedValue({ data: { id: 'new' } });

    const result = await store.dispatch(recordPayment({ amount: 100 }));

    expect(invoiceApi.recordPayment).toHaveBeenCalledWith({ amount: 100 });
    expect(result.type).toBe('payment/recordPayment/fulfilled');
    expect(store.getState().payment.payments).toEqual([{ id: 'new' }, { id: 'old' }]);
  });

  it('updatePayment fulfilled replaces the matching payment', async () => {
    store = makeStore({
      ...initialPaymentState,
      payments: [
        { id: 'a', amount: 1 },
        { id: 'b', amount: 2 },
      ],
    });
    invoiceApi.updatePayment.mockResolvedValue({ data: { id: 'b', amount: 99 } });

    const result = await store.dispatch(updatePayment({ id: 'b', data: { amount: 99 } }));

    expect(invoiceApi.updatePayment).toHaveBeenCalledWith('b', { amount: 99 });
    expect(result.type).toBe('payment/updatePayment/fulfilled');
    expect(store.getState().payment.payments).toEqual([
      { id: 'a', amount: 1 },
      { id: 'b', amount: 99 },
    ]);
  });

  it('updatePayment fulfilled is a no-op when the id is not found', async () => {
    store = makeStore({ ...initialPaymentState, payments: [{ id: 'a', amount: 1 }] });
    invoiceApi.updatePayment.mockResolvedValue({ data: { id: 'missing', amount: 5 } });

    await store.dispatch(updatePayment({ id: 'missing', data: { amount: 5 } }));

    expect(store.getState().payment.payments).toEqual([{ id: 'a', amount: 1 }]);
  });

  it('updatePayment fulfilled with falsy data leaves payments unchanged', async () => {
    store = makeStore({ ...initialPaymentState, payments: [{ id: 'a' }] });
    invoiceApi.updatePayment.mockResolvedValue({ data: null });

    await store.dispatch(updatePayment({ id: 'a', data: {} }));

    expect(store.getState().payment.payments).toEqual([{ id: 'a' }]);
  });

  it('deletePayment fulfilled removes the payment by id', async () => {
    store = makeStore({
      ...initialPaymentState,
      payments: [{ id: 'a' }, { id: 'b' }],
    });
    invoiceApi.deletePayment.mockResolvedValue(undefined);

    const result = await store.dispatch(deletePayment('a'));

    expect(invoiceApi.deletePayment).toHaveBeenCalledWith('a');
    expect(result.type).toBe('payment/deletePayment/fulfilled');
    expect(result.payload).toBe('a');
    expect(store.getState().payment.payments).toEqual([{ id: 'b' }]);
  });

  it('allocatePayment fulfilled sets currentPayment', async () => {
    invoiceApi.allocatePayment.mockResolvedValue({ data: { id: 'p-1', allocated: true } });

    const result = await store.dispatch(
      allocatePayment({ id: 'p-1', allocations: [{ invoiceId: 'i-1' }] })
    );

    expect(invoiceApi.allocatePayment).toHaveBeenCalledWith('p-1', [{ invoiceId: 'i-1' }]);
    expect(result.type).toBe('payment/allocatePayment/fulfilled');
    expect(store.getState().payment.currentPayment).toEqual({ id: 'p-1', allocated: true });
  });

  it('reversePayment fulfilled sets currentPayment', async () => {
    invoiceApi.reversePayment.mockResolvedValue({ data: { id: 'p-1', reversed: true } });

    const result = await store.dispatch(reversePayment({ id: 'p-1', reason: 'mistake' }));

    expect(invoiceApi.reversePayment).toHaveBeenCalledWith('p-1', 'mistake');
    expect(result.type).toBe('payment/reversePayment/fulfilled');
    expect(store.getState().payment.currentPayment).toEqual({ id: 'p-1', reversed: true });
  });

  it('fetchAdvancePayments fulfilled stores advance payments', async () => {
    invoiceApi.getAdvancePayments.mockResolvedValue({ data: [{ id: 'adv-1' }] });

    const result = await store.dispatch(fetchAdvancePayments('cust-1'));

    expect(invoiceApi.getAdvancePayments).toHaveBeenCalledWith('cust-1');
    expect(result.type).toBe('payment/fetchAdvancePayments/fulfilled');
    expect(store.getState().payment.advancePayments).toEqual([{ id: 'adv-1' }]);
  });

  it('fetchAdvancePayments fulfilled falls back to [] when data is missing', async () => {
    invoiceApi.getAdvancePayments.mockResolvedValue({});

    await store.dispatch(fetchAdvancePayments('cust-1'));

    expect(store.getState().payment.advancePayments).toEqual([]);
  });
});

describe('paymentSlice async thunks - error paths (rejectWithValue)', () => {
  let store;
  beforeEach(() => {
    store = makeStore();
  });

  it('fetchPayments rejected sets error from error.response.data', async () => {
    invoiceApi.getPayments.mockRejectedValue({ response: { data: { message: 'nope' } } });

    const result = await store.dispatch(fetchPayments());

    expect(result.type).toBe('payment/fetchPayments/rejected');
    expect(result.payload).toEqual({ message: 'nope' });
    const state = store.getState().payment;
    expect(state.loading).toBe(false);
    expect(state.error).toEqual({ message: 'nope' });
  });

  it('fetchPayments rejected falls back to error.message when no response.data', async () => {
    invoiceApi.getPayments.mockRejectedValue(new Error('network down'));

    const result = await store.dispatch(fetchPayments());

    expect(result.type).toBe('payment/fetchPayments/rejected');
    expect(result.payload).toBe('network down');
    expect(store.getState().payment.error).toBe('network down');
  });

  it('fetchPayment rejected uses rejectWithValue', async () => {
    invoiceApi.getPayment.mockRejectedValue(new Error('not found'));
    const result = await store.dispatch(fetchPayment('x'));
    expect(result.type).toBe('payment/fetchPayment/rejected');
    expect(result.payload).toBe('not found');
  });

  it('recordPayment rejected uses rejectWithValue', async () => {
    invoiceApi.recordPayment.mockRejectedValue({ response: { data: 'bad-record' } });
    const result = await store.dispatch(recordPayment({}));
    expect(result.type).toBe('payment/recordPayment/rejected');
    expect(result.payload).toBe('bad-record');
  });

  it('allocatePayment rejected uses rejectWithValue', async () => {
    invoiceApi.allocatePayment.mockRejectedValue(new Error('alloc-fail'));
    const result = await store.dispatch(allocatePayment({ id: 'p', allocations: [] }));
    expect(result.type).toBe('payment/allocatePayment/rejected');
    expect(result.payload).toBe('alloc-fail');
  });

  it('reversePayment rejected uses rejectWithValue', async () => {
    invoiceApi.reversePayment.mockRejectedValue(new Error('reverse-fail'));
    const result = await store.dispatch(reversePayment({ id: 'p', reason: 'r' }));
    expect(result.type).toBe('payment/reversePayment/rejected');
    expect(result.payload).toBe('reverse-fail');
  });

  it('updatePayment rejected uses rejectWithValue', async () => {
    invoiceApi.updatePayment.mockRejectedValue(new Error('update-fail'));
    const result = await store.dispatch(updatePayment({ id: 'p', data: {} }));
    expect(result.type).toBe('payment/updatePayment/rejected');
    expect(result.payload).toBe('update-fail');
  });

  it('deletePayment rejected uses rejectWithValue', async () => {
    invoiceApi.deletePayment.mockRejectedValue(new Error('delete-fail'));
    const result = await store.dispatch(deletePayment('p'));
    expect(result.type).toBe('payment/deletePayment/rejected');
    expect(result.payload).toBe('delete-fail');
  });

  it('fetchAdvancePayments rejected uses rejectWithValue', async () => {
    invoiceApi.getAdvancePayments.mockRejectedValue(new Error('adv-fail'));
    const result = await store.dispatch(fetchAdvancePayments('cust'));
    expect(result.type).toBe('payment/fetchAdvancePayments/rejected');
    expect(result.payload).toBe('adv-fail');
  });
});
