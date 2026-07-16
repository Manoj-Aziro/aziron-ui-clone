import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  ExternalLink,
  Eye,
  Hammer,
  Loader2,
  Lock,
  Monitor,
  Pause,
  RefreshCw,
  Smartphone,
  Tablet,
  XCircle,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { visualFor } from '@/components/pulse/PulseFlowTimeline';
import { DEVICE_SIZE, DEVICE_DIMENSIONS } from '@/constants/canvas-constants';
import { studioAppUrl } from '@/services/canvasApiService';

// Live app preview for Canvas Studio: the generated app served from the warm-pool pod
// (/api/v1/pulse/sessions/{sid}/app/, JWT appended as ?token= like PulseIDE). Pre-ready
// states render provisioning/preparing/paused cards instead of a dead iframe.

const DEVICE_ICONS = {
  [DEVICE_SIZE.DESKTOP]: Monitor,
  [DEVICE_SIZE.TABLET]: Tablet,
  [DEVICE_SIZE.MOBILE]: Smartphone,
};

// Size each icon to its device so tablet vs. phone read as different sizes, not just
// near-identical rounded rectangles at the same scale.
const DEVICE_ICON_CLS = {
  [DEVICE_SIZE.DESKTOP]: 'h-4 w-4',
  [DEVICE_SIZE.TABLET]: 'h-4 w-3',
  [DEVICE_SIZE.MOBILE]: 'h-3 w-2',
};

