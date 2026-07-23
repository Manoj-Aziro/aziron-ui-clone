import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { signalApi } from '@/services/signalApiService';

// useSignalTopology — the Topology page data layer, following the Pulse pattern
// (local useState/useEffect, no Redux, no React Query). Loads the service graph
// (nodes positioned by x/y, edges, live health computed from open incidents) and
// polls every 2500ms while the tab is visible. Exposes addEdge, which POSTs a new
// dependency edge and immediately re-polls so the graph updates at once.

const POLL_MS = 2500;

export function useSignalTopology() {
  const loadSeq = useRef(0);
  const [topology, setTopology] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [addingEdge, setAddingEdge] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(async ({ quiet = false } = {}) => {
    const seq = loadSeq.current + 1;
    loadSeq.current = seq;
    if (!quiet) setLoading(true);
    try {
      const res = await signalApi.topology();
      if (loadSeq.current !== seq) return;
      setTopology(res || {});
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      if (loadSeq.current !== seq) return;
      setError(err);
      toast.error(err.message || 'Failed to load Signal topology');
    } finally {
      if (loadSeq.current === seq) setLoading(false);
    }
  }, []);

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

  const addEdge = useCallback(
    async ({ service, depends_on: dependsOn }) => {
      setAddingEdge(true);
      try {
        await signalApi.addEdge({ service, depends_on: dependsOn });
        toast.success(`Edge added — ${service} → ${dependsOn}`);
        await load({ quiet: true });
        return true;
      } catch (err) {
        toast.error(err.message || 'Failed to add edge');
        return false;
      } finally {
        setAddingEdge(false);
      }
    },
    [load]
  );

  const reload = useCallback(() => load({ quiet: true }), [load]);

  return {
    topology,
    loading,
    error,
    addingEdge,
    lastUpdated,
    addEdge,
    reload,
  };
}

export default useSignalTopology;
