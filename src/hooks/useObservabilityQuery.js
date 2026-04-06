import { useState, useEffect, useCallback } from 'react';
import apiClient from '@/lib/apiClient';

/**
 * useObservabilityQuery — polls an observability endpoint and returns { data, loading, error, refresh }.
 *
 * @param {string} endpoint - e.g. '/api/v1/observability/metrics'
 * @param {object} params   - query params passed to the endpoint
 * @param {number} [intervalMs=0] - if > 0, auto-refresh every intervalMs ms
 */
export function useObservabilityQuery(endpoint, params = {}, intervalMs = 0) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetch = useCallback(
    async (signal) => {
      if (!endpoint) return;
      setLoading(true);
      setError(null);
      try {
        const resp = await apiClient.get(endpoint, { params, signal });
        setData(resp.data ?? resp);
      } catch (err) {
        if (err.name !== 'AbortError' && err.name !== 'CanceledError') {
          setError(err.message ?? 'Failed to load');
        }
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [endpoint, JSON.stringify(params)],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetch(controller.signal);
    let timer;
    if (intervalMs > 0) {
      timer = setInterval(() => fetch(controller.signal), intervalMs);
    }
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [fetch, intervalMs]);

  return { data, loading, error, refresh: fetch };
}
