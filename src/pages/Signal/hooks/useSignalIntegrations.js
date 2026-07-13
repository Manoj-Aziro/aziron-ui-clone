import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { signalApi } from '@/services/signalApiService';

// useSignalIntegrations — the Integrations page data layer, Pulse-style local hook.
// Loads the source registry, delivery routing, the AWS onboarding stack and the
// engine overview (for live per-source ingest stats) together, and polls every
// 2500ms while the tab is visible. Mutations (enable toggle, credential saves,
// delivery, AWS token) are performed by the feature components against signalApi
// directly; they call reload() afterwards so the freshly-persisted state appears
// without waiting for the next poll.

const POLL_MS = 2500;

export function useSignalIntegrations() {
  const loadSeq = useRef(0);
  const [sources, setSources] = useState([]);
  const [delivery, setDelivery] = useState(null);
  const [awsStack, setAwsStack] = useState(null);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(async ({ quiet = false } = {}) => {
    const seq = loadSeq.current + 1;
    loadSeq.current = seq;
    if (!quiet) setLoading(true);
    try {
      const [sourcesRes, deliveryRes, awsRes, overviewRes] = await Promise.all([
        signalApi.integrations(),
        signalApi.delivery(),
        signalApi.awsStack(),
        signalApi.overview(),
      ]);
      if (loadSeq.current !== seq) return;
      setSources(Array.isArray(sourcesRes) ? sourcesRes : sourcesRes?.sources || []);
      setDelivery(deliveryRes || {});
      setAwsStack(awsRes || null);
      setOverview(overviewRes || {});
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      if (loadSeq.current !== seq) return;
      setError(err);
      toast.error(err.message || 'Failed to load integrations');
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

  // Per-source ingest stats keyed by source key, from the overview snapshot.
  const sourceStats = overview?.sources || {};

  return {
    sources,
    delivery,
    awsStack,
    overview,
    sourceStats,
    loading,
    error,
    lastUpdated,
    reload,
  };
}

export default useSignalIntegrations;
