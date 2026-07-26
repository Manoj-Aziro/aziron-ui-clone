import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { signalApi } from '@/services/signalApiService';

// useSignalWorkstations — the workstation controller. It first probes
// GET /api/v1/signal/workstations (D8 envelope `{workstations:[...]}`):
//   • 200 + array  → SERVER MODE: workstations come from the API, CRUD hits
//     POST/PUT/DELETE, and the seeded per-use-case workstations (uc-a/uc-b/uc-c)
//     are auto-created once so they become real, shareable server rows;
//   • anything else → OFFLINE FALLBACK: workstations are synthesized client-side
//     from the live sources/overview snapshot plus localStorage draft rows
//     (marked `local`), exactly as the pre-PR5 shim did.
// In both modes the seeded use-case views (uc-*) reuse the SEEDED_WS metadata for
// source/service scoping; the default view is `stg01 · aziron-mesh`.
// Active/recent selection lives in localStorage.

const WS_KEY = 'signal_workstations_v1';
const WS_ACTIVE_KEY = 'signal_wk_active';
const WS_RECENT_KEY = 'signal_wk_recent';
const RECV_WINDOW_MS = 5 * 60 * 1000;
const INCIDENTS_POLL_MS = 10_000;

// Seeded per-use-case workstations: curated, non-deletable views over source
// subsets of the singleton API — real live numbers, until the backend entity ships.
export const SEEDED_WS = [
  {
    id: 'uc-a',
    name: 'uc-a · alert-storm',
    labels: { usecase: 'uc-a', app: 'aziron-mesh' },
    seeded: true,
    sources: ['grafana', 'fluentbit', 'eks'],
    services: ['mesh-inventory', 'mesh-gateway', 'mesh-checkout', 'mesh-payment'],
  },
  {
    id: 'uc-b',
    name: 'uc-b · streaming-rca',
    labels: { usecase: 'uc-b' },
    seeded: true,
    sources: ['grafana', 'fluentbit'],
    services: ['mesh-payment'],
  },
  {
    id: 'uc-c',
    name: 'uc-c · deploy-verification',
    labels: { usecase: 'uc-c' },
    seeded: true,
    sources: ['jenkins', 'grafana'],
    services: ['mesh-checkout'],
  },
];

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private-mode / quota — non-fatal */
  }
}

function loadCustomWs() {
  const list = readJson(WS_KEY, []);
  return Array.isArray(list) ? list : [];
}

function sourceKey(source) {
  return source?.key || source?.source || source?.name || '';
}

// receiving = the source produced an accepted event within ~5m (registry
// last_accepted, or the overview per-source last_seen for pre-restart traffic).
function lastAcceptedAt(source, overviewSources) {
  const candidates = [source.last_accepted, overviewSources?.[sourceKey(source)]?.last_seen]
    .filter(Boolean)
    .map((t) => +new Date(t))
    .filter((n) => Number.isFinite(n));
  return candidates.length ? Math.max(...candidates) : 0;
}

function statsOf(members, overviewSources, recvCut) {
  const last = members.reduce((acc, s) => Math.max(acc, lastAcceptedAt(s, overviewSources)), 0);
  return {
    sources: members.length,
    wired: members.filter(
      (s) => s.enabled && (s.has_secret || s.has_token || (s.accepted || 0) > 0)
    ).length,
    receiving: members.filter((s) => s.enabled && lastAcceptedAt(s, overviewSources) > recvCut)
      .length,
    last: last ? new Date(last).toISOString() : null,
  };
}

// Pure synthesis of the workstation list from live data + custom localStorage rows.
export function synthesizeWorkstations({
  sources = [],
  overview = {},
  incidents = [],
  custom = [],
}) {
  const list = Array.isArray(sources) ? sources : [];
  const overviewSources = overview?.sources || {};
  const recvCut = Date.now() - RECV_WINDOW_MS;

  const def = {
    id: 'default',
    name: 'stg01 · aziron-mesh',
    labels: { environment: 'staging', app: 'aziron-mesh' },
    instances: list.map((s) => ({ source: sourceKey(s), instance: 'default' })),
    stats: { ...statsOf(list, overviewSources, recvCut), incidents: overview?.open_incidents || 0 },
  };

  const openInc = (Array.isArray(incidents) ? incidents : []).filter((i) => i.state !== 'RESOLVED');

  const seeded = SEEDED_WS.map((w) => {
    const members = list.filter((s) => w.sources.includes(sourceKey(s)));
    const wsIncs = openInc.filter((i) => w.services.includes(i.service));
    return {
      ...w,
      instances: members.map((s) => ({ source: sourceKey(s), instance: 'default' })),
      stats: { ...statsOf(members, overviewSources, recvCut), incidents: wsIncs.length },
      incidents: wsIncs.map((i) => ({
        id: i.id,
        severity: i.severity,
        state: i.state,
        title: i.title,
        service: i.service,
      })),
    };
  });

  const customRows = (Array.isArray(custom) ? custom : []).map((w) => ({
    ...w,
    local: true,
    instances: [],
    stats: { sources: 0, wired: 0, receiving: 0, incidents: 0, last: null },
  }));

  return [def, ...seeded, ...customRows];
}

