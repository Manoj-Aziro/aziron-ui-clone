import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUp,
  Boxes,
  Check,
  ChevronRight,
  Circle,
  Cpu,
  FilePlus,
  FileSearch,
  Flag,
  FolderTree,
  Hourglass,
  Loader2,
  PencilLine,
  Play,
  RotateCcw,
  ScrollText,
  Search,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { pulseApi } from '@/services/pulseApiService';
import { EmptyState, LiveDot, Segmented } from '@/components/pulse/atoms';
import { eventTimeLabel, summarizeEvent } from '@/lib/pulseTimeline';

// One consolidated session timeline rendered as a readable PIPELINE: each step is a title +
// optional detail/long-text + timestamp (parsed from the SSE event feed via summarizeEvent),
// NOT the raw agent tool-call JSON (that lives behind the "Raw" view for debugging). A docked
// steer composer sits at the bottom.

const eventTime = eventTimeLabel;

const NODE_TONE = {
  pri: 'border-primary/30 bg-primary/10 text-primary',
  ok: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
  warn: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300',
  muted: 'border-border bg-card text-muted-foreground',
};

// Resolve a summarizer icon key → lucide component.
const ICONS = {
  fileSearch: FileSearch,
  edit: PencilLine,
  filePlus: FilePlus,
  terminal: Terminal,
  search: Search,
  folderTree: FolderTree,
  boxes: Boxes,
  wrench: Wrench,
  flag: Flag,
  hourglass: Hourglass,
  cpu: Cpu,
  play: Play,
  check: Check,
  scroll: ScrollText,
  sparkles: Sparkles,
  warn: RotateCcw,
  dot: Circle,
};

function SpineNode({ tone, icon: Icon, spin }) {
  return (
    <span
      className={cn(
        'relative z-[1] grid h-6 w-6 shrink-0 place-items-center rounded-full border',
        NODE_TONE[tone] || NODE_TONE.muted
      )}
    >
      <Icon className={cn('h-3 w-3', spin && 'animate-spin')} />
    </span>
  );
}

