import { useState, useEffect } from 'react';

const CURRENCY_PREFERENCE_KEY = 'invoice_currency_preference';

export function useCurrencyPreference(defaultCurrency = 'USD') {
  const [currency, setCurrency] = useState(() => {
    const saved = localStorage.getItem(CURRENCY_PREFERENCE_KEY);
    return saved || defaultCurrency;
  });

  useEffect(() => {
    localStorage.setItem(CURRENCY_PREFERENCE_KEY, currency);
  }, [currency]);

  return [currency, setCurrency];
}
