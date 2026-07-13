import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Cpu, GitBranch, Loader2, Terminal, Timer } from 'lucide-react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ChatStatusAccordion } from '@/components/agent/ChatStatusAccordion';
import { EmptyState, LiveDot, Segmented } from '@/components/pulse/atoms';
import { buildPipeline, eventTimeLabel } from '@/lib/pulseTimeline';
import { pulseApi } from '@/services/pulseApiService';
import { VITAL_EVENTS_GROUPS } from '@/constants';

// Pulse session timeline via ChatStatusAccordion PULSE_TIMELINE — same row layout,
// markers, connectors, expand/collapse, and streaming behaviour as FlowProgressBlock.

const eventTime = eventTimeLabel;

const VIEWS = [
  { value: 'activity', label: 'Pipeline' },
  { value: 'raw', label: 'Raw' },
];

// One grouped-step item → a markdown bullet. Prose sentences render bare so their own inline
// markdown (code spans, links) renders; commands/paths/outputs/hashes get wrapped as inline code.
// Items already carrying backticks or links ARE markdown — re-wrapping them used to leave literal
// backticks all over the reasoning bullets.
function mdListItem(item) {
  const s = String(item ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!s) return null;
  if (s.includes('`') || s.includes('](')) return `- ${s}`;
  const prose = /^[A-Z]/.test(s) && /\s/.test(s) && /[.!?:]$/.test(s);
  return prose ? `- ${s}` : `- \`${s}\``;
}

function getPulseStepContent(step) {
  if (Array.isArray(step.items) && step.items.length > 0) {
    return step.items.map(mdListItem).filter(Boolean).join('\n');
  }
  return typeof step.detail === 'string' ? step.detail : '';
}

function resolvePulseStepStatus(step, isLast, sessionActive, sessionStatus) {
  if (step.kind === 'warn') return 'failed';

  if (isLast) {
    if (sessionActive) return 'running';
    const session = String(sessionStatus || '').toLowerCase();
    if (session === 'failed') return 'failed';
    if (session === 'cancelled') return 'cancelled';
    return 'completed';
  }

  return 'completed';
}

function shortRunLabel(sessionId, session) {
  const id =
    session?.run_id || session?.short_id || session?.id || session?.session_id || sessionId || '';
  const normalized = String(id).trim();
  if (!normalized) return '';
  return normalized.length > 8 ? normalized.slice(0, 8) : normalized;
}

function parseQueuedRequest(metadata) {
  const raw = metadata?.queued_request;
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function modelFromEvents(events = []) {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i] || {};
    const metadata = event.metadata || {};
    const explicit =
      metadata?.llm_usage?.model || metadata?.model || metadata?.llm_model || event.model || '';
    if (String(explicit).trim()) return String(explicit).trim();

    const message = String(event.message || '');
    const matches = message.match(
      /\b(?:claude|gpt|gemini|grok|o\d)[a-z0-9._:-]*(?:-[a-z0-9._:-]+)*\b/gi
    );
    if (matches?.length) return matches[matches.length - 1];
  }
  return '';
}

function timelineModel(session, events = []) {
  const metadata = session?.metadata || {};
  const queuedRequest = parseQueuedRequest(metadata);
  return (
    session?.metadata?.llm_usage?.model ||
    session?.llm_usage?.model ||
    metadata?.llm_model ||
    session?.metadata?.model ||
    metadata?.workspace?.llm_model ||
    queuedRequest?.LLMModel ||
    queuedRequest?.llm_model ||
    session?.llm_model ||
    session?.workspace?.llm_model ||
    session?.model ||
    modelFromEvents(events) ||
    ''
  );
}

