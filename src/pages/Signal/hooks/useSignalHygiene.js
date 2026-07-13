import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { signalApi } from '@/services/signalApiService';

// useSignalHygiene — the Alert Hygiene page data layer, following the Pulse pattern
// (local useState/useEffect, no Redux, no React Query). Loads the hygiene report
// (recommendations + noisiest / always-suppressed / flapping / never-incident /
// observed-only findings, all computed live from the correlation record) and polls
// every 2500ms while the tab is visible.

const POLL_MS = 2500;

export function useSignalHygiene() {
  const loadSeq = useRef(0);
  const [hygiene, setHygiene] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(async ({ quiet = false } = {}) => {
    const seq = loadSeq.current + 1;
    loadSeq.current = seq;
    if (!quiet) setLoading(true);
    try {
      const res = await signalApi.hygiene();
      if (loadSeq.current !== seq) return;
      setHygiene(res || {});
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      if (loadSeq.current !== seq) return;
      setError(err);
      toast.error(err.message || 'Failed to load alert hygiene');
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

  const reload = useCallback(() => load({ quiet: true }), [load]);

  return { hygiene, loading, error, lastUpdated, reload };
}

export default useSignalHygiene;