// Host badge driven by GET /sessions/{sid}/app/status (ready | preparing | paused).
// Exported so the page header can show the same state next to the layout tabs.
export function AppStateBadge({ sessionId, appStatus, className }) {
  let meta;
  if (!sessionId) {
    meta = { label: 'No session', cls: 'bg-muted text-muted-foreground border-transparent' };
  } else if (appStatus?.ready) {
    meta = { label: 'Live', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  } else if (appStatus?.state === 'paused') {
    meta = { label: 'Paused', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
  } else if (appStatus?.state === 'preparing') {
    meta = { label: 'Preparing…', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
  } else {
    meta = { label: 'Provisioning…', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
  }
  return (
    <Badge variant="outline" className={cn(meta.cls, className)}>
      {meta.label}
    </Badge>
  );
}

function BrewingMark({ icon: Icon, spin }) {
  return (
    <div className="relative grid h-28 w-28 place-items-center">
      <div className="absolute inset-0 rounded-full border border-cyan-200/20" />
      <div className="absolute inset-3 animate-spin rounded-full border border-transparent border-r-teal-300/60 border-t-cyan-300/80" />
      <div className="absolute inset-7 animate-[spin_3.5s_linear_infinite_reverse] rounded-full border border-transparent border-b-sky-300/70 border-l-teal-300/60" />
      <div className="grid h-14 w-14 place-items-center rounded-2xl border border-white/15 bg-white/10 shadow-[0_0_35px_rgba(34,211,238,0.22)] backdrop-blur">
        {Icon ? (
          <Icon className={cn('h-5 w-5 text-cyan-100', spin && 'animate-spin')} />
        ) : (
          <span className="h-3 w-3 animate-pulse rounded-full bg-cyan-200 shadow-[0_0_16px_rgba(103,232,249,0.9)]" />
        )}
      </div>
    </div>
  );
}

function StateCard({ icon: Icon, title, children, spin, footer }) {
  return (
    <div className="relative grid h-full min-h-[420px] place-items-center overflow-hidden bg-[#071016] p-4 text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_18%,rgba(20,184,166,0.24),transparent_34%),radial-gradient(circle_at_78%_78%,rgba(56,189,248,0.18),transparent_30%),linear-gradient(135deg,#071016_0%,#111827_56%,#121212_100%)]" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/60 to-transparent" />
      <div className="relative flex w-full max-w-lg flex-col items-center gap-4 text-center">
        <BrewingMark icon={Icon} spin={spin} />
        <div className="space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-cyan-200/75">
            FusionX workspace
          </p>
          <h2 className="text-3xl font-semibold tracking-normal">{title}</h2>
          <div className="text-sm leading-relaxed text-slate-300">{children}</div>
        </div>
        {footer}
      </div>
    </div>
  );
}

const STAGE_ACTIVE = new Set(['queued', 'dispatched', 'running']);
const isStageActive = (status) => STAGE_ACTIVE.has(String(status || '').toLowerCase());
const isStageDone = (status) => String(status || '').toLowerCase() === 'completed';
const isStageFailed = (status) => String(status || '').toLowerCase() === 'failed';

// Collapse stage runs to ONE entry per graph node (latest wins), in graph order, so the tracker shows
// the FULL pipeline — including nodes that haven't started yet — and a loopback re-run updates the
// node in place instead of appending a duplicate dot. Mirrors PulseFlowStepper's node ordering, tuned
// for the dark brewing surface (the stepper's own chrome is built for light/dark page cards).
function buildTrackerNodes(stages = [], graphNodes = []) {
  const byNode = {};
  for (const s of stages) {
    if (!s?.node_id) continue;
    const prev = byNode[s.node_id];
    const ts = (x) => new Date(x?.started_at || x?.created_at || 0).getTime();
    if (!prev || ts(s) >= ts(prev)) byNode[s.node_id] = s;
  }
  const order = graphNodes.length
    ? graphNodes.map((n) => ({ id: n.id, mode: n.mode }))
    : [...stages]
        .sort(
          (a, b) =>
            new Date(a?.started_at || a?.created_at || 0).getTime() -
            new Date(b?.started_at || b?.created_at || 0).getTime()
        )
        .map((s) => ({ id: s.node_id, mode: s.mode }));
  return order.map(({ id, mode }) => {
    const run = byNode[id];
    const status = run?.status || 'pending';
    const visual = visualFor(id, run?.mode || mode);
    return { id, label: visual.label, Icon: visual.Icon, status };
  });
}

// BuildStatusTracker — the live, compact pipeline shown inside the brewing card while a multi-stage
// Canvas build runs. The active stage's human label leads ("Building · Builder"), an ordered dot rail
// shows each node's status (done → check, active → pulsing ring, failed → ✕, pending → muted), and a
// subtle secondary line carries the agent's most recent activity when it's available. Self-contained
// on the dark glass surface — it reuses visualFor() for label/icon parity with the rest of the flow UI
// but renders its own chrome so it sits coherently on the brewing hero (not a page card).
function BuildStatusTracker({ buildStatus }) {
  const nodes = useMemo(
    () => buildTrackerNodes(buildStatus?.stages, buildStatus?.graphNodes),
    [buildStatus?.stages, buildStatus?.graphNodes]
  );
  if (nodes.length < 2) return null;

  const { activeLabel, activeRole, recentActivity } = buildStatus;
  const doneCount = nodes.filter((n) => isStageDone(n.status)).length;
  const headline = activeLabel ? `Building · ${activeLabel}` : 'Building';

  return (
    <div className="mt-1 w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3.5 text-left shadow-[0_1px_0_rgba(255,255,255,0.05)_inset] backdrop-blur">
      {/* Lead line: active stage label + its role, with a tiny N/M progress counter on the right. */}
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-cyan-50">{headline}</p>
          {activeRole ? (
            <p className="mt-0.5 truncate text-[11px] leading-snug text-slate-400">{activeRole}</p>
          ) : null}
        </div>
        <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-slate-400">
          {doneCount}/{nodes.length}
        </span>
      </div>

      {/* Dot rail: one node per pipeline stage with its live status. Horizontally scrolls if the
          pipeline is long (Canvas data flows can be ~10 nodes) so the card never blows out. */}
      <div className="mt-3 flex items-center overflow-x-auto pb-0.5">
        {nodes.map((n, i) => {
          const done = isStageDone(n.status);
          const active = isStageActive(n.status);
          const failed = isStageFailed(n.status);
          const Glyph = done ? Check : failed ? XCircle : n.Icon;
          const prevDone = i > 0 && isStageDone(nodes[i - 1].status);
          const prevActive = i > 0 && isStageActive(nodes[i - 1].status);
          return (
            <Fragment key={n.id}>
              {i > 0 ? (
                <span
                  className={cn(
                    'h-px min-w-[10px] flex-1 rounded',
                    prevDone ? 'bg-emerald-400/60' : prevActive ? 'bg-cyan-300/50' : 'bg-white/10'
                  )}
                />
              ) : null}
              <span
                title={`${n.label}${active ? ' — in progress' : done ? ' — done' : failed ? ' — failed' : ' — pending'}`}
                className={cn(
                  'relative grid h-6 w-6 shrink-0 place-items-center rounded-full border',
                  done && 'border-emerald-400/50 bg-emerald-400/15 text-emerald-200',
                  active && 'border-cyan-300/70 bg-cyan-300/15 text-cyan-100',
                  failed && 'border-red-400/50 bg-red-400/15 text-red-200',
                  !done && !active && !failed && 'border-white/12 bg-white/5 text-slate-500'
                )}
              >
                {active ? (
                  <span className="absolute -inset-0.5 animate-ping rounded-full ring-1 ring-cyan-300/40" />
                ) : null}
                <Glyph className="relative h-3 w-3" />
              </span>
            </Fragment>
          );
        })}
      </div>

      {/* Recent-activity line: the agent's latest move, best-effort from flow memory. Omitted when
          unavailable — the stage rail above is the must-have, this is the texture on top. */}
      {recentActivity ? (
        <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-snug text-slate-400">
          <span className="mt-1 h-1 w-1 shrink-0 animate-pulse rounded-full bg-cyan-300/80" />
          <span className="min-w-0 truncate">{recentActivity}</span>
        </p>
      ) : null}
    </div>
  );
}

function appRootLooksUnavailable(text, contentType = '') {
  const body = String(text || '').trim();
  const type = String(contentType || '').toLowerCase();
  if (!body) return true;
  if (/no route or bundle/i.test(body)) return true;
  // The runtime serves an auto-refreshing "brewing" page (this marker) until the Vite dev server is
  // up; keep showing the preparing card until the real app HTML serves, then mount the iframe once.
  if (body.includes('aziron-brewing')) return true;
  if (type.includes('application/json') && /"error"\s*:/.test(body)) return true;
  return false;
}

export default function StudioPreview({
  sessionId,
  appStatus,
  refreshKey = 0,
  sessionEnded = false,
  onResume,
  resuming = false,
  buildStatus = null,
  // servedAppUrl is the shared-runtime URL that serves this project's DURABLE bundle + live data
  // (…/api/v1/canvas/<user>/<project>/?token=). When the live session is gone (paused/ended) we serve
  // the finished app from here instead of only offering Reconnect — so reopening a built project shows
  // it immediately, no rebuild. Null when the project has no persisted bundle yet.
  servedAppUrl = null,
}) {
  const [deviceSize, setDeviceSize] = useState(DEVICE_SIZE.DESKTOP);
  const [iframeKey, setIframeKey] = useState(0);
  // Whether servedAppUrl actually serves a bundle (probed) — so we never show a blank frame for a
  // project that has no durable bundle.
  const [servedState, setServedState] = useState({ url: null, ok: false });
  // Keyed by session so a stale URL from a previous session never feeds the iframe.
  const [resolved, setResolved] = useState(null); // { sid, url }
  const [bundleProbe, setBundleProbe] = useState({ sid: null, state: 'idle', sig: null });

  // A terminal session (failed/cancelled/completed) has no live pod even if app/status still
  // reports a stale endpoint — treat it as not-ready so the "Workspace paused → Reconnect" card
  // surfaces (otherwise a lease-expired build looks live but is dead, with no way to re-provision).
  const endpointReady = Boolean(sessionId && appStatus?.ready && !sessionEnded);
  const bundleReady =
    endpointReady && bundleProbe.sid === sessionId && bundleProbe.state === 'ready';
  const ready = bundleReady;
  const effectiveAppStatus =
    endpointReady && !bundleReady
      ? { ...(appStatus || {}), ready: false, state: 'preparing' }
      : appStatus;
  // A restored ended session (history) has no live app — show the same "send a message to resume"
  // card as an idle-timeout pause rather than an endless provisioning spinner.
  const paused = effectiveAppStatus?.state === 'paused' || (sessionEnded && !ready);
  const dims = DEVICE_DIMENSIONS[deviceSize] || DEVICE_DIMENSIONS.desktop;

  // Fingerprint the served app by fetching its index.html: Vite embeds content-hashed asset names
  // that change on every build, so any rebuild changes the document. Returns null when the probe is
  // unavailable (cross-origin fetch blocked / offline) — the caller then falls back to a timed reload.
  const probeBuild = useCallback(async () => {
    if (!sessionId) return { state: 'idle', sig: null };
    try {
      const url = await studioAppUrl(sessionId);
      if (!url) return { state: 'preparing', sig: null };
      const res = await fetch(url, { cache: 'no-store' });
      const text = await res.text();
      if (!res.ok || appRootLooksUnavailable(text, res.headers.get('content-type'))) {
        return { state: 'preparing', sig: null };
      }
      const html = text;
      let h = 0;
      for (let i = 0; i < html.length; i += 1) h = (h * 31 + html.charCodeAt(i)) | 0;
      return { state: 'ready', sig: `${html.length}:${h}` };
    } catch {
      return { state: 'preparing', sig: null };
    }
  }, [sessionId]);

  // The runner can report an app port before Vite has produced a route bundle. Probe the app root
  // and keep showing the brewing screen while the proxy returns the known "no route or bundle" JSON.
  useEffect(() => {
    if (!endpointReady) {
      setBundleProbe({ sid: sessionId || null, state: 'idle', sig: null });
      return undefined;
    }
    let cancelled = false;
    let timer;
    const run = async () => {
      const result = await probeBuild();
      if (cancelled) return;
      setBundleProbe({ sid: sessionId, ...result });
      if (result.state !== 'ready') {
        timer = window.setTimeout(run, 2000);
      }
    };
    setBundleProbe((prev) =>
      prev.sid === sessionId && prev.state === 'ready'
        ? prev
        : { sid: sessionId, state: 'checking', sig: null }
    );
    run();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [endpointReady, sessionId, probeBuild, iframeKey, refreshKey]);

  // Live updates come from Vite HMR over the dev server (the runtime reverse-proxies the HMR
  // websocket), so the iframe stays MOUNTED across turns and the app hot-reloads in place while the
  // session is open — NO per-turn remount (a full reload would drop HMR + the app's own state). The
  // brewing page's auto-refresh handles the first brewing→app flip; the manual Refresh button remains.

  // Resolve the authed iframe URL once the app reports ready (token is async).
  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;
    studioAppUrl(sessionId).then((url) => {
      if (!cancelled) setResolved(url ? { sid: sessionId, url } : null);
    });
    return () => {
      cancelled = true;
    };
  }, [ready, sessionId, iframeKey]);

  const resolvedUrl = resolved?.sid === sessionId ? resolved.url : null;

  // Probe the durable served bundle (GET the app root) so the paused state can show the finished app
  // instead of a Reconnect-only card. Runs only when there's no live preview (paused) and a URL exists.
  const showServed = paused && Boolean(servedAppUrl);
  useEffect(() => {
    if (!showServed) {
      setServedState({ url: null, ok: false });
      return undefined;
    }
    let cancelled = false;
    fetch(servedAppUrl, { credentials: 'include' })
      .then((res) => {
        if (!cancelled) setServedState({ url: servedAppUrl, ok: res.ok });
      })
      .catch(() => {
        if (!cancelled) setServedState({ url: servedAppUrl, ok: false });
      });
    return () => {
      cancelled = true;
    };
  }, [showServed, servedAppUrl, refreshKey]);
  const servedReady = showServed && servedState.url === servedAppUrl && servedState.ok;

  const refresh = useCallback(() => setIframeKey((k) => k + 1), []);

  const openInNewTab = async () => {
    const url = resolvedUrl || (await studioAppUrl(sessionId));
    if (url) window.open(url, '_blank', 'noopener');
  };

  const sidShort = sessionId ? String(sessionId).slice(0, 8) : '—';

  // Live build tracker for the pre-ready "brewing" cards — only when a flow run is actually driving a
  // multi-stage build. Null (single-agent / no flow) leaves the cards on their static copy. Never
  // gates the flip to the live app: it's a footer on the not-yet-ready cards only.
  const buildFooter = buildStatus ? <BuildStatusTracker buildStatus={buildStatus} /> : null;

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-muted/20">
      {/* Toolbar */}
      <div className="flex items-center gap-2 border-b bg-background px-3 py-2">
        <Tabs value="preview">
          <TabsList className="h-8">
            <TabsTrigger value="preview" className="h-6 gap-1 px-2 text-xs">
              <Eye className="h-3.5 w-3.5" /> Preview
            </TabsTrigger>
            <TabsTrigger
              value="code"
              disabled
              title="Code view — coming with the studio editor"
              className="h-6 gap-1 px-2 text-xs"
            >
              <Code2 className="h-3.5 w-3.5" /> Code
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <AppStateBadge sessionId={sessionId} appStatus={effectiveAppStatus} />

        {/* Address chip */}
        <div className="mx-auto flex h-7 min-w-0 max-w-md flex-1 items-center gap-1.5 rounded-md border bg-background px-2.5 font-mono text-[11px] text-muted-foreground">
          <Lock className="h-3 w-3 shrink-0" />
          <span className="truncate">
            /api/v1/pulse/sessions/<span className="text-primary">{sidShort}</span>/app/
          </span>
        </div>

        <div className="flex items-center rounded-md border p-0.5">
          {Object.values(DEVICE_SIZE).map((size) => {
            const Icon = DEVICE_ICONS[size];
            return (
              <button
                key={size}
                type="button"
                title={DEVICE_DIMENSIONS[size].label}
                onClick={() => setDeviceSize(size)}
                className={cn(
                  'rounded p-1.5',
                  deviceSize === size
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted'
                )}
              >
                <Icon className={DEVICE_ICON_CLS[size]} />
              </button>
            );
          })}
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={refresh}
          disabled={!ready}
          title="Refresh"
        >
          <RefreshCw className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={openInNewTab}
          disabled={!ready}
          title="Open app in new tab"
        >
          <ExternalLink className="h-4 w-4" />
        </Button>
      </div>

      {/* Viewport */}
      <div className="min-h-0 flex-1 overflow-auto">
        {!sessionId ? (
          <StateCard icon={Eye} title="Something is brewing">
            Send the first prompt. Aziron will lease a runner, FusionX will build the app, and the
            preview will attach here when the bundle is ready.
          </StateCard>
        ) : ready ? (
          <div className="flex h-full w-full items-start justify-center p-4">
            <div
              className="h-full overflow-hidden rounded-xl border bg-card shadow-sm"
              style={{
                width: dims.width,
                height: dims.height === '100%' ? '100%' : dims.height,
                maxWidth: '100%',
              }}
            >
              {/* CRITICAL-2: allow-same-origin is REQUIRED. Without it the iframe gets an
                  opaque origin, so the gateway auth cookie (SameSite=Lax) isn't sent for
                  the app's sub-resources (JS/CSS/api) → blank preview. Matches PulseIDE. */}
              <iframe
                key={iframeKey}
                title="studio-app-preview"
                src={resolvedUrl || undefined}
                className="h-full w-full"
                style={{ border: 'none', minHeight: 480 }}
                sandbox="allow-same-origin allow-scripts allow-forms allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox"
              />
            </div>
          </div>
        ) : servedReady ? (
          // The live pod is gone but the app's durable bundle serves from the shared runtime — show
          // the finished app immediately (real data), no rebuild. A slim bar offers Reconnect to make
          // live edits again.
          <div className="flex h-full w-full flex-col">
            <div className="flex items-center justify-between gap-2 border-b bg-card/60 px-3 py-1.5 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Serving the last built version
              </span>
              {onResume ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 gap-1.5 px-2 text-[11px]"
                  onClick={onResume}
                  disabled={resuming}
                >
                  {resuming ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" />
                  )}
                  {resuming ? 'Reconnecting…' : 'Reconnect to edit'}
                </Button>
              ) : null}
            </div>
            <iframe
              key={`served-${iframeKey}`}
              title="studio-app-served"
              src={servedAppUrl}
              className="h-full w-full"
              style={{ border: 'none', minHeight: 480 }}
              sandbox="allow-same-origin allow-scripts allow-forms allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox"
            />
          </div>
        ) : paused ? (
          <StateCard icon={Pause} title="Something is brewing">
            The previous runner lease was released. Reconnect to continue from the latest
            checkpointed app state.
            {onResume ? (
              <Button size="sm" className="mt-3 gap-1.5" onClick={onResume} disabled={resuming}>
                {resuming ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                {resuming ? 'Reconnecting…' : 'Reconnect'}
              </Button>
            ) : null}
          </StateCard>
        ) : effectiveAppStatus?.state === 'preparing' ? (
          <StateCard icon={Hammer} title="Something is brewing" footer={buildFooter}>
            The workspace is being seeded and the Go runtime is attaching to the Vite build output.
            The preview will switch to the app when it reports ready.
            {appStatus?.pod_name ? (
              <span className="mt-1.5 block font-mono text-[10.5px]">
                {appStatus.pod_name}
                {appStatus?.port ? ` · :${appStatus.port}` : ''}
              </span>
            ) : null}
          </StateCard>
        ) : (
          <StateCard icon={Loader2} spin title="Something is brewing" footer={buildFooter}>
            A warm runner is being leased and FusionX is preparing the app workspace.
          </StateCard>
        )}
      </div>
    </div>
  );
}
