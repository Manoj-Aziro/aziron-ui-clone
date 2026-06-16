import { useEffect, useMemo, useRef } from 'react';
import {
  ArrowDownCircle,
  Check,
  ChevronRight,
  Clock,
  Code2,
  Compass,
  FlaskConical,
  Loader2,
  Microscope,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { sectionHeadline } from '@/lib/pulse/flowMemory';
import { formatDuration } from '@/lib/pulse/flowStats';
import PulseStageConversation from '@/components/pulse/PulseStageConversation';

// Per-mode presentation: glyph, role caption, theme-aware accent (light + dark), handoff target.
// Mirrors the approved prototype (prototypes/aziron-pulse-flow-timeline.html).
export const FLOW_MODE = {
  architect: {
    label: 'Architect',
    role: 'investigate & plan · read-only',
    Icon: Compass,
    node: 'bg-indigo-100 text-indigo-600 border-indigo-300 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/40',
    handoffTo: 'RCA',
  },
  rca: {
    label: 'RCA',
    role: 'diagnose root cause · read-only',
    Icon: Microscope,
    node: 'bg-amber-100 text-amber-600 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/40',
    handoffTo: 'Coder',
  },
  coder: {
    label: 'Coder',
    role: 'implement · edit · build · test',
    Icon: Code2,
    node: 'bg-sky-100 text-sky-600 border-sky-300 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/40',
    handoffTo: 'QA',
  },
  qa: {
    label: 'QA',
    role: 'build, run tests · report PASS/FAIL',
    Icon: FlaskConical,
    node: 'bg-emerald-100 text-emerald-600 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/40',
    handoffTo: 'Reviewer',
  },
  reviewer: {
    label: 'Reviewer',
    role: 'review diff vs plan · APPROVE → PR · REQUEST_CHANGES → coder',
    Icon: ShieldCheck,
    node: 'bg-violet-100 text-violet-600 border-violet-300 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/40',
    handoffTo: 'PR',
  },
};
const FALLBACK_MODE = {
  label: 'Stage',
  role: '',
  Icon: Code2,
  node: 'bg-muted text-muted-foreground border-border',
  handoffTo: 'next',
};

const ACTIVE = new Set(['running', 'dispatched', 'queued']);
const isActive = (s) => ACTIVE.has(String(s || '').toLowerCase());

// Stable DOM id for a stage card so the rail's pipeline mini-map can scroll to it.
export const stageDomId = (stage) => `flow-stage-${stage.node_id}-${stage.id || 'pending'}`;

function StatusBadge({ status }) {
  const s = String(status || '').toLowerCase();
  if (s === 'completed')
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300">
        <Check className="h-3 w-3" /> Completed
      </span>
    );
  if (s === 'failed')
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300">
        <XCircle className="h-3 w-3" /> Failed
      </span>
    );
  if (isActive(s))
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-sky-300 bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300">
        <Loader2 className="h-3 w-3 animate-spin" /> Running
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
      <Clock className="h-3 w-3" /> Pending
    </span>
  );
}

// One-line summary for a collapsed stage, with the prototype's handoff phrasing:
//   completed → "<memory headline> → handed to <next>."
//   running   → "<live headline>" or the role
//   pending   → role caption
function collapsedSummary(stage, mode, memorySection) {
  const headline = sectionHeadline(memorySection);
  const s = String(stage.status || '').toLowerCase();
  if (s === 'completed') {
    if (headline) return `${headline} → handed to ${mode.handoffTo}.`;
    return `Completed → handed to ${mode.handoffTo}.`;
  }
  if (isActive(s)) return headline || `${mode.label} is working…`;
  if (s === 'failed') return headline || 'Stage failed.';
  return stage.waitingFor
    ? `Starts when ${stage.waitingFor} hands off.`
    : mode.role || 'Stage not started yet.';
}

