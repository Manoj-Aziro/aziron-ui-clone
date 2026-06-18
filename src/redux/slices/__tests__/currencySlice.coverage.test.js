import { describe, it, expect, beforeEach, vi } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';

vi.mock('@/services/invoiceApiService', () => ({
  getCurrencyRates: vi.fn(),
  getCurrencyRate: vi.fn(),
  createCurrencyRate: vi.fn(),
  updateCurrencyRate: vi.fn(),
}));

import * as invoiceApi from '@/services/invoiceApiService';
import reducer, {
  initialCurrencyState,
  setCurrentRate,
  clearCurrentRate,
  fetchCurrencyRates,
  fetchCurrencyRate,
  createCurrencyRate,
  updateCurrencyRate,
} from '@/redux/slices/currencySlice';

const makeStore = (preloadedState) =>
  configureStore({
    reducer: { currency: reducer },
    preloadedState: preloadedState ? { currency: preloadedState } : undefined,
  });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('currencySlice reducers', () => {
  it('returns the initial state', () => {
    const state = reducer(undefined, { type: '@@INIT' });
    expect(state).toEqual(initialCurrencyState);
    expect(state.rates).toEqual([]);
    expect(state.currentRate).toBeNull();
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
  });

  it('setCurrentRate sets the current rate', () => {
    const rate = { id: 1, currency: 'USD', rate: 83.2 };
    const state = reducer(initialCurrencyState, setCurrentRate(rate));
    expect(state.currentRate).toEqual(rate);
  });

  it('clearCurrentRate resets the current rate to null', () => {
    const start = { ...initialCurrencyState, currentRate: { id: 5 } };
    const state = reducer(start, clearCurrentRate());
    expect(state.currentRate).toBeNull();
  });
});

describe('fetchCurrencyRates thunk + extraReducers', () => {
  it('sets loading on pending and clears error', () => {
    const start = { ...initialCurrencyState, error: 'old error', loading: false };
    const state = reducer(start, { type: fetchCurrencyRates.pending.type });
    expect(state.loading).toBe(true);
    expect(state.error).toBeNull();
  });

  it('fulfilled extracts payload.data when wrapped in {data}', async () => {
    const rates = [{ id: 1 }, { id: 2 }];
    invoiceApi.getCurrencyRates.mockResolvedValue({ data: rates });
    const store = makeStore();
    await store.dispatch(fetchCurrencyRates({ year: 2026 }));
    const state = store.getState().currency;
    expect(invoiceApi.getCurrencyRates).toHaveBeenCalledWith({ year: 2026 });
    expect(state.loading).toBe(false);
    expect(state.rates).toEqual(rates);
  });

  it('fulfilled uses raw payload when not wrapped in {data}', () => {
    const rates = [{ id: 9 }];
    const state = reducer(
      { ...initialCurrencyState, loading: true },
      { type: fetchCurrencyRates.fulfilled.type, payload: rates }
    );
    expect(state.loading).toBe(false);
    expect(state.rates).toEqual(rates);
  });

  it('fulfilled defaults to empty array when payload is null', () => {
    const state = reducer(
      { ...initialCurrencyState, loading: true },
      { type: fetchCurrencyRates.fulfilled.type, payload: null }
    );
    expect(state.rates).toEqual([]);
  });

  it('rejected via thunk stores error payload from response.data', async () => {
    invoiceApi.getCurrencyRates.mockRejectedValue({
      response: { data: { message: 'boom' } },
    });
    const store = makeStore();
    await store.dispatch(fetchCurrencyRates());
    const state = store.getState().currency;
    expect(state.loading).toBe(false);
    expect(state.error).toEqual({ message: 'boom' });
  });

  it('rejected via thunk falls back to error.message', async () => {
    invoiceApi.getCurrencyRates.mockRejectedValue(new Error('network down'));
    const store = makeStore();
    await store.dispatch(fetchCurrencyRates());
    const state = store.getState().currency;
    expect(state.error).toBe('network down');
  });
});

describe('fetchCurrencyRate thunk + extraReducers', () => {
  it('fulfilled sets currentRate from extracted payload', async () => {
    const rate = { id: 7, currency: 'EUR' };
    invoiceApi.getCurrencyRate.mockResolvedValue({ data: rate });
    const store = makeStore();
    await store.dispatch(fetchCurrencyRate({ month: '2026-06', currency: 'EUR' }));
    expect(invoiceApi.getCurrencyRate).toHaveBeenCalledWith('2026-06', 'EUR');
    expect(store.getState().currency.currentRate).toEqual(rate);
  });

  it('fulfilled handles unwrapped payload', () => {
    const rate = { id: 11 };
    const state = reducer(
      initialCurrencyState,
      { type: fetchCurrencyRate.fulfilled.type, payload: rate }
    );
    expect(state.currentRate).toEqual(rate);
  });

  it('rejected does not throw and leaves state usable', async () => {
    invoiceApi.getCurrencyRate.mockRejectedValue(new Error('no rate'));
    const store = makeStore();
    await store.dispatch(fetchCurrencyRate({ month: 'x', currency: 'y' }));
    // fetchCurrencyRate has no rejected handler, so state is unchanged
    expect(store.getState().currency.currentRate).toBeNull();
  });
});