// A single pipeline step: title + optional detail/long-text + timestamp. Long details (file lists,
// directives, reasoning, command output) collapse behind a chevron; milestones render as a light row.
function StepCard({ step, newest }) {
  // The newest step (while streaming) is expanded by default so the latest reasoning/tool output
  // is visible without a click; it auto-collapses once superseded — unless the user toggles it,
  // in which case their choice sticks.
  const [userOpen, setUserOpen] = useState(null);
  const open = userOpen !== null ? userOpen : newest;
  const { tone, title, detail, kind, time } = step;
  const Icon = ICONS[step.icon] || Circle;

  if (kind === 'milestone') {
    return (
      <div className="flex items-baseline gap-2 pt-0.5">
        <span className="shrink-0 text-sm font-semibold">{title}</span>
        {detail ? (
          <span className="min-w-0 truncate text-sm text-muted-foreground">{detail}</span>
        ) : null}
        <span className="ml-auto shrink-0 font-mono text-[11px] text-muted-foreground">{time}</span>
      </div>
    );
  }

  if (kind === 'warn') {
    return (
      <div className="flex gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-amber-700 dark:text-amber-300">
              {title}
            </span>
            <span className="ml-auto shrink-0 font-mono text-[11px] text-muted-foreground">
              {time}
            </span>
          </div>
          {detail ? (
            <div className="mt-0.5 break-words text-xs leading-relaxed text-muted-foreground">
              {detail}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  const hasDetail = Boolean(detail && detail.trim());
  const mono = kind === 'command' || kind === 'read';
  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border bg-card shadow-sm',
        tone === 'pri' && 'border-primary/20',
        newest && 'ring-1 ring-primary/15'
      )}
    >
      <button
        type="button"
        onClick={() => hasDetail && setUserOpen(!open)}
        className={cn(
          'flex w-full items-center gap-2 px-3.5 py-2.5 text-left',
          hasDetail && 'hover:bg-muted/40'
        )}
      >
        <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 truncate text-sm font-semibold">{title}</span>
        <span className="ml-auto shrink-0 font-mono text-[11px] text-muted-foreground">{time}</span>
        {hasDetail ? (
          <ChevronRight
            className={cn(
              'h-4 w-4 shrink-0 text-muted-foreground transition-transform',
              open && 'rotate-90'
            )}
          />
        ) : null}
      </button>
      {open && hasDetail ? (
        <div className="border-t p-3.5">
          {mono ? (
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-muted-foreground">
              <code>{detail}</code>
            </pre>
          ) : (
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
              {detail}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

function Spine({ events, active }) {
  const steps = [];
  for (const e of events) {
    const s = summarizeEvent(e);
    if (s) steps.push({ ...s, _id: e.id, _status: e.status });
  }
  if (steps.length === 0 && !active) {
    return (
      <EmptyState icon={Activity} title="No activity yet">
        Pipeline steps stream here as the agent works.
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col">
      {steps.map((s, i) => {
        const last = i === steps.length - 1 && !active;
        const newest = i === steps.length - 1 && active;
        return (
          <div key={s._id || `${s.title}-${i}`} className="flex gap-3">
            <div className="flex flex-col items-center">
              <SpineNode
                tone={s.tone}
                icon={ICONS[s.icon] || Circle}
                spin={s._status === 'running'}
              />
              {!last ? <span className="pulse-spine-track my-1 w-px flex-1" /> : null}
            </div>
            <div className="min-w-0 flex-1 pb-4">
              <StepCard step={s} newest={newest} />
            </div>
          </div>
        );
      })}
      {active ? (
        <div className="flex gap-3">
          <SpineNode tone="pri" icon={Loader2} spin />
          <div className="flex items-center gap-2 pt-1 text-sm text-primary">
            <span className="inline-flex gap-1">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.2s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.1s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary" />
            </span>
            Working…
          </div>
        </div>
      ) : null}
    </div>
  );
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
  if (events.length === 0 && !active) return <EmptyState icon={Terminal} title="No logs yet" />;
  return (
    <div className="overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11.5px] leading-relaxed">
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

const VIEWS = [
  { value: 'activity', label: 'Pipeline' },
  { value: 'raw', label: 'Raw' },
];

export default function PulseTimeline({ events = [], sessionId, active }) {
  const [view, setView] = useState('activity');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [events.length, active]);

  const send = async () => {
    const msg = draft.trim();
    if (!msg) return;
    setSending(true);
    try {
      await pulseApi.sendSteer(sessionId, msg);
      setDraft('');
      toast.success('Steer message sent to the agent');
    } catch (err) {
      toast.error(`Failed to steer: ${err?.message || err}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-wide text-muted-foreground">
          <Activity className="h-4 w-4" /> Timeline
          {active ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-emerald-600 dark:text-emerald-300">
              <LiveDot size="h-1.5 w-1.5" /> streaming
            </span>
          ) : null}
        </div>
        <Segmented options={VIEWS} value={view} onChange={setView} />
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto pr-1">
        {view === 'raw' ? (
          <RawLog events={events} active={active} />
        ) : (
          <Spine events={events} active={active} />
        )}
      </div>

      {/* Steer composer — docked at the bottom; injected into the agent's next turn. */}
      <div className="mt-3 border-t pt-3">
        <div
          className={cn(
            'flex items-end gap-2 rounded-xl border bg-card p-2 pl-3 transition focus-within:shadow-pulse-glow',
            !active && 'opacity-70'
          )}
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={
              active
                ? 'Steer the agent…  e.g. "search internal/auth for the SSO provider registry"'
                : 'Agent is not running'
            }
            disabled={!active || sending}
            rows={1}
            className="max-h-28 flex-1 resize-none border-0 bg-transparent p-1 text-sm outline-none placeholder:text-muted-foreground disabled:opacity-60"
          />
          <Button size="sm" onClick={send} disabled={!active || sending || !draft.trim()}>
            <ArrowUp className="h-4 w-4" />
            {sending ? 'Sending…' : 'Send'}
          </Button>
        </div>
        <div className="mt-2 flex items-center justify-between px-1 text-[11px] text-muted-foreground">
          <span>Your message is injected into the agent&apos;s next turn.</span>
          <span>⌘/Ctrl + Enter to send</span>
        </div>
      </div>
    </div>
  );
}
