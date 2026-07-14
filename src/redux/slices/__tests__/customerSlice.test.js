import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  getCustomers: vi.fn(),
  getCustomer: vi.fn(),
  createCustomer: vi.fn(),
  updateCustomer: vi.fn(),
  deleteCustomer: vi.fn(),
}));

vi.mock('@/services/invoiceApiService', () => ({
  getCustomers: (...a) => mocks.getCustomers(...a),
  getCustomer: (...a) => mocks.getCustomer(...a),
  createCustomer: (...a) => mocks.createCustomer(...a),
  updateCustomer: (...a) => mocks.updateCustomer(...a),
  deleteCustomer: (...a) => mocks.deleteCustomer(...a),
}));

import customerReducer, {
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

const dispatch = vi.fn();
const noopGetState = () => ({});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('customerSlice — initial state & sync reducers', () => {
  it('returns the initial state', () => {
    expect(customerReducer(undefined, { type: '@@INIT' })).toEqual(initialCustomerState);
  });

  it('sets and clears the current customer', () => {
    let state = customerReducer(undefined, setCurrentCustomer({ id: 'u1' }));
    expect(state.currentCustomer).toEqual({ id: 'u1' });
    state = customerReducer(state, clearCurrentCustomer());
    expect(state.currentCustomer).toBeNull();
  });

  it('merges pagination, sets page and page size', () => {
    let state = customerReducer(undefined, setPagination({ total: 99 }));
    expect(state.pagination.total).toBe(99);
    state = customerReducer(state, setPage(4));
    expect(state.pagination.page).toBe(4);
    state = customerReducer(state, setPageSize(10));
    expect(state.pagination.limit).toBe(10);
    expect(state.pagination.page).toBe(1);
  });
});

describe('customerSlice — fetchCustomers thunk', () => {
  it('returns the response on success', async () => {
    mocks.getCustomers.mockResolvedValue({ data: [{ id: 'c1' }] });
    const action = await fetchCustomers({ page: 1 })(dispatch, noopGetState, undefined);
    expect(action.type).toBe('customer/fetchCustomers/fulfilled');
    expect(action.payload).toEqual({ data: [{ id: 'c1' }] });
    expect(mocks.getCustomers).toHaveBeenCalledWith({ page: 1 });
  });

  it('rejects with response.data when available', async () => {
    mocks.getCustomers.mockRejectedValue({ response: { data: { msg: 'bad' } } });
    const action = await fetchCustomers({})(dispatch, noopGetState, undefined);
    expect(action.type).toBe('customer/fetchCustomers/rejected');
    expect(action.payload).toEqual({ msg: 'bad' });
  });

  it('rejects with error.message when no response present', async () => {
    mocks.getCustomers.mockRejectedValue(new Error('network down'));
    const action = await fetchCustomers({})(dispatch, noopGetState, undefined);
    expect(action.payload).toBe('network down');
  });
});

describe('customerSlice — fetchCustomers reducer cases', () => {
  it('handles pending/fulfilled (with pagination)/rejected', () => {
    let state = customerReducer(undefined, fetchCustomers.pending('', {}));
    expect(state.loading).toBe(true);
    expect(state.error).toBeNull();

    state = customerReducer(
      state,
      fetchCustomers.fulfilled({ data: [{ id: 'c1' }], pagination: { page: 2 } }, '', {})
    );
    expect(state.loading).toBe(false);
    expect(state.customers).toEqual([{ id: 'c1' }]);
    expect(state.pagination.page).toBe(2);

    state = customerReducer(state, fetchCustomers.rejected(null, '', {}, 'oops'));
    expect(state.error).toBe('oops');
  });

  it('fulfilled with no data defaults to empty array and no pagination merge', () => {
    const state = customerReducer(undefined, fetchCustomers.fulfilled({}, '', {}));
    expect(state.customers).toEqual([]);
    expect(state.pagination).toEqual(initialCustomerState.pagination);
  });
});

describe('customerSlice — fetchAllCustomers thunk + condition', () => {
  it('runs when no allCustomers loaded and resolves', async () => {
    mocks.getCustomers.mockResolvedValue([{ id: 'c1' }]);
    const getState = () => ({ customer: { allCustomers: [], allCustomersLoading: false } });
    const action = await fetchAllCustomers()(dispatch, getState, undefined);
    expect(action.type).toBe('customer/fetchAllCustomers/fulfilled');
  });

  it('is skipped by condition when allCustomers already present', async () => {
    const getState = () => ({
      customer: { allCustomers: [{ id: 'x' }], allCustomersLoading: false },
    });
    const action = await fetchAllCustomers()(dispatch, getState, undefined);
    // condition returning false produces a rejected/condition meta action
    expect(action.meta.condition).toBe(true);
  });

  it('is skipped by condition while already loading', async () => {
    const getState = () => ({ customer: { allCustomers: [], allCustomersLoading: true } });
    const action = await fetchAllCustomers()(dispatch, getState, undefined);
    expect(action.meta.condition).toBe(true);
  });

  it('rejects with response.data on failure', async () => {
    mocks.getCustomers.mockRejectedValue({ response: { data: 'err' } });
    const getState = () => ({ customer: { allCustomers: [], allCustomersLoading: false } });
    const action = await fetchAllCustomers()(dispatch, getState, undefined);
    expect(action.type).toBe('customer/fetchAllCustomers/rejected');
    expect(action.payload).toBe('err');
  });
});

describe('customerSlice — fetchAllCustomers reducer cases', () => {
  it('pending sets loading', () => {
    const state = customerReducer(undefined, fetchAllCustomers.pending('', undefined));
    expect(state.allCustomersLoading).toBe(true);
  });

  it('fulfilled reads data array', () => {
    const state = customerReducer(
      undefined,
      fetchAllCustomers.fulfilled({ data: [{ id: 'c1' }] }, '', undefined)
    );
    expect(state.allCustomers).toEqual([{ id: 'c1' }]);
  });

  it('fulfilled reads a bare array payload', () => {
    const state = customerReducer(
      undefined,
      fetchAllCustomers.fulfilled([{ id: 'a' }], '', undefined)
    );
    expect(state.allCustomers).toEqual([{ id: 'a' }]);
  });

  it('fulfilled with neither array nor data → empty', () => {
    const state = customerReducer(
      undefined,
      fetchAllCustomers.fulfilled({ foo: 1 }, '', undefined)
    );
    expect(state.allCustomers).toEqual([]);
  });

  it('rejected sets error', () => {
    const state = customerReducer(
      undefined,
      fetchAllCustomers.rejected(null, '', undefined, 'failed')
    );
    expect(state.allCustomersError).toBe('failed');
    expect(state.allCustomersLoading).toBe(false);
  });
});

describe('customerSlice — fetchCustomer thunk + reducer', () => {
  it('resolves and stores currentCustomer', async () => {
    mocks.getCustomer.mockResolvedValue({ data: { id: 'c1' } });
    const action = await fetchCustomer('c1')(dispatch, noopGetState, undefined);
    expect(action.type).toBe('customer/fetchCustomer/fulfilled');
    const state = customerReducer(undefined, action);
    expect(state.currentCustomer).toEqual({ id: 'c1' });
  });

  it('rejects with message', async () => {
    mocks.getCustomer.mockRejectedValue(new Error('nope'));
    const action = await fetchCustomer('c1')(dispatch, noopGetState, undefined);
    expect(action.payload).toBe('nope');
  });
});

describe('customerSlice — createCustomer thunk + reducer', () => {
  it('resolves and pushes into customers and allCustomers', async () => {
    mocks.createCustomer.mockResolvedValue({ data: { id: 'c3' } });
    const action = await createCustomer({ name: 'N' })(dispatch, noopGetState, undefined);
    const state = customerReducer(undefined, action);
    expect(state.customers.some((c) => c.id === 'c3')).toBe(true);
    expect(state.allCustomers.some((c) => c.id === 'c3')).toBe(true);
  });

  it('initialises allCustomers when not an array', () => {
    const base = { ...initialCustomerState, allCustomers: null };
    const state = customerReducer(base, createCustomer.fulfilled({ data: { id: 'c4' } }, '', {}));
    expect(state.allCustomers).toEqual([{ id: 'c4' }]);
  });

  it('rejects with message', async () => {
    mocks.createCustomer.mockRejectedValue(new Error('create failed'));
    const action = await createCustomer({})(dispatch, noopGetState, undefined);
    expect(action.payload).toBe('create failed');
  });
});

describe('customerSlice — updateCustomer thunk + reducer', () => {
  it('resolves and updates the matching customer in both lists', async () => {
    mocks.updateCustomer.mockResolvedValue({ data: { id: 'c1', name: 'New' } });
    const seeded = {
      ...initialCustomerState,
      customers: [{ id: 'c1', name: 'Old' }],
      allCustomers: [{ id: 'c1', name: 'Old' }],
    };
    const action = await updateCustomer({ id: 'c1', data: { name: 'New' } })(
      dispatch,
      noopGetState,
      undefined
    );
    const state = customerReducer(seeded, action);
    expect(state.customers[0].name).toBe('New');
    expect(state.allCustomers[0].name).toBe('New');
    expect(mocks.updateCustomer).toHaveBeenCalledWith('c1', { name: 'New' });
  });

  it('does nothing when ids do not match', () => {
    const seeded = {
      ...initialCustomerState,
      customers: [{ id: 'x' }],
      allCustomers: [{ id: 'x' }],
    };
    const state = customerReducer(
      seeded,
      updateCustomer.fulfilled({ data: { id: 'zzz' } }, '', {})
    );
    expect(state.customers).toEqual([{ id: 'x' }]);
  });

  it('rejects with message', async () => {
    mocks.updateCustomer.mockRejectedValue(new Error('upd failed'));
    const action = await updateCustomer({ id: 'c1', data: {} })(dispatch, noopGetState, undefined);
    expect(action.payload).toBe('upd failed');
  });
});

describe('customerSlice — deleteCustomer thunk + reducer', () => {
  it('resolves with the id and filters both lists', async () => {
    mocks.deleteCustomer.mockResolvedValue(undefined);
    const seeded = {
      ...initialCustomerState,
      customers: [{ id: 'c1' }, { id: 'c2' }],
      allCustomers: [{ id: 'c1' }, { id: 'c2' }],
    };
    const action = await deleteCustomer('c1')(dispatch, noopGetState, undefined);
    expect(action.payload).toBe('c1');
    const state = customerReducer(seeded, action);
    expect(state.customers.some((c) => c.id === 'c1')).toBe(false);
    expect(state.allCustomers.some((c) => c.id === 'c1')).toBe(false);
  });

  it('resets allCustomers to empty when not an array', () => {
    const seeded = { ...initialCustomerState, customers: [{ id: 'c1' }], allCustomers: null };
    const state = customerReducer(seeded, deleteCustomer.fulfilled('c1', '', 'c1'));
    expect(state.allCustomers).toEqual([]);
  });

  it('rejects with message', async () => {
    mocks.deleteCustomer.mockRejectedValue(new Error('del failed'));
    const action = await deleteCustomer('c1')(dispatch, noopGetState, undefined);
    expect(action.payload).toBe('del failed');
  });
});