function StageGroup({ stage, mode, open, onToggle, events, memorySection, stats, now }) {
  const active = isActive(stage.status);
  const placeholder = !stage.session_id && !stage.id;
  const headline = sectionHeadline(memorySection);
  const Icon = mode.Icon;

  // Auto-scroll: while this stage streams and its accordion is open, follow the tail as events
  // append — but only when the user is already near it, so manual scrolling is never hijacked.
  const tailRef = useRef(null);
  useEffect(() => {
    if (!active || !open || !tailRef.current) return;
    const r = tailRef.current.getBoundingClientRect();
    const nearTail = r.bottom > window.innerHeight - 80 && r.bottom < window.innerHeight + 900;
    if (nearTail) tailRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [events?.length, active, open]);

  // Right-side meta: "14 steps · 38s" for run stages, "waiting for coder" for placeholders.
  const meta = placeholder
    ? stage.waitingFor
      ? `waiting for ${stage.waitingFor}`
      : 'pending'
    : [
        stats?.steps ? `${stats.steps} steps` : null,
        formatDuration(stage.started_at, stage.finished_at, now ?? undefined),
      ]
        .filter(Boolean)
        .join(' · ');

  return (
    <div className="relative mb-4" id={stageDomId(stage)}>
      <div
        className={cn(
          'absolute -left-[34px] top-0 z-10 grid h-7 w-7 place-items-center rounded-lg border-[1.5px] shadow-sm sm:-left-[44px] sm:h-8 sm:w-8',
          mode.node,
          active && 'ring-2 ring-sky-400/40'
        )}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div
        className={cn(
          'overflow-hidden rounded-xl border bg-card shadow-sm',
          active && 'border-sky-300 dark:border-sky-500/40'
        )}
      >
        <button
          type="button"
          onClick={onToggle}
          className="flex w-full items-center gap-2.5 px-4 py-3 text-left transition-colors hover:bg-muted/40"
          data-testid={`flow-stage-head-${stage.node_id}`}
        >
          <span className="text-sm font-extrabold">{mode.label}</span>
          <span className="hidden h-3 w-px bg-border sm:block" />
          <span className="hidden truncate text-xs text-muted-foreground sm:block">
            {mode.role}
          </span>
          <span className="ml-1 shrink-0">
            <StatusBadge status={stage.status} />
          </span>
          {stage.attempt > 1 ? (
            <span className="font-mono text-[11px] text-muted-foreground">·{stage.attempt}</span>
          ) : null}
          <span className="ml-auto whitespace-nowrap font-mono text-[11px] text-muted-foreground">
            {meta}
          </span>
          <ChevronRight
            className={cn(
              'h-4 w-4 shrink-0 text-muted-foreground transition-transform',
              open && 'rotate-90'
            )}
          />
        </button>

        {!open ? (
          <div className="px-4 pb-3 text-xs text-muted-foreground">
            {collapsedSummary(stage, mode, memorySection)}
          </div>
        ) : (
          <div className="px-4 pb-4">
            {stage.session_id ? (
              <div className="border-l-2 border-border pl-3">
                <PulseStageConversation events={events} active={active} status={stage.status} />
                <div ref={tailRef} aria-hidden className="h-px" />
              </div>
            ) : (
              <div className="py-2 text-xs text-muted-foreground">
                {collapsedSummary(stage, mode, memorySection)}
              </div>
            )}
            {headline && String(stage.status).toLowerCase() === 'completed' ? (
              <div className="mt-3 flex items-center gap-2 rounded-md border border-emerald-300 bg-gradient-to-r from-emerald-50 to-transparent px-3 py-2 text-xs dark:border-emerald-500/40 dark:from-emerald-500/10">
                <ArrowDownCircle className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span className="min-w-0">
                  <b className="font-semibold">Handed to {mode.handoffTo}</b> — {headline}
                </span>
                <span className="ml-auto whitespace-nowrap font-mono text-[10px] text-muted-foreground">
                  ## {mode.label} → memory
                </span>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

function LoopbackRow({ children }) {
  return (
    <div className="mb-4 flex items-center gap-2 rounded-md border border-dashed border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
      <RotateCcw className="h-3.5 w-3.5 shrink-0" />
      {children}
    </div>
  );
}

// PulseFlowTimeline — the multi-mode flow as a NESTED timeline (per the approved prototype): each
// stage (architect → rca → coder → qa → reviewer, plus loopback repeats) is a collapsible group on
// a gradient spine; its FusionX conversation nests inside; a handoff row shows what it appended to
// flow memory. Graph nodes not yet dispatched render as Pending placeholders so the full pipeline
// is always visible. Open/close state is CONTROLLED by the page (openByKey/onToggle) so the rail's
// mini-map can open+scroll to a stage.
export default function PulseFlowTimeline({
  stages = [],
  graphNodes = [],
  memory = {},
  eventsByStage = {},
  statsByStage = {},
  openByKey = {},
  onToggle,
  now,
}) {
  // Real runs in start order, then Pending placeholders for graph nodes with no run yet (in graph
  // order), so the whole pipeline is visible like the prototype.
  const ordered = useMemo(() => {
    const runs = [...stages].sort((a, b) => {
      const ta = new Date(a.started_at || a.created_at || 0).getTime();
      const tb = new Date(b.started_at || b.created_at || 0).getTime();
      return ta - tb;
    });
    const ranNodes = new Set(runs.map((s) => s.node_id));
    const placeholders = [];
    let prevLabel = null;
    for (const n of graphNodes) {
      const modeLabel = (FLOW_MODE[n.mode] || FALLBACK_MODE).label.toLowerCase();
      if (!ranNodes.has(n.id)) {
        placeholders.push({
          node_id: n.id,
          mode: n.mode,
          status: 'pending',
          waitingFor: prevLabel,
        });
      }
      prevLabel = modeLabel;
    }
    return [...runs, ...placeholders];
  }, [stages, graphNodes]);

  if (!ordered.length) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
        Waiting for the first stage (Architect) to start…
      </div>
    );
  }

  return (
    <div className="relative pl-[34px] sm:pl-[44px]">
      <div className="pointer-events-none absolute bottom-3 left-[13px] top-2 w-0.5 rounded bg-gradient-to-b from-indigo-300/60 via-sky-300/60 to-violet-300/60 dark:from-indigo-500/30 dark:via-sky-500/30 dark:to-violet-500/30 sm:left-[15px]" />
      {ordered.map((stage, i) => {
        const mode = FLOW_MODE[stage.mode] || FALLBACK_MODE;
        const key = stage.id || `pending-${stage.node_id}`;
        const open = key in openByKey ? openByKey[key] : isActive(stage.status);
        const prev = ordered[i - 1];
        // A real loopback occurrence: a repeat coder run directly after a qa/reviewer run.
        const isLoopback =
          prev &&
          prev.id &&
          stage.id &&
          stage.node_id === 'coder' &&
          (prev.node_id === 'qa' || prev.node_id === 'reviewer');
        return (
          <div key={key}>
            {isLoopback ? (
              <LoopbackRow>
                {prev.node_id === 'qa' ? 'QA FAIL' : 'Reviewer REQUEST_CHANGES'} looped back to
                Coder
              </LoopbackRow>
            ) : null}
            <StageGroup
              stage={stage}
              mode={mode}
              open={open}
              onToggle={() => onToggle && onToggle(key, !open)}
              events={stage.session_id ? eventsByStage[stage.session_id] || [] : []}
              memorySection={memory[stage.mode]}
              stats={stage.session_id ? statsByStage[stage.session_id] : null}
              now={now}
            />
            {/* Static pipeline-shape hints (prototype): the loop edges, shown only while the stage
                is still a Pending placeholder — once it actually runs, the dynamic loopback rows
                above tell the real story (and a PASSed/terminal QA must not advertise a loop). */}
            {stage.node_id === 'qa' && !stage.id ? (
              <LoopbackRow>QA FAIL loops back to Coder · bounded to 3 cycles</LoopbackRow>
            ) : null}
            {stage.node_id === 'reviewer' && !stage.id ? (
              <LoopbackRow>
                Reviewer REQUEST_CHANGES loops back to Coder · shares the 3-cycle budget with QA
              </LoopbackRow>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
