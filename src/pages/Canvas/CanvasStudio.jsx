import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  AppWindow,
  ArrowLeft,
  Check,
  Columns2,
  Globe,
  Loader2,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import ChatSlice from '@/components/studio/ChatSlice';
import EnvironmentRail from '@/components/studio/EnvironmentRail';
import StudioPreview, { AppStateBadge } from '@/components/studio/StudioPreview';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ModelSelector from '@/components/canvas/ModelSelector';
import { visualFor } from '@/components/pulse/PulseFlowTimeline';
import { parseFlowMemory, sectionHeadline } from '@/lib/pulse/flowMemory';
import { pulseApi } from '@/services/pulseApiService';
import { canvasApi } from '@/services/canvasApiService';
import {
  STUDIO_LAYOUT,
  canvasImageAttachmentsStorageKey,
  studioLayoutStorageKey,
} from '@/constants/canvas-constants';
import {
  fetchProject,
  fetchMessages,
  clearCurrentProject,
  publishProject,
  unpublishProject,
} from '@/redux/slices/canvasSlice';
import {
  startStudioSession,
  loadActiveFlowRun,
  fetchAppStatus,
  setStudioSession,
  setFlowStatus,
  setAgentState,
  setLayoutMode,
  resetStudio,
  isTerminalSessionStatus,
  TERMINAL_SESSION_STATUSES,
} from '@/redux/slices/canvasStudioSlice';

// Canvas Studio — the agentic app builder (Codex-like + Lovable-like) behind
// VITE_CANVAS_STUDIO=1. One streaming agent session per project: on load we attach to
// project.active_session_id; otherwise the FIRST prompt creates the session
// (POST /canvas/projects/{id}/sessions) and every later turn rides the steer channel.

const LAYOUTS = [
  { value: STUDIO_LAYOUT.CHAT, label: 'Chat', icon: MessageSquare },
  { value: STUDIO_LAYOUT.SPLIT, label: 'Split', icon: Columns2 },
  { value: STUDIO_LAYOUT.PREVIEW, label: 'Preview', icon: AppWindow },
];

const STOP_SENTINEL = '__pulse_stop__';
const FLOW_STAGE_ACTIVE = new Set(['queued', 'dispatched', 'running']);
const CANVAS_TAB_TTL_MS = 60000;

const makeCanvasStudioTabId = () => {
  try {
    return window.crypto?.randomUUID?.() || `tab-${Date.now()}-${Math.random()}`;
  } catch {
    return `tab-${Date.now()}-${Math.random()}`;
  }
};

const canvasSessionTabsKey = (sessionId) => `aziron-canvas-session-tabs:${sessionId}`;

