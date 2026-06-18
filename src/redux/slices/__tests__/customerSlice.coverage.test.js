import { configureStore } from '@reduxjs/toolkit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Mock the invoice API service used by the thunks.
vi.mock('@/services/invoiceApiService', () => ({
  getCustomers: vi.fn(),
  getCustomer: vi.fn(),
  createCustomer: vi.fn(),
  updateCustomer: vi.fn(),
  deleteCustomer: vi.fn(),
}));

import * as invoiceApi from '@/services/invoiceApiService';
import reducer, {
  initialCustomerState,
  setCurrentCustomer,
  clearCurrentCustomer,
  setPagination,
  setPage,
  setPageSize,
  fetchCustomers,
  fetchAllCustomers,
  fetchCustomer,
  createCustomer,
  updateCustomer,
  deleteCustomer,
} from '../customerSlice';

const makeStore = (preloadedState) =>
  configureStore({
    reducer: { customer: reducer },
    preloadedState: preloadedState ? { customer: preloadedState } : undefined,
  });

afterEach(() => {
  vi.clearAllMocks();
});

describe('customerSlice synchronous reducers', () => {
  it('returns the initial state', () => {
    const state = reducer(undefined, { type: '@@INIT' });
    expect(state).toEqual(initialCustomerState);
    expect(state.pagination).toEqual({ page: 1, limit: 25, total: 0, totalPages: 0 });
  });

  it('setCurrentCustomer / clearCurrentCustomer', () => {
    let state = reducer(undefined, setCurrentCustomer({ id: 'c1', name: 'Acme' }));
    expect(state.currentCustomer).toEqual({ id: 'c1', name: 'Acme' });

    state = reducer(state, clearCurrentCustomer());
    expect(state.currentCustomer).toBeNull();
  });

  it('setPagination merges pagination', () => {
    const state = reducer(undefined, setPagination({ total: 200, page: 4 }));
    expect(state.pagination.total).toBe(200);
    expect(state.pagination.page).toBe(4);
    expect(state.pagination.limit).toBe(25);
  });

  it('setPage sets the page', () => {
    const state = reducer(undefined, setPage(7));
    expect(state.pagination.page).toBe(7);
  });

  it('setPageSize sets limit and resets page to 1', () => {
    const start = reducer(undefined, setPage(9));
    const state = reducer(start, setPageSize(50));
    expect(state.pagination.limit).toBe(50);
    expect(state.pagination.page).toBe(1);
  });
});

describe('customerSlice fetchCustomers extra reducers', () => {
  it('pending sets loading true and clears error', () => {
    const prev = { ...initialCustomerState, error: 'boom' };
    const state = reducer(prev, fetchCustomers.pending('req'));
    expect(state.loading).toBe(true);
    expect(state.error).toBeNull();
  });

  it('fulfilled stores data and merges pagination when provided', () => {
    const payload = {
      data: [{ id: 'c1' }, { id: 'c2' }],
      pagination: { total: 2, totalPages: 1, page: 1 },
    };
    const state = reducer(initialCustomerState, fetchCustomers.fulfilled(payload, 'req'));
    expect(state.loading).toBe(false);
    expect(state.customers).toEqual(payload.data);
    expect(state.pagination.total).toBe(2);
    expect(state.pagination.totalPages).toBe(1);
  });

  it('fulfilled with no data and no pagination defaults customers to []', () => {
    const state = reducer(initialCustomerState, fetchCustomers.fulfilled({}, 'req'));
    expect(state.customers).toEqual([]);
    expect(state.pagination).toEqual(initialCustomerState.pagination);
  });

  it('rejected sets loading false and stores error payload', () => {
    const state = reducer(
      { ...initialCustomerState, loading: true },
      fetchCustomers.rejected(new Error('x'), 'req', undefined, { message: 'nope' })
    );
    expect(state.loading).toBe(false);
    expect(state.error).toEqual({ message: 'nope' });
  });
});

