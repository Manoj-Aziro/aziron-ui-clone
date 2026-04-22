import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useCurrencyPreference } from '../useCurrencyPreference';

describe('useCurrencyPreference', () => {
  it('uses saved currency from localStorage when present', () => {
    localStorage.setItem('invoice_currency_preference', 'EUR');

    const { result } = renderHook(() => useCurrencyPreference('USD'));

    expect(result.current[0]).toBe('EUR');
  });

  it('falls back to default and persists updates', () => {
    localStorage.removeItem('invoice_currency_preference');
    const { result } = renderHook(() => useCurrencyPreference('JPY'));

    expect(result.current[0]).toBe('JPY');

    act(() => {
      result.current[1]('INR');
    });

    expect(localStorage.getItem('invoice_currency_preference')).toBe('INR');
  });
});
