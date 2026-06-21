import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Loader2, Send, Sparkles, Wand2 } from 'lucide-react';
import { toast } from 'sonner';

import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import PulseTimeline from '@/components/pulse/PulseTimeline';
import PulseFlowTimeline, {
  buildCanvasPipeline,
  CANVAS_LOOP_EDGE_LABEL,
} from '@/components/pulse/PulseFlowTimeline';
import PulsePipelineStepper from '@/components/pulse/PulsePipelineStepper';
import StageEventsLoader from '@/components/pulse/StageEventsLoader';
import { parseFlowMemory } from '@/lib/pulse/flowMemory';
import { computeStageStats, flowTokenTotals, flowContextPeak } from '@/lib/pulse/flowStats';
import { pulseApi, pulseEventsUrl } from '@/services/pulseApiService';
import { canvasApi } from '@/services/canvasApiService';

// ChatSlice — the streaming agent chat extracted from PulseAgent.jsx for Canvas Studio.
// Subscribes to the session timeline SSE (event_type "timeline" frames carry the FULL
// event list every ~2s), renders user bubbles + collapsible "✦ Canvas" turn cards whose
// bodies are the PulseTimeline step pipeline, and docks the steer composer at the bottom.
// After the first task, EVERY user prompt rides the steer channel (there is no separate
// new-message endpoint).
//
// Props:
//   sessionId      — pulse session id (null until the first prompt creates one)
//   onAgentState   — ('running'|'idle') callback, derived from the live timeline
//   onTurnCompleted— fires on each running→idle transition (refresh changes/app status)
//   sessionStatus  — latest session status from the page poll (used as a terminal guard)
//   composerExtras — node rendered in the composer footer row (chips, model, …)
//   composerDisabled — disable/block the composer (e.g. until the project resolves)
//   emptyState     — node shown in the thread before a session exists
//   onSend(text)   — async override returning truthy when handled; used by the page to
//                    create-or-steer. Falsy = send failed/blocked.

const ACTIVE = new Set(['pending', 'queued', 'running']);
const TERMINAL = new Set(['completed', 'failed', 'cancelled']);
// Stage statuses that mean a stage is still streaming (drives the per-stage SSE loaders).
const STAGE_ACTIVE = new Set(['running', 'dispatched', 'queued']);
// If no new event lands for the active turn within this window, stop showing "Working…"
// (the completion event may be missing / the runner may have died). MAJOR-5.
const TURN_IDLE_TIMEOUT_MS = 90000;

const eventMs = (e) => {
  const raw = e?.occurred_at || e?.created_at;
  const t = raw ? Date.parse(raw) : NaN;
  return Number.isNaN(t) ? 0 : t;
};

// A turn is considered finished once a completion-flavoured event lands after its user
// message (agent.taskCompleted / fix.completed / attempt_completion …). The session
// itself usually stays "running" between turns while the warm pod is alive.
const isCompletionEvent = (e) => /completed|attempt_completion/i.test(e?.event_type || '');

function UserBubble({ text }) {
  if (!text) return null;
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-primary px-4 py-2 text-sm leading-relaxed text-primary-foreground">
        {text}
      </div>
    </div>
  );
}

// Agent turn card: border bg-card rounded card with a "✦ Canvas" header and a
// collapsible body holding the step pipeline (PulseTimeline, reused unmodified).
function TurnCard({ events, running, defaultOpen }) {
  const [userOpen, setUserOpen] = useState(null);
  const open = userOpen !== null ? userOpen : defaultOpen;
  const lastTime = useMemo(() => {
    const last = events[events.length - 1];
    const raw = last?.occurred_at || last?.created_at;
    if (!raw) return '';
    try {
      return new Date(raw).toLocaleTimeString();
    } catch {
      return '';
    }
  }, [events]);

  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border bg-card shadow-sm',
        running && 'border-primary/30'
      )}
    >
      <button
        type="button"
        onClick={() => setUserOpen(!open)}
        className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-muted/40"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
          <Sparkles className="h-3.5 w-3.5" /> Canvas
        </span>
        {running ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Working…
          </span>
        ) : (
          <span className="font-mono text-[11px] text-muted-foreground">{lastTime}</span>
        )}
        <ChevronRight
          className={cn(
            'ml-auto h-4 w-4 shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-90'
          )}
        />
      </button>
      {open ? (
        <div className="border-t px-4 py-3">
          {/* steerEnabled=false: the single composer is the one docked at the bottom of
              ChatSlice — PulseTimeline's own "Steer the agent…" box would be a duplicate. */}
          <PulseTimeline events={events} active={running} steerEnabled={false} />
        </div>
      ) : null}
    </div>
  );
}