// UC_META keys the seeded use-case definitions by id so a server workstation with
// a uc-* id inherits the same source/service scoping used offline.
const UC_META = Object.fromEntries(SEEDED_WS.map((w) => [w.id, w]));

// projectServerWorkstations maps the authoritative server workstation list onto the
// view shape the board/bar expect, computing live stats client-side from the
// same sources/overview/incidents snapshots the offline synthesis uses. Server
// rows are first-class (never `local`); a uc-* row is marked `seeded` and carries
// its source/service scope so the scoped board + use-case wiring render.
export function projectServerWorkstations(
  serverList,
  { sources = [], overview = {}, incidents = [] }
) {
  const list = Array.isArray(sources) ? sources : [];
  const overviewSources = overview?.sources || {};
  const recvCut = Date.now() - RECV_WINDOW_MS;
  const openInc = (Array.isArray(incidents) ? incidents : []).filter((i) => i.state !== 'RESOLVED');

  return (Array.isArray(serverList) ? serverList : []).map((w) => {
    const meta = UC_META[w.id];
    const isDefault = w.id === 'default';
    const sourceKeys = isDefault
      ? list.map(sourceKey)
      : meta
        ? meta.sources
        : [...new Set((w.instances || []).map((r) => r.source).filter(Boolean))];
    const members = list.filter((s) => sourceKeys.includes(sourceKey(s)));
    const services = meta ? meta.services : [];
    const wsIncs = services.length ? openInc.filter((i) => services.includes(i.service)) : [];
    const incidentCount = isDefault ? overview?.open_incidents || 0 : meta ? wsIncs.length : 0;
    return {
      ...w,
      seeded: Boolean(meta),
      server: true,
      sources: sourceKeys,
      services,
      instances: Array.isArray(w.instances) ? w.instances : [],
      stats: { ...statsOf(members, overviewSources, recvCut), incidents: incidentCount },
      incidents: wsIncs.map((i) => ({
        id: i.id,
        severity: i.severity,
        state: i.state,
        title: i.title,
        service: i.service,
      })),
    };
  });
}

// Honest one-line summary per workstation, ported from wsSummary().
export function workstationSummary(w) {
  const s = w?.stats || {};
  if (w?.seeded) {
    return `${s.receiving || 0}/${s.sources || 0} sources receiving · ${s.incidents || 0} incident${s.incidents === 1 ? '' : 's'}`;
  }
  if (w?.id === 'default') {
    return `${s.sources || 0} sources · ${s.receiving || 0} receiving · ${s.incidents || 0} incident${s.incidents === 1 ? '' : 's'} open`;
  }
  // A localStorage draft that never reached the server (offline fallback only).
  if (w?.local) return 'local draft — not yet on the server';
  // A real, server-persisted workstation.
  return `${s.receiving || 0}/${s.sources || 0} sources receiving · ${s.incidents || 0} incident${s.incidents === 1 ? '' : 's'}`;
}

// key:value label pairs as an ordered array (empty → sentinel).
export function workstationLabels(labels, max = 9) {
  const entries = Object.entries(labels || {});
  return entries.slice(0, max);
}

// Display label for a workstation row. The immutable engine-owned default row is
// now named "Default workstation" by the backend directly (the entity rename), so
// this simply surfaces the server-sent `name`; the legacy "Default workspace"
// string is still mapped for any snapshot restored from a pre-rename blob.
export function workstationDisplayName(w) {
  if (w?.id === 'default' && w?.name === 'Default workspace') return 'Default workstation';
  return w?.name || '';
}

// workstationsClaimingIncident — which workstation VIEWS claim an incident, with
// the reason stated. Workstations are read-time lenses, not incident fields:
// the default view shows everything; a uc-* view claims by its service scope
// (UC_META — the same rule the board's incident counts use). Rows without a
// service scope claim nothing. Pass the server list when available; an empty/
// absent list falls back to the seeded definitions so the answer stays honest
// offline (callers should label that provenance).
export function workstationsClaimingIncident(list, incident) {
  const service = incident?.service;
  if (!service) return [];
  const rows =
    Array.isArray(list) && list.length
      ? list
      : [{ id: 'default', name: 'Default workstation' }, ...SEEDED_WS];
  const claims = [];
  for (const w of rows) {
    if (w.id === 'default') {
      claims.push({
        id: w.id,
        name: workstationDisplayName(w) || 'Default workstation',
        reason: 'default view — shows every incident',
      });
      continue;
    }
    const services = UC_META[w.id]?.services || w.services || [];
    if (services.includes(service)) {
      claims.push({
        id: w.id,
        name: workstationDisplayName(w),
        reason: `service scope includes ${service}`,
      });
    }
  }
  return claims;
}