const readSessionTabs = (sessionId) => {
  if (!sessionId || typeof window === 'undefined') return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(canvasSessionTabsKey(sessionId)) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeSessionTabPresence = (sessionId, tabId, visible) => {
  if (!sessionId || !tabId || typeof window === 'undefined') return;
  try {
    const now = Date.now();
    const tabs = readSessionTabs(sessionId);
    const next = {};
    for (const [id, value] of Object.entries(tabs)) {
      if (now - Number(value?.ts || 0) < CANVAS_TAB_TTL_MS) next[id] = value;
    }
    next[tabId] = { ts: now, visible: Boolean(visible) };
    window.localStorage.setItem(canvasSessionTabsKey(sessionId), JSON.stringify(next));
  } catch {
    /* localStorage unavailable */
  }
};

const removeSessionTabPresence = (sessionId, tabId) => {
  if (!sessionId || !tabId || typeof window === 'undefined') return;
  try {
    const tabs = readSessionTabs(sessionId);
    delete tabs[tabId];
    window.localStorage.setItem(canvasSessionTabsKey(sessionId), JSON.stringify(tabs));
  } catch {
    /* localStorage unavailable */
  }
};

const hasOtherLiveSessionTabs = (sessionId, tabId) => {
  const now = Date.now();
  return Object.entries(readSessionTabs(sessionId)).some(
    ([id, value]) => id !== tabId && now - Number(value?.ts || 0) < CANVAS_TAB_TTL_MS
  );
};

const formatAttachmentSize = (bytes = 0) => {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 10 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
};

const validStoredImageAttachment = (attachment) =>
  attachment &&
  typeof attachment.name === 'string' &&
  typeof attachment.dataUrl === 'string' &&
  attachment.dataUrl.startsWith('data:image/');

const readStoredImageAttachments = (token) => {
  if (!token || typeof sessionStorage === 'undefined') return [];
  const key = canvasImageAttachmentsStorageKey(token);
  try {
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(validStoredImageAttachment) : [];
  } catch {
    return [];
  }
};

const promptWithImageAttachmentContent = (text, attachments) => {
  if (!attachments.length) return text;
  const imageBlocks = attachments.map((attachment, index) => {
    const details = [attachment.type || 'image', formatAttachmentSize(attachment.size)]
      .filter(Boolean)
      .join(', ');
    return [
      `Image ${index + 1}: ${attachment.name}${details ? ` (${details})` : ''}`,
      attachment.dataUrl,
    ].join('\n');
  });
  return [
    text,
    '',
    'Attached image content is provided as data URLs. Use these images as visual references for the build:',
    imageBlocks.join('\n\n'),
  ].join('\n');
};

const stageTimestamp = (stage) => {
  const raw = stage?.started_at || stage?.created_at;
  const ts = raw ? Date.parse(raw) : NaN;
  return Number.isNaN(ts) ? 0 : ts;
};

function previewSessionFromFlowRun(data) {
  const stages = Array.isArray(data?.stages) ? data.stages.filter((s) => s?.session_id) : [];
  if (stages.length === 0) return null;
  const currentNode = data?.run?.current_node_id || '';
  const newestFirst = [...stages].sort((a, b) => stageTimestamp(b) - stageTimestamp(a));
  const active = (stage) => FLOW_STAGE_ACTIVE.has(String(stage?.status || '').toLowerCase());
  return (
    newestFirst.find((s) => s.node_id === currentNode && active(s)) ||
    newestFirst.find(active) ||
    newestFirst[0]
  )?.session_id;
}

// deriveBuildStatus — a compact, preview-friendly snapshot of the multi-stage build, derived from the
// SAME getFlowRun payload the preview-session resolver already fetches (no extra request). Feeds
// StudioPreview's brewing card so the wait is legible: the ordered pipeline (graph_nodes, so stages
// that haven't run yet still show as pending), each node's live status, the active stage's human
// label/role, and a best-effort "recent activity" line pulled from the active stage's latest
// flow-memory section. Returns null when there's no real flow (single-agent build) → the card keeps
// its static copy. The stages/graphNodes arrays are passed straight to the shared PulseFlowStepper.
function deriveBuildStatus(data) {
  const stages = Array.isArray(data?.stages) ? data.stages : [];
  const graphNodes = Array.isArray(data?.run?.graph_nodes) ? data.run.graph_nodes : [];
  // No graph = no real pipeline to track; let the preview fall back to static brewing copy.
  if (graphNodes.length === 0 && stages.length === 0) return null;

  // One latest run per node (newest wins) so status reflects the current attempt after a loopback.
  const byNode = {};
  for (const s of stages) {
    if (!s?.node_id) continue;
    const prev = byNode[s.node_id];
    if (!prev || stageTimestamp(s) >= stageTimestamp(prev)) byNode[s.node_id] = s;
  }
  const isActive = (s) => FLOW_STAGE_ACTIVE.has(String(s?.status || '').toLowerCase());

  // Pipeline order: the graph when present (full pipeline incl. not-yet-run nodes), else run order.
  const orderedNodeIds = graphNodes.length
    ? graphNodes.map((n) => n.id)
    : [...stages].sort((a, b) => stageTimestamp(a) - stageTimestamp(b)).map((s) => s.node_id);
  const totalStages = orderedNodeIds.length;

  // The active stage: the run's current node if it's live, else the newest live stage.
  const currentNode = data?.run?.current_node_id || '';
  const newestFirst = [...stages].sort((a, b) => stageTimestamp(b) - stageTimestamp(a));
  const activeStage =
    newestFirst.find((s) => s.node_id === currentNode && isActive(s)) ||
    newestFirst.find(isActive) ||
    null;
  const activeNodeId = activeStage?.node_id || null;
  const activeIndex = activeNodeId ? orderedNodeIds.indexOf(activeNodeId) : -1;
  const activeVisual = activeNodeId ? visualFor(activeNodeId, activeStage?.mode) : null;
  const activeLabel = activeVisual?.label || null;
  const activeRole = activeVisual?.role || null;

  // Best-effort recent-activity line: the latest flow-memory section the active stage's MODE appended.
  // Memory sections are keyed by mode (not node_id), so this resolves for the planning/handoff stages
  // that write memory and is simply omitted otherwise — stage progress is the must-have, this enriches.
  let recentActivity = null;
  if (activeStage?.mode && data?.memory) {
    try {
      const section = parseFlowMemory(data.memory)[activeStage.mode];
      const headline = sectionHeadline(section, 90);
      if (headline) recentActivity = headline;
    } catch {
      /* memory parse is best-effort */
    }
  }

  return {
    stages,
    graphNodes,
    activeLabel,
    activeRole,
    activeIndex,
    totalStages,
    recentActivity,
  };
}

export default function CanvasStudio() {
  const { projectId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { currentProject, messages, isPublished, publishing, publishedUrl } = useSelector(
    (s) => s.canvas
  );
  const {
    sessionId,
    flowRunId,
    flowRuns,
    flowStatus,
    flowLookupComplete,
    layoutMode,
    appStatus,
    starting,
  } = useSelector((s) => s.canvasStudio);

  const [sessionDetail, setSessionDetail] = useState(null);
  const [changesRefreshKey, setChangesRefreshKey] = useState(0);
  const [previewRefreshKey, setPreviewRefreshKey] = useState(0);
  // In multi-agent Canvas flow mode, there is no top-level studio session: the live pod belongs to
  // the currently dispatched flow stage. This session id powers only the preview/app-status chrome.
  const [flowPreviewSessionId, setFlowPreviewSessionId] = useState(null);
  // Compact, preview-friendly build snapshot (ordered stages + active stage label + recent activity),
  // derived from the SAME getFlowRun poll as flowPreviewSessionId. Feeds StudioPreview's brewing card
  // so the pre-ready wait shows live pipeline progress. Null when there's no real flow (single-agent).
  const [buildStatus, setBuildStatus] = useState(null);
  // Flow token/cost + context metrics, lifted from ChatSlice's FlowTurnCard so the rail's Usage tab
  // can render them (the chat card no longer shows them inline). { totals, contextPeak } | null.
  const [flowMetrics, setFlowMetrics] = useState(null);
  const [stopping, setStopping] = useState(false);
  // P4 Try-Next: short steer recommendations, refreshed after each completed turn.
  const [suggestions, setSuggestions] = useState([]);

  // The project for THIS route has finished loading. The first prompt must not fire
  // before this resolves — otherwise it can't read active_session_id and would spin up
  // a duplicate session, orphaning the live one (MAJOR-6).
  const projectReady = currentProject?.id === projectId;
  // Layout choice rules: a persisted/explicit choice wins; otherwise auto-switch
  // chat→split the FIRST time the app flips ready.
  const userChoseLayoutRef = useRef(false);
  const autoSwitchedRef = useRef(false);
  const tabIdRef = useRef(makeCanvasStudioTabId());
  // active_session_id we've already detached from as terminal — never re-attach to it,
  // otherwise the attach effect would loop (attach → detect terminal → clear → re-attach).
  const dismissedSessionRef = useRef(null);
  const autoResumePreviewRef = useRef(null);

  // ── Load project + restore persisted layout; reset studio state per project ──
  useEffect(() => {
    dispatch(resetStudio());
    dismissedSessionRef.current = null;
    dispatch(fetchProject(projectId));
    dispatch(fetchMessages(projectId));
    // Reload/navigation lost the start-build response that set flowRunId — re-resolve the project's
    // current flow run so the nested flow timeline + Memory rail light up without re-issuing a build.
    // Null is a no-op in the reducer, so a just-started flow (start response) still wins.
    dispatch(loadActiveFlowRun(projectId));
    try {
      const saved = window.localStorage.getItem(studioLayoutStorageKey(projectId));
      if (saved && Object.values(STUDIO_LAYOUT).includes(saved)) {
        userChoseLayoutRef.current = true;
        dispatch(setLayoutMode(saved));
      }
    } catch {
      /* localStorage unavailable */
    }
    return () => {
      dispatch(clearCurrentProject());
      dispatch(resetStudio());
    };
  }, [dispatch, projectId]);

  // ── Attach to the project's active session, if any ──
  // active_session_id may be null OR point to a session that already ended (the backend
  // clears it on session end, but treat both as candidates). We attach optimistically;
  // the session-detail fetch below detaches again if the session turns out terminal.
  useEffect(() => {
    // Prefer the LIVE session; fall back to the project's last (possibly ended) session so the
    // prior conversation is restored on reopen even after the pod was released.
    const candidate = currentProject?.active_session_id || currentProject?.last_session_id;
    if (!sessionId && projectReady && candidate && candidate !== dismissedSessionRef.current) {
      dispatch(setStudioSession({ sessionId: candidate, preserveFlow: Boolean(flowRunId) }));
    }
  }, [
    dispatch,
    sessionId,
    flowRunId,
    projectReady,
    currentProject?.active_session_id,
    currentProject?.last_session_id,
  ]);

  // ── Session detail (status/branch for the rail) ──
  // CRITICAL-1: a terminal session (completed/failed/cancelled) has no runner polling its
  // steer queue, so any prompt routed to /steer is silently swallowed. When we detect a
  // terminal status we clear sessionId so the next prompt re-creates the session.
  const loadSessionDetail = useCallback(() => {
    if (!sessionId) return;
    pulseApi
      .session(sessionId)
      .then((s) => {
        // Keep an ENDED session attached so its conversation stays visible as read-only history —
        // handleSend routes the next prompt to a fresh session (resume from the latest version),
        // and never steers a terminal session (its runner is gone). sessionTerminal gates both.
        setSessionDetail(s);
      })
      .catch(() => {});
  }, [sessionId]);

  useEffect(() => {
    setSessionDetail(null);
    loadSessionDetail();
  }, [loadSessionDetail]);

  // P4: when attaching to a project that already has a live session (e.g. reopening a built app),
  // fetch the "try next" chips right away — handleTurnCompleted covers the after-a-turn refresh.
  useEffect(() => {
    if (!projectReady || !sessionId) return;
    canvasApi
      .getNextSuggestions(projectId)
      .then((r) => setSuggestions(Array.isArray(r?.data) ? r.data : []))
      .catch(() => {});
  }, [projectReady, sessionId, projectId]);

  // ── App readiness: poll continuously while a (non-terminal) session is attached so
  // idle-timeout / pod-loss is detected and the "Live" badge can't go stale (MAJOR-3).
  // Fast cadence (4s) until ready, then a slow heartbeat (30s). Re-arms on every
  // ready/session change and tears down on unmount. ──
  const appReady = Boolean(appStatus?.ready);
  const sessionTerminal = Boolean(sessionDetail && isTerminalSessionStatus(sessionDetail.status));
  const previewSessionId = sessionId || flowPreviewSessionId;
  const previewSessionEnded = Boolean(sessionId && sessionTerminal);
  // Multi-agent path: a flow run is "live" while queued/running. We mirror the session terminal
  // gate so the composer/leave-guard treat an in-flight flow the same as a live session.
  const flowActive = Boolean(flowRunId) && !TERMINAL_SESSION_STATUSES.has(flowStatus || '');
  // The actionable live session: single-agent sessions use sessionId; multi-agent flow stages use the
  // active stage session that also backs preview/app-status.
  const liveSessionId = sessionTerminal
    ? null
    : sessionId || (flowActive ? previewSessionId : null);
  // With the one-runner flow, the pinned stage session's pod IS the finished app's workspace, so it
  // keeps serving the built app after the flow completes (the runner holds it). Treat it as a live
  // preview while it's still SERVING (appReady) — not just while the flow is active — so completion
  // does NOT trigger the auto-resume below (which would spawn a throwaway serve session, steal the
  // heartbeat from the held session, and reap it → "preview goes blank after the build" + churn).
  // A genuinely dead pinned session (reopening a long-finished project) has appReady=false, so the
  // auto-resume still fires and brings the preview back from the branch.
  const hasLivePreviewSession = Boolean(
    (sessionId && !sessionTerminal) || (flowPreviewSessionId && (flowActive || appReady))
  );

  // Flow-mode preview: use the active stage session's pod until a dedicated resume/preview session
  // exists. Without this, split/preview layout receives sessionId=null and renders "No live preview"
  // while the flow is already working inside a stage pod.
  useEffect(() => {
    if (!flowRunId) {
      setFlowPreviewSessionId(null);
      setBuildStatus(null);
      return undefined;
    }
    // A single-agent session owns the preview pod directly, so the flow-stage preview fallback stays
    // null in that mode (unchanged from before — only the build snapshot below is derived in addition,
    // and it merely enriches the brewing card; it never drives which session the preview attaches to).
    if (sessionId) setFlowPreviewSessionId(null);
    let cancelled = false;
    const load = async () => {
      try {
        const data = await canvasApi.getFlowRun(flowRunId);
        if (cancelled) return;
        // Only the flow stage's pod backs the preview when there's no single-agent session, but the
        // live build snapshot is useful whenever a flow is driving the build — derive it either way
        // from the same payload so the brewing card stays legible during a multi-agent build.
        if (!sessionId) setFlowPreviewSessionId(previewSessionFromFlowRun(data));
        setBuildStatus(deriveBuildStatus(data));
      } catch {
        if (cancelled) return;
        if (!sessionId) setFlowPreviewSessionId(null);
      }
    };
    load();
    const timer = window.setInterval(load, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [sessionId, flowRunId]);

  useEffect(() => {
    if (!previewSessionId || previewSessionEnded) return undefined;
    dispatch(fetchAppStatus(previewSessionId));
    const period = appReady ? 30000 : 4000;
    const timer = window.setInterval(() => dispatch(fetchAppStatus(previewSessionId)), period);
    return () => window.clearInterval(timer);
  }, [dispatch, previewSessionId, appReady, previewSessionEnded]);

  // ── UI presence heartbeat: tell the backend this Studio tab is open for the live session, so the
  // UI-presence reaper does NOT commit + terminate it as abandoned. Pings every 25s while the tab is
  // VISIBLE (the document-hidden case is the abandonment we want to detect — a hidden tab stops
  // pinging, and after the backend grace the session is checkpointed + released). Only for a LIVE
  // session (preview session that hasn't ended), in either single-agent or flow mode. ──
  useEffect(() => {
    if (!previewSessionId || previewSessionEnded) return undefined;
    const ping = () => {
      const visible = document.visibilityState === 'visible';
      writeSessionTabPresence(previewSessionId, tabIdRef.current, visible);
      if (visible) {
        pulseApi.uiHeartbeat(previewSessionId, tabIdRef.current).catch(() => {});
      }
    };
    ping(); // immediate, so a fresh attach registers presence before the first interval
    const timer = window.setInterval(ping, 10000);
    document.addEventListener('visibilitychange', ping);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', ping);
      removeSessionTabPresence(previewSessionId, tabIdRef.current);
    };
  }, [previewSessionId, previewSessionEnded]);

  // ── Auto-transition chat→split the first time the app becomes ready ──
  useEffect(() => {
    if (!appReady || autoSwitchedRef.current) return;
    autoSwitchedRef.current = true;
    if (!userChoseLayoutRef.current && layoutMode === STUDIO_LAYOUT.CHAT) {
      dispatch(setLayoutMode(STUDIO_LAYOUT.SPLIT));
    }
  }, [appReady, layoutMode, dispatch]);

  const handleLayoutChange = (mode) => {
    if (!mode) return;
    userChoseLayoutRef.current = true;
    try {
      window.localStorage.setItem(studioLayoutStorageKey(projectId), mode);
    } catch {
      /* localStorage unavailable */
    }
    dispatch(setLayoutMode(mode));
  };

  // ── Unified send (CRITICAL-1 + MAJOR-6) ──
  // One handler for every prompt: when there is no LIVE (non-terminal) session it creates
  // a fresh session (the prompt becomes the task), otherwise it rides the steer channel.
  // A terminal session was already detached above, so a non-null `sessionId` here always
  // means a live session. Returns truthy on success (ChatSlice records the user bubble),
  // falsy on failure/blocked. Guards: `projectReady` (never spin up a duplicate before
  // active_session_id is known) and the slice `starting` flag (no double-dispatch).
  const handleSend = useCallback(
    async (text) => {
      setSuggestions([]); // a new turn begins — drop stale "try next" chips
      // In FLOW mode (a flow run drives the chat) there is NO single steerable session — the live
      // `sessionId`, if any, is just the preview/resume pod. A new prompt must start a FRESH flow turn
      // (the orchestrator routes it), NOT get steered into that preview session as a one-off single-agent
      // edit. Steer ONLY a classic single-agent live session (flowRunId null). A terminal session
      // (restored history) also routes to a fresh session — StartCanvas seeds from the latest version.
      if (!flowRunId && sessionId && !sessionTerminal) {
        try {
          await pulseApi.sendSteer(sessionId, text);
          return true;
        } catch (err) {
          // The live session's runner may be gone (lease expired, pod rolled, pulse restarted)
          // even though the session still reads "running" — don't strand the user on a dead
          // steer; fall through to start a FRESH build turn (StartCanvas seeds the latest version).
          console.warn('canvas steer failed; starting a fresh build turn instead', err);
        }
      }
      if (!projectReady || starting) return false;
      try {
        const result =
          (await dispatch(startStudioSession({ projectId, task: text })).unwrap()) || true;
        dispatch(fetchMessages(projectId));
        return result;
      } catch (err) {
        toast.error(typeof err === 'string' ? err : 'Failed to start the build session');
        return false;
      }
    },
    [dispatch, sessionId, sessionTerminal, projectId, projectReady, starting, flowRunId]
  );

  // When a data source is connected to a LIVE session, steer the agent to integrate it now —
  // declare it in canvas.routes.json and add UI that reads it. With no live session this is a
  // no-op: the next build's sources preamble wires it. Returns true when a steer was sent so the
  // rail can tell the user the agent is acting on it.
  const handleSourceConnected = useCallback(
    (cfg) => {
      if (!sessionId || sessionTerminal) return false;
      const lines = [
        'I just connected a new data source — integrate it into the app now:',
        `• name: ${cfg?.name}`,
        `• provider: ${cfg?.provider}`,
        `• kind: ${cfg?.kind}`,
        cfg?.connRef ? `• connRef: ${cfg.connRef}` : null,
        cfg?.path ? `• path: ${cfg.path}` : null,
        cfg?.rowsPath ? `• rowsPath: ${cfg.rowsPath}` : null,
        '',
        'Explore what it exposes, then declare it under "sources" in canvas.routes.json (copy the ' +
          'connRef verbatim — the runtime resolves credentials server-side, never invent a token), ' +
          'add the route(s) it needs, and add a UI section that displays its data via useCanvasRoute.',
      ].filter(Boolean);
      pulseApi.sendSteer(sessionId, lines.join('\n')).catch((err) => {
        toast.error(err?.message || 'Failed to steer the agent');
      });
      return true;
    },
    [sessionId, sessionTerminal]
  );

  // Auto-start from a landing-page prompt (/canvas/:id?prompt=…): fire the first build once the
  // project is ready, then consume the param so a refresh doesn't resend it.
  const autoPromptRef = useRef(false);
  useEffect(() => {
    const initial = searchParams.get('prompt');
    const imageToken = searchParams.get('imageToken');
    if ((!initial && !imageToken) || autoPromptRef.current || !projectReady || sessionId) return;
    autoPromptRef.current = true;
    const imageAttachments = readStoredImageAttachments(imageToken);
    setSearchParams({}, { replace: true });
    handleSend(promptWithImageAttachmentContent(initial || '', imageAttachments));
  }, [searchParams, setSearchParams, projectReady, sessionId, handleSend]);

  const handleAgentState = useCallback(
    (state) => {
      dispatch(setAgentState(state));
    },
    [dispatch]
  );

  // ChatSlice polls the flow run (multi-agent path) and reports the latest run status up so the
  // page's flowActive gate (composer / leave-guard / poll cadence) tracks it.
  const handleFlowStatus = useCallback(
    (status) => {
      dispatch(setFlowStatus(status));
    },
    [dispatch]
  );

  // Each completed turn checkpoints the workspace — refresh changes, app status and
  // session detail so the rail/preview track the new state. MINOR-7: also signal the
  // preview to reload (the agent edited the app), so the user doesn't have to hit
  // Refresh. Bump only when the app is ready; StudioPreview waits for the pod to serve
  // the REBUILT app before swapping (the `vite build --watch` lags the turn-complete edge).
  const handleTurnCompleted = useCallback(() => {
    setChangesRefreshKey((k) => k + 1);
    if (appReady) setPreviewRefreshKey((k) => k + 1);
    if (previewSessionId) dispatch(fetchAppStatus(previewSessionId));
    loadSessionDetail();
    // P4: surface "try next" steers once the build settles (best-effort, never blocks the turn).
    if (projectReady) {
      canvasApi
        .getNextSuggestions(projectId)
        .then((r) => setSuggestions(Array.isArray(r?.data) ? r.data : []))
        .catch(() => {});
    }
  }, [dispatch, previewSessionId, appReady, loadSessionDetail, projectReady, projectId]);

  // Resume / reconnect: the pod was released (idle timeout or leave). Allocate a fresh runner
  // seeded from the latest snapshot and bring the live preview back — WITHOUT running the build
  // flow (resume:true). The agent idles until the user's next message.
  const handleResume = useCallback(
    async (opts = {}) => {
      if (!projectReady || starting) return;
      try {
        await dispatch(startStudioSession({ projectId, resume: true })).unwrap();
        if (!opts.silent) toast.success('Reconnecting — allocating a fresh runner from the pool…');
      } catch (err) {
        if (!opts.silent)
          toast.error(typeof err === 'string' ? err : 'Failed to reconnect the workspace');
      }
    },
    [dispatch, projectId, projectReady, starting]
  );

  // Opening a completed Canvas project should checkout the latest project branch and attach the
  // preview in this same Canvas screen. A finished flow's stage session is not live anymore, so it
  // must not strand the user on the brewing shell after FusionX has produced source.
  useEffect(() => {
    const outputReady = currentProject?.status === 'ready' || flowStatus === 'completed';
    if (
      !projectReady ||
      !flowLookupComplete ||
      !outputReady ||
      starting ||
      flowActive ||
      hasLivePreviewSession
    )
      return;

    const key = [
      projectId,
      currentProject?.updated_at || currentProject?.last_session_id || currentProject?.status || '',
      flowRunId || 'no-flow',
      flowStatus || 'no-status',
    ].join(':');
    if (autoResumePreviewRef.current === key) return;

    autoResumePreviewRef.current = key;
    handleResume({ silent: true }).then(() => {
      setPreviewRefreshKey((k) => k + 1);
    });
  }, [
    currentProject?.last_session_id,
    currentProject?.status,
    currentProject?.updated_at,
    flowActive,
    flowRunId,
    flowStatus,
    flowLookupComplete,
    handleResume,
    hasLivePreviewSession,
    projectId,
    projectReady,
    starting,
  ]);

  // A multi-agent flow commits the built app to the project branch, but the live preview is a SEPARATE
  // resume session seeded when the project opened (pre-build) — so it keeps showing the starter even
  // after the flow finishes. When the flow COMPLETES, re-seed the preview from the now-updated branch
  // HEAD so the finished dashboard appears without a manual Reconnect. We only re-seed when a preview
  // session is already attached (sessionId) — i.e. the exact "I'm looking at the preview but it didn't
  // update" case — and only on the success edge, never mid-build (that would steal a runner slot from
  // the flow's own stages).
  const prevFlowStatusRef = useRef(flowStatus);
  useEffect(() => {
    const prev = prevFlowStatusRef.current;
    prevFlowStatusRef.current = flowStatus;
    if (!flowRunId || prev === flowStatus) return;
    if (flowStatus === 'completed' && sessionId && !starting) {
      handleResume({ silent: true });
      setPreviewRefreshKey((k) => k + 1);
    }
  }, [flowStatus, flowRunId, sessionId, starting, handleResume]);

  // Restore-from-version: starts a NEW session seeded from the checkpoint tag (the backend
  // supersedes the current session, so the project never holds two runner slots).
  const [restoring, setRestoring] = useState(false);
  const handleRestore = useCallback(
    async (version) => {
      if (!projectReady || starting || restoring) return;
      setRestoring(true);
      try {
        await dispatch(
          startStudioSession({
            projectId,
            task: `Restore the workspace to ${version.name} and continue from there.`,
            fromVersion: version.tag,
          })
        ).unwrap();
        toast.success(
          `Restoring ${version.name} — a new session is starting from that checkpoint.`
        );
      } catch (err) {
        toast.error(typeof err === 'string' ? err : 'Failed to restore the version');
      } finally {
        setRestoring(false);
      }
    },
    [dispatch, projectId, projectReady, starting, restoring]
  );

  // Stop = a control steer (renders as an action, never as a chat message).
  const handleStop = async () => {
    if (!liveSessionId) return;
    setStopping(true);
    try {
      await pulseApi.sendSteer(liveSessionId, STOP_SENTINEL);
      toast.success('Stop requested — the workspace checkpoints to canvas-main.');
      dispatch(fetchAppStatus(liveSessionId));
      loadSessionDetail();
    } catch (error) {
      toast.error(error.message || 'Failed to stop the session');
    } finally {
      setStopping(false);
    }
  };

  // ── Leave guard: commit the workspace before the runner is released ──────────
  // Leaving the studio (refresh, tab close, back button, sidebar) checkpoints the workspace to the
  // GitHub store and releases the pod so the agent's in-progress edits are never lost. The commit
  // is the canvas stop sentinel — the runner checkpoints + pushes, THEN the go service frees the
  // lease (async). Idempotent so the dialog / unload / unmount paths can't double-fire it.
  const committedRef = useRef(false);
  // The session we commit on leave: the single-agent session if one is attached, otherwise the live
  // flow stage/preview session (one-runner mode → the whole run shares ONE session, so committing it
  // checkpoints + releases the entire pipeline's pod). Without the flow fallback, leaving during a
  // flow would leak the pod (the old guard only fired for a single-agent `sessionId`).
  useEffect(() => {
    committedRef.current = false; // a new live session can be committed on its own leave
  }, [liveSessionId]);
  const hasLiveSession = Boolean(liveSessionId) || flowActive;
  const commitAndRelease = useCallback(() => {
    // Only a LIVE session needs committing on leave; a restored (terminal) history session has no
    // runner and is already checkpointed. The leaveCheckpoint sentinel makes the runner checkpoint +
    // push, then the backend frees the lease — for a one-runner flow this ends the whole run cleanly.
    if (committedRef.current || !liveSessionId) return;
    if (hasOtherLiveSessionTabs(liveSessionId, tabIdRef.current)) {
      removeSessionTabPresence(liveSessionId, tabIdRef.current);
      return;
    }
    committedRef.current = true;
    removeSessionTabPresence(liveSessionId, tabIdRef.current);
    pulseApi.leaveCheckpoint(liveSessionId, tabIdRef.current);
  }, [liveSessionId]);
  const commitRef = useRef(commitAndRelease);
  commitRef.current = commitAndRelease;

  // Inline rename of the project name in the header.
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const saveName = useCallback(async () => {
    const next = nameDraft.trim();
    setEditingName(false);
    if (!next || next === currentProject?.name) return;
    try {
      await canvasApi.renameProject(projectId, next);
      dispatch(fetchProject(projectId));
    } catch (err) {
      toast.error(err?.message || 'Failed to rename');
    }
  }, [nameDraft, currentProject?.name, projectId, dispatch]);

  // Publish / unpublish: publishing freezes a credential-free snapshot served at /canvas/p/<slug>
  // and makes the app's runtime routes permanent (no draft-TTL). Unpublish reverts it to a draft.
  const devServerReady = Boolean(previewSessionId && appReady && !previewSessionEnded);
  const canPublish = projectReady && currentProject?.status === 'ready' && devServerReady;
  const publishTitle =
    projectReady && currentProject?.status === 'ready'
      ? devServerReady
        ? 'Publish a public, credential-free version'
        : 'Wait for the dev server to finish starting'
      : 'Build the app first';
  const shareUrl = publishedUrl ? `${window.location.origin}${publishedUrl}` : '';
  const handlePublish = useCallback(async () => {
    try {
      const res = await dispatch(publishProject(projectId)).unwrap();
      const path = res?.published_url || publishedUrl;
      const link = path ? `${window.location.origin}${path}` : '';
      if (link && navigator.clipboard) {
        try {
          await navigator.clipboard.writeText(link);
        } catch {
          /* clipboard may be blocked; the URL is still shown via the Published chip */
        }
      }
      toast.success(link ? 'Published — public link copied to clipboard' : 'Published');
    } catch (err) {
      toast.error(typeof err === 'string' ? err : 'Failed to publish');
    }
  }, [dispatch, projectId, publishedUrl]);
  const handleUnpublish = useCallback(async () => {
    try {
      await dispatch(unpublishProject(projectId)).unwrap();
      toast.success('Unpublished — the public link is no longer live');
    } catch (err) {
      toast.error(typeof err === 'string' ? err : 'Failed to unpublish');
    }
  }, [dispatch, projectId]);
  const handleCopyShare = useCallback(async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Public link copied');
    } catch {
      window.open(shareUrl, '_blank', 'noopener');
    }
  }, [shareUrl]);

  const [confirmLeave, setConfirmLeave] = useState(null); // { to } — a pending in-app navigation
  const guardedNavigate = useCallback(
    (to) => {
      if (hasLiveSession) setConfirmLeave({ to });
      else navigate(to);
    },
    [hasLiveSession, navigate]
  );

  // Refresh / tab-close / external nav: warn (native dialog) + commit on the real unload (pagehide
  // only fires when the page actually goes away, i.e. the user confirmed leaving — not on cancel).
  useEffect(() => {
    if (!hasLiveSession) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const flush = () => commitRef.current();
    window.addEventListener('beforeunload', warn);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('pagehide', flush);
    };
  }, [hasLiveSession]);

  // Safety net for in-app navigation we can't intercept with a confirm (sidebar links, browser
  // back) under BrowserRouter: commit on unmount so the workspace is saved even with no dialog.
  useEffect(() => () => commitRef.current(), []);

  const emptyState = (
    <div className="max-w-sm text-center">
      <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
        <Sparkles className="h-5 w-5" />
      </span>
      <h2 className="text-base font-semibold text-foreground">What should Canvas build?</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        Describe the app — a warm pod spins up, the agent builds it live, and the preview attaches
        here as soon as the dev server is ready.
      </p>
    </div>
  );

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col">
      {/* Page header: breadcrumb-ish title + layout segmented control + app state */}
      <div className="flex items-center gap-3 border-b bg-card px-4 py-2">
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5"
          onClick={() => guardedNavigate('/canvas')}
        >
          <ArrowLeft className="h-4 w-4" /> Canvas
        </Button>
        <div className="h-4 w-px bg-border" />
        {editingName ? (
          <input
            autoFocus
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={saveName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveName();
              if (e.key === 'Escape') setEditingName(false);
            }}
            className="min-w-0 max-w-xs flex-1 rounded border bg-background px-1.5 py-0.5 text-sm font-semibold focus:border-primary/50 focus:outline-none focus:ring-1 focus:ring-primary/30"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setNameDraft(currentProject?.name || '');
              setEditingName(true);
            }}
            disabled={!projectReady}
            title="Rename canvas"
            className="min-w-0 truncate rounded px-1 text-sm font-semibold hover:bg-muted disabled:hover:bg-transparent"
          >
            {currentProject?.name || 'Loading…'}
          </button>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Tabs value={layoutMode} onValueChange={handleLayoutChange}>
            <TabsList className="h-8">
              {LAYOUTS.map(({ value, label, icon: Icon }) => (
                <TabsTrigger key={value} value={value} className="h-6 gap-1 px-2 text-xs">
                  <Icon className="h-3.5 w-3.5" /> {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {projectReady ? (
            isPublished ? (
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1.5"
                  onClick={handleCopyShare}
                  title={shareUrl || 'Copy public link'}
                >
                  <Check className="h-3.5 w-3.5 text-emerald-500" /> Published
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8"
                  onClick={handleUnpublish}
                  disabled={publishing}
                >
                  Unpublish
                </Button>
              </div>
            ) : (
              <Button
                size="sm"
                className="h-8 gap-1.5"
                onClick={handlePublish}
                disabled={publishing || !canPublish}
                title={publishTitle}
              >
                {publishing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Globe className="h-3.5 w-3.5" />
                )}
                Publish
              </Button>
            )
          ) : null}
          <AppStateBadge sessionId={previewSessionId} appStatus={appStatus} />
        </div>
      </div>

      {/* Studio body: chat column + preview stage + environment rail */}
      <div className="flex min-h-0 flex-1">
        {/* MAJOR-4: ChatSlice is ALWAYS mounted (hidden via CSS in Preview layout) so the
            SSE subscription, turn tracking, agentState and marks survive layout changes. */}
        <div
          className={cn(
            'flex min-h-0 flex-col',
            layoutMode === STUDIO_LAYOUT.PREVIEW && 'hidden',
            layoutMode === STUDIO_LAYOUT.SPLIT ? 'w-[400px] shrink-0 border-r' : 'min-w-0 flex-1'
          )}
        >
          <ChatSlice
            sessionId={sessionId}
            flowRunId={flowRunId}
            onFlowStatus={handleFlowStatus}
            onAgentState={handleAgentState}
            onTurnCompleted={handleTurnCompleted}
            onFlowMetrics={setFlowMetrics}
            sessionStatus={sessionDetail?.status}
            composerDisabled={!sessionId && !flowRunId && (!projectReady || starting)}
            emptyState={emptyState}
            onSend={handleSend}
            projectMessages={messages}
            flowRunHistory={flowRuns}
            suggestions={suggestions}
            composerExtras={!sessionId && !flowRunId ? <ModelSelector /> : null}
          />
        </div>

        {layoutMode !== STUDIO_LAYOUT.CHAT ? (
          <div className="min-w-0 flex-1 border-r">
            <StudioPreview
              sessionId={previewSessionId}
              appStatus={appStatus}
              refreshKey={previewRefreshKey}
              sessionEnded={previewSessionEnded}
              onResume={handleResume}
              resuming={starting}
              buildStatus={buildStatus}
            />
          </div>
        ) : null}

        <EnvironmentRail
          sessionId={liveSessionId}
          flowRunId={flowRunId}
          flowMetrics={flowMetrics}
          projectId={projectReady ? projectId : null}
          branchName={sessionDetail?.branch_name || 'canvas-main'}
          appStatus={appStatus}
          changesRefreshKey={changesRefreshKey}
          onStop={handleStop}
          stopping={stopping}
          onRestore={handleRestore}
          restoring={restoring}
          onResume={handleResume}
          resuming={starting}
          sessionEnded={sessionTerminal}
          onSourceConnected={handleSourceConnected}
        />
      </div>

      <ConfirmDialog
        open={Boolean(confirmLeave)}
        onClose={() => setConfirmLeave(null)}
        onConfirm={() => {
          const to = confirmLeave?.to;
          setConfirmLeave(null);
          commitAndRelease();
          if (to) navigate(to);
        }}
        title="Leave this build?"
        description="Your changes are committed to the GitHub store and the runner is released. Reopen the project anytime to continue from the latest version."
        confirmText="Save & leave"
      />
    </div>
  );
}
