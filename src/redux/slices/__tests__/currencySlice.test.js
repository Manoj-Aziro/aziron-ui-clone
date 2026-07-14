import { describe, expect, it, vi, beforeEach } from 'vitest';

const { invoiceApiMock } = vi.hoisted(() => ({
  invoiceApiMock: {
    getCurrencyRates: vi.fn(),
    getCurrencyRate: vi.fn(),
    createCurrencyRate: vi.fn(),
    updateCurrencyRate: vi.fn(),
  },
}));

vi.mock('@/services/invoiceApiService', () => invoiceApiMock);

import reducer, {
  initialCurrencyState,
  fetchCurrencyRates,
  fetchCurrencyRate,
  createCurrencyRate,
  updateCurrencyRate,
  setCurrentRate,
  clearCurrentRate,
} from '../currencySlice';

describe('currencySlice reducer', () => {
  it('returns the initial state', () => {
    expect(reducer(undefined, { type: '@@INIT' })).toEqual(initialCurrencyState);
  });

  it('handles sync reducers', () => {
    let state = reducer(undefined, setCurrentRate({ id: 'r1' }));
    expect(state.currentRate).toEqual({ id: 'r1' });
    state = reducer(state, clearCurrentRate());
    expect(state.currentRate).toBeNull();
  });

  it('handles fetchCurrencyRates lifecycle', () => {
    let state = reducer(undefined, fetchCurrencyRates.pending('', {}));
    expect(state.loading).toBe(true);
    expect(state.error).toBeNull();

    state = reducer(state, fetchCurrencyRates.fulfilled({ data: [{ id: 'x' }] }, '', {}));
    expect(state.loading).toBe(false);
    expect(state.rates).toEqual([{ id: 'x' }]);

    state = reducer(state, fetchCurrencyRates.rejected(null, '', {}, 'oops'));
    expect(state.error).toBe('oops');
  });

  it('extractPayloadData: handles raw-array payloads (no data key) and empty fallback', () => {
    // Payload is a bare array -> extractPayloadData returns it as-is.
    let state = reducer(undefined, fetchCurrencyRates.fulfilled([{ id: 'raw' }], '', {}));
    expect(state.rates).toEqual([{ id: 'raw' }]);

    // Payload null -> falls back to [].
    state = reducer(undefined, fetchCurrencyRates.fulfilled(null, '', {}));
    expect(state.rates).toEqual([]);
  });

  it('handles fetchCurrencyRate fulfilled', () => {
    const state = reducer(undefined, fetchCurrencyRate.fulfilled({ data: { id: 'm' } }, '', {}));
    expect(state.currentRate).toEqual({ id: 'm' });
  });

  it('handles createCurrencyRate fulfilled (and null no-op)', () => {
    let state = reducer(undefined, createCurrencyRate.fulfilled({ data: { id: 'n1' } }, '', {}));
    expect(state.rates.map((r) => r.id)).toContain('n1');

    // null payload -> no push
    state = reducer(state, createCurrencyRate.fulfilled(null, '', {}));
    expect(state.rates).toHaveLength(1);
  });

  it('handles updateCurrencyRate: merges by payload id', () => {
    let state = reducer(
      undefined,
      createCurrencyRate.fulfilled({ data: { id: 'u1', value: 1 } }, '', {})
    );
    state = reducer(
      state,
      updateCurrencyRate.fulfilled({ data: { id: 'u1', value: 9 } }, '', { id: 'u1', data: {} })
    );
    expect(state.rates.find((r) => r.id === 'u1').value).toBe(9);
  });

  it('updateCurrencyRate: reconstructs from meta.arg when payload has no id', () => {
    let state = reducer(
      undefined,
      createCurrencyRate.fulfilled({ data: { id: 'u2', value: 1 } }, '', {})
    );
    state = reducer(
      state,
      updateCurrencyRate.fulfilled(
        { data: {} },
        '',
        { id: 'u2', data: { value: 7 } },
        { arg: { id: 'u2', data: { value: 7 } } }
      )
    );
    expect(state.rates.find((r) => r.id === 'u2').value).toBe(7);
  });

  it('updateCurrencyRate: returns early when no id can be resolved', () => {
    const before = reducer(undefined, createCurrencyRate.fulfilled({ data: { id: 'u3' } }, '', {}));
    const after = reducer(before, updateCurrencyRate.fulfilled({ data: {} }, '', {}, { arg: {} }));
    expect(after.rates).toEqual(before.rates);
  });

  it('updateCurrencyRate: id not found in list is a no-op', () => {
    const before = reducer(undefined, createCurrencyRate.fulfilled({ data: { id: 'u4' } }, '', {}));
    const after = reducer(
      before,
      updateCurrencyRate.fulfilled({ data: { id: 'missing', value: 5 } }, '', {})
    );
    expect(after.rates).toEqual(before.rates);
  });
});

describe('currencySlice thunks', () => {
  const dispatch = vi.fn();
  const getState = vi.fn();

  beforeEach(() => vi.clearAllMocks());

  it('fetchCurrencyRates fulfilled forwards params', async () => {
    invoiceApiMock.getCurrencyRates.mockResolvedValue({ data: [] });
    const result = await fetchCurrencyRates({ year: 2026 })(dispatch, getState, undefined);
    expect(invoiceApiMock.getCurrencyRates).toHaveBeenCalledWith({ year: 2026 });
    expect(result.type).toBe(fetchCurrencyRates.fulfilled.type);
  });

  it('fetchCurrencyRates rejected uses response.data', async () => {
    invoiceApiMock.getCurrencyRates.mockRejectedValue({ response: { data: 'bad' } });
    const result = await fetchCurrencyRates({})(dispatch, getState, undefined);
    expect(result.payload).toBe('bad');
  });

  it('fetchCurrencyRates rejected falls back to message', async () => {
    invoiceApiMock.getCurrencyRates.mockRejectedValue(new Error('timeout'));
    const result = await fetchCurrencyRates({})(dispatch, getState, undefined);
    expect(result.payload).toBe('timeout');
  });

  it('fetchCurrencyRate forwards month and currency', async () => {
    invoiceApiMock.getCurrencyRate.mockResolvedValue({ data: {} });
    await fetchCurrencyRate({ month: '2026-06', currency: 'USD' })(dispatch, getState, undefined);
    expect(invoiceApiMock.getCurrencyRate).toHaveBeenCalledWith('2026-06', 'USD');
  });

  it('createCurrencyRate forwards data', async () => {
    invoiceApiMock.createCurrencyRate.mockResolvedValue({ data: {} });
    await createCurrencyRate({ currency: 'EUR' })(dispatch, getState, undefined);
    expect(invoiceApiMock.createCurrencyRate).toHaveBeenCalledWith({ currency: 'EUR' });
  });

  it('updateCurrencyRate forwards id and data, rejected returns payload', async () => {
    invoiceApiMock.updateCurrencyRate.mockResolvedValue({ data: {} });
    await updateCurrencyRate({ id: 'r1', data: { v: 1 } })(dispatch, getState, undefined);
    expect(invoiceApiMock.updateCurrencyRate).toHaveBeenCalledWith('r1', { v: 1 });

    invoiceApiMock.updateCurrencyRate.mockRejectedValue({ response: { data: 'nope' } });
    const rejected = await updateCurrencyRate({ id: 'r1', data: {} })(
      dispatch,
      getState,
      undefined
    );
    expect(rejected.type).toBe(updateCurrencyRate.rejected.type);
    expect(rejected.payload).toBe('nope');
  });
});
