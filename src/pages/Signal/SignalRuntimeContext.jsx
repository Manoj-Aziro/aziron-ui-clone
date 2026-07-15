import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { getSignalRole, useAuthUser } from '@/hooks/use-auth';
import { signalApi } from '@/services/signalApiService';

const META_POLL_MS = 30_000;

const SignalRuntimeContext = createContext({
  meta: null,
  role: null,
  loading: true,
  error: null,
  lastUpdated: null,
  reload: () => {},
});

function unwrapMeta(value) {
  return value?.meta || value || null;
}
export function SignalRuntimeProvider({ children }) {
  const user = useAuthUser();
  const loadSeq = useRef(0);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(async ({ quiet = false } = {}) => {
    const seq = loadSeq.current + 1;
    loadSeq.current = seq;
    if (!quiet) setLoading(true);
    try {
      const response = await signalApi.meta();
      if (loadSeq.current !== seq) return;
      setMeta(unwrapMeta(response));
      setError(null);
      setLastUpdated(new Date());
    } catch (nextError) {
      if (loadSeq.current !== seq) return;
      // Retain the last-known-good identity during a transient gateway failure.
      setError(nextError);
    } finally {
      if (loadSeq.current === seq) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => load(), 0);
    const timer = window.setInterval(() => {
      if (!document.hidden) load({ quiet: true });
    }, META_POLL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [load]);

  const value = useMemo(
    () => ({
      meta,
      role: getSignalRole(user),
      loading,
      error,
      lastUpdated,
      reload: () => load({ quiet: true }),
    }),
    [error, lastUpdated, load, loading, meta, user]
  );

  return <SignalRuntimeContext.Provider value={value}>{children}</SignalRuntimeContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSignalRuntime() {
  return useContext(SignalRuntimeContext);
}

// eslint-disable-next-line react-refresh/only-export-components
export function signalScenariosEnabled(meta) {
  return Boolean(
    meta?.scenarios_enabled ??
      meta?.scenario_enabled ??
      meta?.capabilities?.scenarios ??
      meta?.features?.scenarios
  );
}
