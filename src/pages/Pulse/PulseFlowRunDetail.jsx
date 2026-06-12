import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  ChevronDown,
  Clock,
  Code2,
  Compass,
  FileCode2,
  GitBranch,
  GitCompare,
  GitMerge,
  GitPullRequest,
  Github,
  Microscope,
  NotebookPen,
  Sparkles,
  Square,
  TriangleAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { Streamdown } from 'streamdown';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Segmented } from '@/components/pulse/atoms';
import { cn } from '@/lib/utils';
import { relativeTime } from '@/lib/pulse/format';
import { parseFlowMemory, sectionHeadline } from '@/lib/pulse/flowMemory';
import { computeStageStats, flowTokenTotals, rcaEvidenceRefs } from '@/lib/pulse/flowStats';
import { mergeTimelineEvents, eventTimeLabel } from '@/lib/pulseTimeline';
import { pulseApi } from '@/services/pulseApiService';
import PulseFlowTimeline, { stageDomId } from '@/components/pulse/PulseFlowTimeline';
import PulsePipelineStepper, { FLOW_PIPELINE } from '@/components/pulse/PulsePipelineStepper';
import PulseStageConversation from '@/components/pulse/PulseStageConversation';
import PulseWorkspaceDrawer from '@/components/pulse/PulseWorkspaceDrawer';
import StageEventsLoader from '@/components/pulse/StageEventsLoader';

const RUN_TONE = {
  queued: 'bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300',
  running: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  completed: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  failed: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  cancelled: 'bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300',
};

const ACTIVE = new Set(['running', 'dispatched', 'queued']);
const VIEWS = [
  { value: 'stages', label: 'Stages' },
  { value: 'all', label: 'All events' },
  { value: 'raw', label: 'Raw' },
];
// The rail's tabbed section — one pane visible at a time so the rail never page-scrolls.
const RAIL_TABS = [
  { value: 'workspace', label: 'Workspace' },
  { value: 'tokens', label: 'Tokens' },
  { value: 'evidence', label: 'Evidence' },
  { value: 'memory', label: 'Memory' },
];

// Crude client-side verdict read of a flow-memory section for the outcome chips: trust an
// explicit "Verdict:" line first, else token presence (mirrors the orchestrator's parser).
function sectionVerdict(section = '', posToken, negToken) {
  if (!section) return null;
  const lines = section.split('\n').filter((l) => /verdict/i.test(l));
  const probe = (text) => {
    const up = text.toUpperCase();
    const hasPos = up.includes(posToken);
    const hasNeg = up.includes(negToken);
    if (hasPos === hasNeg) return null;
    return hasPos ? 'pos' : 'neg';
  };
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const v = probe(lines[i]);
    if (v) return v;
  }
  return probe(section);
}

const trailingInt = (url = '') => {
  const m = String(url).match(/(\d+)\s*$/);
  return m ? Number(m[1]) : null;
};

function MetaChip({ icon: Icon, children }) {
  return (
    <span className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full border bg-card px-2.5 text-xs text-muted-foreground">
      {Icon ? <Icon className="h-3 w-3" /> : null}
      {children}
    </span>
  );
}

// Group the changed files into the prototype's Workspace tree: dir lines + file lines (green dot).
function changesTree(files = []) {
  const byDir = new Map();
  for (const f of files) {
    const idx = f.path.lastIndexOf('/');
    const dir = idx >= 0 ? `${f.path.slice(0, idx)}/` : './';
    if (!byDir.has(dir)) byDir.set(dir, []);
    byDir.get(dir).push({ name: f.path.slice(idx + 1), ...f });
  }
  return [...byDir.entries()];
}

// Flow-memory doc through the app's markdown reader (same renderer as the chat/timeline), scaled
// down for the rail panel — headings, lists, inline code, and links render instead of raw "##".
function MemoryDoc({ doc }) {
  // No inner scroll cap — the rail's tab pane is the single scroll container.
  return (
    <div>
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
    </div>
  );
}