function extractFlowRequest(memory) {
  const doc = String(memory || '');
  const match = doc.match(/(?:^|\n)## Request\s*\n([\s\S]*?)(?=\n## |\s*$)/);
  return match ? match[1].trim() : '';
}

// Multi-agent flow turn card: the SAME "✦ Canvas" shell as TurnCard, but its body is the NESTED
// multi-stage flow timeline (intent → datasource → data → design → coder → qa → reviewer, with
// loopbacks) reused from Pulse. Owns the flow-run poll + per-stage event streams so the studio
// renders the live pipeline exactly like the Pulse fix-flow detail page, scoped to the chat thread.
function FlowTurnCard({
  flowRunId,
  defaultOpen,
  onFlowStatus,
  onTurnCompleted,
  onMetrics,
  onPromptResolved,
}) {
  const [userOpen, setUserOpen] = useState(null);
  const open = userOpen !== null ? userOpen : defaultOpen;
  const [run, setRun] = useState(null);
  const [stages, setStages] = useState([]);
  const [memory, setMemory] = useState('');
  const [eventsByStage, setEventsByStage] = useState({});
  const [openByKey, setOpenByKey] = useState({});
  const [now, setNow] = useState(() => Date.now());
  const loadSeq = useRef(0);

  // Reset when the run changes (a new build turn spawns a fresh flow run).
  const [prevRunId, setPrevRunId] = useState(flowRunId);
  if (prevRunId !== flowRunId) {
    setPrevRunId(flowRunId);
    setRun(null);
    setStages([]);
    setMemory('');
    setEventsByStage({});
  }

  const loadRun = useCallback(async () => {
    if (!flowRunId) return;
    const seq = ++loadSeq.current;
    try {
      const data = await canvasApi.getFlowRun(flowRunId);
      if (seq !== loadSeq.current) return;
      setRun(data?.run || null);
      setStages(data?.stages || []);
      setMemory(data?.memory || '');
      const request = extractFlowRequest(data?.memory || '');
      if (request) onPromptResolved?.(flowRunId, request);
      onFlowStatus?.(data?.run?.status || null);
    } catch {
      /* flow-run detail is best-effort; the next poll self-heals */
    }
  }, [flowRunId, onFlowStatus, onPromptResolved]);

  const isRunning = run && (run.status === 'queued' || run.status === 'running');

  // Initial load + 4s poll while the run is live (mirrors PulseFlowRunDetail's cadence). The initial
  // fetch is wrapped in an async IIFE so the effect body stays side-effect-only (no sync setState).
  useEffect(() => {
    (async () => {
      await loadRun();
    })();
  }, [loadRun]);
  useEffect(() => {
    if (!isRunning) return undefined;
    const id = window.setInterval(loadRun, 4000);
    return () => window.clearInterval(id);
  }, [isRunning, loadRun]);

  // Coarse ticker so live stage durations advance without a render storm.
  useEffect(() => {
    if (!isRunning) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [isRunning]);

  // Fire onTurnCompleted on the running→terminal edge (refresh changes/app status/versions).
  const prevRunningRef = useRef(false);
  useEffect(() => {
    if (prevRunningRef.current && !isRunning && run) onTurnCompleted?.();
    prevRunningRef.current = Boolean(isRunning);
  }, [isRunning, run, onTurnCompleted]);

  const onStageEvents = useCallback((sid, events) => {
    setEventsByStage((prev) => ({ ...prev, [sid]: events }));
  }, []);
  const parsedMemory = useMemo(() => parseFlowMemory(memory), [memory]);
  const statsByStage = useMemo(() => {
    const out = {};
    for (const [sid, events] of Object.entries(eventsByStage)) out[sid] = computeStageStats(events);
    return out;
  }, [eventsByStage]);
  const graphNodes = useMemo(() => run?.graph_nodes || [], [run]);
  // Canvas pipeline for the horizontal PulsePipelineStepper (the rich Pulse fix-flow look): the
  // ordered { mode, label, Icon, tone } list derived from this run's graph_nodes, so it adapts to the
  // intent-composed stages (datasource → data → design → builder → qa → reviewer, + insight/narrative).
  // Pair with matchKey="node_id" so distinct Canvas nodes sharing a baked FusionX mode stay separate.
  const canvasPipeline = useMemo(() => buildCanvasPipeline(graphNodes), [graphNodes]);
  // "N/N done · M loopback" summary (Pulse parity): completed-node count vs the pipeline length, plus
  // the run's loopback (cycle) count when the Builder was re-run after a QA/validator/review verdict.
  const doneCount = useMemo(
    () =>
      stages.length
        ? new Set(
            stages
              .filter((s) => String(s.status).toLowerCase() === 'completed')
              .map((s) => s.node_id)
          ).size
        : 0,
    [stages]
  );
  const loopbackCount = run?.cycle_count || 0;
  // Token consumption + cost and peak-context usage across the flow's stages — the same event-parsed
  // metrics the Pulse run page shows. Computed HERE (FlowTurnCard owns the per-stage event streams) but
  // rendered in the Studio's right-rail "Usage" tab, not inline — so we lift them up via onMetrics
  // instead of drawing a panel in the chat card. Reporting a callback (vs the rail re-streaming) avoids
  // a second SSE connection per stage.
  const totals = useMemo(() => flowTokenTotals(statsByStage), [statsByStage]);
  const contextPeak = useMemo(() => flowContextPeak(statsByStage), [statsByStage]);
  useEffect(() => {
    onMetrics?.({ totals, contextPeak });
  }, [totals, contextPeak, onMetrics]);

  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border bg-card shadow-sm',
        isRunning && 'border-primary/30'
      )}
    >
      {/* Hidden loaders: fetch + stream every stage session's events for the nested timeline. */}
      {stages
        .filter((s) => s.session_id)
        .map((s) => (
          <StageEventsLoader
            key={s.session_id}
            sessionId={s.session_id}
            active={STAGE_ACTIVE.has(String(s.status).toLowerCase())}
            onEvents={onStageEvents}
          />
        ))}
      <button
        type="button"
        onClick={() => setUserOpen(!open)}
        className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-muted/40"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
          <Sparkles className="h-3.5 w-3.5" /> Canvas
        </span>
        {isRunning ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin text-primary" /> Building
            {run?.current_node_id ? (
              <>
                {' · '}
                <span className="font-mono">{run.current_node_id}</span>
              </>
            ) : (
              '…'
            )}
          </span>
        ) : (
          <span className="font-mono text-[11px] text-muted-foreground">
            {run?.status || 'flow'}
          </span>
        )}
        <ChevronRight
          className={cn(
            'ml-auto h-4 w-4 shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-90'
          )}
        />
      </button>
      {open ? (
        <div className="border-t px-4 py-3">
          {/* Rich pipeline stepper — same component family as the Pulse fix-flow run page: icon-dot
              row with ✓/running/failed status, ×N attempt badges, and dashed loopback return arcs.
              Driven by THIS run's graph_nodes (matchKey="node_id" so distinct Canvas stages don't
              collapse), with the "N/N done · M loopback" summary folded into the header. */}
          {canvasPipeline.length >= 2 ? (
            <div className="mb-4 rounded-xl border bg-card px-4 py-3 shadow-sm">
              <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                <span>Pipeline</span>
                <span className="font-mono normal-case">
                  {doneCount} / {canvasPipeline.length} done
                  {loopbackCount > 0
                    ? ` · ${loopbackCount} loopback${loopbackCount > 1 ? 's' : ''}`
                    : ''}
                </span>
              </div>
              <PulsePipelineStepper
                pipeline={canvasPipeline}
                stages={stages}
                runStatus={run?.status}
                currentNodeId={run?.current_node_id}
                matchKey="node_id"
                loopEdgeLabel={CANVAS_LOOP_EDGE_LABEL}
              />
            </div>
          ) : null}
          <PulseFlowTimeline
            stages={stages}
            graphNodes={graphNodes}
            memory={parsedMemory}
            eventsByStage={eventsByStage}
            statsByStage={statsByStage}
            openByKey={openByKey}
            onToggle={(key, isOpen) => setOpenByKey((prev) => ({ ...prev, [key]: isOpen }))}
            now={now}
          />
        </div>
      ) : null}
    </div>
  );
}

