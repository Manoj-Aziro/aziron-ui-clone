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

import { fetchCurrencyRate, createCurrencyRate } from '../currencySlice';

describe('currencySlice thunks — remaining rejected catch branches', () => {
  const dispatch = vi.fn();
  const getState = vi.fn();

  beforeEach(() => vi.clearAllMocks());

  it('fetchCurrencyRate rejected uses response.data', async () => {
    invoiceApiMock.getCurrencyRate.mockRejectedValue({ response: { data: 'rate-bad' } });
    const result = await fetchCurrencyRate({ month: '2026-06', currency: 'USD' })(
      dispatch,
      getState,
      undefined
    );
    expect(result.type).toBe(fetchCurrencyRate.rejected.type);
    expect(result.payload).toBe('rate-bad');
  });

  it('fetchCurrencyRate rejected falls back to message', async () => {
    invoiceApiMock.getCurrencyRate.mockRejectedValue(new Error('rate-timeout'));
    const result = await fetchCurrencyRate({ month: '2026-06', currency: 'USD' })(
      dispatch,
      getState,
      undefined
    );
    expect(result.payload).toBe('rate-timeout');
  });

  it('createCurrencyRate rejected uses response.data', async () => {
    invoiceApiMock.createCurrencyRate.mockRejectedValue({ response: { data: 'create-bad' } });
    const result = await createCurrencyRate({ currency: 'EUR' })(dispatch, getState, undefined);
    expect(result.type).toBe(createCurrencyRate.rejected.type);
    expect(result.payload).toBe('create-bad');
  });

  it('createCurrencyRate rejected falls back to message', async () => {
    invoiceApiMock.createCurrencyRate.mockRejectedValue(new Error('create-timeout'));
    const result = await createCurrencyRate({ currency: 'EUR' })(dispatch, getState, undefined);
    expect(result.payload).toBe('create-timeout');
  });
});