export function useSignalWorkstations({ sources = [], overview = null } = {}) {
  const [custom, setCustom] = useState(() => loadCustomWs());
  const [incidents, setIncidents] = useState([]);
  const [apiAvailable, setApiAvailable] = useState(null);
  const [serverWorkstations, setServerWorkstations] = useState(null); // raw API list (server mode)
  const [active, setActiveState] = useState(() => readJson(WS_ACTIVE_KEY, 'default') || 'default');
  const [recent, setRecent] = useState(() => {
    const stored = readJson(WS_RECENT_KEY, ['default']);
    return Array.isArray(stored) && stored.length ? stored : ['default'];
  });
  const [mode, setMode] = useState('board'); // 'board' | 'manage'
  const seededEnsured = useRef(false);

  const refetchServer = useCallback(async () => {
    const data = await signalApi.workstations().catch(() => null);
    if (Array.isArray(data?.workstations)) setServerWorkstations(data.workstations);
    return data?.workstations || null;
  }, []);

  // Auto-create the seeded per-use-case workstations once, so uc-a/uc-b/uc-c become
  // real, shareable server rows instead of client overlays. Missing-only, so it
  // is idempotent against an already-seeded backend.
  const ensureSeeded = useCallback(
    async (serverList) => {
      if (seededEnsured.current) return;
      seededEnsured.current = true;
      const present = new Set((serverList || []).map((w) => w.id));
      const missing = SEEDED_WS.filter((w) => !present.has(w.id));
      if (!missing.length) return;
      await Promise.allSettled(
        missing.map((w) =>
          signalApi.createWorkstation({
            id: w.id,
            name: w.name,
            labels: w.labels || {},
            instances: (w.sources || []).map((src) => ({ source: src, instance: 'default' })),
          })
        )
      );
      await refetchServer();
    },
    [refetchServer]
  );

  // Probe + poll the workstation API. 200 + {workstations:[…]} (D8) → SERVER MODE;
  // a failure marks OFFLINE but keeps polling, so a transient early-auth 401 (the
  // token/interceptor racing first paint) self-heals into server mode on the next
  // tick instead of pinning the shim forever. Once server mode is reached the poll
  // keeps the list fresh on the incident cadence.
  useEffect(() => {
    let cancelled = false;
    const tick = () => {
      if (document.hidden) return;
      signalApi
        .workstations()
        .then((data) => {
          if (cancelled) return;
          if (Array.isArray(data?.workstations)) {
            setApiAvailable(true);
            setServerWorkstations(data.workstations);
            ensureSeeded(data.workstations);
          } else {
            // A shaped-but-arrayless response (e.g. an HTML shell) is offline.
            setApiAvailable((prev) => (prev === true ? prev : false));
          }
        })
        .catch(() => {
          // Keep server mode if we already reached it (a blip); otherwise offline.
          if (!cancelled) setApiAvailable((prev) => (prev === true ? prev : false));
        });
    };
    tick(); // immediate probe
    const id = window.setInterval(tick, INCIDENTS_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [ensureSeeded]);

  // Poll incidents (projected to the 5 scoping fields) on the vanilla cadence.
  useEffect(() => {
    let cancelled = false;
    const loadIncidents = async () => {
      try {
        const res = await signalApi.incidents({ limit: 50 });
        if (cancelled) return;
        const items = Array.isArray(res) ? res : res?.incidents || res?.items || [];
        setIncidents(
          items.map((i) => ({
            id: i.id,
            severity: i.severity,
            state: i.state,
            title: i.title,
            service: i.service,
          }))
        );
      } catch {
        /* incident scoping is best-effort; keep last-known-good */
      }
    };
    const first = window.setTimeout(loadIncidents, 0);
    const id = window.setInterval(() => {
      if (!document.hidden) loadIncidents();
    }, INCIDENTS_POLL_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  const workstations = useMemo(() => {
    if (apiAvailable === true && serverWorkstations) {
      return projectServerWorkstations(serverWorkstations, {
        sources,
        overview: overview || {},
        incidents,
      });
    }
    return synthesizeWorkstations({ sources, overview: overview || {}, incidents, custom });
  }, [apiAvailable, serverWorkstations, sources, overview, incidents, custom]);

  // Repair a stale/archived active pointer.
  useEffect(() => {
    if (!workstations.some((w) => w.id === active)) {
      setActiveState('default');
      writeJson(WS_ACTIVE_KEY, 'default');
    }
  }, [workstations, active]);

  const setActive = useCallback((id) => {
    setActiveState(id);
    writeJson(WS_ACTIVE_KEY, id);
    setRecent((prev) => {
      const next = [id, ...prev.filter((x) => x !== id)].slice(0, 6);
      writeJson(WS_RECENT_KEY, next);
      return next;
    });
    setMode('board');
  }, []);

  // Deep link: /signal/integrations?ws=<id> activates that workstation once it
  // exists in the list (server rows can arrive after first paint). Consumed
  // once — after activation the stored selection is authoritative again.
  const pendingDeepLink = useRef(
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('ws') : null
  );
  useEffect(() => {
    const want = pendingDeepLink.current;
    if (!want) return;
    if (workstations.some((w) => w.id === want)) {
      pendingDeepLink.current = null;
      setActive(want);
    }
  }, [workstations, setActive]);

  const createWorkstation = useCallback(
    async ({ name, labels, description }) => {
      const trimmed = String(name || '').trim();
      if (!trimmed) return { error: 'name the workstation first' };
      const slug = trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40);
      if (!slug) return { error: 'use at least one letter or number' };
      const id = `ws-${slug}`;
      const cleanLabels = Object.fromEntries(
        Object.entries(labels || {}).filter(([, v]) => String(v || '').trim())
      );

      // Server mode: create through the real API so the workstation is durable and
      // shareable, then refresh from the authoritative list.
      if (apiAvailable === true) {
        if (workstations.some((w) => w.id === id)) {
          return { error: 'a workstation with that name already exists' };
        }
        try {
          await signalApi.createWorkstation({
            id,
            name: trimmed,
            description: String(description || '').trim(),
            labels: cleanLabels,
          });
          await refetchServer();
          setActive(id);
          return { id };
        } catch (err) {
          const msg =
            err?.response?.data?.message ||
            err?.response?.data?.error ||
            err?.message ||
            'failed to create workstation';
          return { error: msg };
        }
      }

      // Offline fallback: persist a localStorage draft.
      const existing = loadCustomWs();
      if (workstations.some((w) => w.id === id) || existing.some((w) => w.id === id)) {
        return { error: 'a workstation with that name already exists' };
      }
      const next = [
        ...existing,
        { id, name: trimmed, labels: cleanLabels, created_at: new Date().toISOString() },
      ];
      writeJson(WS_KEY, next);
      setCustom(next);
      setActive(id);
      return { id };
    },
    [apiAvailable, workstations, refetchServer, setActive]
  );

  const renameWorkstation = useCallback(
    async (id, name) => {
      const trimmed = String(name || '').trim();
      if (!trimmed) return;
      if (apiAvailable === true) {
        if (id === 'default') {
          toast.error('The default workstation cannot be renamed.');
          return;
        }
        try {
          await signalApi.updateWorkstation(id, { name: trimmed });
          await refetchServer();
        } catch (err) {
          toast.error(
            err?.response?.data?.message || err?.message || 'failed to rename workstation'
          );
        }
        return;
      }
      const list = loadCustomWs();
      const target = list.find((w) => w.id === id);
      if (!target) return;
      target.name = trimmed;
      writeJson(WS_KEY, list);
      setCustom([...list]);
    },
    [apiAvailable, refetchServer]
  );

  const archiveWorkstation = useCallback(
    async (id) => {
      if (apiAvailable === true) {
        if (id === 'default') {
          toast.error('The default workstation cannot be deleted.');
          return;
        }
        try {
          await signalApi.deleteWorkstation(id);
          await refetchServer();
        } catch (err) {
          toast.error(
            err?.response?.data?.message || err?.message || 'failed to delete workstation'
          );
          return;
        }
      } else {
        const list = loadCustomWs().filter((w) => w.id !== id);
        writeJson(WS_KEY, list);
        setCustom(list);
      }
      setRecent((prev) => {
        const next = prev.filter((x) => x !== id);
        writeJson(WS_RECENT_KEY, next);
        return next;
      });
      if (active === id) {
        setActiveState('default');
        writeJson(WS_ACTIVE_KEY, 'default');
      }
    },
    [apiAvailable, refetchServer, active]
  );

  const activeWs = useMemo(
    () => workstations.find((w) => w.id === active) || workstations[0],
    [workstations, active]
  );

  return {
    workstations,
    active,
    activeWs,
    recent,
    incidents,
    apiAvailable,
    mode,
    setMode,
    setActive,
    createWorkstation,
    renameWorkstation,
    archiveWorkstation,
  };
}

export default useSignalWorkstations;
