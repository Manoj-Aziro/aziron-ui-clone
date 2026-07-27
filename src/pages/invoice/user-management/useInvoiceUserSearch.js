import { useEffect, useState } from 'react';

import { getErrorMessage } from '@/lib/getErrorMessage';

import { USER_SEARCH_LIMIT } from './constants';
import { toArray } from './utils';

export function useInvoiceUserSearch(open, t, searchUsers) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return undefined;

    const nextQuery = query.trim();
    setError('');

    if (nextQuery.length < 2) {
      setResults([]);
      setLoading(false);
      return undefined;
    }

    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const response = await searchUsers({
          q: nextQuery,
          limit: USER_SEARCH_LIMIT,
          offset: 0,
        });
        if (!active) return;
        setResults(toArray(response, 'users'));
      } catch (searchError) {
        if (!active) return;
        setResults([]);
        setError(getErrorMessage(searchError, t('errors.search')));
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, query, searchUsers, t]);

  const reset = () => {
    setQuery('');
    setResults([]);
    setError('');
    setLoading(false);
  };

  return {
    query,
    setQuery,
    results,
    loading,
    error,
    reset,
  };
}
