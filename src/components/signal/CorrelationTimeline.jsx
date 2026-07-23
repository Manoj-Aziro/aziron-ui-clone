import { useState } from 'react';

import { Activity } from 'lucide-react';

import { cn } from '@/lib/utils';
import { hhmmss } from '@/lib/signal/format';
import { SourceChip, sourceMeta } from '@/components/signal/atoms';
import { eventAnchorId } from '@/components/signal/signalReferenceState';

// Correlation-decision tones (`.corr.*` in the prototype).
const DECISION_TONE = {
  new_incident:
    'bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
  attached:
    'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  suppressed:
    'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  buffered:
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
  observed:
    'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-500/10 dark:text-slate-400 dark:border-slate-500/30',
};

// Dimension tag tones (`.dtag.*`) — the five correlation dimensions.
const DIMENSION_TONE = {
  signature:
    'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
  topology:
    'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
  causal:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  change:
    'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
  temporal:
    'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-500/10 dark:text-slate-400 dark:border-slate-500/30',
};

function DimensionTags({ dimensions }) {
  const active = Object.entries(dimensions || {}).filter(([, v]) => Number(v) > 0);
  if (!active.length) return null;
  return (
    <>
      {active.map(([key]) => (
        <span
          key={key}
          className={cn(
            'rounded border px-1.5 py-px text-[9px] font-bold uppercase tracking-wide',
            DIMENSION_TONE[key] || DIMENSION_TONE.temporal
          )}
        >
          {key}
        </span>
      ))}
    </>
  );
}

function TimelineRow({ event }) {
  const meta = sourceMeta(event.source);
  const decision = event.decision || 'observed';
  const id = event.id || event.event_id;
  return (
    <div
      id={id ? eventAnchorId(id) : undefined}
      tabIndex={id ? -1 : undefined}
      className="flex scroll-mt-24 gap-3 border-b border-border/60 py-2.5 outline-none target:rounded-lg target:bg-violet-500/10 last:border-0"
    >
      <span
        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border"
        style={{ borderColor: `${meta.color}40`, background: `${meta.color}12`, color: meta.color }}
      >
        <Activity className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-medium text-foreground">
          {event.event_type}
          <span className="ml-1 font-normal text-muted-foreground">· {event.service}</span>
        </div>
        {event.reason ? (
          <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{event.reason}</div>
        ) : null}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {id ? (
            <span className="rounded border border-border bg-background px-1.5 py-px font-mono text-[9px] text-muted-foreground">
              {id}
            </span>
          ) : null}
          <SourceChip source={event.source} />
          <span
            className={cn(
              'rounded-full border px-2 py-px text-[10px] font-bold',
              DECISION_TONE[decision] || DECISION_TONE.observed
            )}
          >
            {decision.replace('_', ' ')}
          </span>
          <DimensionTags dimensions={event.dimensions} />
          {event.score ? (
            <span className="rounded bg-muted px-1.5 py-px font-mono text-[10px] text-muted-foreground">
              score {Number(event.score).toFixed(2)}
            </span>
          ) : null}
        </div>
      </div>
      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
        {hhmmss(event.timestamp)}
      </span>
    </div>
  );
}

// Consecutive events that tell the operator nothing new (same type, service,
// source and decision — the storm of suppressed duplicates) collapse into one
// group row with a ×N badge and the time range. A 500-duplicate storm is ONE
// line of information, not 500 rows of scrolling.
function groupTimeline(events) {
  const groups = [];
  for (const event of events) {
    const key = [event.event_type, event.service, event.source, event.decision || 'observed'].join(
      '|'
    );
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.events.push(event);
    else groups.push({ key, events: [event] });
  }
  return groups;
}

function GroupRow({ group }) {
  const [open, setOpen] = useState(false);
  const first = group.events[0];
  const last = group.events[group.events.length - 1];
  const meta = sourceMeta(first.source);
  const decision = first.decision || 'observed';
  if (group.events.length === 1) return <TimelineRow event={first} />;
  return (
    <div className="border-b border-border/60 last:border-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-muted/40"
        aria-expanded={open}
      >
        <span
          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border"
          style={{
            borderColor: `${meta.color}40`,
            background: `${meta.color}12`,
            color: meta.color,
          }}
        >
          <Activity className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium text-foreground">
            {first.event_type}
            <span className="ml-1 font-normal text-muted-foreground">· {first.service}</span>
            <span className="ml-2 rounded-full border border-border bg-muted px-1.5 py-px font-mono text-[10px] font-bold text-muted-foreground">
              ×{group.events.length}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <SourceChip source={first.source} />
            <span
              className={cn(
                'rounded-full border px-2 py-px text-[10px] font-bold',
                DECISION_TONE[decision] || DECISION_TONE.observed
              )}
            >
              {decision.replace('_', ' ')}
            </span>
            <DimensionTags dimensions={first.dimensions} />
            <span className="text-[10px] text-muted-foreground">
              {open ? 'collapse' : 'expand'}
            </span>
          </div>
        </div>
        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
          {hhmmss(first.timestamp)} – {hhmmss(last.timestamp)}
        </span>
      </button>
      {open ? (
        <div className="border-t border-dashed border-border/60 pl-4">
          {group.events.slice(0, 40).map((event, i) => (
            <TimelineRow
              key={event.id || event.event_id || `${event.timestamp}-${i}`}
              event={event}
            />
          ))}
          {group.events.length > 40 ? (
            <div className="py-2 text-center text-[10px] text-muted-foreground">
              {group.events.length - 40} more identical events not shown
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// CorrelationTimeline — the incident's correlated events, oldest first, each with
// its source, correlation decision, contributing dimension tags, and score.
// Duplicate storms are grouped; distinct decisions always get their own row.
export default function CorrelationTimeline({ events = [] }) {
  if (!events.length) {
    return <div className="px-1 py-6 text-center text-xs text-muted-foreground">No events.</div>;
  }
  const groups = groupTimeline(events);
  return (
    <div className="max-h-[560px] overflow-y-auto pr-1">
      {groups.map((group, i) => (
        <GroupRow key={`${group.key}-${i}`} group={group} />
      ))}
    </div>
  );
}
