import { useCallback, useEffect, useRef, useState } from 'react';
import {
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
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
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

function StateCard({ icon: Icon, iconClass, title, children, spin }) {
  return (
    <div className="grid h-full place-items-center p-4">
      <div className="flex max-w-sm flex-col items-center gap-2.5 rounded-xl border bg-card px-8 py-7 text-center shadow-sm">
        <span
          className={cn(
            'grid h-10 w-10 place-items-center rounded-xl',
            iconClass || 'bg-primary/10 text-primary'
          )}
        >
          <Icon className={cn('h-5 w-5', spin && 'animate-spin')} />
        </span>
        <span className="text-sm font-semibold">{title}</span>
        <div className="text-xs leading-relaxed text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}

export default function StudioPreview({
  sessionId,
  appStatus,
  refreshKey = 0,
  sessionEnded = false,
  onResume,
  resuming = false,
}) {
  const [deviceSize, setDeviceSize] = useState(DEVICE_SIZE.DESKTOP);
  const [iframeKey, setIframeKey] = useState(0);
  // Keyed by session so a stale URL from a previous session never feeds the iframe.
  const [resolved, setResolved] = useState(null); // { sid, url }

  // A terminal session (failed/cancelled/completed) has no live pod even if app/status still
  // reports a stale endpoint — treat it as not-ready so the "Workspace paused → Reconnect" card
  // surfaces (otherwise a lease-expired build looks live but is dead, with no way to re-provision).
  const ready = Boolean(sessionId && appStatus?.ready && !sessionEnded);
  // A restored ended session (history) has no live app — show the same "send a message to resume"
  // card as an idle-timeout pause rather than an endless provisioning spinner.
  const paused = appStatus?.state === 'paused' || (sessionEnded && !ready);
  const dims = DEVICE_DIMENSIONS[deviceSize] || DEVICE_DIMENSIONS.desktop;

  // Signature of the build currently shown in the iframe, so a post-turn reload can wait until the
  // pod is serving the NEW build before swapping (see the reload effect below).
  const loadedSigRef = useRef(null);

  // Fingerprint the served app by fetching its index.html: Vite embeds content-hashed asset names
  // that change on every build, so any rebuild changes the document. Returns null when the probe is
  // unavailable (cross-origin fetch blocked / offline) — the caller then falls back to a timed reload.
  const fetchBuildSig = useCallback(async () => {
    if (!sessionId) return null;
    try {
      const url = await studioAppUrl(sessionId);
      if (!url) return null;
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return null;
      const html = await res.text();
      let h = 0;
      for (let i = 0; i < html.length; i += 1) h = (h * 31 + html.charCodeAt(i)) | 0;
      return `${html.length}:${h}`;
    } catch {
      return null;
    }
  }, [sessionId]);

  // The pod serves a STATIC `vite build` (no HMR); after the agent edits files, `vite build --watch`
  // rebuilds dist, which LAGS the turn-complete signal. Reloading on a fixed timer (the old 800ms)
  // shows the stale build until the user hits Refresh — the bug. Instead, poll the build signature
  // and reload exactly when the NEW build is live, with a staggered fallback if the probe is blocked.
  useEffect(() => {
    if (!refreshKey || !ready) return undefined;
    let cancelled = false;
    let settled = false;
    const timers = [];
    const at = (ms, fn) => timers.push(window.setTimeout(fn, ms));
    const reloadOnce = () => {
      if (cancelled || settled) return;
      settled = true;
      setIframeKey((k) => k + 1); // remount → fresh navigation; the iframe onLoad re-baselines the sig
    };
    const reloadNow = () => {
      if (!cancelled) setIframeKey((k) => k + 1);
    };
    const baseline = loadedSigRef.current;
    const poll = async (attempt) => {
      if (cancelled || settled) return;
      const sig = await fetchBuildSig();
      if (sig === null) {
        // Probe unavailable — staggered reloads cover a fast rebuild and a slow one (new deps →
        // npm install + full build) so the new build still surfaces without a manual Refresh.
        at(2200, reloadNow);
        at(6500, reloadNow);
        return;
      }
      if (baseline && sig !== baseline) {
        reloadOnce(); // new build is being served — reload precisely once
        return;
      }
      if (attempt < 20) at(1000, () => poll(attempt + 1));
      else reloadOnce(); // ~20s budget exhausted — reload anyway
    };
    at(700, () => poll(0));
    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [refreshKey, ready, fetchBuildSig]);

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

  const refresh = useCallback(() => setIframeKey((k) => k + 1), []);

  const openInNewTab = async () => {
    const url = resolvedUrl || (await studioAppUrl(sessionId));
    if (url) window.open(url, '_blank', 'noopener');
  };

  const sidShort = sessionId ? String(sessionId).slice(0, 8) : '—';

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
        <AppStateBadge sessionId={sessionId} appStatus={appStatus} />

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
          <StateCard icon={Eye} title="No live preview yet">
            Send the first prompt — a warm runner is leased and the generated app attaches here.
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
                onLoad={() => {
                  // Baseline the build now showing, so the next turn's reload waits for a DIFFERENT
                  // build before swapping (avoids reloading to the same stale dist).
                  fetchBuildSig().then((s) => {
                    if (s) loadedSigRef.current = s;
                  });
                }}
              />
            </div>
          </div>
        ) : paused ? (
          <StateCard
            icon={Pause}
            iconClass="bg-amber-500/10 text-amber-600 dark:text-amber-300"
            title="Workspace paused"
          >
            The pod lease was released. Your work is committed to the GitHub store — reconnect to a
            fresh runner seeded from the latest snapshot.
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
        ) : appStatus?.state === 'preparing' ? (
          <StateCard icon={Hammer} title="Starting dev server">
            The workspace is seeded from the Canvas starter and the dev server is booting — the
            preview attaches as soon as the app reports ready.
            {appStatus?.pod_name ? (
              <span className="mt-1.5 block font-mono text-[10.5px]">
                {appStatus.pod_name}
                {appStatus?.port ? ` · :${appStatus.port}` : ''}
              </span>
            ) : null}
          </StateCard>
        ) : (
          <StateCard icon={Loader2} spin title="Provisioning remote environment">
            Leasing a warm runner from the pool — FusionX boots headless and the workspace is seeded
            from the Canvas starter.
          </StateCard>
        )}
      </div>
    </div>
  );
}
