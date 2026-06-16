import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Loader2, Terminal } from 'lucide-react';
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
    return {
      id: step.id || step._id || `pulse-step-${i}`,
      title: step.title || 'Step',
      content:
        pulseTodos || pulseFiles || pulseEdits || pulseRaw || pulseThoughts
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
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [events.length, active]);

  const accordionSteps = useMemo(
    () => buildAccordionSteps(events, active, sessionStatus),
    [events, active, sessionStatus]
  );

  const pulseStatus = active ? 'running' : String(sessionStatus || 'completed').toLowerCase();

  const canSteer = active && Boolean(sessionId) && !sendingSteer;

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
