import { useEffect, useRef } from 'react';

import { mergeTimelineEvents } from '@/lib/pulseTimeline';
import { pulseApi, pulseEventsUrl } from '@/services/pulseApiService';

// Renders nothing: loads ONE flow stage session's events (REST full history + SSE while active,
// merged by id) and reports them up via onEvents(sessionId, events). Lifting the data out of the
// stage cards lets the flow-run page derive per-stage meta (steps · duration), the All-events/Raw
// views, and the flow-total Tokens/Context panels without re-fetching per view.
export default function StageEventsLoader({ sessionId, active = false, onEvents }) {
  const onEventsRef = useRef(onEvents);
  onEventsRef.current = onEvents;
  // Accumulate here (not in parent state) so each merge unions against everything this loader has
  // seen, then push the merged list up.
  const eventsRef = useRef([]);

  useEffect(() => {
    eventsRef.current = [];
  }, [sessionId]);

  // REST load (+ poll while active). The in-flight guard is LOCAL to the effect run (not a ref) so
  // React 18 StrictMode's mount→cleanup→mount cannot strand a stale "loading" flag (the bug that
  // made stages render "No activity" despite a successful fetch).
  useEffect(() => {
    if (!sessionId) return undefined;
    let cancelled = false;
    let loading = false;
    const load = async () => {
      if (loading) return;
      loading = true;
      try {
        const res = await pulseApi.sessionEvents(sessionId);
        if (!cancelled) {
          eventsRef.current = mergeTimelineEvents(eventsRef.current, res?.events || []);
          onEventsRef.current?.(sessionId, eventsRef.current);
        }
      } catch {
        /* SSE still streams */
      } finally {
        loading = false;
      }
    };
    load();
    const t = active ? window.setInterval(load, 5000) : null;
    return () => {
      cancelled = true;
      if (t) window.clearInterval(t);
    };
  }, [sessionId, active]);

  // Live SSE while the stage is active — merge (never replace).
  useEffect(() => {
    if (!sessionId || !active) return undefined;
    let source;
    let cancelled = false;
    pulseEventsUrl(sessionId)
      .then((url) => {
        if (cancelled) return;
        source = new window.EventSource(url);
        source.addEventListener('timeline', (event) => {
          try {
            const payload = JSON.parse(event.data);
            eventsRef.current = mergeTimelineEvents(eventsRef.current, payload.events || []);
            onEventsRef.current?.(sessionId, eventsRef.current);
          } catch {
            /* ignore malformed frames */
          }
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      source?.close();
    };
  }, [sessionId, active]);

  return null;
}
