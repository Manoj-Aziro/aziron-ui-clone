import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { signalApi } from '@/services/signalApiService';
import {
  compactSignalParams,
  mergeCursorItems,
  normalizeCursorPage,
} from '@/pages/Signal/hooks/cursorPage';

// Backed-off polling remains the compatibility path until the Signal SSE
// stream is wired into this hook. Refreshes merge into loaded cursor pages so
// a poll never makes an operator lose older rows they explicitly loaded.
const POLL_MS = 2500;
const STREAM_RECONNECT_MAX_MS = 30_000;

const eventIdentity = (event) => event?.event_id || event?.id || '';

function matchesStreamEvent(event, filters) {
  if (!event || !eventIdentity(event)) return false;
  if (filters.origin && filters.origin !== 'live') return false;
  if (filters.source && event.source !== filters.source) return false;
  if (filters.decision && event.decision !== filters.decision) return false;
  if (filters.environment && event.environment !== filters.environment) return false;
  if (filters.service && event.service !== filters.service) return false;
  if (
    filters.severity &&
    String(event.severity || '').toLowerCase() !== String(filters.severity).toLowerCase()
  ) {
    return false;
  }
  if (filters.q) {
    const searchable = [
      event.event_id,
      event.id,
      event.external_id,
      event.source,
      event.service,
      event.environment,
      event.event_type,
      event.class,
      event.resource,
      event.reason,
      ...(event.tags || []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!searchable.includes(filters.q.toLowerCase())) return false;
  }
  return true;
}

export function useSignalEvents({
  limit = 200,
  q = '',
  source = '',
  decision = '',
  environment = '',
  service = '',
  severity = '',
  origin = '',
  from = '',
  to = '',
  sort = '',
} = {}) {
  const loadSeq = useRef(0);
  const streamCursor = useRef('');
  const streamConnected = useRef(false);
  const [events, setEvents] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [streamError, setStreamError] = useState(null);
  const [streamStatus, setStreamStatus] = useState('connecting');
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
          q,
          source,
          decision,
          environment,
          service,
          severity,
          origin,
          from,
          to,
          sort,
          cursor,
        });
        const response = await signalApi.events(params);
        if (loadSeq.current !== seq) return;

        const page = normalizeCursorPage(response, 'events');
        setEvents((current) => {
          if (append) return mergeCursorItems(current, page.items);
          if (preserveLoaded && current.length) return mergeCursorItems(page.items, current);
          return page.items;
        });
        setNextCursor((current) => (preserveLoaded && current ? current : page.nextCursor));
        setError(null);
        setLastUpdated(new Date());
      } catch (nextError) {
        if (loadSeq.current !== seq) return;
        setError(nextError);
        if (!quiet || append) {
          toast.error(nextError.message || 'Failed to load Signal events');
        }
      } finally {
        if (append) setLoadingMore(false);
        if (loadSeq.current === seq && !append && !quiet) setLoading(false);
      }
    },
    [decision, environment, from, limit, origin, q, service, severity, sort, source, to]
  );

  useEffect(() => {
    if (typeof signalApi.streamEvents !== 'function') {
      setStreamStatus('polling');
      return undefined;
    }

    let stopped = false;
    let controller = null;
    let reconnectTimer = null;
    let reconnectDelay = 1_000;

    const scheduleReconnect = () => {
      if (stopped) return;
      streamConnected.current = false;
      setStreamStatus('polling');
      reconnectTimer = window.setTimeout(connect, reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, STREAM_RECONNECT_MAX_MS);
    };

    const connect = () => {
      if (stopped || document.hidden) {
        scheduleReconnect();
        return;
      }
      controller = new AbortController();
      setStreamStatus(streamCursor.current ? 'reconnecting' : 'connecting');
      signalApi
        .streamEvents(compactSignalParams({ cursor: streamCursor.current }), {
          signal: controller.signal,
          onOpen: () => {
            if (stopped) return;
            reconnectDelay = 1_000;
            streamConnected.current = true;
            setStreamError(null);
            setStreamStatus('live');
          },
          onCursor: (cursor) => {
            if (cursor) streamCursor.current = cursor;
          },
          onEvent: (event, cursor) => {
            if (stopped) return;
            if (cursor) streamCursor.current = cursor;
            if (
              !matchesStreamEvent(event, {
                q,
                source,
                decision,
                environment,
                service,
                severity,
                origin,
              })
            ) {
              return;
            }
            setEvents((current) => mergeCursorItems([event], current));
            setLastUpdated(new Date());
          },
        })
        .then(scheduleReconnect)
        .catch((nextError) => {
          if (stopped || nextError?.name === 'AbortError') return;
          setStreamError(nextError);
          scheduleReconnect();
        });
    };

    connect();
    return () => {
      stopped = true;
      streamConnected.current = false;
      controller?.abort();
      window.clearTimeout(reconnectTimer);
    };
  }, [decision, environment, origin, q, service, severity, source]);

  useEffect(() => {
    // A filter change starts a fresh cursor chain.
    setEvents([]);
    setNextCursor(null);
    setError(null);
    const first = window.setTimeout(() => load(), 0);
    const id = window.setInterval(() => {
      if (!document.hidden && !streamConnected.current) {
        load({ quiet: true, preserveLoaded: true });
      }
    }, POLL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [load]);

  const reload = useCallback(() => load({ quiet: true, preserveLoaded: true }), [load]);
  const loadMore = useCallback(() => {
    if (!nextCursor || loadingMore) return Promise.resolve();
    return load({ append: true, cursor: nextCursor });
  }, [load, loadingMore, nextCursor]);

  return {
    events,
    loading,
    loadingMore,
    error,
    streamError,
    streamStatus,
    lastUpdated,
    nextCursor,
    hasMore: Boolean(nextCursor),
    reload,
    loadMore,
  };
}

export default useSignalEvents;
