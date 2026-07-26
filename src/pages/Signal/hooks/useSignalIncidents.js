import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { signalApi } from '@/services/signalApiService';
import {
  compactSignalParams,
  mergeCursorItems,
  normalizeCursorPage,
} from '@/pages/Signal/hooks/cursorPage';

const POLL_MS = 2500;

export const INCIDENT_LANES = [
  { id: 'FORMING', label: 'Forming', dot: '#7C3AED', note: 'predictive — nobody paged yet' },
  { id: 'OPEN', label: 'Open', dot: '#DC2626', note: 'TTL extends per correlated event' },
  { id: 'QUIET', label: 'Quiet', dot: '#F59E0B', note: 'reopen guard armed' },
  { id: 'RESOLVED', label: 'Resolved', dot: '#22C55E', note: 'reopen guard until window passes' },
];

export const STATE_FILTER_OPTIONS = [
  { value: 'all', label: 'All states' },
  { value: 'FORMING', label: 'Forming' },
  { value: 'OPEN', label: 'Open' },
  { value: 'QUIET', label: 'Quiet' },
  { value: 'RESOLVED', label: 'Resolved' },
];

export const SEVERITY_FILTER_OPTIONS = [
  { value: 'all', label: 'All severities' },
  { value: 'P1', label: 'P1' },
  { value: 'P2', label: 'P2' },
  { value: 'P3', label: 'P3' },
  { value: 'P4', label: 'P4' },
];

const normalizeServices = (response) => {
  const values = Array.isArray(response) ? response : response?.services || [];
  return values
    .map((service) => (typeof service === 'string' ? service : service?.name))
    .filter(Boolean);
};

const uniqueServices = (values) =>
  [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));

export function useSignalIncidents({
  limit = 100,
  state = '',
  q = '',
  environment = '',
  service = '',
  severity = '',
  origin = '',
  from = '',
  to = '',
  sort = '',
} = {}) {
  const loadSeq = useRef(0);
  const [incidents, setIncidents] = useState([]);
  const [services, setServices] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [servicesError, setServicesError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(
    async ({ quiet = false, append = false, cursor = null, preserveLoaded = false } = {}) => {
      const seq = loadSeq.current + 1;
      loadSeq.current = seq;
      if (append) setLoadingMore(true);
      else if (!quiet) setLoading(true);

      try {
        const params = compactSignalParams({
          limit,
          state,
          q,
          environment,
          service,
          severity,
          origin,
          from,
          to,
          sort,
          cursor,
        });
        const response = await signalApi.incidents(params);
        if (loadSeq.current !== seq) return;

        const page = normalizeCursorPage(response, 'incidents');
        setIncidents((current) => {
          if (append) return mergeCursorItems(current, page.items);
          if (preserveLoaded && current.length) return mergeCursorItems(page.items, current);
          return page.items;
        });
        setServices((current) =>
          uniqueServices([...current, ...page.items.map((incident) => incident.service)])
        );
        setNextCursor((current) => (preserveLoaded && current ? current : page.nextCursor));
        setError(null);
        setLastUpdated(new Date());
      } catch (nextError) {
        if (loadSeq.current !== seq) return;
        setError(nextError);
        if (!quiet || append) toast.error(nextError.message || 'Failed to load incidents');
      } finally {
        if (append) setLoadingMore(false);
        if (loadSeq.current === seq && !append && !quiet) setLoading(false);
      }
    },
    [environment, from, limit, origin, q, service, severity, sort, state, to]
  );

  const loadServices = useCallback(async () => {
    try {
      const response = await signalApi.services(compactSignalParams({ environment, origin }));
      setServices((current) => uniqueServices([...current, ...normalizeServices(response)]));
      setServicesError(null);
    } catch (nextError) {
      // Catalog health must not blank or spam the operational board. Incident
      // service names remain available as a compatibility fallback.
      setServicesError(nextError);
    }
  }, [environment, origin]);

  useEffect(() => {
    setIncidents([]);
    setNextCursor(null);
    setError(null);
    const first = window.setTimeout(() => load(), 0);
    const id = window.setInterval(() => {
      if (!document.hidden) load({ quiet: true, preserveLoaded: true });
    }, POLL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [load]);

  useEffect(() => {
    const first = window.setTimeout(() => loadServices(), 0);
    return () => window.clearTimeout(first);
  }, [loadServices]);

  const lanes = useMemo(
    () =>
      INCIDENT_LANES.map((lane) => ({
        ...lane,
        items: incidents.filter((incident) => incident.state === lane.id),
      })),
    [incidents]
  );

  const counts = useMemo(
    () => ({
      total: incidents.length,
      open: incidents.filter((incident) => incident.state === 'OPEN').length,
      forming: incidents.filter((incident) => incident.state === 'FORMING').length,
    }),
    [incidents]
  );

  const reload = useCallback(() => load({ quiet: true, preserveLoaded: true }), [load]);
  const loadMore = useCallback(() => {
    if (!nextCursor || loadingMore) return Promise.resolve();
    return load({ append: true, cursor: nextCursor });
  }, [load, loadingMore, nextCursor]);

  return {
    incidents,
    // Keep the old name for callers that rendered the hook's client-filtered list.
    filtered: incidents,
    lanes,
    services,
    servicesError,
    counts,
    loading,
    loadingMore,
    error,
    lastUpdated,
    nextCursor,
    hasMore: Boolean(nextCursor),
    reload,
    loadMore,
  };
}

export default useSignalIncidents;
