/**
 * useLiveData — fetches data for a single data source every `refreshMs` ms.
 * URL: /api/v1/pulse/apps/{appId}/data/{sourceId}
 *
 * Returns { data, loading, error }.
 */
import { useState, useEffect, useRef } from 'react';
import { fetchDataRoute } from '@/services/pulseAppApiService';

const useLiveData = (appId, sourceId, refreshMs = 30_000) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!appId || !sourceId) return;

    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const result = await fetchDataRoute(appId, sourceId);
        if (!cancelled) setData(result?.body ?? result);
      } catch (err) {
        if (!cancelled) setError(err.response?.data?.error ?? err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    timerRef.current = setInterval(load, refreshMs);

    return () => {
      cancelled = true;
      clearInterval(timerRef.current);
    };
  }, [appId, sourceId, refreshMs]);

  return { data, loading, error };
};

export default useLiveData;
