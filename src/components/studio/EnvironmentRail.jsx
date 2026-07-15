import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Brain,
  Code2,
  Coins,
  Database,
  FileDiff,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Github,
  Globe,
  History,
  Laptop,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Server,
  Square,
  Trash2,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { Streamdown } from 'streamdown';

import { Badge } from '@/components/ui/badge';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { LiveDot, Segmented } from '@/components/pulse/atoms';
import FlowMetricsPanel from '@/components/pulse/FlowMetricsPanel';
import PulseChangesDiff from '@/components/pulse/PulseChangesDiff';
import SourceCatalogSheet from '@/components/studio/SourceCatalogSheet';
import { pulseApi } from '@/services/pulseApiService';
import { canvasApi, studioIdeUrl } from '@/services/canvasApiService';

// Activity-bar Environment rail for Canvas Studio: a thin labeled icon strip on the right
// edge swaps a single full-height flyout (Env · Changes · Versions · Sources · Memory · Usage ·
// Actions). Sections are flat tabs — adding one costs an icon, not vertical space — and the flyout
// collapses to the strip to give the canvas its width back. The Usage tab shows the flow's token
// consumption + cost and peak-context, lifted from the chat's FlowTurnCard (multi-agent path).

function PodDot({ appStatus }) {
  if (appStatus?.ready) return <LiveDot size="h-2 w-2" />;
  if (appStatus?.state === 'paused')
    return <span className="h-2 w-2 rounded-full bg-amber-500" title="Paused" />;
  return <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" title="Preparing" />;
}

// Pod-stats formatting for the Environment rail (driven by appStatus.runner from /app/status).
function podImageTag(image) {
  if (!image) return '—';
  const tag = String(image).split(':').pop();
  return tag || String(image);
}

