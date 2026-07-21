import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, Boxes, LockKeyhole, Plus, RefreshCcw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import DeliveryCard from '@/components/signal/DeliveryCard';
import WorkstationBar from '@/components/signal/WorkstationBar';
import PipelineBoard from '@/components/signal/PipelineBoard';
import UseCaseWiring from '@/components/signal/UseCaseWiring';
import SourceInspectorSheet from '@/components/signal/SourceInspectorSheet';
import ManageWorkstations from '@/components/signal/ManageWorkstations';
import NewWorkstationDialog from '@/components/signal/NewWorkstationDialog';
import { useSignalIntegrations } from '@/pages/Signal/hooks/useSignalIntegrations';
import { useSignalWorkstations } from '@/pages/Signal/hooks/useSignalWorkstations';
import { useSignalRuntime } from '@/pages/Signal/SignalRuntimeContext';
import { signalApi } from '@/services/signalApiService';
import { ago } from '@/lib/signal/format';

// SignalIntegrations — the Integrations view as a live pipeline instrument
// (ported from the finalized vanilla web/index.html board). Above a hybrid
// workstation bar sits the board: a senders column → Auth / Normalize / Correlate
// stage cards → an outcomes rail, connected by animated SVG flow wires whose
// style encodes each source's live state. Clicking a sender node opens the
// existing setup/credentials/test inspector in a Sheet. The default workstation
// shows the full board; seeded uc-* workstations show a scoped board (only their
// senders, wires and outcomes). Custom workstations are honest WIP shells until
// the workstation API ships. Everything stays on the same live polling.

const DEGRADED_WINDOW_MS = 30 * 60 * 1000;
// The correlation-engine snapshot (config, capability evidence, proposal
// queue) changes on operator action, not per event — a slow poll keeps the
// Stage 3 card live without joining the 2.5s ingest poll.
const ENGINE_POLL_MS = 30000;
const ENGINE_EVENT_SAMPLE = 50;

function IntegrationsSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading integrations">
      <Skeleton className="h-16 rounded-xl" />
      <Skeleton className="h-[420px] rounded-xl" />
    </div>
  );
}

// Page-level ingest-degraded banner: a source accepting events but failing to
// make them durable (delivery_errors) is a live 503-class failure the per-source
// inspectors can't represent. Ported from the vanilla ingestBannerHTML().
function ingestDegraded(sources) {
  const cut = Date.now() - DEGRADED_WINDOW_MS;
  const bad = (sources || []).filter(
    (s) => s.delivery_errors > 0 && s.last_error_at && new Date(s.last_error_at).getTime() > cut
  );
  if (!bad.length) return null;
  const total = bad.reduce((acc, s) => acc + (s.delivery_errors || 0), 0);
  const newest = [...bad].sort(
    (a, b) => new Date(b.last_error_at).getTime() - new Date(a.last_error_at).getTime()
  )[0];
  return {
    total,
    names: bad.map((s) => s.name || s.key).join(', '),
    latest: newest.last_error || 'persist failure',
    at: newest.last_error_at,
  };
}

