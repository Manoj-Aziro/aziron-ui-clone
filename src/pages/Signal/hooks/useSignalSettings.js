import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { signalApi } from '@/services/signalApiService';

// useSignalSettings — the Settings page data layer, Pulse-style local hook. Loads
// the engine config (lifecycle windows, dimension weights, thresholds, delivery)
// and the maintenance windows together, and polls every 2500ms while the tab is
// visible. Exposes the mutating actions the view needs (save windows, switch
// profile, add / end maintenance) — each persists then re-polls so the change is
// reflected immediately.

const POLL_MS = 2500;

export function useSignalSettings() {
  const loadSeq = useRef(0);
  const [config, setConfig] = useState(null);
  const [maintenance, setMaintenance] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(async ({ quiet = false } = {}) => {
    const seq = loadSeq.current + 1;
    loadSeq.current = seq;
    if (!quiet) setLoading(true);
    try {
      const [configRes, maintRes] = await Promise.all([
        signalApi.config(),
        signalApi.maintenance(),
      ]);
      if (loadSeq.current !== seq) return;
      setConfig(configRes || {});
      setMaintenance(Array.isArray(maintRes) ? maintRes : maintRes?.windows || []);
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      if (loadSeq.current !== seq) return;
      setError(err);
      toast.error(err.message || 'Failed to load Signal settings');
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

  const saveWindows = useCallback(
    async (windows) => {
      setSaving(true);
      try {
        await signalApi.putConfig({ windows });
        toast.success('Lifecycle windows applied');
        await load({ quiet: true });
      } catch (err) {
        toast.error(err.message || 'Failed to save windows');
      } finally {
        setSaving(false);
      }
    },
    [load]
  );

  const switchProfile = useCallback(async () => {
    const next = config?.active_profile === 'demo' ? 'production' : 'demo';
    setSaving(true);
    try {
      await signalApi.putConfig({ active_profile: next });
      toast.success(`Switched to ${next} profile`);
      await load({ quiet: true });
    } catch (err) {
      toast.error(err.message || 'Failed to switch profile');
    } finally {
      setSaving(false);
    }
  }, [config?.active_profile, load]);

  const addMaintenance = useCallback(
    async (body) => {
      try {
        await signalApi.addMaintenance(body);
        toast.success('Maintenance window started');
        await load({ quiet: true });
      } catch (err) {
        toast.error(err.message || 'Failed to start maintenance window');
      }
    },
    [load]
  );

  const endMaintenance = useCallback(
    async (id) => {
      try {
        await signalApi.endMaintenance(id);
        toast.success('Maintenance window ended');
        await load({ quiet: true });
      } catch (err) {
        toast.error(err.message || 'Failed to end maintenance window');
      }
    },
    [load]
  );

  return {
    config,
    maintenance,
    loading,
    error,
    saving,
    lastUpdated,
    reload,
    saveWindows,
    switchProfile,
    addMaintenance,
    endMaintenance,
  };
}

export default useSignalSettings;