function formatTimelineClock(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '0:00';
  const totalSecs = Math.floor(ms / 1000);
  const hours = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function timelineElapsed(session, active, now) {
  const startRaw = session?.started_at || session?.created_at;
  const endRaw = active ? null : session?.completed_at || session?.ended_at || session?.updated_at;
  const start = Date.parse(startRaw || '');
  const end = active ? now : Date.parse(endRaw || '');
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return '0:00';
  return formatTimelineClock(end - start);
}

function TimelineFooter({ active, session, sessionId, sessionStatus, steerEnabled, now, events }) {
  const run = shortRunLabel(sessionId, session);
  const model = timelineModel(session, events);
  const elapsed = timelineElapsed(session, active, now);
  const status = active ? 'agent working' : String(sessionStatus || session?.status || 'completed');
  const docked = !steerEnabled;

  return (
    <div
      className={cn(
        'mt-3 flex shrink-0 flex-wrap items-center justify-between gap-3 border-t bg-muted/30 px-4 py-3 text-sm text-muted-foreground dark:border-white/10 dark:bg-white/[0.035]',
        docked ? '-mx-4 -mb-4' : 'rounded-lg border'
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
        {run ? (
          <span className="inline-flex min-w-0 items-center gap-2">
            <GitBranch className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span>run</span>
            <span className="truncate font-mono text-foreground">{run}</span>
          </span>
        ) : null}
        {model ? (
          <span className="inline-flex min-w-0 items-center gap-2">
            <Cpu className="h-4 w-4 shrink-0 text-violet-500" />
            <span className="truncate font-mono text-foreground">{model}</span>
          </span>
        ) : null}
        <span className="inline-flex items-center gap-2">
          <Timer className="h-4 w-4 shrink-0 text-emerald-500" />
          <span>elapsed</span>
          <span className="font-mono text-foreground">{elapsed}</span>
        </span>
      </div>
      <span
        className={cn(
          'inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold',
          active
            ? 'bg-sky-500/10 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300'
            : 'bg-muted text-muted-foreground dark:bg-white/[0.06]'
        )}
      >
        {active ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        {status}
      </span>
    </div>
  );
}

// Map coalesced pipeline steps into the shape FlowProgressBlock / PulseTimelineBlock expects.
// Exported so the multi-mode flow's per-stage conversation renders identically (PulseFlowTimeline).
export function buildAccordionSteps(events, sessionActive, sessionStatus) {
  const { steps } = buildPipeline(events);
  return steps.map((step, i) => {
    const isLast = i === steps.length - 1;
    const pulseTodos = Array.isArray(step.todos) && step.todos.length > 0 ? step.todos : undefined;
    // Structured bodies (file-list card, diff cards, raw-JSON viewer) replace the markdown
    // bullet rendering for their kinds — content stays empty so both never render together.
    const pulseFiles =
      (step.kind === 'read' || step.kind === 'list') &&
      Array.isArray(step.items) &&
      step.items.length
        ? step.items
        : undefined;
    const pulseEdits = Array.isArray(step.edits) && step.edits.length ? step.edits : undefined;
    const pulseRaw = step.kind === 'raw' ? step.raw : undefined;
    const pulseThoughts =
      (step.kind === 'thought' || step.kind === 'directive') &&
      Array.isArray(step.thoughts) &&
      step.thoughts.length
        ? step.thoughts
        : undefined;
    // Lifecycle events can carry a structured payload from the backend (eventMeta):
    // a file list ({path, meta} rows) and/or "label: value" detail lines. These render
    // BELOW the message (which stays as content — it's the human summary line).
    const pulseMetaFiles =
      Array.isArray(step.metaFiles) && step.metaFiles.length ? step.metaFiles : undefined;
    const pulseMetaDetails =
      Array.isArray(step.metaDetails) && step.metaDetails.length ? step.metaDetails : undefined;
    // A repeated-event group (groupRepeatedSteps): ×N badge on the row, and the expand shows
    // each occurrence's own timestamp + message instead of the (identical) content once.
    const pulseRepeat = Number(step.repeatCount) > 1 ? step.repeatCount : undefined;
    const pulseOccurrences =
      pulseRepeat && Array.isArray(step.occurrences) && step.occurrences.length
        ? step.occurrences.map((o) => ({ time: o.time || '', text: o.text || step.title || '' }))
        : undefined;
    return {
      id: step.id || step._id || `pulse-step-${i}`,
      title: step.title || 'Step',
      content:
        pulseTodos || pulseFiles || pulseEdits || pulseRaw || pulseThoughts || pulseOccurrences
          ? ''
          : getPulseStepContent(step),
      status: resolvePulseStepStatus(step, isLast, sessionActive, sessionStatus),
      nodeType: step.kind || 'step',
      pulseKind: step.kind,
      pulseIcon: step.icon,
      pulseTone: step.tone,
      pulseTime: step.time || '',
      pulseTodos,
      pulseFiles,
      pulseEdits,
      pulseRaw,
      pulseThoughts,
      pulseMetaFiles,
      pulseMetaFilesTag: pulseMetaFiles ? step.metaFilesTag || 'file' : undefined,
      pulseMetaFilesTotal: pulseMetaFiles
        ? step.metaFilesTotal || pulseMetaFiles.length
        : undefined,
      pulseMetaDetails,
      pulseRepeat,
      pulseOccurrences,
    };
  });
}

function RawLog({ events, active }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [events.length, active]);

  const toneFor = (s) =>
    s === 'failed' || s === 'error'
      ? 'text-red-400'
      : s === 'running'
        ? 'text-blue-300'
        : s === 'success'
          ? 'text-emerald-300'
          : 'text-slate-300';

  if (events.length === 0 && !active) {
    return <EmptyState icon={Terminal} title="No logs yet" />;
  }
  return (
    <div
      ref={ref}
      className="overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11.5px] leading-relaxed"
    >
      {events.map((e, i) => (
        <div key={e.id || i} className="flex gap-2 py-px">
          <span className="shrink-0 select-none text-slate-600">{eventTime(e)}</span>
          <span className={cn('min-w-0 break-words', toneFor(e.status))}>
            <span className="font-semibold">{e.title}</span>
            {e.message ? <span className="text-slate-400"> — {e.message}</span> : null}
          </span>
        </div>
      ))}
      {active ? (
        <div className="flex items-center gap-2 py-0.5 text-blue-300">
          <Loader2 className="h-3 w-3 animate-spin" />
          <span className="animate-pulse">streaming…</span>
        </div>
      ) : null}
    </div>
  );
}

function WorkingState() {
  return (
    <div className="flex gap-3 py-1">
      <span className="relative grid h-6 w-6 shrink-0 place-items-center rounded-full border border-primary/30 bg-primary/10 text-primary">
        <Loader2 className="h-3 w-3 animate-spin" />
      </span>
      <div className="flex items-center gap-2 pt-1 text-sm text-primary">
        <span className="inline-flex gap-1">
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.2s]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.1s]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary" />
        </span>
        Working...
      </div>
    </div>
  );
}

export default function PulseTimeline({
  events = [],
  active,
  sessionId,
  session,
  sessionStatus = '',
  // Flow-stage sessions are fully autonomous (architect→rca→coder→qa→reviewer) — the page hides
  // the steer composer for them; ordinary fix sessions keep it.
  steerEnabled = true,
  // Extra page-provided views ({ value, label, render }) slotted between
  // Pipeline and Raw — e.g. the RCA context-engine audit.
  extraViews = [],
}) {
  const [view, setView] = useState('activity');
  const [steerText, setSteerText] = useState('');
  const [sendingSteer, setSendingSteer] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [events.length, active]);

  useEffect(() => {
    if (!active) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);

  const accordionSteps = useMemo(
    () => buildAccordionSteps(events, active, sessionStatus),
    [events, active, sessionStatus]
  );

  const pulseStatus = active ? 'running' : String(sessionStatus || 'completed').toLowerCase();

  const canSteer = active && Boolean(sessionId) && !sendingSteer;
  const showFooter = !steerEnabled || Boolean(session);

  const sendSteer = async (event) => {
    event.preventDefault();
    const message = steerText.trim();
    if (!canSteer || !message) return;

    setSendingSteer(true);
    try {
      await pulseApi.sendSteer(sessionId, message);
      setSteerText('');
      toast.success('Instruction sent');
    } catch (error) {
      toast.error(error?.message || 'Failed to send instruction');
    } finally {
      setSendingSteer(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Activity className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-foreground">Timeline</h2>
          {active ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
              <LiveDot size="h-1.5 w-1.5" /> live
            </span>
          ) : null}
        </div>
        <Segmented
          options={[
            VIEWS[0],
            ...extraViews.map((v) => ({ value: v.value, label: v.label })),
            VIEWS[1],
          ]}
          value={view}
          onChange={setView}
        />
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto pl-2.5 pr-1">
        {view === 'raw' ? (
          <RawLog events={events} active={active} />
        ) : extraViews.some((v) => v.value === view) ? (
          extraViews.find((v) => v.value === view).render()
        ) : accordionSteps.length === 0 ? (
          active ? (
            <WorkingState />
          ) : (
            <EmptyState icon={Activity} title="No activity yet">
              Pipeline steps stream here as the agent works.
            </EmptyState>
          )
        ) : (
          <ChatStatusAccordion
            steps={accordionSteps}
            eventType={VITAL_EVENTS_GROUPS.PULSE_TIMELINE}
            isStreaming={active}
            pulseStatus={pulseStatus}
            defaultOpen
          />
        )}
      </div>

      {showFooter ? (
        <TimelineFooter
          active={active}
          session={session}
          sessionId={sessionId}
          sessionStatus={sessionStatus}
          steerEnabled={steerEnabled}
          now={now}
          events={events}
        />
      ) : null}

      {steerEnabled ? (
        <form onSubmit={sendSteer} className="mt-3 flex shrink-0 items-end gap-2 border-t pt-3">
          <Textarea
            value={steerText}
            onChange={(event) => setSteerText(event.target.value)}
            disabled={!active || !sessionId || sendingSteer}
            placeholder={active ? 'Steer the agent...' : 'Agent is not running'}
            rows={2}
            className="min-h-10 resize-none text-sm"
          />
          <Button type="submit" disabled={!canSteer || !steerText.trim()} className="h-10 shrink-0">
            {sendingSteer ? 'Sending...' : 'Send'}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
