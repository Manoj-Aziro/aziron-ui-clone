import { renderHook, act } from '@testing-library/react';
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';

import { useCurrencyPreference } from '../useCurrencyPreference';

const CURRENCY_PREFERENCE_KEY = 'invoice_currency_preference';

describe('useCurrencyPreference', () => {
  let store;
  let getItemSpy;
  let setItemSpy;

  beforeEach(() => {
    store = {};
    getItemSpy = vi
      .spyOn(window.localStorage, 'getItem')
      .mockImplementation((key) => (key in store ? store[key] : null));
    setItemSpy = vi
      .spyOn(window.localStorage, 'setItem')
      .mockImplementation((key, value) => {
        store[key] = String(value);
      });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the default currency (USD) when nothing is stored', () => {
    const { result } = renderHook(() => useCurrencyPreference());

    expect(result.current[0]).toBe('USD');
    expect(getItemSpy).toHaveBeenCalledWith(CURRENCY_PREFERENCE_KEY);
  });

  it('returns a custom default currency when nothing is stored', () => {
    const { result } = renderHook(() => useCurrencyPreference('EUR'));

    expect(result.current[0]).toBe('EUR');
  });

  it('reads the saved currency from localStorage on init (ignoring default)', () => {
    store[CURRENCY_PREFERENCE_KEY] = 'GBP';

    const { result } = renderHook(() => useCurrencyPreference('USD'));

    expect(result.current[0]).toBe('GBP');
  });

  it('persists the initial currency to localStorage via the effect', () => {
    renderHook(() => useCurrencyPreference('INR'));

    expect(setItemSpy).toHaveBeenCalledWith(CURRENCY_PREFERENCE_KEY, 'INR');
    expect(store[CURRENCY_PREFERENCE_KEY]).toBe('INR');
  });

  it('updates state and persists when the setter is called', () => {
    const { result } = renderHook(() => useCurrencyPreference('USD'));

    expect(result.current[0]).toBe('USD');

    act(() => {
      result.current[1]('JPY');
    });

    expect(result.current[0]).toBe('JPY');
    expect(setItemSpy).toHaveBeenLastCalledWith(CURRENCY_PREFERENCE_KEY, 'JPY');
    expect(store[CURRENCY_PREFERENCE_KEY]).toBe('JPY');
  });

  it('supports functional updates through the returned setter', () => {
    const { result } = renderHook(() => useCurrencyPreference('USD'));

    act(() => {
      result.current[1]((prev) => (prev === 'USD' ? 'CAD' : prev));
    });

    expect(result.current[0]).toBe('CAD');
    expect(store[CURRENCY_PREFERENCE_KEY]).toBe('CAD');
  });
});