export default function ChatSlice({
  sessionId,
  flowRunId,
  onFlowStatus,
  onAgentState,
  onTurnCompleted,
  onFlowMetrics,
  sessionStatus,
  composerExtras,
  composerDisabled,
  emptyState,
  onSend,
  projectMessages = [],
  flowRunHistory = [],
  suggestions = [],
}) {
  const [session, setSession] = useState(null);
  const [events, setEvents] = useState([]);
  // `now` advances on a heartbeat so the idle-timeout guard (below) re-evaluates even when
  // no SSE frame lands. Seeded once; bumped by the heartbeat effect while a turn is live.
  const [now, setNow] = useState(() => Date.now());
  // User turns (the task + each steer). The FIRST mark gets at=0 so all early lifecycle
  // events (session.created/queued/claimed) fall into the first turn's segment.
  const [marks, setMarks] = useState([]);
  // Flow turns are keyed by their backend flow_run_id. The active project pointer moves to the
  // newest run after "continue", so keeping a local turn list is what preserves prior nested cards.
  const [flowTurns, setFlowTurns] = useState([]);
  const [flowPromptByRun, setFlowPromptByRun] = useState({});
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  // Multi-agent path: the live flow-run status, lifted from FlowTurnCard, so this component can drive
  // the agent-state report + empty-state the same way the flat session path does.
  const [flowStatusLocal, setFlowStatusLocal] = useState(null);
  const scrollRef = useRef(null);
  const persistedUserMessages = useMemo(
    () =>
      (Array.isArray(projectMessages) ? projectMessages : [])
        .filter((m) => String(m?.role || '').toLowerCase() === 'user' && String(m?.content || '').trim())
        .map((m, index) => ({
          id: m.id || `project-user-${index}`,
          text: String(m.content || '').trim(),
          at: Date.parse(m.created_at || '') || index,
        })),
    [projectMessages]
  );
  const persistedFlowTurns = useMemo(() => {
    const seen = new Set();
    return (Array.isArray(flowRunHistory) ? flowRunHistory : [])
      .filter((run) => run?.flow_run_id || run?.id)
      .slice()
      .sort((a, b) => {
        const ta = Date.parse(a?.created_at || '') || 0;
        const tb = Date.parse(b?.created_at || '') || 0;
        return ta - tb;
      })
      .flatMap((run) => {
        const runId = run.flow_run_id || run.id;
        if (!runId || seen.has(runId)) return [];
        seen.add(runId);
        return [
          {
            id: `flow-${runId}`,
            text: '',
            flowRunId: runId,
            at: Date.parse(run?.created_at || '') || 0,
          },
        ];
      });
  }, [flowRunHistory]);

  // Reset per-session state when the session changes (render-phase adjustment — see
  // react.dev "adjusting state when a prop changes"). Marks survive the null→id
  // transition so the first prompt's bubble doesn't flash away while the session loads.
  const [prevSessionId, setPrevSessionId] = useState(sessionId);
  if (prevSessionId !== sessionId) {
    setPrevSessionId(sessionId);
    setSession(null);
    setEvents([]);
    // Clearing marks on session→null would wipe the flow path's user bubbles (flow runs keep
    // sessionId null), so keep marks when a flow run is in play.
    if (!sessionId && !flowRunId) {
      setMarks([]);
      setFlowTurns([]);
    }
  }
  // Multi-agent path: reset the lifted status when the flow run changes (a new build turn).
  const [prevFlowRunId, setPrevFlowRunId] = useState(flowRunId);
  if (prevFlowRunId !== flowRunId) {
    setPrevFlowRunId(flowRunId);
    setFlowStatusLocal(null);
  }
  // Bridge the flow run status up to the page AND keep a local copy for agent-state/empty-state.
  const handleFlowStatus = useCallback(
    (status) => {
      setFlowStatusLocal(status);
      onFlowStatus?.(status);
    },
    [onFlowStatus]
  );

  // ── Session detail (seed the first bubble from the task title + track status) ──
  const loadSession = useCallback(() => {
    if (!sessionId) return;
    pulseApi
      .session(sessionId)
      .then((s) => {
        setSession(s);
        setMarks((prev) =>
          prev.length === 0
            ? persistedUserMessages.length
              ? persistedUserMessages
              : [{ id: 'task', text: s?.title || '', at: 0 }]
            : prev
        );
      })
      .catch(() => {});
  }, [sessionId, persistedUserMessages]);

  useEffect(() => {
    if (!sessionId) return;
    loadSession();
    // Seed events once so the transcript shows instantly (the SSE replaces it).
    pulseApi
      .sessionEvents(sessionId)
      .then((ev) => setEvents((prev) => (prev.length === 0 ? ev?.events || [] : prev)))
      .catch(() => {});
  }, [sessionId, loadSession]);

  // ── Live stream: session timeline SSE (full event list per frame) with reconnect ──
  useEffect(() => {
    if (!sessionId) return undefined;
    let source;
    let retryTimer;
    let cancelled = false;
    const connect = () => {
      pulseEventsUrl(sessionId)
        .then((url) => {
          if (cancelled) return;
          source = new window.EventSource(url);
          source.addEventListener('timeline', (event) => {
            try {
              const payload = JSON.parse(event.data);
              setEvents(payload.events || []);
            } catch {
              /* ignore malformed frames */
            }
          });
          // EventSource auto-retries transient drops, but a stale ?token= kills the
          // stream permanently — rebuild the URL with a fresh token on error.
          source.onerror = () => {
            source?.close();
            if (!cancelled) retryTimer = window.setTimeout(connect, 4000);
          };
        })
        .catch(() => {
          if (!cancelled) retryTimer = window.setTimeout(connect, 4000);
        });
    };
    connect();
    return () => {
      cancelled = true;
      window.clearTimeout(retryTimer);
      source?.close();
    };
  }, [sessionId]);

  // ── Poll session detail while active (status/branch can change under us) ──
  // The page also polls status and passes it down (sessionStatus) — honour either source
  // so a terminal status (from poll OR SSE) reliably stops the "Working…" spinner.
  const effectiveStatus = session?.status || sessionStatus;
  const sessionTerminal = effectiveStatus ? TERMINAL.has(effectiveStatus) : false;
  const sessionActive = effectiveStatus
    ? ACTIVE.has(effectiveStatus)
    : Boolean(sessionId) && !sessionTerminal;
  useEffect(() => {
    if (!sessionId || !sessionActive) return undefined;
    const id = window.setInterval(loadSession, 5000);
    return () => window.clearInterval(id);
  }, [sessionId, sessionActive, loadSession]);

  // ── Segment the flat event list into turns at each user mark ──
  const segments = useMemo(() => {
    if (marks.length === 0) return [];
    return marks.map((mark, i) => {
      const next = marks[i + 1];
      return {
        mark,
        events: events.filter((e) => {
          const t = eventMs(e);
          return t >= mark.at && (!next || t < next.at);
        }),
      };
    });
  }, [marks, events]);

  const lastSegment = segments[segments.length - 1];
  // The latest event timestamp across the WHOLE timeline — used by the stale-turn guard.
  // (We don't assume the newest turn's events are present in every frame.)
  const lastEventMs = useMemo(
    () => events.reduce((max, e) => Math.max(max, eventMs(e)), 0),
    [events]
  );

  // MAJOR-5: the agent is "running" only if the session is active, the latest turn has no
  // completion event yet, AND we've seen activity recently. If no event lands for
  // TURN_IDLE_TIMEOUT_MS (lost completion event / dead runner) or the session is terminal,
  // we fall back to idle so the spinner can't get stuck forever. `now` (heartbeat below)
  // re-evaluates `stale` even when the SSE goes quiet.
  const turnComplete = Boolean(lastSegment && lastSegment.events.some(isCompletionEvent));
  const stale = lastEventMs > 0 && now - lastEventMs > TURN_IDLE_TIMEOUT_MS;
  // Flow path: the orchestrator owns the lifecycle, so "running" tracks the flow-run status directly.
  const flowRunning = Boolean(flowRunId) && ACTIVE.has(flowStatusLocal || 'queued');
  const agentRunning = flowRunId
    ? flowRunning
    : Boolean(
        sessionId && sessionActive && !sessionTerminal && lastSegment && !turnComplete && !stale
      );

  // Heartbeat: while we believe the turn is in-flight, advance `now` so the stale guard
  // fires even when the SSE goes quiet (no new frame would otherwise re-render this).
  useEffect(() => {
    if (!sessionId || sessionTerminal || turnComplete) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, [sessionId, sessionTerminal, turnComplete]);

  // Report running/idle upward + fire onTurnCompleted on the running→idle edge. In flow mode the
  // FlowTurnCard owns onTurnCompleted (it watches the run's terminal edge), so we only report state.
  const prevRunningRef = useRef(false);
  useEffect(() => {
    onAgentState?.(agentRunning ? 'running' : 'idle');
    if (!flowRunId && prevRunningRef.current && !agentRunning) onTurnCompleted?.();
    prevRunningRef.current = agentRunning;
  }, [agentRunning, flowRunId, onAgentState, onTurnCompleted]);

  // MINOR-10: auto-scroll only when the user is already pinned near the bottom, so a live
  // SSE frame doesn't yank them down while they're reading scrollback. Measure BEFORE the
  // DOM grows by capturing the pinned state on each events/marks change via a ref latch.
  const pinnedRef = useRef(true);
  const onThreadScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }, []);
  useEffect(() => {
    if (pinnedRef.current) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
    }
  }, [events, marks, flowTurns]);

  const send = async (override) => {
    // override (a Try-Next chip's text) bypasses the composer input; otherwise send what's typed.
    const text = (typeof override === 'string' ? override : input).trim();
    if (!text || sending || composerDisabled) return;
    const previousFlowRunId = flowRunId;
    setSending(true);
    try {
      let result = null;
      if (onSend) {
        result = await onSend(text);
        if (!result) return;
      } else {
        if (!sessionId) {
          toast.error('No active session to steer');
          return;
        }
        await pulseApi.sendSteer(sessionId, text);
      }
      const nextFlowRunId =
        result && typeof result === 'object' ? result.flow_run_id || result.flowRunId : null;
      if (previousFlowRunId || nextFlowRunId) {
        setFlowTurns((prev) => {
          const next = [...prev];
          const ensureTurn = (runId, label = '') => {
            if (!runId || next.some((turn) => turn.flowRunId === runId)) return;
            next.push({ id: `flow-${runId}`, text: label, flowRunId: runId });
          };
          if (previousFlowRunId && previousFlowRunId !== nextFlowRunId) {
            ensureTurn(previousFlowRunId);
          }
          if (nextFlowRunId) {
            ensureTurn(nextFlowRunId, text);
          }
          return next;
        });
      } else {
        setMarks((prev) => [
          ...prev,
          { id: `m-${Date.now()}`, text, at: prev.length === 0 ? 0 : Date.now() },
        ]);
      }
      setInput('');
    } catch (error) {
      toast.error(error.message || 'Failed to send');
    } finally {
      setSending(false);
    }
  };

  // Flow mode renders one nested flow-timeline card per flow turn. The current flowRunId is still
  // the live pointer for status/metrics; older cards stay mounted as read-only history.
  // A live flow is enough to leave the empty state — the timeline carries the request itself, so we
  // must NOT gate on a user "mark" (the auto-prompt path and a reopened project both have zero marks
  // yet a running flow; gating on marks left those stuck on "What should Canvas build?").
  const showEmpty = flowRunId ? false : !sessionId || segments.length === 0;
  const flowCards = useMemo(() => {
    const merged = new Map();
    for (const turn of persistedFlowTurns) merged.set(turn.flowRunId, turn);
    for (const turn of flowTurns) merged.set(turn.flowRunId, { ...merged.get(turn.flowRunId), ...turn });
    const latestPrompt =
      persistedUserMessages[persistedUserMessages.length - 1]?.text ||
      flowPromptByRun[flowRunId] ||
      '';
    if (flowRunId && !merged.has(flowRunId)) {
      merged.set(flowRunId, {
        id: `flow-${flowRunId}`,
        text: latestPrompt,
        flowRunId,
        at: Date.now(),
      });
    }
    return [...merged.values()].sort((a, b) => (a.at || 0) - (b.at || 0));
  }, [persistedFlowTurns, flowTurns, flowRunId, persistedUserMessages, flowPromptByRun]);
  const handleFlowPromptResolved = useCallback((runId, prompt) => {
    if (!runId || !String(prompt || '').trim()) return;
    setFlowPromptByRun((prev) => {
      if (prev[runId]) return prev;
      return { ...prev, [runId]: String(prompt).trim() };
    });
  }, []);
  const flowHistoryBubbles = useMemo(() => {
    if (!flowRunId || persistedUserMessages.length === 0) return [];
    const latestPrompt = persistedUserMessages[persistedUserMessages.length - 1]?.text || '';
    return persistedUserMessages.filter((m, index) => {
      const isLatest = index === persistedUserMessages.length - 1;
      return !(isLatest && m.text === latestPrompt);
    });
  }, [flowRunId, persistedUserMessages]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Thread */}
      <div ref={scrollRef} onScroll={onThreadScroll} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-4">
          {showEmpty ? (
            <div className="grid min-h-[40vh] place-items-center text-sm text-muted-foreground">
              {emptyState || (
                <div className="text-center">
                  <Sparkles className="mx-auto mb-2 h-6 w-6 opacity-60" />
                  {sessionId || flowRunId
                    ? 'The agent is starting…'
                    : 'Describe what to build to begin.'}
                </div>
              )}
            </div>
          ) : flowRunId ? (
            <>
              {flowHistoryBubbles.map((m) => (
                <UserBubble key={m.id} text={m.text} />
              ))}
              {flowCards.map((turn) => {
                const isCurrent = turn.flowRunId === flowRunId;
                const promptText = turn.text || flowPromptByRun[turn.flowRunId] || 'Canvas build';
                return (
                  <div key={turn.id} className="space-y-4">
                    <UserBubble text={promptText} />
                    <FlowTurnCard
                      flowRunId={turn.flowRunId}
                      defaultOpen
                      onFlowStatus={isCurrent ? handleFlowStatus : undefined}
                      onTurnCompleted={isCurrent ? onTurnCompleted : undefined}
                      onMetrics={isCurrent ? onFlowMetrics : undefined}
                      onPromptResolved={handleFlowPromptResolved}
                    />
                  </div>
                );
              })}
            </>
          ) : (
            segments.map((seg, i) => {
              const isLast = i === segments.length - 1;
              return (
                <div key={seg.mark.id} className="space-y-4">
                  <UserBubble text={seg.mark.text} />
                  <TurnCard
                    events={seg.events}
                    running={isLast && agentRunning}
                    defaultOpen={isLast}
                  />
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Try-next (P4): recommendation chips surfaced after a turn settles. Clicking one sends
          its text straight through the steer channel — the chip IS the apply action. Hidden while
          the agent is mid-turn or before a session exists. */}
      {suggestions.length > 0 && sessionId && !agentRunning ? (
        <div className="px-4 pt-1">
          <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
              <Sparkles className="h-3 w-3" /> Try next
            </span>
            {suggestions.map((s) => (
              <button
                key={`sugg-${s}`}
                type="button"
                onClick={() => send(s)}
                disabled={sending || composerDisabled}
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/5 px-2.5 py-1 text-xs font-medium text-foreground transition hover:border-primary/45 hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Wand2 className="h-3 w-3 text-primary" />
                {s}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Composer */}
      <div className="px-4 pb-4 pt-2">
        <div className="mx-auto w-full max-w-3xl">
          <div className="rounded-xl border border-input bg-background px-3 pb-2 pt-2.5 shadow-sm transition-shadow focus-within:border-primary/40 focus-within:shadow-[0_0_0_1px_color-mix(in_oklch,var(--primary)_30%,transparent),0_0_24px_color-mix(in_oklch,var(--primary)_14%,transparent)]">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              disabled={composerDisabled}
              placeholder={
                composerDisabled
                  ? 'Loading project…'
                  : sessionId || flowRunId
                    ? 'Describe a change — the agent edits the app live…'
                    : 'Describe the app to build — the first prompt starts the session…'
              }
              rows={2}
              className="max-h-[120px] min-h-0 resize-none border-0 bg-transparent px-0 py-0 text-[13px] leading-[1.55] shadow-none focus-visible:ring-0 disabled:cursor-not-allowed disabled:opacity-60"
            />
            <div className="mt-2 flex items-center gap-2">
              {composerExtras}
              <button
                type="button"
                onClick={send}
                disabled={sending || !input.trim() || composerDisabled}
                title="Send"
                className="ml-auto grid h-7 w-7 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
          <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
            <span className="font-mono text-[10.5px] text-foreground">Enter</span> to send ·{' '}
            <span className="font-mono text-[10.5px] text-foreground">Shift+Enter</span> for a new
            line · turns ride the live session <b>(steer)</b>
          </p>
        </div>
      </div>
    </div>
  );
}
