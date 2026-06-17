import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, beforeEach } from 'vitest';

import { useCurrencyPreference } from '../useCurrencyPreference';

const KEY = 'invoice_currency_preference';

describe('useCurrencyPreference', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defaults to USD when nothing stored', () => {
    const { result } = renderHook(() => useCurrencyPreference());
    expect(result.current[0]).toBe('USD');
    expect(window.localStorage.getItem(KEY)).toBe('USD');
  });

  it('honors a custom default currency', () => {
    const { result } = renderHook(() => useCurrencyPreference('EUR'));
    expect(result.current[0]).toBe('EUR');
  });

  it('reads the persisted value over the default', () => {
    window.localStorage.setItem(KEY, 'GBP');
    const { result } = renderHook(() => useCurrencyPreference('USD'));
    expect(result.current[0]).toBe('GBP');
  });

  it('persists the currency when changed', () => {
    const { result } = renderHook(() => useCurrencyPreference());
    act(() => {
      result.current[1]('INR');
    });
    expect(result.current[0]).toBe('INR');
    expect(window.localStorage.getItem(KEY)).toBe('INR');
  });
});
