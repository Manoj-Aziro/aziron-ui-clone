import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { signalApi } from '@/services/signalApiService';

// useSignalCorrelation — the Correlation Engine page data layer, following the
// Pulse pattern (local useState/useEffect, no Redux, no React Query). Promise.all
// loads the live engine config (weights + thresholds), the causal-chain rules
// (plus the legal step vocabulary in .classes), and the incident list (to count
// which chains are actually in use). Polls every 2500ms while the tab is visible.
// Every mutation (config tune, chain enable/upsert/delete) re-polls so the edit —
// which the engine applies to the very next event — is reflected immediately.

const POLL_MS = 2500;

export function useSignalCorrelation() {
  const loadSeq = useRef(0);
  const [config, setConfig] = useState(null);
  const [chains, setChains] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [topology, setTopology] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(async ({ quiet = false } = {}) => {
    const seq = loadSeq.current + 1;
    loadSeq.current = seq;
    if (!quiet) setLoading(true);
    try {
      // Topology rides allSettled beside the required trio: it only feeds the
      // advisory Atlas-knowledge strip, so its failure must not fail the page.
      const [configRes, chainsRes, incidentsRes] = await Promise.all([
        signalApi.config(),
        signalApi.chains(),
        signalApi.incidents(),
      ]);
      const [topologyRes] = await Promise.allSettled([
        Promise.resolve().then(() => signalApi.topology()),
      ]);
      if (loadSeq.current !== seq) return;
      setConfig(configRes || {});
      setChains(chainsRes || { chains: [], classes: [] });
      setIncidents(Array.isArray(incidentsRes) ? incidentsRes : incidentsRes?.incidents || []);
      setTopology(topologyRes.status === 'fulfilled' ? topologyRes.value || null : null);
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      if (loadSeq.current !== seq) return;
      setError(err);
      toast.error(err.message || 'Failed to load correlation engine');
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

  // Hot-tune the engine (weights + attach/gate/buffer). Applies live + persists.
  const putConfig = useCallback(
    async (body) => {
      setSaving(true);
      try {
        await signalApi.putConfig(body);
        toast.success('Thresholds applied — live for the next event');
        await load({ quiet: true });
        return true;
      } catch (err) {
        toast.error(err.message || 'Failed to apply thresholds');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [load]
  );

  // Create or overwrite a causal chain (POST /chains). Used by the designer.
  const upsertChain = useCallback(
    async (body) => {
      setSaving(true);
      try {
        await signalApi.upsertChain(body);
        toast.success(`Chain saved — ${body.name}`);
        await load({ quiet: true });
        return true;
      } catch (err) {
        toast.error(err.message || 'Failed to save chain');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [load]
  );

  // Enable / disable a chain (PUT /chains/{name}). Optimistic re-poll.
  const toggleChain = useCallback(
    async (name, enabled) => {
      try {
        await signalApi.updateChain(name, { enabled });
        await load({ quiet: true });
        return true;
      } catch (err) {
        toast.error(err.message || 'Failed to update chain');
        return false;
      }
    },
    [load]
  );

  // Delete a custom chain (DELETE /chains/{name}). Builtins cannot be deleted.
  const deleteChain = useCallback(
    async (name) => {
      try {
        await signalApi.deleteChain(name);
        toast.success(`Chain deleted — ${name}`);
        await load({ quiet: true });
        return true;
      } catch (err) {
        toast.error(err.message || 'Failed to delete chain');
        return false;
      }
    },
    [load]
  );

  const reload = useCallback(() => load({ quiet: true }), [load]);

  return {
    config,
    chains,
    incidents,
    topology,
    loading,
    error,
    saving,
    lastUpdated,
    putConfig,
    upsertChain,
    toggleChain,
    deleteChain,
    reload,
  };
}

export default useSignalCorrelation;