describe('customerSlice fetchCustomer extra reducer', () => {
  it('fulfilled sets currentCustomer to payload.data', () => {
    const state = reducer(
      initialCustomerState,
      fetchCustomer.fulfilled({ data: { id: 'c9', name: 'Z' } }, 'req', 'c9')
    );
    expect(state.currentCustomer).toEqual({ id: 'c9', name: 'Z' });
  });
});

describe('customerSlice fetchAllCustomers extra reducers', () => {
  it('pending sets allCustomersLoading and clears error', () => {
    const prev = { ...initialCustomerState, allCustomersError: 'err' };
    const state = reducer(prev, fetchAllCustomers.pending('req'));
    expect(state.allCustomersLoading).toBe(true);
    expect(state.allCustomersError).toBeNull();
  });

  it('fulfilled with payload.data array stores allCustomers', () => {
    const state = reducer(
      { ...initialCustomerState, allCustomersLoading: true },
      fetchAllCustomers.fulfilled({ data: [{ id: 'a' }] }, 'req')
    );
    expect(state.allCustomersLoading).toBe(false);
    expect(state.allCustomers).toEqual([{ id: 'a' }]);
  });

  it('fulfilled with raw array payload stores allCustomers', () => {
    const state = reducer(initialCustomerState, fetchAllCustomers.fulfilled([{ id: 'b' }], 'req'));
    expect(state.allCustomers).toEqual([{ id: 'b' }]);
  });

  it('fulfilled with non-array, non-data payload defaults to []', () => {
    const state = reducer(
      { ...initialCustomerState, allCustomers: [{ id: 'old' }] },
      fetchAllCustomers.fulfilled({ foo: 'bar' }, 'req')
    );
    expect(state.allCustomers).toEqual([]);
  });

  it('rejected sets allCustomersLoading false and stores error', () => {
    const state = reducer(
      { ...initialCustomerState, allCustomersLoading: true },
      fetchAllCustomers.rejected(new Error('x'), 'req', undefined, 'fail')
    );
    expect(state.allCustomersLoading).toBe(false);
    expect(state.allCustomersError).toBe('fail');
  });
});

describe('customerSlice createCustomer extra reducer', () => {
  it('pushes new customer into both customers and existing allCustomers array', () => {
    const prev = {
      ...initialCustomerState,
      customers: [{ id: 'c1' }],
      allCustomers: [{ id: 'c1' }],
    };
    const state = reducer(prev, createCustomer.fulfilled({ data: { id: 'c2' } }, 'req'));
    expect(state.customers).toEqual([{ id: 'c1' }, { id: 'c2' }]);
    expect(state.allCustomers).toEqual([{ id: 'c1' }, { id: 'c2' }]);
  });

  it('initializes allCustomers when it is not an array', () => {
    const prev = { ...initialCustomerState, customers: [], allCustomers: null };
    const state = reducer(prev, createCustomer.fulfilled({ data: { id: 'cX' } }, 'req'));
    expect(state.customers).toEqual([{ id: 'cX' }]);
    expect(state.allCustomers).toEqual([{ id: 'cX' }]);
  });
});

describe('customerSlice updateCustomer extra reducer', () => {
  it('updates the matching customer in both lists', () => {
    const prev = {
      ...initialCustomerState,
      customers: [{ id: 'c1', name: 'old' }],
      allCustomers: [{ id: 'c1', name: 'old' }],
    };
    const updated = { id: 'c1', name: 'new' };
    const state = reducer(prev, updateCustomer.fulfilled({ data: updated }, 'req'));
    expect(state.customers[0]).toEqual(updated);
    expect(state.allCustomers[0]).toEqual(updated);
  });

  it('leaves lists unchanged when ids do not match', () => {
    const prev = {
      ...initialCustomerState,
      customers: [{ id: 'c1', name: 'old' }],
      allCustomers: [{ id: 'c1', name: 'old' }],
    };
    const state = reducer(
      prev,
      updateCustomer.fulfilled({ data: { id: 'zzz', name: 'x' } }, 'req')
    );
    expect(state.customers).toEqual([{ id: 'c1', name: 'old' }]);
    expect(state.allCustomers).toEqual([{ id: 'c1', name: 'old' }]);
  });
});

