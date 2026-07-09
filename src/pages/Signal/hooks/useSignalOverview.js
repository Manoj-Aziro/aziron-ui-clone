import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { signalApi } from '@/services/signalApiService';

// useSignalOverview — the Overview page data layer, following the Pulse pattern
// (local useState/useEffect, no Redux, no React Query). Loads the engine overview
// snapshot + scenario fixtures together and polls every 2500ms (Signal is a live
// incident dashboard) while the tab is visible. Exposes runScenario, which fires a
// fixture and immediately re-polls so the running/progress state appears at once.

const POLL_MS = 2500;

export function useSignalOverview() {
  const loadSeq = useRef(0);
  const [overview, setOverview] = useState(null);
  const [scenarios, setScenarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyName, setBusyName] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(async ({ quiet = false } = {}) => {
    const seq = loadSeq.current + 1;
    loadSeq.current = seq;
    if (!quiet) setLoading(true);
    try {
      const [overviewRes, scenariosRes] = await Promise.all([
        signalApi.overview(),
        signalApi.scenarios(),
      ]);
      if (loadSeq.current !== seq) return;
      setOverview(overviewRes || {});
      setScenarios(Array.isArray(scenariosRes) ? scenariosRes : scenariosRes?.scenarios || []);
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      if (loadSeq.current !== seq) return;
      setError(err);
      toast.error(err.message || 'Failed to load Signal overview');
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

  const runScenario = useCallback(
    async (name, speed) => {
      setBusyName(name);
      try {
        await signalApi.runScenario(name, speed);
        toast.success(`Running scenario ${name} at ${speed}×`);
        await load({ quiet: true });
      } catch (err) {
        toast.error(err.message || 'Failed to run scenario');
      } finally {
        setBusyName(null);
      }
    },
    [load]
  );

  const reload = useCallback(() => load({ quiet: true }), [load]);

  return {
    overview,
    scenarios,
    loading,
    error,
    busyName,
    lastUpdated,
    reload,
    runScenario,
  };
}

export default useSignalOverview;
