import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { signalApi } from '@/services/signalApiService';

// Poll cadence — Signal is a live incident dashboard, so it refreshes far more
// often than Pulse's 60s. Locked at 2500ms per the module contract.
const POLL_MS = 2500;

// Board lane definitions — order + copy mirror the prototype's Incidents board.
export const INCIDENT_LANES = [
  { id: 'FORMING', label: 'Forming', dot: '#7C3AED', note: 'predictive — nobody paged yet' },
  { id: 'OPEN', label: 'Open', dot: '#DC2626', note: 'TTL extends per correlated event' },
  { id: 'QUIET', label: 'Quiet', dot: '#F59E0B', note: 'reopen guard armed' },
  { id: 'RESOLVED', label: 'Resolved', dot: '#22C55E', note: 'reopen guard until window passes' },
];

export const STATE_FILTER_OPTIONS = [
  { value: 'all', label: 'All states' },
  { value: 'FORMING', label: 'Forming' },
  { value: 'OPEN', label: 'Open' },
  { value: 'QUIET', label: 'Quiet' },
  { value: 'RESOLVED', label: 'Resolved' },
];

export const SEVERITY_FILTER_OPTIONS = [
  { value: 'all', label: 'All severities' },
  { value: 'P1', label: 'P1' },
  { value: 'P2', label: 'P2' },
  { value: 'P3', label: 'P3' },
  { value: 'P4', label: 'P4' },
];

// useSignalIncidents — loads the incident board via signalApi.incidents(), plus
// the topology (services) used to seed the Declare dialog + service filter.
// Follows the Pulse load()+poll pattern: initial load, 2500ms interval paused
// when the tab is hidden, quiet refreshes that don't flash the skeleton.
export function useSignalIncidents() {
  const loadSeq = useRef(0);
  const [incidents, setIncidents] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  // Local, client-side filters (the board renders all lanes; filters narrow cards).
  const [stateFilter, setStateFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');

  const load = useCallback(async ({ quiet = false } = {}) => {
    const seq = loadSeq.current + 1;
    loadSeq.current = seq;
    if (!quiet) setLoading(true);
    try {
      const [incidentsRes, topologyRes] = await Promise.all([
        signalApi.incidents(),
        signalApi.topology(),
      ]);
      if (loadSeq.current !== seq) return;
      const list = Array.isArray(incidentsRes) ? incidentsRes : incidentsRes?.incidents || [];
      const nodes = topologyRes?.nodes || [];
      setIncidents(list);
      setServices(
        [...new Set(nodes.map((n) => n.name).filter(Boolean))].sort((a, b) => a.localeCompare(b))
      );
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      if (loadSeq.current !== seq) return;
      setError(err);
      toast.error(err.message || 'Failed to load incidents');
    } finally {
      if (loadSeq.current === seq && !quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = window.setInterval(() => {
      if (!document.hidden) load({ quiet: true });
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [load]);

  const filtered = useMemo(() => {
    return incidents.filter((it) => {
      if (stateFilter !== 'all' && it.state !== stateFilter) return false;
      if (severityFilter !== 'all' && it.severity !== severityFilter) return false;
      if (serviceFilter !== 'all' && it.service !== serviceFilter) return false;
      return true;
    });
  }, [incidents, stateFilter, severityFilter, serviceFilter]);

  const lanes = useMemo(
    () =>
      INCIDENT_LANES.map((lane) => ({
        ...lane,
        items: filtered.filter((it) => it.state === lane.id),
      })),
    [filtered]
  );

  const counts = useMemo(
    () => ({
      total: incidents.length,
      open: incidents.filter((it) => it.state === 'OPEN').length,
      forming: incidents.filter((it) => it.state === 'FORMING').length,
    }),
    [incidents]
  );

  return {
    incidents,
    filtered,
    lanes,
    services,
    counts,
    loading,
    error,
    lastUpdated,
    stateFilter,
    setStateFilter,
    severityFilter,
    setSeverityFilter,
    serviceFilter,
    setServiceFilter,
    reload: () => load({ quiet: true }),
  };
}

export default useSignalIncidents;
