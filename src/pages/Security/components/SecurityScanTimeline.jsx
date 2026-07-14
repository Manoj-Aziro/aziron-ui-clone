import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownToLine,
  Check,
  ChevronDown,
  Clock,
  Cpu,
  Flag,
  Loader2,
  Radar,
  Sparkles,
  Terminal,
  TriangleAlert,
  X,
} from 'lucide-react';
// (Radar doubles as the live-hero tile icon.)

import { cn } from '@/lib/utils';
import { EmptyState, LiveDot, Segmented } from '@/components/pulse/atoms';
import PulseStageConversation from '@/components/pulse/PulseStageConversation';
import { eventTimeLabel } from '@/lib/pulseTimeline';
import {
  deriveScanPhases,
  formatElapsedClock,
  formatPhaseDuration,
} from '@/pages/Security/securityTimeline';

// Phase-grouped live timeline for a security scan session. Reuses the Pulse event machinery
// (PulseStageConversation renders each phase's steps) but groups the feed into the scan's own
// phases — prepare → scan → triage → report — with a living progress spine, per-phase durations,
// and follow-the-tail scrolling the user can opt out of just by scrolling up.

const PHASE_ICONS = { prepare: Cpu, scan: Radar, triage: Sparkles, report: Flag };

// Canonical 4-state palette shared with the Pulse flow timeline (color = state, icon = identity).
const NODE_STATE_CLASS = {
  done: 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300',
  warn: 'border-amber-300 bg-amber-100 text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300',
  failed:
    'border-red-300 bg-red-100 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300',
  running:
    'border-sky-400 bg-sky-100 text-sky-700 dark:border-sky-500/50 dark:bg-sky-500/15 dark:text-sky-300',
  pending: 'border-border bg-muted text-muted-foreground',
};

const PHASE_BADGES = {
  done: { label: 'Done', Icon: Check },
  warn: { label: 'Warnings', Icon: TriangleAlert },
  failed: { label: 'Failed', Icon: X },
  running: { label: 'Running', Icon: Loader2 },
  pending: { label: 'Waiting', Icon: Clock },
};

const VIEWS = [
  { value: 'flow', label: 'Flow' },
  { value: 'raw', label: 'Raw' },
];

function useLiveNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

function PhaseBadge({ state }) {
  const { label, Icon } = PHASE_BADGES[state] || PHASE_BADGES.pending;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
        NODE_STATE_CLASS[state] || NODE_STATE_CLASS.pending
      )}
    >
      <Icon className={cn('h-2.5 w-2.5', state === 'running' && 'animate-spin')} />
      {label}
    </span>
  );
}

