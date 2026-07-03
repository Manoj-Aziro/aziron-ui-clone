import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { signalApi } from '@/services/signalApiService';

// useSignalEvents — the Event Stream page data layer, Pulse-style local hook.
// Loads the unified event stream (default limit 200) and polls every 2500ms while
// the tab is visible so newly ingested/correlated alerts stream in live.

const POLL_MS = 2500;

export function useSignalEvents({ limit = 200 } = {}) {
  const loadSeq = useRef(0);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(
    async ({ quiet = false } = {}) => {
      const seq = loadSeq.current + 1;
      loadSeq.current = seq;
      if (!quiet) setLoading(true);
      try {
        const res = await signalApi.events({ limit });
        if (loadSeq.current !== seq) return;
        setEvents(Array.isArray(res) ? res : res?.events || []);
        setError(null);
        setLastUpdated(new Date());
      } catch (err) {
        if (loadSeq.current !== seq) return;
        setError(err);
        toast.error(err.message || 'Failed to load Signal events');
      } finally {
        if (loadSeq.current === seq) setLoading(false);
      }
    },
    [limit]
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

  const reload = useCallback(() => load({ quiet: true }), [load]);

  return { events, loading, error, lastUpdated, reload };
}

export default useSignalEvents;