describe('customerSlice deleteCustomer extra reducer', () => {
  it('removes the customer from both lists', () => {
    const prev = {
      ...initialCustomerState,
      customers: [{ id: 'c1' }, { id: 'c2' }],
      allCustomers: [{ id: 'c1' }, { id: 'c2' }],
    };
    const state = reducer(prev, deleteCustomer.fulfilled('c1', 'req'));
    expect(state.customers).toEqual([{ id: 'c2' }]);
    expect(state.allCustomers).toEqual([{ id: 'c2' }]);
  });

  it('resets allCustomers to [] when it is not an array', () => {
    const prev = {
      ...initialCustomerState,
      customers: [{ id: 'c1' }],
      allCustomers: undefined,
    };
    const state = reducer(prev, deleteCustomer.fulfilled('c1', 'req'));
    expect(state.customers).toEqual([]);
    expect(state.allCustomers).toEqual([]);
  });
});

describe('customerSlice thunks (dispatch through real store)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetchCustomers success calls API and fulfills', async () => {
    invoiceApi.getCustomers.mockResolvedValue({ data: [{ id: 'c1' }] });
    const store = makeStore();
    const result = await store.dispatch(fetchCustomers({ page: 1 }));
    expect(invoiceApi.getCustomers).toHaveBeenCalledWith({ page: 1 });
    expect(result.type).toBe('customer/fetchCustomers/fulfilled');
    expect(store.getState().customer.customers).toEqual([{ id: 'c1' }]);
  });

  it('fetchCustomers failure rejects with error.response.data', async () => {
    invoiceApi.getCustomers.mockRejectedValue({ response: { data: { msg: 'bad' } } });
    const store = makeStore();
    const result = await store.dispatch(fetchCustomers({}));
    expect(result.type).toBe('customer/fetchCustomers/rejected');
    expect(result.payload).toEqual({ msg: 'bad' });
  });

  it('fetchCustomers failure falls back to error.message', async () => {
    invoiceApi.getCustomers.mockRejectedValue(new Error('network down'));
    const store = makeStore();
    const result = await store.dispatch(fetchCustomers({}));
    expect(result.type).toBe('customer/fetchCustomers/rejected');
    expect(result.payload).toBe('network down');
  });

  it('fetchCustomer success calls API with id and sets currentCustomer', async () => {
    invoiceApi.getCustomer.mockResolvedValue({ data: { id: 'cZ' } });
    const store = makeStore();
    const result = await store.dispatch(fetchCustomer('cZ'));
    expect(invoiceApi.getCustomer).toHaveBeenCalledWith('cZ');
    expect(result.type).toBe('customer/fetchCustomer/fulfilled');
    expect(store.getState().customer.currentCustomer).toEqual({ id: 'cZ' });
  });

  it('fetchCustomer failure rejects', async () => {
    invoiceApi.getCustomer.mockRejectedValue(new Error('not found'));
    const store = makeStore();
    const result = await store.dispatch(fetchCustomer('x'));
    expect(result.type).toBe('customer/fetchCustomer/rejected');
    expect(result.payload).toBe('not found');
  });

  it('fetchAllCustomers runs when no allCustomers loaded', async () => {
    invoiceApi.getCustomers.mockResolvedValue({ data: [{ id: 'a1' }] });
    const store = makeStore();
    const result = await store.dispatch(fetchAllCustomers());
    expect(invoiceApi.getCustomers).toHaveBeenCalledTimes(1);
    expect(result.type).toBe('customer/fetchAllCustomers/fulfilled');
    expect(store.getState().customer.allCustomers).toEqual([{ id: 'a1' }]);
  });

  it('fetchAllCustomers is blocked by condition when allCustomers already present', async () => {
    const store = makeStore({ ...initialCustomerState, allCustomers: [{ id: 'existing' }] });
    const result = await store.dispatch(fetchAllCustomers());
    expect(invoiceApi.getCustomers).not.toHaveBeenCalled();
    expect(result.meta.condition).toBe(true);
  });

  it('fetchAllCustomers is blocked by condition when already loading', async () => {
    const store = makeStore({ ...initialCustomerState, allCustomersLoading: true });
    const result = await store.dispatch(fetchAllCustomers());
    expect(invoiceApi.getCustomers).not.toHaveBeenCalled();
    expect(result.meta.condition).toBe(true);
  });

  it('fetchAllCustomers failure rejects with payload', async () => {
    invoiceApi.getCustomers.mockRejectedValue({ response: { data: 'err-all' } });
    const store = makeStore();
    const result = await store.dispatch(fetchAllCustomers());
    expect(result.type).toBe('customer/fetchAllCustomers/rejected');
    expect(result.payload).toBe('err-all');
  });

  it('createCustomer success calls API and adds customer', async () => {
    invoiceApi.createCustomer.mockResolvedValue({ data: { id: 'new1' } });
    const store = makeStore();
    const result = await store.dispatch(createCustomer({ name: 'New' }));
    expect(invoiceApi.createCustomer).toHaveBeenCalledWith({ name: 'New' });
    expect(result.type).toBe('customer/createCustomer/fulfilled');
    expect(store.getState().customer.customers).toEqual([{ id: 'new1' }]);
  });

  it('createCustomer failure rejects', async () => {
    invoiceApi.createCustomer.mockRejectedValue(new Error('create fail'));
    const store = makeStore();
    const result = await store.dispatch(createCustomer({}));
    expect(result.type).toBe('customer/createCustomer/rejected');
    expect(result.payload).toBe('create fail');
  });

  it('updateCustomer success calls API with id and data', async () => {
    invoiceApi.updateCustomer.mockResolvedValue({ data: { id: 'c1', name: 'updated' } });
    const store = makeStore({
      ...initialCustomerState,
      customers: [{ id: 'c1', name: 'old' }],
      allCustomers: [{ id: 'c1', name: 'old' }],
    });
    const result = await store.dispatch(updateCustomer({ id: 'c1', data: { name: 'updated' } }));
    expect(invoiceApi.updateCustomer).toHaveBeenCalledWith('c1', { name: 'updated' });
    expect(result.type).toBe('customer/updateCustomer/fulfilled');
    expect(store.getState().customer.customers[0].name).toBe('updated');
  });

  it('updateCustomer failure rejects', async () => {
    invoiceApi.updateCustomer.mockRejectedValue(new Error('update fail'));
    const store = makeStore();
    const result = await store.dispatch(updateCustomer({ id: 'c1', data: {} }));
    expect(result.type).toBe('customer/updateCustomer/rejected');
    expect(result.payload).toBe('update fail');
  });

  it('deleteCustomer success returns id and removes customer', async () => {
    invoiceApi.deleteCustomer.mockResolvedValue(undefined);
    const store = makeStore({
      ...initialCustomerState,
      customers: [{ id: 'c1' }, { id: 'c2' }],
      allCustomers: [{ id: 'c1' }, { id: 'c2' }],
    });
    const result = await store.dispatch(deleteCustomer('c1'));
    expect(invoiceApi.deleteCustomer).toHaveBeenCalledWith('c1');
    expect(result.type).toBe('customer/deleteCustomer/fulfilled');
    expect(result.payload).toBe('c1');
    expect(store.getState().customer.customers).toEqual([{ id: 'c2' }]);
  });

  it('deleteCustomer failure rejects', async () => {
    invoiceApi.deleteCustomer.mockRejectedValue(new Error('delete fail'));
    const store = makeStore();
    const result = await store.dispatch(deleteCustomer('c1'));
    expect(result.type).toBe('customer/deleteCustomer/rejected');
    expect(result.payload).toBe('delete fail');
  });
});