// Horizontal at-a-glance rail: one dot per phase with connectors, labels, and durations.
function PhaseRail({ phases }) {
  return (
    // No overflow-x here: every item shrinks (min-w-0 + truncate), so the rail always fits its
    // container and never spawns a horizontal scrollbar. The running glow is a box-shadow pulse
    // (animate-ping scales via transform, which inflates scrollable overflow and made scrollbars
    // flicker with each pulse).
    // Each step draws the connector THROUGH its own cell at glyph height (left half + glyph +
    // right half), so segments meet the circles exactly instead of stopping at the label edge.
    <ol className="flex px-1 py-2">
      {phases.map((phase, index) => {
        const Icon = PHASE_ICONS[phase.key] || Activity;
        const state = phase.state;
        // Segment i→i+1 lights up once the NEXT phase has started.
        const leftOn = index > 0 && phase.state !== 'pending';
        const rightOn = index < phases.length - 1 && phases[index + 1].state !== 'pending';
        return (
          <li key={phase.key} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <span className="flex w-full items-center">
              <span
                className={cn(
                  'h-0.5 flex-1 rounded-l',
                  index === 0 ? 'opacity-0' : leftOn ? 'bg-emerald-400/60' : 'bg-border'
                )}
              />
              <span className="relative mx-1">
                {state === 'running' ? (
                  <span className="absolute inset-0 animate-pulse rounded-lg ring-4 ring-sky-400/30" />
                ) : null}
                <span
                  className={cn(
                    'relative grid h-7 w-7 place-items-center rounded-lg border-[1.5px] shadow-sm',
                    NODE_STATE_CLASS[state] || NODE_STATE_CLASS.pending
                  )}
                >
                  {state === 'running' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Icon className="h-3.5 w-3.5" />
                  )}
                </span>
              </span>
              <span
                className={cn(
                  'h-0.5 flex-1 rounded-r',
                  index === phases.length - 1
                    ? 'opacity-0'
                    : rightOn
                      ? 'bg-emerald-400/60'
                      : 'bg-border'
                )}
              />
            </span>
            <span
              className={cn(
                'max-w-full truncate px-1 text-[11px] font-semibold',
                state === 'pending' ? 'text-muted-foreground' : 'text-foreground'
              )}
            >
              {phase.label}
            </span>
            <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
              {phase.state === 'pending' ? '—' : formatPhaseDuration(phase.durationMs) || '·'}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function phaseConversationStatus(state) {
  if (state === 'failed') return 'failed';
  if (state === 'warn') return 'completed';
  return 'completed';
}

function PhaseGroup({ phase, open, onToggle, isLast, nodeRef }) {
  const Icon = PHASE_ICONS[phase.key] || Activity;
  const running = phase.state === 'running';
  const pending = phase.state === 'pending';
  const hasBody = phase.events.length > 0 || running;

  return (
    <li ref={nodeRef} className={cn('relative', isLast ? '' : 'pb-4')}>
      <span className="absolute left-0 top-0">
        {running ? (
          // Box-shadow pulse (not animate-ping): transforms count toward scrollable overflow
          // and made the timeline's scrollbars appear/disappear on every pulse.
          <span className="absolute inset-0 animate-pulse rounded-lg ring-4 ring-sky-400/30" />
        ) : null}
        <span
          className={cn(
            'relative grid h-7 w-7 place-items-center rounded-lg border-[1.5px] shadow-sm',
            NODE_STATE_CLASS[phase.state] || NODE_STATE_CLASS.pending
          )}
        >
          {running ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Icon className="h-3.5 w-3.5" />
          )}
        </span>
      </span>

      <div
        className={cn(
          'ml-11 overflow-hidden rounded-xl border bg-card shadow-sm transition-colors',
          running && 'ring-2 ring-sky-400/40',
          phase.state === 'failed' && 'border-red-300 dark:border-red-500/40',
          pending && 'border-dashed bg-muted/20'
        )}
        style={
          running
            ? { boxShadow: '0 0 0 1px rgba(56,189,248,0.26), 0 0 22px rgba(56,189,248,0.08)' }
            : undefined
        }
      >
        <button
          type="button"
          onClick={() => (hasBody ? onToggle(phase.key, !open) : null)}
          className={cn(
            'flex w-full flex-wrap items-center gap-2 px-3.5 py-2.5 text-left',
            hasBody ? 'hover:bg-muted/40' : 'cursor-default'
          )}
        >
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  'text-sm font-semibold',
                  pending ? 'text-muted-foreground' : 'text-foreground'
                )}
              >
                {phase.label}
              </span>
              <PhaseBadge state={phase.state} />
            </span>
            <span className="mt-0.5 block text-xs text-muted-foreground">{phase.hint}</span>
          </span>
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
            {phase.events.length
              ? `${phase.events.length} ${phase.events.length === 1 ? 'event' : 'events'}`
              : pending
                ? 'waiting'
                : 'no events'}
            {phase.durationMs != null && phase.state !== 'pending'
              ? ` · ${formatPhaseDuration(phase.durationMs) || '0s'}`
              : ''}
          </span>
        </button>
        {open && hasBody ? (
          <div className="border-t px-3.5 py-2.5">
            <PulseStageConversation
              events={phase.events}
              active={running}
              status={phaseConversationStatus(phase.state)}
            />
          </div>
        ) : null}
      </div>
    </li>
  );
}

function RawLog({ events, active }) {
  if (!events.length && !active) {
    return <EmptyState icon={Terminal} title="No log lines yet" />;
  }
  const toneFor = (status) =>
    status === 'failed' || status === 'error'
      ? 'text-red-400'
      : status === 'warning'
        ? 'text-amber-300'
        : status === 'running'
          ? 'text-blue-300'
          : 'text-slate-300';
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11.5px] leading-relaxed">
      {events.map((event, index) => (
        <div key={event.id || index} className="flex gap-2 py-px">
          <span className="shrink-0 select-none text-slate-600">{eventTimeLabel(event)}</span>
          <span className={cn('min-w-0 break-words', toneFor(event.status))}>
            <span className="font-semibold">{event.title || event.event_type || 'event'}</span>
            {event.message ? <span className="text-slate-400"> — {event.message}</span> : null}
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

export default function SecurityScanTimeline({
  events = [],
  scan,
  active = false,
  liveState,
  // Live-hero header variant: { subline } replaces the plain header row; pass elapsedMs to
  // show the run clock next to the view toggle.
  hero,
  elapsedMs,
}) {
  const [view, setView] = useState('flow');
  // The whole card is an accordion (same behavior as the overview's "Scans in progress"):
  // open while the scan is live, collapsed once it has finished or was cancelled — the
  // section keeps its place on the page instead of jumping around when the scan ends.
  const [expanded, setExpanded] = useState(Boolean(active));
  const toggleExpanded = () => setExpanded((value) => !value);
  const [openOverrides, setOpenOverrides] = useState({});
  const [following, setFollowing] = useState(true);
  const scrollRef = useRef(null);
  const nodeRefs = useRef({});
  const listRef = useRef(null);
  const [fillHeight, setFillHeight] = useState(0);
  const now = useLiveNow(active);

  const phases = useMemo(() => deriveScanPhases(events, scan, now), [events, scan, now]);

  // Running phases follow the live feed open; finished phases collapse into their summary row
  // until the user opens them. A failed phase opens itself so the error is never hidden.
  const isOpen = (phase) =>
    openOverrides[phase.key] ?? (phase.state === 'running' || phase.state === 'failed');
  const onToggle = (key, open) => setOpenOverrides((prev) => ({ ...prev, [key]: open }));

  // Progress spine fill: measured to the center of the furthest non-pending phase glyph.
  useLayoutEffect(() => {
    const activeIdx = phases.findIndex((phase) => phase.state === 'running');
    const doneIdx = phases.reduce(
      (last, phase, index) => (phase.state !== 'pending' ? index : last),
      -1
    );
    const target = activeIdx >= 0 ? activeIdx : doneIdx;
    const node = target >= 0 ? nodeRefs.current[phases[target].key] : null;
    // Measure-then-commit in a LAYOUT effect: runs before paint (no flicker) and the setter
    // bails out when the height is unchanged, so it can't cascade.
    setFillHeight(node ? node.offsetTop + 14 : 0);
  }, [phases, events.length, view]);

  // Follow-the-tail: keep the newest activity in view while streaming, but let the user scroll
  // back without the feed yanking them down again. Scrolling near the bottom re-engages follow.
  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setFollowing(el.scrollHeight - el.scrollTop - el.clientHeight < 80);
  };
  useEffect(() => {
    const el = scrollRef.current;
    if (el && active && following) el.scrollTop = el.scrollHeight;
  }, [events.length, active, following, view]);

  const jumpToLive = () => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    setFollowing(true);
  };

  return (
    <div className="flex min-h-0 flex-col">
      {hero ? (
        // Live variant: ONE header row for the whole live unit — title + live badge on the
        // left, the run's (only) elapsed clock and the view toggle on the right, with the
        // latest event as the subline. The row doubles as the accordion toggle.
        <div
          onClick={toggleExpanded}
          className={cn(
            'relative cursor-pointer bg-gradient-to-r from-sky-500/10 via-sky-500/5 to-transparent px-4 py-3 transition hover:from-sky-500/15',
            expanded && 'border-b border-sky-400/20'
          )}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-sky-400/40 bg-sky-500/10 text-sky-600 dark:text-sky-300">
              <Radar className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
                  Scan activity
                </h2>
                {active ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
                    <LiveDot size="h-1.5 w-1.5" /> live
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {hero.subline || (active ? 'Streaming scan events…' : 'Recorded scan session')}
              </p>
            </div>
            <span className="shrink-0 font-mono text-lg font-semibold tabular-nums text-sky-600 dark:text-sky-300">
              {elapsedMs != null ? formatElapsedClock(elapsedMs) : '0:00'}
            </span>
            {expanded ? (
              <span onClick={(event) => event.stopPropagation()}>
                <Segmented options={VIEWS} value={view} onChange={setView} />
              </span>
            ) : (
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {events.length} events
              </span>
            )}
            <button
              type="button"
              aria-label="Toggle scan activity"
              aria-expanded={expanded}
              onClick={(event) => {
                event.stopPropagation();
                toggleExpanded();
              }}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-sky-500/10 hover:text-foreground"
            >
              <ChevronDown
                className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')}
              />
            </button>
          </div>
        </div>
      ) : (
        <div
          onClick={toggleExpanded}
          className={cn(
            'flex cursor-pointer flex-wrap items-center gap-2 px-4 py-3 transition hover:bg-muted/40',
            expanded && 'border-b'
          )}
        >
          <Activity className="h-4 w-4 shrink-0 text-primary" />
          <h2 className="text-sm font-semibold">Scan activity</h2>
          {active ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
              <LiveDot size="h-1.5 w-1.5" /> live
            </span>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            {expanded ? (
              <span onClick={(event) => event.stopPropagation()}>
                <Segmented options={VIEWS} value={view} onChange={setView} />
              </span>
            ) : (
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {events.length} events
              </span>
            )}
            <button
              type="button"
              aria-label="Toggle scan activity"
              aria-expanded={expanded}
              onClick={(event) => {
                event.stopPropagation();
                toggleExpanded();
              }}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <ChevronDown
                className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')}
              />
            </button>
          </div>
        </div>
      )}

      {expanded && view === 'flow' ? (
        <div className="border-b px-3">
          <PhaseRail phases={phases} />
        </div>
      ) : null}

      {expanded ? (
      <div className="relative min-h-0">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          // scrollbar-gutter keeps the layout from shifting when the vertical scrollbar appears
          // as events stream in; horizontal overflow is clipped (inner code blocks scroll
          // themselves) so a horizontal bar can never show here.
          className="max-h-[560px] overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable] px-4 py-4"
        >
          {view === 'raw' ? (
            <RawLog events={events} active={active} />
          ) : events.length === 0 && !active ? (
            <EmptyState icon={Activity} title="No scan activity recorded">
              This scan has no persisted session events.
            </EmptyState>
          ) : (
            <div ref={listRef} className="relative">
              <div className="pointer-events-none absolute bottom-3 left-[13px] top-2 w-0.5 rounded bg-gradient-to-b from-muted-foreground/20 to-muted-foreground/25" />
              <div
                className="pointer-events-none absolute left-[13px] top-2 w-0.5 rounded bg-gradient-to-b from-indigo-400/70 to-emerald-500/70"
                style={{
                  height: fillHeight,
                  transition: 'height .6s cubic-bezier(.4,0,.2,1)',
                  boxShadow: '0 0 8px rgba(99,102,241,.25)',
                }}
              />
              <ol>
                {phases.map((phase, index) => (
                  <PhaseGroup
                    key={phase.key}
                    phase={phase}
                    open={isOpen(phase)}
                    onToggle={onToggle}
                    isLast={index === phases.length - 1}
                    nodeRef={(node) => {
                      nodeRefs.current[phase.key] = node;
                    }}
                  />
                ))}
              </ol>
            </div>
          )}
        </div>
        {active && !following ? (
          <button
            type="button"
            onClick={jumpToLive}
            className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-sky-400/50 bg-background/95 px-3 py-1 text-xs font-semibold text-sky-600 shadow-md backdrop-blur hover:bg-sky-500/10 dark:text-sky-300"
          >
            <ArrowDownToLine className="h-3.5 w-3.5" />
            Jump to live
          </button>
        ) : null}
      </div>
      ) : null}

      {/* The elapsed clock lives in the live hero (active) or the posture band (finished) —
          the footer stays lean: feed size + stream state. */}
      {expanded ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground dark:bg-white/[0.035]">
          <span className="font-mono tabular-nums">{events.length} events</span>
          {liveState ? <span className="truncate">{liveState}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