// Flat raw log (mono) — the segmented "Raw" view over every stage's events.
function RawLog({ events }) {
  if (!events.length)
    return <div className="py-6 text-center text-sm text-muted-foreground">No events yet.</div>;
  return (
    <div className="overflow-auto rounded-xl border bg-card p-3 font-mono text-[11.5px] leading-relaxed">
      {events.map((e, i) => (
        <div key={e.id || i} className="flex gap-2 py-px">
          <span className="shrink-0 select-none text-muted-foreground/60">{eventTimeLabel(e)}</span>
          <span className="min-w-0 break-words">
            <span className="font-semibold">{e.title}</span>
            {e.message ? <span className="text-muted-foreground"> — {e.message}</span> : null}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function PulseFlowRunDetail() {
  const { flowId, runId } = useParams();
  const navigate = useNavigate();
  const [def, setDef] = useState(null);
  const [run, setRun] = useState(null);
  const [stages, setStages] = useState([]);
  const [memory, setMemory] = useState('');
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('stages');
  const [eventsByStage, setEventsByStage] = useState({});
  const [openByKey, setOpenByKey] = useState({});
  const [changes, setChanges] = useState(null);
  const [stageModel, setStageModel] = useState('');
  const [stopping, setStopping] = useState(false);
  const [drawer, setDrawer] = useState({ open: false, tab: 'changes' });
  // Rail mini-map selection — set by clicking a Pipeline row. Falls back to the current (last)
  // stage; without it, a completed run kept the Reviewer highlighted no matter what was clicked.
  const [focusedMode, setFocusedMode] = useState('');
  const [railTab, setRailTab] = useState('workspace');
  const [sumOpen, setSumOpen] = useState(false);
  const [now, setNow] = useState(Date.now());
  const timer = useRef(null);
  const loadSeq = useRef(0);
  // The tab panes share one scroll container — without a reset, a scrolled Memory tab leaves the
  // next tab's content clipped at a stale scroll offset.
  const paneRef = useRef(null);
  useEffect(() => {
    if (paneRef.current) paneRef.current.scrollTop = 0;
  }, [railTab]);

  const loadRun = useCallback(async () => {
    // Sequence guard: only the LATEST call may commit. Without it a slow poll response (or a
    // response for a previous runId — the component stays mounted across run navigation) can land
    // after a newer one and regress run/stage state.
    const seq = ++loadSeq.current;
    try {
      const data = await pulseApi.flowRun(runId);
      if (seq !== loadSeq.current) return null;
      setRun(data?.run || null);
      setStages(data?.stages || []);
      setMemory(data?.memory || '');
      return data?.run?.status;
    } catch (error) {
      if (seq === loadSeq.current) toast.error(error.message || 'Failed to load flow run');
      return null;
    }
  }, [runId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const f = await pulseApi.flow(flowId);
        if (!cancelled) setDef(f || null);
      } catch {
        /* definition is best-effort; the run still renders */
      }
      await loadRun();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [flowId, loadRun]);

  const isRunning = run && (run.status === 'queued' || run.status === 'running');

  useEffect(() => {
    if (!isRunning) {
      if (timer.current) window.clearInterval(timer.current);
      return undefined;
    }
    timer.current = window.setInterval(loadRun, 4000);
    return () => timer.current && window.clearInterval(timer.current);
  }, [isRunning, loadRun]);

  // Coarse ticker so live stage durations advance without re-render storms.
  useEffect(() => {
    if (!isRunning) return undefined;
    const t = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, [isRunning]);

  // The run summary is LLM-generated server-side after the run turns terminal — the regular poll
  // has stopped by then, so refetch a few times until it lands (bounded; older runs without an
  // LLM configured just stay on the static description).
  const summaryTries = useRef(0);
  useEffect(() => {
    if (!run || isRunning || run.summary || summaryTries.current >= 5) return undefined;
    const t = window.setTimeout(() => {
      summaryTries.current += 1;
      loadRun();
    }, 4000);
    return () => window.clearTimeout(t);
  }, [run, isRunning, loadRun]);

  const onStageEvents = useCallback((sessionId, events) => {
    setEventsByStage((prev) => ({ ...prev, [sessionId]: events }));
  }, []);

  const parsedMemory = useMemo(() => parseFlowMemory(memory), [memory]);
  const statsByStage = useMemo(() => {
    const out = {};
    for (const [sid, events] of Object.entries(eventsByStage)) {
      out[sid] = computeStageStats(events);
    }
    return out;
  }, [eventsByStage]);

  // Latest stage run per node (loopbacks add repeats) → mini-map statuses.
  const stageByNode = useMemo(() => {
    const m = {};
    for (const st of stages) m[st.node_id] = st;
    return m;
  }, [stages]);

  // The stage driving the rail (workspace/changes/live tags): the running one, else newest w/ session.
  const currentStage = useMemo(() => {
    const running = stages.find((s) => ACTIVE.has(String(s.status).toLowerCase()) && s.session_id);
    if (running) return running;
    const withSession = stages.filter((s) => s.session_id);
    return withSession[withSession.length - 1] || null;
  }, [stages]);

  // Changed files for the Workspace tree (read from git on the shared flow branch).
  useEffect(() => {
    const sid = currentStage?.session_id;
    if (!sid) return undefined;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await pulseApi.getChanges(sid);
        if (!cancelled) setChanges(res);
      } catch {
        /* changes are best-effort (empty before the first commit) */
      }
    };
    load();
    if (!isRunning)
      return () => {
        cancelled = true;
      };
    const t = window.setInterval(load, 20000);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, [currentStage?.session_id, isRunning]);

  // Model chip — recorded by pulse in the stage session's fix-output workspace metadata.
  useEffect(() => {
    const sid = currentStage?.session_id;
    if (!sid) return undefined;
    let cancelled = false;
    pulseApi
      .fix(sid)
      .then((out) => {
        if (cancelled) return;
        const ws = out?.metadata?.workspace || out?.metadata?.sandbox || {};
        if (ws.llm_model) setStageModel(ws.llm_model);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentStage?.session_id]);

  const graphNodes = def?.graph?.nodes || [];
  const allEvents = useMemo(() => {
    let merged = [];
    for (const events of Object.values(eventsByStage)) {
      merged = mergeTimelineEvents(merged, events);
    }
    return merged;
  }, [eventsByStage]);

  const totals = useMemo(() => flowTokenTotals(statsByStage), [statsByStage]);
  const contextFiles = useMemo(() => {
    const set = new Set();
    for (const s of Object.values(statsByStage)) (s?.filesRead || []).forEach((f) => set.add(f));
    return [...set];
  }, [statsByStage]);

  const doneCount = FLOW_PIPELINE.filter((p) => stageByNode[p.mode]?.status === 'completed').length;
  const issueNumber = trailingInt(run?.trigger_url);

  // Summary strip: first sentence of the LLM summary as the headline, the rest behind "More".
  const summaryParts = useMemo(() => {
    const s = String(run?.summary || '').trim();
    if (!s) return null;
    const m = s.match(/^[\s\S]*?[.!?](?=\s|$)/);
    const head = m ? m[0] : s;
    return { head, rest: s.slice(head.length).trim() };
  }, [run?.summary]);

  // Outcome chips, derived from the flow memory (no backend dependency).
  const outcomeChips = useMemo(() => {
    const chips = [];
    const qa = sectionVerdict(parsedMemory.qa, 'PASS', 'FAIL');
    if (qa)
      chips.push({
        tone: qa === 'pos' ? 'ok' : 'warn',
        text: qa === 'pos' ? 'QA · PASS' : 'QA · FAIL',
      });
    const rev = sectionVerdict(parsedMemory.reviewer, 'APPROVE', 'REQUEST');
    if (rev)
      chips.push({
        tone: rev === 'pos' ? 'ok' : 'warn',
        text: rev === 'pos' ? 'Review · APPROVE' : 'Review · CHANGES',
      });
    if (run?.cycle_count > 0)
      chips.push({
        tone: 'muted',
        text: `↺ ${run.cycle_count} loopback${run.cycle_count > 1 ? 's' : ''}`,
      });
    return chips;
  }, [parsedMemory.qa, parsedMemory.reviewer, run?.cycle_count]);
  const changeTotals = useMemo(() => {
    const files = changes?.files || [];
    return {
      adds: files.reduce((n, f) => n + (f.additions || 0), 0),
      dels: files.reduce((n, f) => n + (f.deletions || 0), 0),
      count: files.length,
    };
  }, [changes]);

  // Rail mini-map click → open + scroll to the stage card (prototype behavior). The mini-map is
  // keyed by MODE; stage runs and placeholders are keyed by graph NODE id — identical on the
  // built-in flow but not necessarily on custom graphs, so resolve mode → node id via the stage
  // runs first, then the graph.
  const focusStage = useCallback(
    (mode) => {
      setFocusedMode(mode);
      const runsOfMode = stages.filter((s) => s.mode === mode);
      const st = runsOfMode[runsOfMode.length - 1];
      const nodeId = st?.node_id || graphNodes.find((n) => n.mode === mode)?.id || mode;
      const key = st?.id || `pending-${nodeId}`;
      setOpenByKey((prev) => ({ ...prev, [key]: true }));
      window.setTimeout(() => {
        document
          .getElementById(stageDomId(st || { node_id: nodeId, id: null }))
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    },
    [stages, graphNodes]
  );

  // Stop the whole RUN, not just the in-flight stage session — a session-only cancel
  // left the orchestrator free to dispatch the next stage (and the run stuck "running").
  const stopFlow = useCallback(async () => {
    if (!runId) return;
    setStopping(true);
    try {
      await pulseApi.cancelFlowRun(runId);
      toast.success('Flow run cancelled');
      await loadRun();
    } catch (error) {
      toast.error(error.message || 'Failed to stop');
    } finally {
      setStopping(false);
    }
  }, [runId, loadRun]);

  if (loading) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Loading flow run…</div>;
  }
  if (!run) {
    return (
      <div className="p-10 text-center text-sm text-muted-foreground">Flow run not found.</div>
    );
  }

  const liveStageMode = currentStage && isRunning ? currentStage.mode : '';

  return (
    <div className="mx-auto flex min-h-full max-w-[1380px] flex-col gap-4 p-5">
      {/* ── header ── */}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/pulse')}>
          <ArrowLeft className="h-4 w-4" /> Pulse
        </Button>
        <span className="grid h-9 w-9 place-items-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
          <GitMerge className="h-[18px] w-[18px]" />
        </span>
        <div className="text-[15px] font-bold">Fix flow{def?.name ? `: ${def.name}` : ''}</div>
        <Badge className={RUN_TONE[run.status] || RUN_TONE.queued}>
          {isRunning && liveStageMode ? `Running · ${liveStageMode}` : run.status}
        </Badge>
        {run.pr_url ? (
          <a
            href={run.pr_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
          >
            <GitPullRequest className="h-4 w-4" /> View PR
          </a>
        ) : null}
        <div className="flex-1" />
        {isRunning ? (
          <Button
            variant="outline"
            size="sm"
            onClick={stopFlow}
            disabled={stopping || !currentStage}
          >
            <Square className="h-3.5 w-3.5 text-red-500" /> {stopping ? 'Stopping…' : 'Stop'}
          </Button>
        ) : null}
      </div>

      {/* ── meta chips (prototype meta strip; swipe row on phones) ── */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&>*]:flex-none">
        <MetaChip icon={GitMerge}>
          flow <b className="text-foreground">{def?.name || 'Auto-fix (multi-mode)'}</b>
        </MetaChip>
        {run.branch_name ? (
          <MetaChip icon={GitBranch}>
            <span className="max-w-[260px] truncate font-mono text-[11px] text-foreground">
              {run.branch_name}
            </span>
          </MetaChip>
        ) : null}
        {run.trigger_url ? (
          <a href={run.trigger_url} target="_blank" rel="noreferrer">
            <MetaChip icon={Github}>
              issue <b className="text-foreground">{issueNumber ? `#${issueNumber}` : 'link'}</b>
            </MetaChip>
          </a>
        ) : null}
        {stageModel ? (
          <MetaChip icon={Sparkles}>
            model <span className="font-mono text-[11px] text-foreground">{stageModel}</span>
          </MetaChip>
        ) : null}
        {run.created_at ? (
          <MetaChip icon={Clock}>
            started <b className="text-foreground">{relativeTime(run.created_at)}</b>
          </MetaChip>
        ) : null}
      </div>

      {run.error_message ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {run.error_message}
        </div>
      ) : null}

      {/* Hidden loaders: fetch + stream every stage session's events once for all views/panels. */}
      {stages
        .filter((s) => s.session_id)
        .map((s) => (
          <StageEventsLoader
            key={s.session_id}
            sessionId={s.session_id}
            active={ACTIVE.has(String(s.status).toLowerCase())}
            onEvents={onStageEvents}
          />
        ))}

      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_392px] xl:gap-5">
        {/* ── flow timeline column ── */}
        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 text-[13px] font-bold uppercase tracking-wide text-muted-foreground">
              <Activity className="h-4 w-4 text-primary" /> Flow timeline
              {isRunning ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold normal-case text-emerald-600 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  streaming{liveStageMode ? ` · ${liveStageMode}` : ''}
                </span>
              ) : null}
            </div>
            <Segmented options={VIEWS} value={view} onChange={setView} />
          </div>

          {view === 'stages' ? (
            <PulseFlowTimeline
              stages={stages}
              graphNodes={graphNodes}
              memory={parsedMemory}
              eventsByStage={eventsByStage}
              statsByStage={statsByStage}
              openByKey={openByKey}
              onToggle={(key, open) => setOpenByKey((prev) => ({ ...prev, [key]: open }))}
              now={now}
            />
          ) : view === 'all' ? (
            <div className="rounded-xl border bg-card p-4">
              <PulseStageConversation
                events={allEvents}
                active={Boolean(isRunning)}
                status={run.status}
              />
            </div>
          ) : (
            <RawLog events={allEvents} />
          )}
        </div>

        {/* ── rail: ONE viewport-fit sticky card — summary strip → pipeline stepper → tabs.
            Below md it folds ABOVE the timeline (order-first) with the tab pane height capped. ── */}
        <aside className="order-first flex min-w-0 flex-col md:order-none md:sticky md:top-4">
          <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="flex items-center gap-2 border-b px-3.5 py-2.5 text-[12px] font-bold uppercase tracking-wide text-muted-foreground">
              <Compass className="h-3.5 w-3.5" /> Summary
              <Badge className={cn('ml-auto', RUN_TONE[run.status] || RUN_TONE.queued)}>
                {run.status}
              </Badge>
            </div>

            {/* summary strip: LLM headline + outcome chips; the full summary expands on More */}
            <div className="px-3.5 pt-3">
              {summaryParts ? (
                <Streamdown
                  className="prose prose-sm max-w-none dark:prose-invert [overflow-wrap:anywhere] text-[13px] font-semibold leading-snug text-foreground
                    prose-p:my-0 prose-p:text-[13px] prose-p:leading-snug
                    prose-strong:text-foreground prose-code:text-xs prose-code:font-semibold prose-code:break-all"
                >
                  {summaryParts.head}
                </Streamdown>
              ) : (
                <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                  Autonomous multi-mode <b className="text-foreground">fix</b>
                  {issueNumber ? (
                    <>
                      {' '}
                      for issue <b className="text-foreground">#{issueNumber}</b>
                    </>
                  ) : null}{' '}
                  — Architect plans, RCA isolates the root cause, the Coder implements, QA tests,
                  and the Reviewer opens the PR on APPROVE.
                </p>
              )}
              {outcomeChips.length ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {outcomeChips.map((c) => (
                    <span
                      key={c.text}
                      className={cn(
                        'inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold',
                        c.tone === 'ok'
                          ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                          : c.tone === 'warn'
                            ? 'border-amber-400/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                            : 'border-border text-muted-foreground'
                      )}
                    >
                      {c.text}
                    </span>
                  ))}
                </div>
              ) : null}
              {sumOpen && summaryParts?.rest ? (
                <Streamdown
                  className="prose prose-sm mt-2 max-w-none dark:prose-invert [overflow-wrap:anywhere] text-[12.5px] leading-relaxed text-muted-foreground
                    prose-p:my-1.5 prose-p:text-[12.5px] prose-p:leading-relaxed
                    prose-li:my-0.5 prose-li:text-[12.5px] prose-ul:my-1.5
                    prose-strong:text-foreground prose-code:text-xs prose-code:font-semibold prose-code:break-all"
                >
                  {summaryParts.rest}
                </Streamdown>
              ) : null}
              {summaryParts?.rest ? (
                <button
                  type="button"
                  onClick={() => setSumOpen((v) => !v)}
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-500 hover:underline"
                >
                  {sumOpen ? 'Less' : 'More'}
                  <ChevronDown
                    className={cn('h-3 w-3 transition-transform', sumOpen && 'rotate-180')}
                  />
                </button>
              ) : null}
            </div>

            {run.pr_url ? (
              <a
                href={run.pr_url}
                target="_blank"
                rel="noreferrer"
                className="mx-3.5 mb-1 mt-3 flex items-center justify-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-[12.5px] font-bold text-primary hover:bg-primary/15"
              >
                <GitPullRequest className="h-3.5 w-3.5" /> View PR
                {trailingInt(run.pr_url) ? ` #${trailingInt(run.pr_url)}` : ''}
              </a>
            ) : null}

            {/* pipeline stepper (horizontal miniature + loop arcs) */}
            <div className="mt-3 border-t px-3.5 pb-1 pt-3">
              <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                <span>Pipeline</span>
                <span className="font-mono normal-case">
                  {doneCount} / {FLOW_PIPELINE.length} done
                  {run.cycle_count > 0
                    ? ` · ${run.cycle_count} loopback${run.cycle_count > 1 ? 's' : ''}`
                    : ''}
                </span>
              </div>
              <PulsePipelineStepper
                stages={stages}
                onSelect={focusStage}
                focusedMode={focusedMode || (isRunning ? currentStage?.mode || '' : '')}
              />
            </div>

            {/* tabs: one pane visible, pane scrolls internally — the rail never page-scrolls */}
            <div className="border-t px-2.5 pb-1.5 pt-2">
              <Segmented options={RAIL_TABS} value={railTab} onChange={setRailTab} />
            </div>
            {/* Pane auto-fits its tab's content; the max keeps the whole rail card inside the
                viewport (long content scrolls internally — never page scroll). */}
            <div
              ref={paneRef}
              className="max-h-[320px] overflow-auto px-3.5 pb-3.5 pt-1 md:max-h-[calc(100vh-24rem)]"
            >
              {railTab === 'workspace' ? (
                <div>
                  <div className="mb-2.5 flex items-center gap-2 text-[12.5px] text-muted-foreground">
                    <GitBranch className="h-3.5 w-3.5 shrink-0" /> branch{' '}
                    <span className="truncate font-mono text-foreground">{run.branch_name}</span>
                    {currentStage && isRunning ? (
                      <span className="ml-auto text-[11px] text-sky-500">
                        {currentStage.mode} · live
                      </span>
                    ) : null}
                  </div>
                  {changeTotals.count > 0 ? (
                    <>
                      <div className="mb-3 ml-1 border-l-2 border-border pl-3 font-mono text-[11.5px] leading-[1.95] text-muted-foreground">
                        {changesTree(changes?.files).map(([dir, files]) => (
                          <div key={dir}>
                            <div className="text-muted-foreground/70">{dir}</div>
                            {files.map((f) => (
                              <div key={f.path} className="flex items-center gap-1.5 text-primary">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                {f.name}
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                      <div className="mb-3 font-mono text-[11.5px] text-muted-foreground">
                        <span className="font-bold text-emerald-500">+{changeTotals.adds}</span>{' '}
                        <span className="font-bold text-red-500">−{changeTotals.dels}</span> ·{' '}
                        {changeTotals.count} file{changeTotals.count === 1 ? '' : 's'} changed
                      </div>
                    </>
                  ) : (
                    <div className="mb-3 text-xs text-muted-foreground">No changes pushed yet.</div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!currentStage?.session_id}
                      onClick={() => setDrawer({ open: true, tab: 'changes' })}
                    >
                      <GitCompare className="h-3.5 w-3.5" /> Review changes
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!currentStage?.session_id}
                      onClick={() => setDrawer({ open: true, tab: 'editor' })}
                    >
                      <Code2 className="h-3.5 w-3.5" /> Open editor
                    </Button>
                  </div>
                </div>
              ) : null}

              {railTab === 'tokens' ? (
                totals.tokensIn || totals.tokensOut ? (
                  <div>
                    <div className="flex items-baseline justify-between text-[12.5px]">
                      <span className="text-muted-foreground">Input</span>
                      <b className="font-mono">{totals.tokensIn.toLocaleString()}</b>
                    </div>
                    <div className="flex items-baseline justify-between text-[12.5px]">
                      <span className="text-muted-foreground">Output</span>
                      <b className="font-mono">{totals.tokensOut.toLocaleString()}</b>
                    </div>
                    <div className="mt-2 flex h-2 overflow-hidden rounded bg-muted">
                      <span
                        className="bg-primary"
                        style={{
                          width: `${Math.round(
                            (totals.tokensIn / Math.max(1, totals.tokensIn + totals.tokensOut)) *
                              100
                          )}%`,
                        }}
                      />
                      <span className="bg-violet-400" style={{ flex: 1 }} />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between border-t pt-2.5">
                      <span className="text-[11.5px] text-muted-foreground">
                        est. spend{stageModel ? ` · ${stageModel}` : ''} · {totals.stages} stage
                        {totals.stages === 1 ? '' : 's'}
                      </span>
                      <span className="font-mono text-sm font-bold">${totals.cost.toFixed(2)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="py-1 text-xs text-muted-foreground">No usage recorded yet.</div>
                )
              ) : null}

              {railTab === 'evidence' ? (
                <div>
                  {parsedMemory.rca ? (
                    <>
                      <div className="flex gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-2.5 dark:border-amber-500/40 dark:bg-amber-500/10">
                        <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <div>
                          <div className="mb-1 text-[12px] font-bold text-amber-700 dark:text-amber-300">
                            Root cause
                          </div>
                          <div className="text-[12px] leading-relaxed text-muted-foreground">
                            {sectionHeadline(parsedMemory.rca, 260)}
                          </div>
                        </div>
                      </div>
                      {rcaEvidenceRefs(parsedMemory.rca).length ? (
                        <div className="mt-2">
                          {rcaEvidenceRefs(parsedMemory.rca).map((e) => (
                            <div
                              key={e.ref}
                              className="flex items-center gap-2 border-b py-1.5 text-[12px] last:border-b-0"
                            >
                              <FileCode2 className="h-3 w-3 shrink-0 text-muted-foreground" />
                              <span className="truncate font-mono text-[11px] text-muted-foreground">
                                {e.ref}
                              </span>
                              <span className="ml-auto font-mono text-[10.5px] text-emerald-500">
                                {e.kind}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <div className="flex flex-col items-center gap-2 py-4 text-center">
                      <Microscope className="h-5 w-5 text-muted-foreground" />
                      <div className="text-[12px] font-medium text-muted-foreground">
                        No root cause yet
                      </div>
                      <div className="max-w-[200px] text-[11px] text-muted-foreground">
                        The RCA stage appends the root cause to flow memory.
                      </div>
                    </div>
                  )}

                  <div className="mb-1.5 mt-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Context used{contextFiles.length ? ` · ${contextFiles.length} files` : ''}
                  </div>
                  {contextFiles.length ? (
                    <div className="flex flex-col">
                      {contextFiles.slice(0, 8).map((f) => (
                        <div key={f} className="flex items-center gap-2 py-1 text-[12px]">
                          <FileCode2 className="h-3 w-3 shrink-0 text-muted-foreground" />
                          <span className="min-w-0 truncate font-mono text-[11px] text-muted-foreground">
                            {f}
                          </span>
                          <span className="ml-auto font-mono text-[10.5px] text-muted-foreground/70">
                            read
                          </span>
                        </div>
                      ))}
                      <div className="flex items-center gap-2 py-1 text-[12px]">
                        <NotebookPen className="h-3 w-3 shrink-0 text-muted-foreground" />
                        <span className="font-mono text-[11px] text-muted-foreground">
                          .pulse/flow-memory.md
                        </span>
                        <span className="ml-auto font-mono text-[10.5px] text-primary">shared</span>
                      </div>
                    </div>
                  ) : (
                    <div className="py-1 text-xs text-muted-foreground">No files read yet.</div>
                  )}
                </div>
              ) : null}

              {railTab === 'memory' ? (
                memory ? (
                  <MemoryDoc doc={memory} />
                ) : (
                  <div className="py-1 text-xs text-muted-foreground">
                    No findings recorded yet.
                  </div>
                )
              ) : null}
            </div>
          </div>
        </aside>
      </div>

      <PulseWorkspaceDrawer
        open={drawer.open}
        onClose={() => setDrawer((d) => ({ ...d, open: false }))}
        sessionId={currentStage?.session_id}
        branch={run.branch_name}
        state={
          currentStage && ACTIVE.has(String(currentStage.status).toLowerCase()) ? 'ready' : 'paused'
        }
        initialTab={drawer.tab}
        workspacePath={
          currentStage?.session_id
            ? `/api/v1/pulse/sessions/${encodeURIComponent(currentStage.session_id)}/ide/`
            : undefined
        }
        label="flow workspace"
      />
    </div>
  );
}