describe('createCurrencyRate thunk + extraReducers', () => {
  it('fulfilled pushes the new rate (wrapped payload)', async () => {
    const newRate = { id: 3, currency: 'GBP' };
    invoiceApi.createCurrencyRate.mockResolvedValue({ data: newRate });
    const store = makeStore({ ...initialCurrencyState, rates: [{ id: 1 }] });
    await store.dispatch(createCurrencyRate({ currency: 'GBP' }));
    expect(invoiceApi.createCurrencyRate).toHaveBeenCalledWith({ currency: 'GBP' });
    expect(store.getState().currency.rates).toEqual([{ id: 1 }, newRate]);
  });

  it('fulfilled pushes the new rate (unwrapped payload)', () => {
    const newRate = { id: 4 };
    const state = reducer(
      { ...initialCurrencyState, rates: [] },
      { type: createCurrencyRate.fulfilled.type, payload: newRate }
    );
    expect(state.rates).toEqual([newRate]);
  });

  it('fulfilled does not push when extracted payload is null', () => {
    const state = reducer(
      { ...initialCurrencyState, rates: [{ id: 1 }] },
      { type: createCurrencyRate.fulfilled.type, payload: null }
    );
    expect(state.rates).toEqual([{ id: 1 }]);
  });

  it('rejected via thunk surfaces error.message (no state change)', async () => {
    invoiceApi.createCurrencyRate.mockRejectedValue(new Error('create failed'));
    const store = makeStore({ ...initialCurrencyState, rates: [{ id: 1 }] });
    const result = await store.dispatch(createCurrencyRate({}));
    expect(result.type).toBe(createCurrencyRate.rejected.type);
    expect(result.payload).toBe('create failed');
    // no rejected handler -> rates untouched
    expect(store.getState().currency.rates).toEqual([{ id: 1 }]);
  });
});

describe('updateCurrencyRate thunk + extraReducers', () => {
  it('fulfilled merges updated rate by id (wrapped payload)', async () => {
    const updated = { id: 2, rate: 99 };
    invoiceApi.updateCurrencyRate.mockResolvedValue({ data: updated });
    const store = makeStore({
      ...initialCurrencyState,
      rates: [
        { id: 1, rate: 10 },
        { id: 2, rate: 20, currency: 'USD' },
      ],
    });
    await store.dispatch(updateCurrencyRate({ id: 2, data: { rate: 99 } }));
    expect(invoiceApi.updateCurrencyRate).toHaveBeenCalledWith(2, { rate: 99 });
    expect(store.getState().currency.rates).toEqual([
      { id: 1, rate: 10 },
      { id: 2, rate: 99, currency: 'USD' },
    ]);
  });

  it('fulfilled reconstructs rate from meta.arg when payload has no id', () => {
    const start = {
      ...initialCurrencyState,
      rates: [{ id: 5, rate: 1, currency: 'INR' }],
    };
    const state = reducer(start, {
      type: updateCurrencyRate.fulfilled.type,
      payload: {}, // no id
      meta: { arg: { id: 5, data: { rate: 42 } } },
    });
    expect(state.rates[0]).toEqual({ id: 5, rate: 42, currency: 'INR' });
  });

  it('fulfilled reconstructs rate from meta.arg when meta has no data', () => {
    const start = {
      ...initialCurrencyState,
      rates: [{ id: 6, rate: 3 }],
    };
    const state = reducer(start, {
      type: updateCurrencyRate.fulfilled.type,
      payload: null,
      meta: { arg: { id: 6 } },
    });
    expect(state.rates[0]).toEqual({ id: 6, rate: 3 });
  });

  it('fulfilled returns early (no change) when no id is resolvable', () => {
    const start = {
      ...initialCurrencyState,
      rates: [{ id: 1, rate: 10 }],
    };
    const state = reducer(start, {
      type: updateCurrencyRate.fulfilled.type,
      payload: {},
      meta: { arg: {} },
    });
    expect(state.rates).toEqual([{ id: 1, rate: 10 }]);
  });

  it('fulfilled does nothing when id not found in rates', () => {
    const start = {
      ...initialCurrencyState,
      rates: [{ id: 1, rate: 10 }],
    };
    const state = reducer(start, {
      type: updateCurrencyRate.fulfilled.type,
      payload: { id: 999, rate: 5 },
      meta: { arg: { id: 999 } },
    });
    expect(state.rates).toEqual([{ id: 1, rate: 10 }]);
  });

  it('rejected via thunk surfaces error response data', async () => {
    invoiceApi.updateCurrencyRate.mockRejectedValue({
      response: { data: { message: 'update failed' } },
    });
    const store = makeStore({ ...initialCurrencyState, rates: [{ id: 1 }] });
    const result = await store.dispatch(updateCurrencyRate({ id: 1, data: {} }));
    expect(result.type).toBe(updateCurrencyRate.rejected.type);
    expect(result.payload).toEqual({ message: 'update failed' });
  });
});
