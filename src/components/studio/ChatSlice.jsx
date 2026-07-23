import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  CornerDownRight,
  HelpCircle,
  Loader2,
  Send,
  Sparkles,
  Square,
  Trash2,
  Wand2,
} from 'lucide-react';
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
// In flow mode, user prompts typed while the flow is active are queued as context notes first.
// The user explicitly clicks "Steer" to add one to the current stage context.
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
const QUESTION_TIMEOUT_SECONDS = 120;
const DEFAULT_RECOMMENDED_ANSWER = 'Proceed with best judgment';

const unescapeBasic = (value) =>
  String(value || '')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

function eventStrings(event) {
  const out = [];
  const push = (value) => {
    if (!value) return;
    if (typeof value === 'string') out.push(value);
    else if (typeof value === 'object') {
      for (const key of ['text', 'message', 'question', 'content', 'say']) push(value[key]);
    }
  };
  push(event?.message);
  push(event?.title);
  push(event?.event_type);
  push(event?.payload);
  return out;
}

function parseJSONQuestion(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const obj = JSON.parse(text.slice(start, end + 1));
    const tool = String(obj.tool || obj.name || obj.type || '').toLowerCase();
    const input = obj.input || obj.arguments || obj.params || obj;
    if (!/ask.*follow|follow.*question|question/.test(tool) && !input?.question) return null;
    const question = String(input.question || input.message || '').trim();
    const rawOptions = input.options || input.suggestions || input.suggest || input.follow_up || [];
    const options = (Array.isArray(rawOptions) ? rawOptions : [rawOptions])
      .map((item) =>
        String(item?.answer || item?.text || item?.label || item?.value || item || '').trim()
      )
      .filter(Boolean)
      .slice(0, 4);
    return question ? { question, options } : null;
  } catch {
    return null;
  }
}

function parseXMLQuestion(text) {
  if (!/<ask_followup_question|<question/i.test(text)) return null;
  const question = unescapeBasic(
    text.match(/<question[^>]*>([\s\S]*?)<\/question>/i)?.[1] || ''
  ).trim();
  // Roo/FusionX emits options as <follow_up><suggest>opt</suggest>...</follow_up>, so prefer the
  // INDIVIDUAL <suggest> items; matching only <follow_up>/<option> captured the whole inner blob as one
  // garbled option (the question rendered with no option buttons, only "Other"). Fall back to
  // <follow_up>/<option> for other shapes.
  const matchAll = (re) =>
    [...text.matchAll(re)]
      .map((m) =>
        unescapeBasic(m[1])
          .replace(/^\s*[-*]\s*/, '')
          .trim()
      )
      .filter(Boolean);
  let options = matchAll(/<suggest[^>]*>([\s\S]*?)<\/suggest>/gi);
  if (!options.length)
    options = matchAll(/<(?:follow_up|option)[^>]*>([\s\S]*?)<\/(?:follow_up|option)>/gi);
  options = options.slice(0, 4);
  return question ? { question, options } : null;
}

function parseTextQuestion(text) {
  const clean = unescapeBasic(text)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!/\?/.test(clean)) {
    return null;
  }
  const question = clean
    .match(
      /(?:fusionx needs direction|decision needed|clarifying question|question|ask_followup_question)\s*:?\s*([^?]{8,260}\?)/i
    )?.[1]
    ?.trim();
  return question ? { question, options: [] } : null;
}

function normalizeQuestionText(value) {
  return unescapeBasic(value).replace(/\s+/g, ' ').trim();
}

