import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { signalApi } from '@/services/signalApiService';

// Signal is a live incident view — poll at 2500ms (paused when the tab is hidden).
const POLL_MS = 2500;

// The reporter recorded on ack/resolve/action calls. The prototype hard-codes an
// operator identity; the platform build carries it as a single constant so all
// three write paths agree.
const OPERATOR = 'dominic@aziro.com';

// useSignalIncidentDetail — loads one incident via signalApi.incident(id) and
// exposes the write actions (ack / resolve / runAction) the detail view drives.
// Actions optimistically reload the incident so the state stepper, action row,
// and RCA ring reflect the new state immediately. A transient action error is
// surfaced inline (and auto-cleared) rather than only toasted, mirroring the
// prototype's actionErr behavior.
export function useSignalIncidentDetail(id) {
  const loadSeq = useRef(0);
  const errTimer = useRef(null);
  const [incident, setIncident] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(
    async ({ quiet = false } = {}) => {
      if (!id) return;
      const seq = loadSeq.current + 1;
      loadSeq.current = seq;
      if (!quiet) setLoading(true);
      try {
        const res = await signalApi.incident(id);
        if (loadSeq.current !== seq) return;
        // The endpoint may return the incident directly or wrapped as { incident }.
        setIncident(res?.incident || res || null);
        setError(null);
        setLastUpdated(new Date());
      } catch (err) {
        if (loadSeq.current !== seq) return;
        setError(err);
        if (!quiet) toast.error(err.message || 'Failed to load incident');
      } finally {
        if (loadSeq.current === seq && !quiet) setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    load();
    const timer = window.setInterval(() => {
      if (!document.hidden) load({ quiet: true });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => () => window.clearTimeout(errTimer.current), []);

  const flashActionError = useCallback((message) => {
    setActionError(message);
    window.clearTimeout(errTimer.current);
    errTimer.current = window.setTimeout(() => setActionError(''), 6000);
  }, []);

  const runAction = useCallback(
    async (name) => {
      if (!id) return;
      setPendingAction(name);
      try {
        await signalApi.runAction(id, name, { by: OPERATOR });
        setActionError('');
        toast.success(`Action "${name}" started`);
      } catch (err) {
        flashActionError(err.message || `Failed to run ${name}`);
        toast.error(err.message || `Failed to run ${name}`);
      } finally {
        setPendingAction(null);
        load({ quiet: true });
      }
    },
    [id, load, flashActionError]
  );

  const ack = useCallback(async () => {
    if (!id) return;
    setPendingAction('ack');
    try {
      await signalApi.ackIncident(id, { by: OPERATOR });
      toast.success('Incident acknowledged');
    } catch (err) {
      flashActionError(err.message || 'Failed to ack incident');
      toast.error(err.message || 'Failed to ack incident');
    } finally {
      setPendingAction(null);
      load({ quiet: true });
    }
  }, [id, load, flashActionError]);

  const resolve = useCallback(async () => {
    if (!id) return;
    setPendingAction('resolve');
    try {
      await signalApi.resolveIncident(id);
      toast.success('Incident resolved');
    } catch (err) {
      flashActionError(err.message || 'Failed to resolve incident');
      toast.error(err.message || 'Failed to resolve incident');
    } finally {
      setPendingAction(null);
      load({ quiet: true });
    }
  }, [id, load, flashActionError]);

  return {
    incident,
    loading,
    error,
    actionError,
    pendingAction,
    lastUpdated,
    postmortemUrl: id ? signalApi.postmortemUrl(id) : null,
    runAction,
    ack,
    resolve,
    reload: () => load({ quiet: true }),
  };
}

export default useSignalIncidentDetail;