export default function SignalIntegrations() {
  const { role } = useSignalRuntime();
  const canAdmin = role === 'admin';
  const {
    sources,
    delivery,
    awsStack,
    sourceStats,
    overview,
    loading,
    error,
    optionalErrors,
    reload,
  } = useSignalIntegrations({ admin: canAdmin });

  const ws = useSignalWorkstations({ sources, overview });
  const [newOpen, setNewOpen] = useState(false);
  const [inspect, setInspect] = useState(null); // { kind:'source', key } | { kind:'aws' }
  const [instancesBySource, setInstancesBySource] = useState({});
  // Live correlation-engine snapshot for the Stage 3 card + outcomes rail:
  //  - config: GET /api/v1/signal/config — live weights + attach threshold
  //  - meta: GET /api/v1/signal/meta — its `correlation_capabilities` object
  //    (latched SIGNAL_CORRELATION_* flags + signature mode) is the
  //    authoritative capability-chip source on current engines
  //  - events: a recent sample; on older engines without the meta surface the
  //    flagged capabilities fall back to field-presence detection (every new
  //    field is omitempty)
  //  - proposalsPending: the discovery queue's pending count (null when the
  //    endpoint is unavailable, e.g. an engine build without the discovery
  //    layer — the rail then hides the affordance entirely)
  // Each part degrades independently — the board renders the engine's real
  // defaults and hides advisory panels instead of pretending.
  const [engineSnapshot, setEngineSnapshot] = useState({
    config: null,
    meta: null,
    events: [],
    proposalsPending: null,
    topology: null,
  });
  const engineSeq = useRef(0);
  const loadEngine = useCallback(async () => {
    const seq = engineSeq.current + 1;
    engineSeq.current = seq;
    const [cfg, meta, evs, props, topo] = await Promise.allSettled([
      Promise.resolve().then(() => signalApi.config()),
      Promise.resolve().then(() => signalApi.meta()),
      Promise.resolve().then(() => signalApi.events({ limit: ENGINE_EVENT_SAMPLE })),
      Promise.resolve().then(() => signalApi.proposals({ status: 'pending' })),
      Promise.resolve().then(() => signalApi.topology()),
    ]);
    if (engineSeq.current !== seq) return;
    setEngineSnapshot({
      config: cfg.status === 'fulfilled' ? cfg.value || null : null,
      meta: meta.status === 'fulfilled' ? meta.value || null : null,
      events:
        evs.status === 'fulfilled'
          ? Array.isArray(evs.value)
            ? evs.value
            : evs.value?.events || []
          : [],
      proposalsPending:
        props.status === 'fulfilled'
          ? (Array.isArray(props.value) ? props.value : props.value?.proposals || []).length
          : null,
      // Feeds the Correlate card's "Knowledge source · Atlas" block; null on
      // failure hides the block rather than showing invented provenance.
      topology: topo.status === 'fulfilled' ? topo.value || null : null,
    });
  }, []);
  useEffect(() => {
    loadEngine();
    const id = window.setInterval(() => {
      if (!document.hidden) loadEngine();
    }, ENGINE_POLL_MS);
    return () => {
      engineSeq.current += 1; // invalidate any in-flight load after unmount
      window.clearInterval(id);
    };
  }, [loadEngine]);
  const engine = useMemo(
    () => ({
      ...engineSnapshot,
      // The proposal queue is reviewed on the Correlation admin view; viewers
      // get the count without a dead admin link.
      proposalsHref: canAdmin ? '/signal/correlation' : null,
    }),
    [engineSnapshot, canAdmin]
  );

  // Fetch the addressable instances for every source that has more than one, so
  // the board sender nodes can render their instance chips (multi-workspace, PR5).
  const multiInstanceSig = useMemo(
    () =>
      (sources || [])
        .filter((s) => Number(s.instance_count || 1) > 1)
        .map((s) => `${s.key}:${s.instance_count}`)
        .join('|'),
    [sources]
  );
  useEffect(() => {
    if (!multiInstanceSig) {
      // No multi-instance source: clear only when non-empty so we never trigger a
      // needless re-render when there was nothing to clear.
      setInstancesBySource((prev) => (Object.keys(prev).length ? {} : prev));
      return undefined;
    }
    let cancelled = false;
    const keys = multiInstanceSig.split('|').map((entry) => entry.split(':')[0]);
    Promise.allSettled(keys.map((key) => signalApi.instances(key))).then((results) => {
      if (cancelled) return;
      const next = {};
      results.forEach((res, i) => {
        if (res.status === 'fulfilled' && Array.isArray(res.value?.instances)) {
          next[keys[i]] = res.value.instances;
        }
      });
      setInstancesBySource(next);
    });
    return () => {
      cancelled = true;
    };
  }, [multiInstanceSig]);

  const initialLoading = loading && !sources.length && !delivery;
  const degraded = useMemo(() => ingestDegraded(sources), [sources]);

  const activeWs = ws.activeWs;
  const isManage = ws.mode === 'manage';
  // A workstation renders the scoped pipeline board when it actually has a
  // membership to scope BY: the seeded use-case rows, or any server-persisted
  // row carrying source instances (D8). Only a row with no members left falls
  // through to the empty state.
  const isScoped =
    !isManage &&
    (Boolean(activeWs?.seeded) ||
      (Boolean(activeWs?.server) && (activeWs?.instances?.length || 0) > 0));
  const isCustomEmpty = !isManage && !isScoped && activeWs?.id !== 'default';
  const isDefault = !isManage && activeWs?.id === 'default';

  // The seeded per-use-case workstations power the rail's compact "Use-case
  // workstations" switcher (default board) and the "Other use-case workstations"
  // sibling list (scoped board). Row clicks reuse the workstation hook's setActive.
  const useCaseWorkstations = useMemo(
    () => ws.workstations.filter((w) => w.seeded),
    [ws.workstations]
  );

  const openSource = (key) => setInspect({ kind: 'source', key });
  const openAws = () => setInspect({ kind: 'aws' });
  const addSource = (group) =>
    toast.info(
      `Add a ${group} source — connect via a sender node's inspector. The full catalog picker lands with the workstation API.`
    );

  const handleRename = (workstation) => {
    const next = window.prompt('Rename workstation', workstation.name);
    if (next === null) return;
    ws.renameWorkstation(workstation.id, next);
  };
  const handleArchive = (workstation) => {
    const ok = window.confirm(
      `Archive workstation "${workstation.name}"? It has no attached sources — this only removes it from this browser.`
    );
    if (ok) ws.archiveWorkstation(workstation.id);
  };

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Integrations</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live ingestion pipeline — senders, stages, and outcomes per workstation.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => {
            reload();
            loadEngine();
          }}
        >
          <RefreshCcw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {initialLoading ? (
        <IntegrationsSkeleton />
      ) : error && !sources.length ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-8 text-center">
          <p className="text-sm font-medium text-destructive">
            {error.message || 'Failed to load integrations'}
          </p>
          <Button variant="outline" size="sm" className="mt-4" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <WorkstationBar
            workstations={ws.workstations}
            active={ws.active}
            recent={ws.recent}
            onSwitch={ws.setActive}
            onNew={() => setNewOpen(true)}
            onManage={() => ws.setMode('manage')}
            trailing={
              <Button size="sm" className="gap-1.5" onClick={() => addSource('new')}>
                <Plus className="h-4 w-4" /> Add source
              </Button>
            }
          />

          {degraded ? (
            <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
              <div>
                <span className="font-semibold">Ingest degraded</span> — {degraded.total} delivery
                error{degraded.total > 1 ? 's' : ''} on {degraded.names}: events are being accepted
                but not made durable. Check the engine&apos;s persistence path (DB).
                <div className="mt-0.5 text-[11px] text-destructive/80">
                  latest: {degraded.latest} · {ago(degraded.at)}
                </div>
              </div>
            </div>
          ) : null}

          {error ? (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4" />
              Source refresh is degraded. Showing the last successful integration snapshot.
            </div>
          ) : null}
          {optionalErrors?.length ? (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4" />
              Integration data is unavailable: {optionalErrors.join(', ')}.
            </div>
          ) : null}
          {!canAdmin ? (
            <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
              <LockKeyhole className="h-4 w-4" />
              Read-only workstation view. Signal admins manage credentials, tests, and onboarding.
            </div>
          ) : null}

          {isManage ? (
            <ManageWorkstations
              workstations={ws.workstations}
              active={ws.active}
              onOpen={ws.setActive}
              onNew={() => setNewOpen(true)}
              onBack={() => ws.setMode('board')}
              onRename={handleRename}
              onArchive={handleArchive}
            />
          ) : isScoped ? (
            <>
              <PipelineBoard
                sources={sources}
                sourceStats={sourceStats}
                overview={overview}
                incidents={ws.incidents}
                scope={activeWs}
                engine={engine}
                useCaseWorkstations={useCaseWorkstations}
                instancesBySource={instancesBySource}
                onSwitchWorkstation={ws.setActive}
                onOpenSource={openSource}
                onAddSource={addSource}
                onOpenAws={openAws}
              />
              {/* The read scope in the server's own terms: which (source,
                  instance) pairs this view reads and which labels it filters
                  on. These are the exact parameters the API applies for
                  ?workstation=<id> — a view over ingest, never a routing rule
                  (every event still reaches the engine and correlates globally). */}
              {activeWs?.server &&
              ((activeWs.instances?.length || 0) > 0 ||
                Object.keys(activeWs.label_selector || {}).length > 0) ? (
                <div className="rounded-xl border border-border bg-card px-4 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Read scope · server-defined
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {(activeWs.instances || []).map((ref) => (
                      <span
                        key={`${ref.source}/${ref.instance}`}
                        className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-foreground/80"
                        title={`ingest endpoint: /signal/ingest/${ref.source}/${ref.instance}`}
                      >
                        {ref.source}/{ref.instance}
                      </span>
                    ))}
                    {Object.entries(activeWs.label_selector || {}).map(([key, value]) => (
                      <span
                        key={key}
                        className="rounded border border-blue-400/40 px-1.5 py-0.5 font-mono text-[10px] text-blue-600 dark:text-blue-400"
                        title="label selector applied to reads"
                      >
                        {key}={value}
                      </span>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[10.5px] text-muted-foreground">
                    Reads are filtered to these members; correlation and ingest stay global.
                  </p>
                </div>
              ) : null}
              {/* full wiring detail for the scoped use case — rendered exactly
                  once here (the rail no longer duplicates the UC card). */}
              {activeWs?.seeded ? (
                <UseCaseWiring sources={sources} sourceStats={sourceStats} only={activeWs.id} />
              ) : null}
            </>
          ) : isCustomEmpty ? (
            <div className="rounded-xl border border-border bg-card px-6 py-10 text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-muted text-muted-foreground">
                <Boxes className="h-6 w-6" />
              </div>
              <p className="mt-4 text-base font-semibold text-foreground">
                {activeWs.name} — empty workstation
              </p>
              <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
                {activeWs?.server ? (
                  <>
                    No source instances attached yet. Add members (source + instance) so this view
                    scopes reads to them — correlation stays global either way, and live ingest
                    keeps flowing into the default workstation meanwhile.
                  </>
                ) : (
                  <>
                    Local draft — this workstation lives in your browser (
                    <span className="font-mono text-[12px]">signal_workstations_v1</span>) and has
                    not been saved to the server. Live ingest keeps flowing into the default
                    workstation meanwhile.
                  </>
                )}
              </p>
              <div className="mt-5 flex items-center justify-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => ws.setActive('default')}
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to stg01 · aziron-mesh
                </Button>
                <Button variant="outline" size="sm" onClick={() => ws.setMode('manage')}>
                  Manage workstations
                </Button>
              </div>
            </div>
          ) : isDefault ? (
            <>
              <PipelineBoard
                sources={sources}
                sourceStats={sourceStats}
                overview={overview}
                incidents={ws.incidents}
                engine={engine}
                useCaseWorkstations={useCaseWorkstations}
                instancesBySource={instancesBySource}
                onSwitchWorkstation={ws.setActive}
                onOpenSource={openSource}
                onAddSource={addSource}
                onOpenAws={openAws}
              />
              <DeliveryCard delivery={delivery} onSaved={reload} readOnly={!canAdmin} />
            </>
          ) : null}
        </div>
      )}

      <NewWorkstationDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        onCreate={ws.createWorkstation}
      />
      <SourceInspectorSheet
        inspect={inspect}
        onOpenChange={setInspect}
        sources={sources}
        sourceStats={sourceStats}
        awsStack={awsStack}
        canAdmin={canAdmin}
        onChanged={reload}
      />
    </section>
  );
}