function formatPodMem(mb) {
  if (!mb || mb <= 0) return '—';
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GiB` : `${mb} MiB`;
}

function formatUptime(iso) {
  if (!iso) return '—';
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return '—';
  const m = Math.floor(ms / 60000);
  if (m < 1) return '<1m';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  const d = Math.floor(h / 24);
  return `${d}d ${h % 24}h`;
}

const STATUS_LETTER = {
  added: { letter: 'A', cls: 'text-emerald-600 dark:text-emerald-400' },
  removed: { letter: 'D', cls: 'text-red-600 dark:text-red-400' },
  deleted: { letter: 'D', cls: 'text-red-600 dark:text-red-400' },
  renamed: { letter: 'R', cls: 'text-blue-600 dark:text-blue-400' },
  modified: { letter: 'M', cls: 'text-amber-600 dark:text-amber-400' },
};

function fileBadge(status) {
  return STATUS_LETTER[(status || '').toLowerCase()] || STATUS_LETTER.modified;
}

function ActionButton({ icon: Icon, label, hint, onClick, disabled, disabledTip, danger }) {
  const btn = (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex h-8 w-full items-center gap-2 rounded-lg border bg-card px-2.5 text-left text-xs font-medium shadow-sm transition',
        disabled ? 'cursor-not-allowed opacity-50' : 'hover:bg-muted',
        danger ? 'text-destructive hover:bg-destructive/10' : 'text-foreground'
      )}
    >
      <Icon className={cn('h-3.5 w-3.5', danger ? 'text-destructive' : 'text-muted-foreground')} />
      {label}
      {hint ? (
        <span className="ml-auto font-mono text-[10px] text-muted-foreground">{hint}</span>
      ) : null}
    </button>
  );
  if (!disabled || !disabledTip) return btn;
  // Radix tooltips don't fire on disabled elements — wrap in a span.
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="block w-full">{btn}</span>
      </TooltipTrigger>
      <TooltipContent side="left" className="max-w-60">
        {disabledTip}
      </TooltipContent>
    </Tooltip>
  );
}

const SECTIONS = [
  { id: 'env', label: 'Env', icon: Server },
  { id: 'changes', label: 'Changes', icon: FileDiff },
  { id: 'versions', label: 'Versions', icon: History },
  { id: 'sources', label: 'Sources', icon: Database },
  // Memory: the shared, append-only flow-memory doc — only meaningful on the multi-agent flow path.
  { id: 'memory', label: 'Memory', icon: Brain },
  // Usage: token consumption + cost and peak-context across the flow's stages (multi-agent only).
  { id: 'usage', label: 'Usage', icon: Coins },
  { id: 'actions', label: 'Actions', icon: Zap },
];

// Flow-memory doc through the app's markdown reader (same renderer + prose styling as the Pulse
// fix-flow Memory tab), scaled down for the rail pane.
function MemoryDoc({ doc }) {
  return (
    <Streamdown
      className="prose prose-sm max-w-none dark:prose-invert [overflow-wrap:anywhere] text-xs leading-5 text-muted-foreground
        prose-headings:my-1.5 prose-headings:font-semibold prose-headings:text-primary
        prose-h2:text-xs prose-h3:text-[11px] prose-h4:text-[11px]
        prose-p:my-1.5 prose-p:text-xs prose-p:leading-5
        prose-li:my-0.5 prose-li:text-xs prose-li:leading-5 prose-ul:my-1.5 prose-ol:my-1.5
        prose-strong:text-foreground prose-code:text-[11px] prose-code:font-semibold prose-code:break-all"
    >
      {String(doc || '')}
    </Streamdown>
  );
}

// Strip button: vertical icon + always-on label + optional count badge / status dot. Keeping the
// label visible is the fix for the icon-only discoverability tax; the badge surfaces activity from
// the collapsed strip without opening the flyout.
function StripButton({ section, active, onClick, badge, badgeHot, dot }) {
  const { icon: Icon, label } = section;
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-pressed={active}
      className={cn(
        'relative flex w-full flex-col items-center justify-center gap-1 py-2.5 transition',
        active ? 'text-primary' : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
      )}
    >
      {active ? (
        <span className="absolute inset-y-2 right-0 w-[2.5px] rounded-l bg-primary" />
      ) : null}
      <Icon className="h-[18px] w-[18px]" />
      <span className="text-[9px] font-semibold">{label}</span>
      {dot ? <span className="absolute right-3 top-2">{dot}</span> : null}
      {badge != null ? (
        <span
          className={cn(
            'absolute right-2.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full px-1 font-mono text-[9px] font-bold',
            badgeHot
              ? 'animate-pulse bg-primary text-primary-foreground'
              : 'bg-primary/15 text-primary'
          )}
        >
          {badge}
        </span>
      ) : null}
    </button>
  );
}

export default function EnvironmentRail({
  sessionId,
  flowRunId,
  flowMetrics,
  projectId,
  branchName,
  appStatus,
  changesRefreshKey,
  onStop,
  stopping,
  onRestore,
  restoring,
  onResume,
  resuming,
  sessionEnded,
  onSourceConnected,
}) {
  const [files, setFiles] = useState([]);
  const [changesError, setChangesError] = useState(null);
  const [changesSessionId, setChangesSessionId] = useState(null);
  const [diffOpen, setDiffOpen] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  // GitHub store state: { bound, repo_full_name, branch, versions: [{name, tag, sha}] }.
  const [gitStore, setGitStore] = useState(null);
  const [confirmRestore, setConfirmRestore] = useState(null); // the version pending confirm
  // P5 data-sources: real declared sources (parsed from the manifest) + the connector catalog sheet.
  const [sources, setSources] = useState([]);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [connecting, setConnecting] = useState(false);
  // Multi-agent flow path: the shared, append-only flow-memory doc, refetched as stages complete.
  const [flowMemory, setFlowMemory] = useState('');
  // Single-agent path: FusionX keeps its working memory in ./fusionx/{PLAN,TODO,DECISIONS,AUDIT}.md.
  const [fusionxDocs, setFusionxDocs] = useState([]);
  const [metricsTab, setMetricsTab] = useState('tokens'); // Usage pane: Tokens | Context
  const devServerReady = Boolean(sessionId && appStatus?.ready && !sessionEnded);
  const ideDisabledTip = sessionEnded
    ? 'Reconnect the runner before opening the IDE.'
    : !sessionId
      ? 'Start a session first.'
      : appStatus?.state === 'paused'
        ? 'Reconnect the runner before opening the IDE.'
        : 'Wait for the dev server to finish starting.';

  // Activity-bar state: which section's flyout is open, and whether the flyout is collapsed to the
  // bare icon strip. Both persist so the rail reopens the way the user left it.
  const [section, setSection] = useState(
    () => localStorage.getItem('canvas:railSection') || 'changes'
  );
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem('canvas:railCollapsed') === '1'
  );
  useEffect(() => {
    localStorage.setItem('canvas:railSection', section);
  }, [section]);
  useEffect(() => {
    localStorage.setItem('canvas:railCollapsed', collapsed ? '1' : '0');
  }, [collapsed]);
  // Click a section icon: open it; clicking the already-open section collapses the flyout (VS Code).
  const pickSection = useCallback(
    (id) => {
      setCollapsed((wasCollapsed) => {
        if (!wasCollapsed && id === section) return true;
        return false;
      });
      setSection(id);
    },
    [section]
  );

  // Drag-resizable flyout width (persisted). Clamp keeps the rail usable on small screens.
  const RAIL_MIN = 240;
  const RAIL_MAX = 560;
  const [railWidth, setRailWidth] = useState(() => {
    const saved = Number(localStorage.getItem('canvas:railWidth'));
    return saved >= RAIL_MIN && saved <= RAIL_MAX ? saved : 300;
  });
  const dragState = useRef(null);
  const onResizeStart = useCallback(
    (e) => {
      e.preventDefault();
      dragState.current = { startX: e.clientX, startW: railWidth };
      const onMove = (ev) => {
        if (!dragState.current) return;
        // Flyout sits on the right, so dragging the handle left (negative delta) widens it.
        const next = Math.min(
          RAIL_MAX,
          Math.max(RAIL_MIN, dragState.current.startW - (ev.clientX - dragState.current.startX))
        );
        setRailWidth(next);
      };
      const onUp = () => {
        if (dragState.current) localStorage.setItem('canvas:railWidth', String(railWidth));
        dragState.current = null;
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        document.body.style.userSelect = '';
      };
      document.body.style.userSelect = 'none';
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [railWidth]
  );
  // Persist the final width whenever it settles (covers keyboard / programmatic changes too).
  useEffect(() => {
    localStorage.setItem('canvas:railWidth', String(railWidth));
  }, [railWidth]);

  // Reset the compact list when the session changes (render-phase adjustment).
  const [prevSessionId, setPrevSessionId] = useState(sessionId);
  if (prevSessionId !== sessionId) {
    setPrevSessionId(sessionId);
    setFiles([]);
    setChangesSessionId(null);
    setChangesError(null);
  }

  // Compact changes list (full diff lives in the sheet via PulseChangesDiff).
  // Flow-mode builds do not write diffs to the preview/resume session; the runner reports the
  // latest checkpoint diff from the stage session. Walk newest stage first so later read-only stages
  // do not hide the last real app edit, then fall back to the preview session for classic paths.
  useEffect(() => {
    if (!sessionId && !flowRunId) {
      setFiles([]);
      setChangesSessionId(null);
      setChangesError(null);
      return undefined;
    }
    let cancelled = false;
    let timer;
    const load = async () => {
      const candidateSessionIds = [];
      let activeFlow = false;
      if (flowRunId) {
        try {
          const data = await canvasApi.getFlowRun(flowRunId);
          const status = String(data?.run?.status || '').toLowerCase();
          activeFlow = status === 'queued' || status === 'running';
          const stages = Array.isArray(data?.stages) ? data.stages : [];
          const stageSessionIds = stages
            .filter((s) => s?.session_id)
            .sort((a, b) => {
              const ta = new Date(a.started_at || a.created_at || 0).getTime();
              const tb = new Date(b.started_at || b.created_at || 0).getTime();
              return tb - ta;
            })
            .map((s) => s.session_id);
          for (const id of stageSessionIds) {
            if (!candidateSessionIds.includes(id)) candidateSessionIds.push(id);
          }
        } catch {
          /* fall back to sessionId below */
        }
      }
      if (sessionId && !candidateSessionIds.includes(sessionId)) {
        candidateSessionIds.push(sessionId);
      }
      if (candidateSessionIds.length === 0) {
        return { payload: { files: [] }, sourceSessionId: null, activeFlow };
      }
      let last = { files: [] };
      let lastSessionId = null;
      let lastError = null;
      for (const id of candidateSessionIds) {
        try {
          const res = await pulseApi.getChanges(id);
          last = res || { files: [] };
          lastSessionId = id;
          if ((res?.files || []).length > 0)
            return { payload: res, sourceSessionId: id, activeFlow };
        } catch (e) {
          lastError = e;
        }
      }
      if (lastError && (last?.files || []).length === 0) throw lastError;
      return { payload: last, sourceSessionId: lastSessionId, activeFlow };
    };
    const tick = () => {
      load()
        .then(({ payload, sourceSessionId, activeFlow }) => {
          if (cancelled) return;
          setFiles(payload?.files || []);
          setChangesSessionId(sourceSessionId || null);
          setChangesError(null);
          if (activeFlow) timer = window.setTimeout(tick, 4000);
        })
        .catch((e) => {
          if (!cancelled) {
            setChangesSessionId(null);
            setChangesError(e?.message || 'Failed to load changes');
            if (flowRunId) timer = window.setTimeout(tick, 8000);
          }
        });
    };
    tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sessionId, flowRunId, changesRefreshKey]);

  /*
   * The effect above owns both one-shot and running-flow refreshes. Keep the dependency on
   * changesRefreshKey so terminal flow completion and classic turn completion still force an
   * immediate re-read; the internal timer handles per-stage handoff updates while the flow runs.
   */
  // GitHub-store versions: refetched after every completed turn (the runner pushes a
  // checkpoint tag per turn, so changesRefreshKey is the right invalidation signal).
  useEffect(() => {
    if (!projectId) return undefined;
    let cancelled = false;
    canvasApi
      .getVersions(projectId)
      .then((res) => {
        if (cancelled) return;
        setGitStore(res?.data || null);
      })
      .catch(() => {
        // A transient fetch failure must not flip the panel to "Not linked" — keep the
        // last known store state; the next turn's refetch self-heals.
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, changesRefreshKey]);

  const versions = gitStore?.bound ? gitStore.versions || [] : [];

  // P5: the project's CONFIGURED data sources (added via the catalog WITHOUT running the agent;
  // stored in .fusionx/sources.json). The next build wires them in. Re-reads on mount/turn.
  useEffect(() => {
    if (!projectId) {
      setSources([]);
      return undefined;
    }
    let cancelled = false;
    canvasApi
      .getSources(projectId)
      .then((res) => {
        if (!cancelled) setSources(Array.isArray(res?.data) ? res.data : []);
      })
      .catch(() => {
        if (!cancelled) setSources([]);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, changesRefreshKey]);

  // Flow-memory doc (multi-agent path): the shared .pulse/flow-memory.md grows as each stage hands
  // off MID-FLOW, so a one-shot fetch only ever shows the early header (Request + Pipeline Plan).
  // Poll while the flow is active so Datasource/Data/Layout/… appear as they complete; self-stop at
  // a terminal status. changesRefreshKey re-arms across turn boundaries.
  useEffect(() => {
    if (!flowRunId) {
      setFlowMemory('');
      return undefined;
    }
    let cancelled = false;
    let timer;
    const TERMINAL = ['completed', 'failed', 'cancelled'];
    const load = async () => {
      try {
        const res = await canvasApi.getFlowRun(flowRunId);
        if (cancelled) return;
        setFlowMemory(res?.memory || '');
        const status = String(res?.run?.status || res?.status || '').toLowerCase();
        if (!TERMINAL.includes(status)) timer = setTimeout(load, 4000);
      } catch {
        // best-effort; back off and retry so a blip doesn't strand the panel
        if (!cancelled) timer = setTimeout(load, 8000);
      }
    };
    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [flowRunId, changesRefreshKey]);

  // Single-agent path: FusionX maintains working memory in ./fusionx/{PLAN,TODO,DECISIONS,AUDIT}.md.
  // There is no multi-agent flow memory here, so read those files from the project store (committed
  // with each checkpoint) and surface them in the Memory pane. Best-effort: a file that isn't present
  // yet (or an unbound local-only project whose store has no copy) is simply skipped.
  useEffect(() => {
    if (flowRunId || !projectId) {
      setFusionxDocs([]);
      return undefined;
    }
    let cancelled = false;
    let timer;
    let rounds = 0;
    const FILES = [
      { name: 'PLAN.md', path: 'fusionx/PLAN.md' },
      { name: 'TODO.md', path: 'fusionx/TODO.md' },
      { name: 'DECISIONS.md', path: 'fusionx/DECISIONS.md' },
      { name: 'AUDIT.md', path: 'fusionx/AUDIT.md' },
    ];
    const load = async () => {
      const docs = [];
      for (const f of FILES) {
        try {
          const res = await canvasApi.getFileContent(projectId, f.path);
          const content = String(res?.data?.content || '').trim();
          if (content) docs.push({ name: f.name, content });
        } catch {
          /* not present yet (or store has no copy) — skip */
        }
      }
      if (cancelled) return;
      setFusionxDocs(docs);
      rounds += 1;
      // Poll while the build is live so PLAN/TODO appear as FusionX writes them; stop once the
      // session has ended or we've polled long enough.
      if (sessionId && !sessionEnded && rounds < 40) timer = setTimeout(load, 6000);
    };
    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [flowRunId, projectId, sessionId, sessionEnded]);

  // Save a configured source — stores it in project memory; NO agent run. The endpoint returns the
  // updated list so the panel updates without a re-fetch.
  const saveSource = async (cfg) => {
    if (!projectId) return;
    setConnecting(true);
    try {
      const res = await canvasApi.addSource(projectId, cfg);
      setSources(Array.isArray(res?.data) ? res.data : []);
      setCatalogOpen(false);
      // Steer a live agent to integrate the source right now; with no live session it lands on
      // the next build (the StartCanvas sources preamble wires it). onSourceConnected returns
      // true when it actually steered.
      const steered = onSourceConnected?.(cfg);
      toast.success(
        steered
          ? `Added "${cfg.name}" — asking the agent to integrate it now.`
          : `Added "${cfg.name}" — the agent uses it on your next build.`
      );
    } catch (e) {
      toast.error(e?.message || 'Failed to add the source');
    } finally {
      setConnecting(false);
    }
  };

  const removeSource = async (name) => {
    if (!projectId) return;
    try {
      const res = await canvasApi.deleteSource(projectId, name);
      setSources(Array.isArray(res?.data) ? res.data : []);
    } catch (e) {
      toast.error(e?.message || 'Failed to remove the source');
    }
  };

  const openIde = async () => {
    if (!devServerReady) return;
    try {
      const url = await studioIdeUrl(sessionId);
      if (url) window.open(url, '_blank', 'noopener');
    } catch {
      toast.error('Failed to open the IDE');
    }
  };

  // ---- flyout section bodies (real data only) -------------------------------

  const isElectron = typeof window !== 'undefined' && Boolean(window.electronAPI?.backendUrl);

  const envBody = (
    <>
      <div className="space-y-1.5 p-2">
        {isElectron ? (
          // Desktop: the local bridge IS the environment — sessions seed/build/serve locally.
          <div
            className="flex w-full items-center gap-2.5 rounded-lg border border-primary/40 bg-primary/5 p-2 text-left ring-1 ring-primary/20"
            title={`Local bridge: ${window.electronAPI.backendUrl}`}
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <Laptop className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold leading-tight">Local workspace</span>
              <span className="block truncate font-mono text-[10.5px] text-muted-foreground">
                {appStatus?.pod_name === 'local-bridge'
                  ? 'FusionX local · active'
                  : 'FusionX local'}
              </span>
            </span>
            <PodDot appStatus={appStatus} />
          </div>
        ) : (
          <button
            type="button"
            className="flex w-full items-center gap-2.5 rounded-lg border border-primary/40 bg-primary/5 p-2 text-left ring-1 ring-primary/20"
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <Server className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold leading-tight">Remote pod</span>
              <span className="block truncate font-mono text-[10.5px] text-muted-foreground">
                {appStatus?.pod_name || 'warm pool'}
              </span>
            </span>
            <PodDot appStatus={appStatus} />
          </button>
        )}
        {appStatus?.runner ? (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg border bg-muted/30 px-2.5 py-2 text-[10.5px]">
            {[
              ['Status', appStatus.runner.status || '—'],
              ['CPU', appStatus.runner.cpu_limit ? `${appStatus.runner.cpu_limit} vCPU` : '—'],
              ['Memory', formatPodMem(appStatus.runner.mem_mb)],
              ['Image', podImageTag(appStatus.runner.image)],
              ['Uptime', formatUptime(appStatus.runner.registered_at)],
            ]
              .filter(([, v]) => v && v !== '—')
              .map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="truncate font-mono text-foreground" title={String(v)}>
                    {v}
                  </dd>
                </div>
              ))}
          </dl>
        ) : null}
        {onResume && (sessionEnded || appStatus?.state === 'paused') ? (
          <button
            type="button"
            onClick={onResume}
            disabled={resuming}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed p-2 text-xs font-medium text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            {resuming ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Server className="h-3.5 w-3.5" />
            )}
            {resuming ? 'Reconnecting…' : 'Reconnect runner'}
          </button>
        ) : null}
        {!isElectron && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="block w-full">
                <button
                  type="button"
                  disabled
                  className="flex w-full cursor-not-allowed items-center gap-2.5 rounded-lg border p-2 text-left opacity-60"
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                    <Laptop className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold leading-tight">
                      Local workspace
                    </span>
                    <span className="block truncate font-mono text-[10.5px] text-muted-foreground">
                      VSCode · FusionX local
                    </span>
                  </span>
                  <Badge variant="secondary" className="text-[10px]">
                    Soon
                  </Badge>
                </button>
              </span>
            </TooltipTrigger>
            <TooltipContent side="left" className="max-w-60">
              Local workspace lands with the aziron-cli bridge — same event contract, local FusionX.
            </TooltipContent>
          </Tooltip>
        )}
      </div>
      <div className="flex items-center gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
        <GitBranch className="h-3.5 w-3.5" />
        <span className="truncate font-mono text-[11px] text-foreground">
          {gitStore?.bound ? gitStore.branch : branchName || 'canvas-main'}
        </span>
        <span className="ml-auto shrink-0 text-[11px]">
          {gitStore?.bound ? 'auto-synced' : 'seeded from starter'}
        </span>
      </div>
      {gitStore?.bound ? (
        <div
          className="flex items-center gap-2 border-t px-3 py-2 text-xs text-muted-foreground"
          data-testid="github-store-row"
        >
          <Github className="h-3.5 w-3.5" />
          <span className="truncate font-mono text-[11px] text-foreground">
            {gitStore.repo_full_name}
          </span>
          <span className="ml-auto shrink-0 text-[11px]">GitHub store</span>
        </div>
      ) : null}
    </>
  );

  const changesBody = (
    <div className="p-2">
      {files.length === 0 ? (
        <p className="px-2 py-3 text-center text-xs leading-relaxed text-muted-foreground">
          {changesError && (sessionId || flowRunId)
            ? changesError
            : 'No checkpoint diff yet — each flow handoff commits and pushes the workspace.'}
        </p>
      ) : (
        files.map((f) => {
          const badge = fileBadge(f.status);
          return (
            <button
              key={f.path}
              type="button"
              onClick={() => setDiffOpen(true)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted"
            >
              <span className={cn('w-3 text-center font-mono text-[11px] font-bold', badge.cls)}>
                {badge.letter}
              </span>
              <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
                {f.path}
              </span>
              <span className="shrink-0 font-mono text-[10px]">
                {f.additions ? (
                  <span className="text-emerald-600 dark:text-emerald-400">+{f.additions}</span>
                ) : null}{' '}
                {f.deletions ? (
                  <span className="text-red-600 dark:text-red-400">−{f.deletions}</span>
                ) : null}
              </span>
            </button>
          );
        })
      )}
    </div>
  );

  const versionsBody = (
    <div className="p-2" data-testid="versions-panel">
      {!gitStore?.bound ? (
        <p className="px-2 py-3 text-center text-xs leading-relaxed text-muted-foreground">
          Not linked to the org canvas repo — checkpoints stay on the pod. Connect the canvas repo
          under Pulse → Repositories to get restorable versions.
        </p>
      ) : gitStore?.error ? (
        <p className="px-2 py-3 text-center text-xs leading-relaxed text-muted-foreground">
          {gitStore.error}.
        </p>
      ) : versions.length === 0 ? (
        <p className="px-2 py-3 text-center text-xs leading-relaxed text-muted-foreground">
          No versions yet — every completed turn pushes a checkpoint tag to GitHub.
        </p>
      ) : (
        versions.map((v, i) => (
          <div
            key={v.tag}
            className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted"
            data-testid={`version-row-${v.name}`}
          >
            <span className="shrink-0 rounded border border-primary/25 bg-primary/10 px-1.5 font-mono text-[10.5px] font-bold text-primary">
              {v.name}
            </span>
            <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
              {(v.sha || '').slice(0, 7)}
            </span>
            {i === 0 ? (
              <Badge variant="secondary" className="text-[10px]">
                latest
              </Badge>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    disabled={restoring}
                    onClick={() => setConfirmRestore(v)}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-primary/10 hover:text-primary disabled:opacity-50"
                    aria-label={`Restore ${v.name}`}
                  >
                    <History className="h-3 w-3" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="left">Restore this version</TooltipContent>
              </Tooltip>
            )}
          </div>
        ))
      )}
    </div>
  );

  const sourcesBody = (
    <div className="space-y-1 p-2">
      {sources.length === 0 ? (
        <p className="px-2 py-3 text-center text-xs leading-relaxed text-muted-foreground">
          No data sources yet. Connect one and the agent wires it into{' '}
          <span className="font-mono text-[10.5px]">canvas.routes.json</span>.
        </p>
      ) : (
        sources.map((s) => (
          <div
            key={s.name}
            className="group flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted/60"
          >
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
              <Globe className="h-3 w-3" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-mono text-xs font-medium">{s.name}</span>
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {s.kind}
                {s.connEnv ? ` · ${s.connEnv}` : ''}
              </span>
            </span>
            <button
              type="button"
              onClick={() => removeSource(s.name)}
              title="Remove source"
              className="grid h-6 w-6 shrink-0 place-items-center rounded text-muted-foreground opacity-0 transition hover:text-destructive group-hover:opacity-100"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ))
      )}
      <button
        type="button"
        onClick={() => setCatalogOpen(true)}
        disabled={!projectId || connecting}
        title="Add a data source"
        className="mt-1 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed text-xs font-medium text-foreground transition hover:border-primary/40 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
      >
        {connecting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Plus className="h-3.5 w-3.5" />
        )}
        Add source
      </button>
    </div>
  );

  // Memory pane. Multi-agent flow → the shared per-stage flow-memory doc. Single-agent → FusionX's
  // own working memory under ./fusionx/ (PLAN/TODO/DECISIONS/AUDIT), which it keeps current as it builds.
  const memoryBody = (
    <div className="space-y-3 p-3">
      {flowRunId ? (
        flowMemory ? (
          <MemoryDoc doc={flowMemory} />
        ) : (
          <p className="px-1 py-3 text-center text-xs leading-relaxed text-muted-foreground">
            The agents are starting — each stage appends its findings to the shared memory.
          </p>
        )
      ) : fusionxDocs.length ? (
        fusionxDocs.map((d) => (
          <div key={d.name}>
            <p className="mb-1 font-mono text-[11px] font-semibold uppercase tracking-wide text-primary">
              ./fusionx/{d.name}
            </p>
            <MemoryDoc doc={d.content} />
          </div>
        ))
      ) : (
        <p className="px-1 py-3 text-center text-xs leading-relaxed text-muted-foreground">
          FusionX keeps its working memory in <code>./fusionx/</code> — PLAN, TODO, DECISIONS, and
          AUDIT. They appear here as the build writes them.
        </p>
      )}
    </div>
  );

  const actionsBody = (
    <div className="space-y-1.5 p-2">
      <ActionButton
        icon={Code2}
        label="Open in IDE"
        hint="/ide"
        onClick={openIde}
        disabled={!devServerReady}
        disabledTip={ideDisabledTip}
      />
      <ActionButton
        icon={GitCommitHorizontal}
        label={gitStore?.bound ? 'Synced to GitHub' : 'Commit & push'}
        hint={gitStore?.bound ? 'auto' : 'attach repo'}
        disabled
        disabledTip={
          gitStore?.bound
            ? `Checkpoints push automatically — every turn lands on ${gitStore.branch} with a version tag.`
            : 'Connect the org canvas repo to enable GitHub-backed checkpoints.'
        }
      />
      <ActionButton
        icon={GitPullRequest}
        label="Create pull request"
        disabled
        disabledTip="Attach a repository to raise a PR."
      />
      <ActionButton
        icon={stopping ? Loader2 : Square}
        label={stopping ? 'Stopping…' : 'Stop session'}
        onClick={() => setConfirmStop(true)}
        disabled={!sessionId || stopping}
        disabledTip={!sessionId ? 'No session running.' : undefined}
        danger
      />
    </div>
  );

  // Usage pane: the flow's token consumption + cost and peak-context, lifted from the chat's
  // FlowTurnCard (computed there from the per-stage event streams). Multi-agent only; empty until the
  // first usage marker streams in. Reuses the shared FlowMetricsPanel so it matches the Pulse run page.
  const usageHasData = Boolean(flowMetrics?.totals?.tokensIn || flowMetrics?.totals?.tokensOut);
  const usageBody = (
    <div className="space-y-2.5 p-3">
      {!flowRunId ? (
        <p className="px-1 py-3 text-center text-xs leading-relaxed text-muted-foreground">
          Usage appears on the multi-agent flow path — token consumption and cost per stage show
          here once a build runs.
        </p>
      ) : usageHasData ? (
        <>
          <Segmented
            value={metricsTab}
            onChange={setMetricsTab}
            options={[
              { value: 'tokens', label: 'Tokens' },
              { value: 'context', label: 'Context' },
            ]}
          />
          <FlowMetricsPanel
            tab={metricsTab}
            totals={flowMetrics.totals}
            contextPeak={flowMetrics.contextPeak}
          />
        </>
      ) : (
        <p className="px-1 py-3 text-center text-xs leading-relaxed text-muted-foreground">
          No usage recorded yet — token consumption and cost fill in as the agents stream.
        </p>
      )}
    </div>
  );

  const PANE = {
    env: { icon: Server, title: 'Environment', body: envBody },
    changes: { icon: FileDiff, title: 'Changes', body: changesBody },
    versions: { icon: History, title: 'Versions', body: versionsBody },
    sources: { icon: Database, title: 'Sources', body: sourcesBody },
    memory: { icon: Brain, title: 'Memory', body: memoryBody },
    usage: { icon: Coins, title: 'Usage', body: usageBody },
    actions: { icon: Zap, title: 'Actions', body: actionsBody },
  };
  const SUBTITLE = {
    env: appStatus?.ready
      ? 'remote pod · running'
      : appStatus?.state === 'paused'
        ? 'remote pod · paused'
        : 'remote pod · preparing',
    changes: `${files.length} file${files.length === 1 ? '' : 's'} · latest checkpoint`,
    versions: gitStore?.bound
      ? `${versions.length} restore point${versions.length === 1 ? '' : 's'}`
      : 'not linked',
    sources: `${sources.length} connected`,
    memory: flowRunId
      ? 'shared agent memory'
      : fusionxDocs.length
        ? `./fusionx · ${fusionxDocs.length} file${fusionxDocs.length === 1 ? '' : 's'}`
        : './fusionx working notes',
    usage: usageHasData
      ? `$${flowMetrics.totals.cost.toFixed(2)} · ${flowMetrics.totals.stages} stage${flowMetrics.totals.stages === 1 ? '' : 's'}`
      : flowRunId
        ? 'no usage yet'
        : 'multi-agent only',
    actions: 'workspace',
  };
  const active = PANE[section] || PANE.changes;
  const ActiveIcon = active.icon;

  // Strip badge counts (shown only when non-zero so an empty session stays calm).
  const COUNT = {
    changes: files.length,
    versions: gitStore?.bound ? versions.length : 0,
    sources: sources.length,
  };
  // A turn is preparing/building the pod → flag the Changes tab as "something is happening".
  const changesHot = Boolean(
    (sessionId || flowRunId) && appStatus && !appStatus.ready && appStatus.state !== 'paused'
  );

  return (
    <TooltipProvider delayDuration={200}>
      {/* Drag handle: a thin grab strip on the flyout's left edge (hidden when collapsed). */}
      {!collapsed ? (
        <div
          role="separator"
          aria-orientation="vertical"
          title="Drag to resize"
          onMouseDown={onResizeStart}
          className="group relative w-1 shrink-0 cursor-col-resize"
        >
          <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border transition-colors group-hover:bg-primary/50" />
        </div>
      ) : null}

      {/* Flyout: one full-height section at a time. */}
      {!collapsed ? (
        <aside
          style={{ width: railWidth }}
          className="flex shrink-0 flex-col overflow-hidden border-l bg-background"
        >
          <div className="flex items-center gap-2 border-b px-3 py-2.5">
            <ActiveIcon className="h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <div className="text-[13px] font-semibold leading-tight">{active.title}</div>
              <div className="truncate text-[11px] text-muted-foreground">{SUBTITLE[section]}</div>
            </div>
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              title="Hide panel"
              aria-label="Hide panel"
              className="ml-auto grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <PanelRightClose className="h-4 w-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{active.body}</div>
        </aside>
      ) : null}

      {/* Activity bar: the icon strip on the far right edge. */}
      <nav
        aria-label="Canvas workspace sections"
        className="flex w-16 shrink-0 flex-col border-l bg-card py-1.5"
      >
        {SECTIONS.map((s) => (
          <StripButton
            key={s.id}
            section={s}
            active={!collapsed && section === s.id}
            onClick={() => pickSection(s.id)}
            badge={COUNT[s.id] ? COUNT[s.id] : null}
            badgeHot={s.id === 'changes' && changesHot}
            dot={s.id === 'env' ? <PodDot appStatus={appStatus} /> : null}
          />
        ))}
        <div className="flex-1" />
        <div className="mx-3 my-1 h-px bg-border" />
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          title={collapsed ? 'Expand panel' : 'Hide panel'}
          aria-label={collapsed ? 'Expand panel' : 'Hide panel'}
          className="relative flex w-full flex-col items-center justify-center gap-1 py-2.5 text-muted-foreground transition hover:bg-muted/70 hover:text-foreground"
        >
          {collapsed ? (
            <PanelRightOpen className="h-[18px] w-[18px]" />
          ) : (
            <PanelRightClose className="h-[18px] w-[18px]" />
          )}
          <span className="text-[9px] font-semibold">{collapsed ? 'Show' : 'Hide'}</span>
        </button>
      </nav>

      {/* Full diff drawer. Canvas has no remote repo (starter-seeded, runner-pushed local
          diff), so hide the Pulse-fix PR action + branch picker and correct the banner. */}
      <Sheet open={diffOpen} onOpenChange={setDiffOpen}>
        <SheetContent
          side="right"
          className="flex w-[min(62vw,920px)] flex-col gap-0 p-0 sm:max-w-none"
        >
          <SheetHeader className="border-b px-4 py-3">
            <SheetTitle className="flex items-center gap-2 text-sm">
              <FileDiff className="h-4 w-4 text-primary" /> Changes
              <span className="font-mono text-[11px] font-normal text-muted-foreground">
                {branchName || 'canvas-main'} · checkpoint diff
              </span>
            </SheetTitle>
          </SheetHeader>
          <div className="min-h-0 flex-1">
            {changesSessionId ? (
              <PulseChangesDiff
                sessionId={changesSessionId}
                hidePR
                hideBranchPicker
                sourceLabel="Workspace diff between the latest Canvas checkpoints — pushed at each flow handoff."
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      <SourceCatalogSheet open={catalogOpen} onOpenChange={setCatalogOpen} onSave={saveSource} />

      <ConfirmDialog
        open={Boolean(confirmRestore)}
        onClose={() => setConfirmRestore(null)}
        onConfirm={async () => {
          const v = confirmRestore;
          setConfirmRestore(null);
          await onRestore?.(v);
        }}
        title={`Restore ${confirmRestore?.name || 'version'}?`}
        description="A new session starts from that checkpoint. Nothing is lost — every newer version stays restorable from its tag."
        confirmText="Restore version"
        loading={restoring}
      />

      <ConfirmDialog
        open={confirmStop}
        onClose={() => setConfirmStop(false)}
        onConfirm={async () => {
          setConfirmStop(false);
          await onStop?.();
        }}
        title="Stop this session?"
        description="Ends the whole workspace: any in-flight build is cancelled, the work checkpoints to the canvas branch, and the runner (with the live preview) is released. To stop only the build and keep iterating, use the ■ Stop build control in the chat composer instead. Sending a new message later resumes on a fresh runner."
        confirmText="Stop session"
        loading={stopping}
      />
    </TooltipProvider>
  );
}
