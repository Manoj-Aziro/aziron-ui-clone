import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { signalApi } from '@/services/signalApiService';

const POLL_MS = 10_000;
const RANGE_MS = {
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
};

function queryParams(filters) {
  const range = RANGE_MS[filters.range] ? filters.range : '24h';
  const to = new Date();
  const params = {
    from: new Date(to.getTime() - RANGE_MS[range]).toISOString(),
    to: to.toISOString(),
    origin: 'live',
  };
  ['environment', 'service', 'severity', 'source'].forEach((key) => {
    if (filters[key] && filters[key] !== 'all') params[key] = filters[key];
  });
  return params;
}

function normalizeSourceHealth(response) {
  if (Array.isArray(response)) return { sources: response, serviceCoverage: [] };
  return {
    sources: response?.sources || response?.source_health || response || null,
    serviceCoverage: Array.isArray(response?.service_coverage) ? response.service_coverage : [],
  };
}

// Operational overview loading is deliberately independent from optional
// source-health data. Each successful response replaces only its own
// last-known-good snapshot, so a partial outage cannot blank the dashboard.
export function useSignalOverview(filters = {}) {
  const normalizedFilters = useMemo(
    () => ({
      range: filters.range || '24h',
      environment: filters.environment || '',
      service: filters.service || '',
      severity: filters.severity || '',
      source: filters.source || '',
    }),
    [filters.environment, filters.range, filters.service, filters.severity, filters.source]
  );
  const loadSeq = useRef(0);
  const hasOverview = useRef(false);
  const [overview, setOverview] = useState(null);
  const [sourceHealth, setSourceHealth] = useState(null);
  const [serviceCoverage, setServiceCoverage] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sourceHealthError, setSourceHealthError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(
    async ({ quiet = false } = {}) => {
      const seq = loadSeq.current + 1;
      loadSeq.current = seq;
      if (!quiet) setLoading(true);
      const params = queryParams(normalizedFilters);
      const [overviewResult, sourceResult] = await Promise.allSettled([
        signalApi.overview(params),
        signalApi.sourceHealth(params),
      ]);
      if (loadSeq.current !== seq) return;

      if (overviewResult.status === 'fulfilled') {
        hasOverview.current = true;
        setOverview(overviewResult.value || {});
        setError(null);
        setLastUpdated(new Date());
      } else {
        setError(overviewResult.reason);
        if (!quiet && !hasOverview.current) {
          toast.error(overviewResult.reason?.message || 'Failed to load Signal overview');
        }
      }

      if (sourceResult.status === 'fulfilled') {
        const normalized = normalizeSourceHealth(sourceResult.value);
        setSourceHealth(normalized.sources);
        setServiceCoverage(normalized.serviceCoverage);
        setSourceHealthError(null);
      } else {
        setSourceHealthError(sourceResult.reason);
      }
      setLoading(false);
    },
    [normalizedFilters]
  );

  useEffect(() => {
    const first = window.setTimeout(() => load(), 0);
    const id = window.setInterval(() => {
      if (!document.hidden) load({ quiet: true });
    }, POLL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [load]);

  return {
    overview,
    sourceHealth,
    serviceCoverage,
    loading,
    error,
    sourceHealthError,
    lastUpdated,
    reload: () => load({ quiet: true }),
  };
}

export default useSignalOverview;