function isPlaceholderQuestion(question) {
  const clean = normalizeQuestionText(question).toLowerCase();
  return (
    !clean ||
    clean === '...' ||
    clean === '…' ||
    clean === 'one focused question?' ||
    /^[.\s…]+$/.test(clean) ||
    // Not a real clarification: a JSON/telemetry blob (e.g. {"apiProtocol":"anthropic","tokensIn":…}),
    // a bare hex id/commit SHA, or a stage-status line the runner may mis-relay as a question. Real
    // clarifications are natural-language prompts, so reject these so they never render an answer box.
    /^[{[]/.test(clean) ||
    /"(apiprotocol|tokensin|tokensout|cachereads|cachewrites|cost|totalcost)"/.test(clean) ||
    /^[0-9a-f]{16,}$/.test(clean.replace(/\s+/g, '')) ||
    /^(#+\s*)?(\*+\s*)?(intent|datasource|data|layout|builder|coder|qa|reviewer|review)\b[^?]*\bstage\s+complete/.test(
      clean
    )
  );
}

function isOperationalQuestion(question) {
  const clean = normalizeQuestionText(question).toLowerCase();
  if (!clean) return true;
  if (clean.includes('.pulse/flow-memory.md')) return true;
  if (clean.includes('flow-memory.md')) return true;
  if (
    clean.includes('workspace') &&
    /(paste|provide|missing|required brief|job environment)/.test(clean)
  ) {
    return true;
  }
  if (clean.includes('read-only') || clean.includes('cannot append')) return true;
  return false;
}

function normalizeAgentQuestion(parsed, sourceText = '') {
  if (!parsed?.question) return null;
  const question = normalizeQuestionText(parsed.question);
  if (isPlaceholderQuestion(question) || isOperationalQuestion(question)) return null;
  if (/clarification contract/i.test(sourceText) && isPlaceholderQuestion(question)) return null;
  const seen = new Set();
  const options = (Array.isArray(parsed.options) ? parsed.options : [])
    .map(normalizeQuestionText)
    .filter((option) => option && !isPlaceholderQuestion(option))
    .filter((option) => {
      const key = option.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 4);
  const recommended = options[0] || DEFAULT_RECOMMENDED_ANSWER;
  return { question, options: options.length ? options : [recommended], recommended };
}

function isQuestionAnsweredEvent(event) {
  const eventType = String(event?.event_type || event?.type || '').toLowerCase();
  // NOTE: do NOT match the generic `agent.taskAskResponded` here — FusionX emits it after EVERY
  // auto-approved ask (every tool read), so it does not mean a clarification was answered. Treating
  // it as "answered" masked the real question and the answer box never appeared. The runner now emits
  // an explicit `agent.clarificationAnswered` event when a clarification is actually resolved.
  if (/clarificationanswered|followup.*responded|question.*answered/.test(eventType)) return true;
  return eventStrings(event).some((raw) =>
    /^fusionx clarification answer:/i.test(String(raw || '').trim())
  );
}

// The runner stamps an explicit clarification payload on the `agent.clarificationRequested` event
// metadata — prefer it over re-parsing the raw ask frame, which is brittle.
function questionFromMetadata(event) {
  const c = event?.metadata?.clarification;
  if (!c || typeof c !== 'object') return null;
  const question = normalizeQuestionText(c.question || '');
  if (!question || isPlaceholderQuestion(question) || isOperationalQuestion(question)) return null;
  const options = (Array.isArray(c.options) ? c.options : [])
    .map(normalizeQuestionText)
    .filter(Boolean)
    .slice(0, 4);
  return {
    question,
    options,
    recommended: normalizeQuestionText(c.recommended) || options[0] || DEFAULT_RECOMMENDED_ANSWER,
  };
}

function extractAgentQuestion(events = []) {
  let afterIndex = -1;
  for (let i = events.length - 1; i >= 0; i -= 1) {
    if (isQuestionAnsweredEvent(events[i])) {
      afterIndex = i;
      break;
    }
  }
  for (let i = events.length - 1; i >= 0; i -= 1) {
    if (i <= afterIndex) break;
    // Prefer the structured clarification metadata the runner stamps; fall back to parsing the frame.
    const metaQ = questionFromMetadata(events[i]);
    if (metaQ?.question) {
      return { id: `${events[i]?.id || events[i]?.event_id || i}:${metaQ.question}`, ...metaQ };
    }
    for (const raw of eventStrings(events[i])) {
      const text = String(raw || '').trim();
      if (!text) continue;
      const parsed = parseJSONQuestion(text) || parseXMLQuestion(text) || parseTextQuestion(text);
      const normalized = normalizeAgentQuestion(parsed, text);
      if (normalized?.question) {
        return {
          id: `${events[i]?.id || events[i]?.event_id || i}:${normalized.question}`,
          ...normalized,
        };
      }
    }
  }
  return null;
}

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

function QueuedSteerBubble({ item, onSteer, onDelete, disabled }) {
  if (!item?.text) return null;
  const steered = item.status === 'steered';
  const sending = item.status === 'sending';
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-2xl border border-border bg-muted/70 px-3.5 py-2.5 text-sm leading-relaxed text-foreground shadow-sm">
        <div className="flex items-start gap-2">
          <CornerDownRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <div className="min-w-0 whitespace-pre-wrap">{item.text}</div>
        </div>
        <div className="mt-2 flex items-center justify-end gap-1.5">
          <span className="mr-auto text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            {steered ? 'Steered' : 'Queued'}
          </span>
          {!steered ? (
            <button
              type="button"
              onClick={() => onSteer?.(item)}
              disabled={disabled || sending}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-primary/30 bg-background px-2 text-xs font-semibold text-primary transition hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"
              title="Add this note to the current flow context"
            >
              {sending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CornerDownRight className="h-3.5 w-3.5" />
              )}
              Steer
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onDelete?.(item.id)}
            className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition hover:bg-background hover:text-foreground"
            title="Remove queued note"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function QuestionPrompt({ question, onAnswer, disabled }) {
  const [draft, setDraft] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(QUESTION_TIMEOUT_SECONDS);
  const hasQuestion = Boolean(question?.question);
  const recommended = question?.recommended || question?.options?.[0] || DEFAULT_RECOMMENDED_ANSWER;
  const submit = useCallback(
    (answer) => {
      const text = String(answer || draft || '').trim();
      if (!text || disabled) return;
      onAnswer?.(text);
      setDraft('');
    },
    [disabled, draft, onAnswer]
  );
  useEffect(() => {
    if (!hasQuestion) return;
    setSecondsLeft(QUESTION_TIMEOUT_SECONDS);
  }, [hasQuestion, question?.id]);
  useEffect(() => {
    if (!hasQuestion || disabled || !recommended) return undefined;
    const tick = window.setInterval(() => {
      setSecondsLeft((current) => Math.max(0, current - 1));
    }, 1000);
    const timeout = window.setTimeout(() => submit(recommended), QUESTION_TIMEOUT_SECONDS * 1000);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(timeout);
    };
  }, [disabled, hasQuestion, question?.id, recommended, submit]);
  const options = Array.isArray(question?.options) ? question.options : [];
  if (!hasQuestion) return null;
  return (
    <div className="px-4 pt-2">
      <div className="mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-cyan-500/30 bg-card shadow-sm">
        {/* Header: the question the agent is asking + a live recommended-answer countdown. */}
        <div className="flex items-start gap-2.5 border-b px-4 py-3">
          <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-md bg-cyan-500/10 text-cyan-700 dark:text-cyan-200">
            <HelpCircle className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-200">
              FusionX needs direction
            </p>
            <p className="mt-0.5 text-sm font-semibold leading-snug text-foreground">
              {question.question}
            </p>
          </div>
          <span
            className="mt-0.5 shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground"
            title="The recommended option is auto-selected when this reaches 0"
          >
            {secondsLeft}s
          </span>
        </div>

        {/* Options: one row per follow-up suggestion. Clicking a row answers immediately; the number
            badge is decorative (aria-hidden) so the accessible name stays the bare option text. */}
        <div className="p-1.5">
          {options.map((option, index) => (
            <button
              key={`${option}-${index}`}
              type="button"
              onClick={() => submit(option)}
              disabled={disabled}
              className="group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="min-w-0 flex-1 text-sm text-foreground">
                {option}
                {index === 0 ? (
                  <span className="ml-2 rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-200">
                    Recommended
                  </span>
                ) : null}
              </span>
              <span
                aria-hidden="true"
                className="grid h-5 min-w-[1.25rem] shrink-0 place-items-center rounded border bg-background px-1 font-mono text-[11px] text-muted-foreground transition group-hover:border-cyan-500/40 group-hover:text-cyan-700 dark:group-hover:text-cyan-200"
              >
                {index + 1}
              </span>
            </button>
          ))}

          {/* Other: a free-text answer. Submitted via Enter or the Submit button below. */}
          <div className="flex items-center gap-3 rounded-lg px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="mb-1 text-sm text-foreground">Other</p>
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    submit(draft);
                  }
                }}
                disabled={disabled}
                placeholder="Type your own answer here"
                className="h-8 w-full rounded-md border bg-background px-2.5 text-sm outline-none transition focus:border-cyan-500/50 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
            <span
              aria-hidden="true"
              className="mt-5 grid h-5 min-w-[1.25rem] shrink-0 place-items-center rounded border bg-background px-1 font-mono text-[11px] text-muted-foreground"
            >
              {options.length + 1}
            </span>
          </div>
        </div>

        {/* Footer: Skip proceeds with the recommended answer; Submit sends the typed "Other" answer. */}
        <div className="flex items-center justify-between gap-2 border-t px-4 py-2.5">
          <p className="text-[11px] text-muted-foreground">
            Pick an option or write your own — the build waits for your answer.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => submit(recommended)}
              disabled={disabled}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={() => submit(draft)}
              disabled={disabled || !draft.trim()}
              className="inline-flex items-center gap-1 rounded-md bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Submit <span className="font-mono text-[11px]">⏎</span>
            </button>
          </div>
        </div>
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

export function mergeFlowTranscriptTurns({
  persistedFlowTurns = [],
  flowTurns = [],
  flowRunId = null,
  latestPrompt = '',
  flowPromptByRun = {},
}) {
  const merged = new Map();
  for (const turn of persistedFlowTurns) merged.set(turn.flowRunId, turn);
  for (const turn of flowTurns) {
    merged.set(turn.flowRunId, { ...merged.get(turn.flowRunId), ...turn });
  }
  if (flowRunId && !merged.has(flowRunId)) {
    const maxAt = [...merged.values()].reduce((max, turn) => Math.max(max, turn.at || 0), 0);
    merged.set(flowRunId, {
      id: `flow-${flowRunId}`,
      text: latestPrompt || flowPromptByRun[flowRunId] || '',
      flowRunId,
      at: maxAt + 1,
    });
  }
  return [...merged.values()].sort((a, b) => (a.at || 0) - (b.at || 0));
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
  onQuestion,
  onActiveStageSession,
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
  const activeStageSessionId = useMemo(() => {
    if (!isRunning || stages.length === 0) return null;
    const current = stages.find(
      (stage) =>
        stage?.session_id &&
        stage.node_id === run?.current_node_id &&
        STAGE_ACTIVE.has(String(stage.status || '').toLowerCase())
    );
    if (current?.session_id) return current.session_id;
    const active = [...stages]
      .reverse()
      .find(
        (stage) => stage?.session_id && STAGE_ACTIVE.has(String(stage.status || '').toLowerCase())
      );
    return active?.session_id || null;
  }, [isRunning, run?.current_node_id, stages]);
  useEffect(() => {
    onActiveStageSession?.(activeStageSessionId);
  }, [activeStageSessionId, onActiveStageSession]);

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
  const latestQuestion = useMemo(
    () => extractAgentQuestion(Object.values(eventsByStage).flat()),
    [eventsByStage]
  );
  useEffect(() => {
    onQuestion?.(latestQuestion || null);
  }, [latestQuestion, onQuestion]);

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
  onStopBuild,
  stoppingBuild = false,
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
  const [agentQuestion, setAgentQuestion] = useState(null);
  const [queuedSteers, setQueuedSteers] = useState([]);
  const [activeFlowStageSessionId, setActiveFlowStageSessionId] = useState(null);
  const scrollRef = useRef(null);
  const queuedSteersKey = useMemo(
    () => (flowRunId ? `aziron-canvas-queued-steers:${flowRunId}` : null),
    [flowRunId]
  );
  const queuedSteersKeyRef = useRef(null);
  const persistedUserMessages = useMemo(
    () =>
      (Array.isArray(projectMessages) ? projectMessages : [])
        .filter(
          (m) => String(m?.role || '').toLowerCase() === 'user' && String(m?.content || '').trim()
        )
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
      setAgentQuestion(null);
    }
  }
  // Multi-agent path: reset the lifted status when the flow run changes (a new build turn).
  const [prevFlowRunId, setPrevFlowRunId] = useState(flowRunId);
  if (prevFlowRunId !== flowRunId) {
    setPrevFlowRunId(flowRunId);
    setFlowStatusLocal(null);
    setAgentQuestion(null);
    setActiveFlowStageSessionId(null);
  }
  useEffect(() => {
    queuedSteersKeyRef.current = queuedSteersKey;
    if (!queuedSteersKey) {
      setQueuedSteers([]);
      return;
    }
    try {
      const parsed = JSON.parse(window.localStorage.getItem(queuedSteersKey) || '[]');
      setQueuedSteers(Array.isArray(parsed) ? parsed : []);
    } catch {
      setQueuedSteers([]);
    }
  }, [queuedSteersKey]);
  useEffect(() => {
    if (!queuedSteersKey || queuedSteersKeyRef.current !== queuedSteersKey) return;
    try {
      window.localStorage.setItem(queuedSteersKey, JSON.stringify(queuedSteers));
    } catch {
      /* localStorage unavailable */
    }
  }, [queuedSteers, queuedSteersKey]);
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

  useEffect(() => {
    const question = extractAgentQuestion(events);
    setAgentQuestion(question || null);
  }, [events]);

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
  // Clarification routing works for BOTH paths: a multi-agent flow (answer → the active stage
  // session) and a flat single-agent canvas build (answer → the canvas session itself). The agent
  // blocks on ask_followup_question in both cases, so as long as the session is alive we keep the
  // prompt up — even past the idle window — until the user answers.
  const directionTarget = flowRunId ? activeFlowStageSessionId : sessionId;
  const directionActive = flowRunId ? flowRunning : Boolean(sessionId && !sessionTerminal);
  const showDirectionPrompt = Boolean(agentQuestion && directionTarget && directionActive);
  const answerAgentQuestion = useCallback(
    async (answer) => {
      const clean = String(answer || '').trim();
      if (!clean || sending) return false;
      if (!directionTarget) {
        toast.error('No active session is ready for the answer yet');
        return false;
      }
      setSending(true);
      try {
        await pulseApi.sendSteer(directionTarget, `FusionX clarification answer:\n${clean}`);
        setAgentQuestion(null);
        return true;
      } catch (error) {
        toast.error(error.message || 'Failed to answer FusionX');
        return false;
      } finally {
        setSending(false);
      }
    },
    [directionTarget, sending]
  );
  const queueFlowSteer = useCallback((text) => {
    const clean = String(text || '').trim();
    if (!clean) return;
    setQueuedSteers((prev) => [
      ...prev,
      {
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        text: clean,
        status: 'queued',
        at: Date.now(),
      },
    ]);
    setAgentQuestion(null);
  }, []);
  const deleteQueuedSteer = useCallback((id) => {
    setQueuedSteers((prev) => prev.filter((item) => item.id !== id));
  }, []);
  const steerQueued = useCallback(
    async (item) => {
      if (!item?.id || !item?.text) return;
      if (!flowRunning || !activeFlowStageSessionId) {
        toast.error('No active flow stage is ready to steer yet');
        return;
      }
      setQueuedSteers((prev) =>
        prev.map((candidate) =>
          candidate.id === item.id ? { ...candidate, status: 'sending' } : candidate
        )
      );
      try {
        await pulseApi.sendSteer(activeFlowStageSessionId, item.text);
        setQueuedSteers((prev) =>
          prev.map((candidate) =>
            candidate.id === item.id ? { ...candidate, status: 'steered' } : candidate
          )
        );
      } catch (error) {
        setQueuedSteers((prev) =>
          prev.map((candidate) =>
            candidate.id === item.id ? { ...candidate, status: 'queued' } : candidate
          )
        );
        toast.error(error.message || 'Failed to steer');
      }
    },
    [activeFlowStageSessionId, flowRunning]
  );
  const handleActiveStageSession = useCallback((stageSessionId) => {
    setActiveFlowStageSessionId(stageSessionId || null);
  }, []);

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
    if (agentQuestion && flowRunId && flowRunning) {
      const answered = await answerAgentQuestion(text);
      if (answered) setInput('');
      return;
    }
    if (flowRunId && flowRunning) {
      queueFlowSteer(text);
      setInput('');
      return;
    }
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
      setAgentQuestion(null);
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
  const flowCards = useMemo(
    () =>
      mergeFlowTranscriptTurns({
        persistedFlowTurns,
        flowTurns,
        flowRunId,
        latestPrompt:
          persistedUserMessages[persistedUserMessages.length - 1]?.text ||
          flowPromptByRun[flowRunId] ||
          '',
        flowPromptByRun,
      }),
    [persistedFlowTurns, flowTurns, flowRunId, persistedUserMessages, flowPromptByRun]
  );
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
    // Each flow card already renders its OWN prompt bubble (line ~1258), so any prompt text that a
    // flow card will show must NOT also be emitted here — otherwise the same prompt renders twice.
    const cardPrompts = new Set(
      flowCards
        .map((t) => String(t.text || flowPromptByRun[t.flowRunId] || '').trim())
        .filter(Boolean)
    );
    return persistedUserMessages.filter((m, index) => {
      const isLatest = index === persistedUserMessages.length - 1;
      if (isLatest && m.text === latestPrompt) return false;
      if (cardPrompts.has(String(m.text || '').trim())) return false; // dedupe vs flow-card bubbles
      return true;
    });
  }, [flowRunId, persistedUserMessages, flowCards, flowPromptByRun]);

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
                      onQuestion={isCurrent ? setAgentQuestion : undefined}
                      onActiveStageSession={isCurrent ? handleActiveStageSession : undefined}
                    />
                  </div>
                );
              })}
              {queuedSteers.map((item) => (
                <QueuedSteerBubble
                  key={item.id}
                  item={item}
                  onSteer={steerQueued}
                  onDelete={deleteQueuedSteer}
                  disabled={!flowRunning || !activeFlowStageSessionId}
                />
              ))}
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

      <QuestionPrompt
        question={showDirectionPrompt ? agentQuestion : null}
        onAnswer={answerAgentQuestion}
        disabled={sending || !directionActive || !directionTarget}
      />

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
      {!showDirectionPrompt ? (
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
                    : agentQuestion && flowRunning
                      ? 'Answer FusionX question…'
                      : flowRunning
                        ? 'Queue a note for this flow…'
                        : sessionId || flowRunId
                          ? 'Describe a change — the agent edits the app live…'
                          : 'Describe the app to build — the first prompt starts the session…'
                }
                rows={2}
                className="max-h-[120px] min-h-0 resize-none border-0 bg-transparent px-0 py-0 text-[13px] leading-[1.55] shadow-none focus-visible:ring-0 disabled:cursor-not-allowed disabled:opacity-60"
              />
              <div className="mt-2 flex items-center gap-2">
                {composerExtras}
                <div className="ml-auto flex items-center gap-1.5">
                  {/* Stop build (multi-agent path): cancels the RUN but keeps the session — the
                      workspace checkpoints and the preview keeps serving so iteration continues.
                      "Stop session" (Environment rail → Actions) is the full release. */}
                  {flowRunning && onStopBuild ? (
                    <button
                      type="button"
                      onClick={onStopBuild}
                      disabled={stoppingBuild}
                      title="Stop build — cancel this run; the preview keeps running"
                      className="grid h-7 w-7 place-items-center rounded-lg border border-destructive/40 text-destructive transition hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {stoppingBuild ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Square className="h-3 w-3 fill-current" />
                      )}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={send}
                    disabled={sending || !input.trim() || composerDisabled}
                    title="Send"
                    className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
            <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
              {agentQuestion && flowRunning ? (
                <>
                  <span className="font-mono text-[10.5px] text-foreground">Enter</span> answers the
                  active FusionX question
                </>
              ) : flowRunning ? (
                <>
                  <span className="font-mono text-[10.5px] text-foreground">Enter</span> queues a
                  note · click <b>Steer</b> to add it to the current stage · ■ stops the build
                  (preview stays live)
                </>
              ) : (
                <>
                  <span className="font-mono text-[10.5px] text-foreground">Enter</span> to send ·{' '}
                  <span className="font-mono text-[10.5px] text-foreground">Shift+Enter</span> for a
                  new line
                </>
              )}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
