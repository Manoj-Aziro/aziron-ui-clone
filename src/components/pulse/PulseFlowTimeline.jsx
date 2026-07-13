import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  BarChart3,
  Check,
  ChevronRight,
  Clock,
  Code2,
  Compass,
  Database,
  FlaskConical,
  Gauge,
  Layers,
  LayoutDashboard,
  Loader2,
  Microscope,
  Palette,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  XCircle,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { sectionHeadline } from '@/lib/pulse/flowMemory';
import { formatDuration, computeStageStats } from '@/lib/pulse/flowStats';
import { partitionEventsByStageNode } from '@/lib/pulseTimeline';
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
  // ── Canvas multi-agent flow modes (PULSE_CANVAS_GO_FLOW_ENABLED) ──────────────────────────────
  // The Canvas designer reuses coder/qa/reviewer/rca above and adds these four planning modes; the
  // node label (Spec, Datasource Explorer, Chart Picker, …) comes from the backend, this is the
  // per-MODE theme. handoffTo stays generic ("next") — Canvas finalize is checkpoint/publish, no PR.
  canvas_intent: {
    label: 'Intent',
    role: 'classify the turn + extract the spec · read-only',
    Icon: Compass,
    node: 'bg-indigo-100 text-indigo-600 border-indigo-300 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/40',
    handoffTo: 'next',
  },
  canvas_datasource: {
    label: 'Datasource',
    role: 'introspect connected sources → schema catalog · read-only',
    Icon: Database,
    node: 'bg-amber-100 text-amber-600 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/40',
    handoffTo: 'Data',
  },
  canvas_data: {
    label: 'Data',
    role: 'design queries/aggregations + the data-API contract · read-only',
    Icon: Layers,
    node: 'bg-teal-100 text-teal-600 border-teal-300 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/40',
    handoffTo: 'Design',
  },
  canvas_design: {
    label: 'Design',
    role: 'layout, chart selection, theme, responsiveness · read-only',
    Icon: Palette,
    node: 'bg-pink-100 text-pink-600 border-pink-300 dark:bg-pink-500/15 dark:text-pink-300 dark:border-pink-500/40',
    handoffTo: 'Builder',
  },
};
const FALLBACK_MODE = {
  label: 'Stage',
  role: '',
  Icon: Code2,
  node: 'bg-muted text-muted-foreground border-border',
  handoffTo: 'next',
};

// ── UT fix flow: per-NODE presentation (keyed by node_id, not mode) ─────────────────────────────
// The UT fix flow (dispatched from a test run's "Fix failing tests" / "Raise coverage") runs TWO
// distinct stages on the same baked FusionX 'qa' mode: qa_automation (coverage triage before the
// coder) and coverage_verify (independent rerun after it). Keying the card off mode would render
// two identical "QA" cards, so — like CANVAS_NODE — these are consulted FIRST in visualFor.
export const UT_NODE = {
  qa_automation: {
    label: 'QA Automation',
    role: 'coverage triage · read tests',
    Icon: FlaskConical,
    node: 'bg-emerald-100 text-emerald-600 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/40',
    handoffTo: 'Coder',
  },
  coverage_verify: {
    label: 'Coverage Verify',
    role: 'independent rerun · PASS/FAIL',
    Icon: Gauge,
    node: 'bg-teal-100 text-teal-600 border-teal-300 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/40',
    handoffTo: 'Reviewer',
  },
};

// Titleize a node id / graph label for the unknown-node fallback ("coverage_verify" → "Coverage
// Verify"). Mirrors lib/pulse/pipeline.js titleize.
const titleize = (value) =>
  String(value || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

// Unknown nodes: prefer the backend graph node's label (titleized), else the node id, with a
// mode-derived icon/theme — instead of every custom stage collapsing to the literal 'Stage' (or
// several custom stages sharing one mode collapsing to the same mode label).
const fallbackVisual = (nodeId, mode, nodeLabel) => {
  const name = nodeLabel || nodeId || mode;
  if (!name) return FALLBACK_MODE;
  const modeBase = FLOW_MODE[mode];
  return {
    ...FALLBACK_MODE,
    role: modeBase?.role || FALLBACK_MODE.role,
    node: modeBase?.node || FALLBACK_MODE.node,
    label: titleize(name),
    Icon: modeBase?.Icon || FALLBACK_MODE.Icon,
  };
};

// ── Canvas flow: per-NODE presentation (keyed by node_id, not mode) ──────────────────────────────
// The Canvas pipeline runs many distinct nodes that share only a few baked FusionX modes
// (canvas_dq_profiler/metric_semantics run as the datasource/data mode; chartpick/ux_layout as the
// design mode; the validator/review nodes as qa/reviewer). Keying the card off `mode` therefore
// collapsed distinct stages into doubled "Datasource/Data/Design" labels. We key off node_id here so
// each stage shows its true role (the backend canvasSuperset labels), falling back to FLOW_MODE.
const CANVAS_NODE = {
  canvas_intent: {
    label: 'Intent',
    role: 'classify the turn + extract the spec · read-only',
    Icon: Compass,
    node: 'bg-indigo-100 text-indigo-600 border-indigo-300 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/40',
    handoffTo: 'Datasource',
  },
  canvas_datasource: {
    label: 'Datasource',
    role: 'introspect connected sources → schema catalog · read-only',
    Icon: Database,
    node: 'bg-amber-100 text-amber-600 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/40',
    handoffTo: 'Data Quality',
  },
  canvas_dq_profiler: {
    label: 'Data Quality',
    role: 'profile rows, types, nulls, ranges, freshness · read-only',
    Icon: Gauge,
    node: 'bg-orange-100 text-orange-600 border-orange-300 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/40',
    handoffTo: 'Metrics',
  },
  canvas_metric_semantics: {
    label: 'Metric Semantics',
    role: 'canonical metric definitions + grain · read-only',
    Icon: SlidersHorizontal,
    node: 'bg-cyan-100 text-cyan-600 border-cyan-300 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/40',
    handoffTo: 'Data',
  },
  canvas_data: {
    label: 'Data',
    role: 'design queries/aggregations + the data-API contract · read-only',
    Icon: Layers,
    node: 'bg-teal-100 text-teal-600 border-teal-300 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/40',
    handoffTo: 'Charts',
  },
  canvas_viz_chartpick: {
    label: 'Chart Picker',
    role: 'chart selection + encodings per metric · read-only',
    Icon: BarChart3,
    node: 'bg-fuchsia-100 text-fuchsia-600 border-fuchsia-300 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:border-fuchsia-500/40',
    handoffTo: 'Layout',
  },
  canvas_ux_layout: {
    label: 'Layout & UX',
    role: 'layout, theme, responsiveness · read-only',
    Icon: LayoutDashboard,
    node: 'bg-pink-100 text-pink-600 border-pink-300 dark:bg-pink-500/15 dark:text-pink-300 dark:border-pink-500/40',
    handoffTo: 'Builder',
  },
  canvas_coder: {
    label: 'Builder',
    role: 'implement · edit · build the app',
    Icon: Code2,
    node: 'bg-sky-100 text-sky-600 border-sky-300 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/40',
    handoffTo: 'QA',
  },
  canvas_qa_smoke: {
    label: 'QA',
    role: 'build, smoke-test the app · report PASS/FAIL',
    Icon: FlaskConical,
    node: 'bg-emerald-100 text-emerald-600 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/40',
    handoffTo: 'Data Validator',
  },
  canvas_data_validator: {
    label: 'Data Validator',
    role: 'verify live data renders (no mocks) · report PASS/FAIL',
    Icon: FlaskConical,
    node: 'bg-green-100 text-green-600 border-green-300 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/40',
    handoffTo: 'Review',
  },
  canvas_review_data: {
    label: 'Data Review',
    role: 'validate data correctness vs the catalog',
    Icon: ShieldCheck,
    node: 'bg-violet-100 text-violet-600 border-violet-300 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/40',
    handoffTo: 'Reviewer',
  },
  canvas_review_spec: {
    label: 'Reviewer',
    role: 'review vs spec · APPROVE → publish · REQUEST_CHANGES → Builder',
    Icon: ShieldCheck,
    node: 'bg-violet-100 text-violet-600 border-violet-300 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/40',
    handoffTo: 'Publish',
  },
  canvas_rca: {
    label: 'RCA',
    role: 'diagnose the failing build · read-only',
    Icon: Microscope,
    node: 'bg-amber-100 text-amber-600 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/40',
    handoffTo: 'Builder',
  },
  canvas_selfheal: {
    label: 'Self-Heal',
    role: 'repair the failing build · edit · rebuild',
    Icon: RotateCcw,
    node: 'bg-sky-100 text-sky-600 border-sky-300 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/40',
    handoffTo: 'QA',
  },
};

// Resolve a stage's presentation: prefer its node_id (distinct per UT/Canvas stage), then its mode
// (fix-flow nodes have node_id === mode, e.g. 'coder'), then the graph-label/titleized fallback.
// `nodeLabel` is the backend graph node's label (optional) — only used when nothing else matches.
export const visualFor = (nodeId, mode, nodeLabel) =>
  UT_NODE[nodeId] ||
  CANVAS_NODE[nodeId] ||
  FLOW_MODE[nodeId] ||
  // A backend graph label beats the bare mode map for unknown node ids: two custom nodes sharing
  // one mode keep their own names (builtin nodes have node_id === mode, so they never reach here).
  (nodeLabel ? fallbackVisual(nodeId, mode, nodeLabel) : null) ||
  FLOW_MODE[mode] ||
  fallbackVisual(nodeId, mode, nodeLabel);

// Icon-dot tone (a `text-*` class) per Canvas node, derived from the same palette family as the
// CANVAS_NODE badge above so the horizontal PulsePipelineStepper reads as one component family with
// the nested timeline below it. Falls back to a muted tone for unknown nodes.
const CANVAS_NODE_TONE = {
  canvas_intent: 'text-indigo-500',
  canvas_datasource: 'text-amber-500',
  canvas_dq_profiler: 'text-orange-500',
  canvas_metric_semantics: 'text-cyan-500',
  canvas_data: 'text-teal-500',
  canvas_viz_chartpick: 'text-fuchsia-500',
  canvas_ux_layout: 'text-pink-500',
  canvas_coder: 'text-sky-500',
  canvas_qa_smoke: 'text-emerald-500',
  canvas_data_validator: 'text-green-500',
  canvas_review_data: 'text-violet-500',
  canvas_review_spec: 'text-violet-500',
  canvas_rca: 'text-amber-500',
  canvas_selfheal: 'text-sky-500',
};
const canvasTone = (nodeId, mode) =>
  CANVAS_NODE_TONE[nodeId] ||
  (mode === 'coder' || mode === 'canvas_coder'
    ? 'text-sky-500'
    : mode === 'qa'
      ? 'text-emerald-500'
      : mode === 'reviewer'
        ? 'text-violet-500'
        : 'text-muted-foreground');

// Loop edges in the Canvas flow that mean "go back to the Builder": each verdict/test node that
// can REQUEST_CHANGES or FAIL maps to the human label the stepper's dashed return arc shows.
export const CANVAS_LOOP_EDGE_LABEL = {
  canvas_review_spec: 'request changes',
  canvas_review_data: 'data changes',
  canvas_qa_smoke: 'qa fail',
  canvas_data_validator: 'data fail',
};

// buildCanvasPipeline — turn the run's graph_nodes into the ordered pipeline the PulsePipelineStepper
// consumes ({ mode, label, sub, Icon, tone }). Identity (`mode`) is the NODE id so distinct Canvas
// stages sharing a baked FusionX mode stay separate; labels/icons come from the same visualFor map the
// nested timeline uses, so both steppers share one source of truth. Pair with matchKey="node_id".
export function buildCanvasPipeline(graphNodes = []) {
  return graphNodes.map((n) => {
    const v = visualFor(n.id, n.mode, n.label);
    return {
      mode: n.id,
      label: v.label,
      sub: v.role,
      Icon: v.Icon,
      tone: canvasTone(n.id, n.mode),
    };
  });
}

const ACTIVE = new Set(['running', 'dispatched', 'queued']);
const isActive = (s) => ACTIVE.has(String(s || '').toLowerCase());

// State-driven node-glyph palette — replaces the per-stage rainbow (`mode.node`: amber/teal/pink/
// sky/…), which read off-brand. A stage's identity now comes from its ICON; color signals STATUS
// only (emerald = done, sky = running, red = failed, muted = pending), matching StatusBadge and the
// PulseFlowStepper so the whole card reads in one coherent aziron palette.
const nodeStateClass = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'completed')
    return 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300';
  if (s === 'failed')
    return 'border-red-300 bg-red-100 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300';
  if (isActive(s))
    return 'border-sky-400 bg-sky-100 text-sky-700 dark:border-sky-500/50 dark:bg-sky-500/15 dark:text-sky-300';
  return 'border-border bg-muted text-muted-foreground';
};

// Stable DOM id for a stage card so the rail's pipeline mini-map can scroll to it.
export const stageDomId = (stage) => `flow-stage-${stage.node_id}-${stage.id || 'pending'}`;

// node_id → backend graph label, so visualFor's unknown-node fallback can use the flow
// definition's own stage label instead of the literal 'Stage'.
const labelByNodeId = (graphNodes = []) => {
  const out = {};
  for (const n of graphNodes) if (n?.id) out[n.id] = n.label || '';
  return out;
};

// Real runs in start order, then Pending placeholders for graph nodes that haven't run yet (in
// graph order), so the whole pipeline is always visible. Shared by the timeline and the stepper.
function buildOrderedStages(stages = [], graphNodes = []) {
  const runs = [...stages].sort((a, b) => {
    const ta = new Date(a.started_at || a.created_at || 0).getTime();
    const tb = new Date(b.started_at || b.created_at || 0).getTime();
    return ta - tb;
  });
  const ranNodes = new Set(runs.map((s) => s.node_id));
  const placeholders = [];
  let prevLabel = null;
  for (const n of graphNodes) {
    const modeLabel = visualFor(n.id, n.mode, n.label).label.toLowerCase();
    if (!ranNodes.has(n.id)) {
      placeholders.push({ node_id: n.id, mode: n.mode, status: 'pending', waitingFor: prevLabel });
    }
    prevLabel = modeLabel;
  }
  return [...runs, ...placeholders];
}

// Collapse the ordered list to ONE entry per node (latest run wins), preserving first-seen order —
// the horizontal stepper's data, so it always mirrors the stage cards below it.
function buildStepperNodes(stages = [], graphNodes = []) {
  const ordered = buildOrderedStages(stages, graphNodes);
  const order = [];
  const byNode = {};
  for (const s of ordered) {
    if (!(s.node_id in byNode)) order.push(s.node_id);
    byNode[s.node_id] = s;
  }
  return order.map((id) => byNode[id]);
}

// PulseFlowStepper — the multi-stage pipeline at a glance: one dot per node with its live status
// (done → check, running → pulse ring, failed → ✕, pending → muted glyph). Mirrors the approved
// prototype's top stepper and sits above the stage spine in the Canvas chat + flow-run views.
// Running uses the app's sky "running" hue so it matches the active stage card it points to.
export function PulseFlowStepper({ stages = [], graphNodes = [], className }) {
  const nodes = useMemo(() => buildStepperNodes(stages, graphNodes), [stages, graphNodes]);
  const nodeLabels = useMemo(() => labelByNodeId(graphNodes), [graphNodes]);
  if (nodes.length < 2) return null;
  return (
    <div
      className={cn(
        'flex items-start gap-3 overflow-x-auto rounded-xl border bg-card px-4 py-3 shadow-sm',
        className
      )}
    >
      <span className="mt-2 shrink-0 text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
        Pipeline
      </span>
      <div className="flex min-w-0 flex-1 items-start">
        {nodes.map((n, i) => {
          const mode = visualFor(n.node_id, n.mode, nodeLabels[n.node_id]);
          const s = String(n.status || '').toLowerCase();
          const done = s === 'completed';
          const running = isActive(s);
          const failed = s === 'failed';
          const Icon = done ? Check : failed ? XCircle : mode.Icon;
          const prevDone = i > 0 && String(nodes[i - 1].status).toLowerCase() === 'completed';
          const prevActive = i > 0 && isActive(nodes[i - 1].status);
          return (
            <Fragment key={n.node_id}>
              {i > 0 ? (
                <span
                  className={cn(
                    'mt-[13px] h-[2px] min-w-[16px] flex-1 rounded',
                    prevDone
                      ? 'bg-emerald-300 dark:bg-emerald-500/40'
                      : prevActive
                        ? 'bg-sky-300 dark:bg-sky-500/40'
                        : 'bg-border'
                  )}
                />
              ) : null}
              <div className="flex w-[76px] shrink-0 flex-col items-center gap-1.5">
                <span
                  className={cn(
                    'relative grid h-[26px] w-[26px] place-items-center rounded-full border-[1.5px]',
                    done &&
                      'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300',
                    running &&
                      'border-sky-400 bg-sky-100 text-sky-700 dark:border-sky-500/50 dark:bg-sky-500/15 dark:text-sky-300',
                    failed &&
                      'border-red-300 bg-red-100 text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300',
                    !done && !running && !failed && 'border-border bg-card text-muted-foreground'
                  )}
                >
                  {running ? (
                    <span className="absolute -inset-1 rounded-full ring-2 ring-sky-400/40 animate-ping" />
                  ) : null}
                  <Icon className="relative h-3.5 w-3.5" />
                </span>
                <span
                  className={cn(
                    'text-center text-[10.5px] font-semibold leading-tight',
                    done || running ? 'text-foreground' : 'text-muted-foreground'
                  )}
                >
                  {mode.label}
                </span>
              </div>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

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

function StageGroup({
  stage,
  mode,
  open,
  onToggle,
  register,
  events,
  memorySection,
  stats,
  now,
  skill,
}) {
  const active = isActive(stage.status);
  const placeholder = !stage.session_id && !stage.id;
  const completed = String(stage.status).toLowerCase() === 'completed';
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

  // The emerald "Handed to X" capsule shows for every COMPLETED stage — collapsed OR open — so the
  // pipeline reads as a run of handoff batons down the spine (prototype parity).
  const handoffCapsule = completed ? (
    <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-gradient-to-r from-emerald-50 to-transparent px-3 py-2 text-xs dark:border-emerald-500/40 dark:from-emerald-500/10">
      <ArrowDownRight className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
      <span className="min-w-0">
        <b className="font-semibold">Handed to {mode.handoffTo}</b>
        {headline ? ` — ${headline}` : ''}
      </span>
      <span className="ml-auto whitespace-nowrap font-mono text-[10px] text-muted-foreground">
        ## {mode.label} → memory
      </span>
    </div>
  ) : null;

  return (
    <div
      ref={register}
      className={cn('relative mb-4', placeholder && 'opacity-60')}
      id={stageDomId(stage)}
    >
      <div
        className={cn(
          'absolute -left-[34px] top-0 z-10 grid h-7 w-7 place-items-center rounded-lg border-[1.5px] shadow-sm sm:-left-[44px] sm:h-8 sm:w-8',
          nodeStateClass(stage.status),
          placeholder && 'border-dashed',
          active && 'ring-2 ring-sky-400/40'
        )}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div
        className={cn(
          'overflow-hidden rounded-xl border',
          !active && !placeholder && 'bg-card shadow-sm',
          active && 'border-sky-300 bg-sky-50/40 dark:border-sky-500/40 dark:bg-sky-500/[0.05]',
          completed && 'border-l-2 border-l-emerald-300 dark:border-l-emerald-500/40',
          placeholder && 'border-dashed bg-muted/30'
        )}
        style={
          active
            ? { boxShadow: '0 0 0 1px rgba(56,189,248,0.26), 0 0 22px rgba(56,189,248,0.08)' }
            : undefined
        }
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
          {skill?.slug ? (
            <span
              data-testid={`flow-stage-skill-${stage.node_id}`}
              title={`${skill.name || skill.slug}${skill.path ? `\n${skill.path}` : ''}`}
              className="hidden shrink-0 items-center gap-1 rounded-md border border-primary/30 bg-primary/5 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary sm:inline-flex"
            >
              <Sparkles className="h-3 w-3" /> Skill: {skill.slug}
            </span>
          ) : null}
          {stage.attempt > 1 ? (
            <span className="font-mono text-[11px] text-muted-foreground">·{stage.attempt}</span>
          ) : null}
          <span className="ml-auto whitespace-nowrap font-mono tabular-nums text-[10.5px] text-muted-foreground">
            {meta}
          </span>
          <ChevronRight
            className={cn(
              'h-4 w-4 shrink-0 text-muted-foreground transition-transform',
              open && 'rotate-90'
            )}
          />
        </button>

        {open ? (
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
            {completed ? <div className="mt-3">{handoffCapsule}</div> : null}
          </div>
        ) : completed ? (
          <div className="px-4 pb-4">{handoffCapsule}</div>
        ) : (
          <div className="px-4 pb-3 text-xs text-muted-foreground">
            {collapsedSummary(stage, mode, memorySection)}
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
  skillsByNode = {},
}) {
  // Real runs in start order, then Pending placeholders for graph nodes with no run yet (in graph
  // order), so the whole pipeline is visible like the prototype.
  const ordered = useMemo(() => buildOrderedStages(stages, graphNodes), [stages, graphNodes]);
  const nodeLabels = useMemo(() => labelByNodeId(graphNodes), [graphNodes]);

  // Canvas one-runner mode streams every stage of a run on ONE session, so a stage card keyed only by
  // session_id would render the WHOLE run's events (e.g. the Layout & UX directive under the Datasource
  // card). Partition each session's events into per-node slices keyed by node_id, cutting at each
  // `agent.flowStage` boundary. We only need this when ≥2 stage rows share a session_id (one-runner);
  // legacy per-stage sessions have one node each, so the partition is a no-op and stage cards fall back
  // to the full session list. Keyed by `${session_id}::${node_id}`.
  const eventsByStageNode = useMemo(() => {
    const sharedSessions = new Map(); // session_id -> entry node_id (first stage on that session)
    const counts = new Map();
    for (const s of ordered) {
      if (!s.session_id) continue;
      counts.set(s.session_id, (counts.get(s.session_id) || 0) + 1);
      if (!sharedSessions.has(s.session_id)) sharedSessions.set(s.session_id, s.node_id);
    }
    const out = {};
    for (const [sid, entryNode] of sharedSessions) {
      if ((counts.get(sid) || 0) < 2) continue; // not shared → no need to partition
      const partitioned = partitionEventsByStageNode(eventsByStage[sid] || [], entryNode);
      for (const [nodeId, evs] of Object.entries(partitioned)) {
        out[`${sid}::${nodeId}`] = evs;
      }
    }
    return out;
  }, [ordered, eventsByStage]);
  // stageEvents picks the events a single stage card should render: its per-node slice in one-runner
  // mode, else the whole session's events (legacy one-session-per-stage). Returns { events, sliced }
  // so the caller knows whether to recompute stats from the slice (one-runner) or reuse the
  // session-level stats (legacy).
  const stageEvents = (stage) => {
    if (!stage.session_id) return { events: [], sliced: false };
    const slice = eventsByStageNode[`${stage.session_id}::${stage.node_id}`];
    if (slice) return { events: slice, sliced: true };
    return { events: eventsByStage[stage.session_id] || [], sliced: false };
  };
  // stageStats: in one-runner mode the session-level statsByStage[session_id] is the WHOLE run's stats,
  // so recompute from the stage's own event slice; legacy single-session stages reuse the session stat.
  const stageStats = (stage, ev) =>
    ev.sliced ? computeStageStats(ev.events) : statsByStage[stage.session_id] || null;

  // Living spine: measure the last completed stage's node and fill the spine up to it
  // (indigo→emerald), mirroring the approved prototype's progress fill. Re-measures when the
  // pipeline, any open accordion, streamed events, or the duration tick shift node offsets.
  const wrapRef = useRef(null);
  const nodeRefs = useRef({});
  const [fillH, setFillH] = useState(0);
  useLayoutEffect(() => {
    if (!wrapRef.current) return;
    const doneKeys = ordered
      .filter((s) => String(s.status).toLowerCase() === 'completed')
      .map((s) => s.id || `pending-${s.node_id}`);
    const lastKey = doneKeys[doneKeys.length - 1];
    const el = lastKey && nodeRefs.current[lastKey];
    // Measure-then-commit is the legitimate use of setState in a LAYOUT effect: it runs before
    // paint (no flicker) and bails out when the height is unchanged, so it can't cascade.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFillH(el ? el.offsetTop + 6 : 0);
  }, [ordered, openByKey, eventsByStage, now]);

  if (!ordered.length) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
        Waiting for the first stage to start…
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="relative pl-[34px] sm:pl-[44px]">
      {/* Living spine: a muted base track + an indigo→emerald progress fill whose height is
          measured (fillH) to the last completed stage's node, like the approved prototype. */}
      <div className="pointer-events-none absolute bottom-3 left-[13px] top-2 w-0.5 rounded bg-gradient-to-b from-muted-foreground/20 to-muted-foreground/25 sm:left-[15px]" />
      <div
        className="pointer-events-none absolute left-[13px] top-2 w-0.5 rounded bg-gradient-to-b from-indigo-400/70 to-emerald-500/70 sm:left-[15px]"
        style={{
          height: fillH,
          transition: 'height .6s cubic-bezier(.4,0,.2,1)',
          boxShadow: '0 0 8px rgba(99,102,241,.25)',
        }}
      />
      {ordered.map((stage, i) => {
        const mode = visualFor(stage.node_id, stage.mode, nodeLabels[stage.node_id]);
        const key = stage.id || `pending-${stage.node_id}`;
        const open = key in openByKey ? openByKey[key] : isActive(stage.status);
        const prev = ordered[i - 1];
        const ev = stageEvents(stage);
        // A real loopback occurrence: a repeat coder run directly after a qa/reviewer run (fix flow
        // uses node_id 'coder'; Canvas uses 'canvas_coder' after a qa/validator/review verdict).
        const isLoopback =
          prev &&
          prev.id &&
          stage.id &&
          (stage.node_id === 'coder' || stage.node_id === 'canvas_coder') &&
          [
            'qa',
            'reviewer',
            'canvas_qa_smoke',
            'canvas_data_validator',
            'canvas_review_data',
            'canvas_review_spec',
            'qa_automation',
            'coverage_verify',
          ].includes(prev.node_id);
        return (
          <div key={key}>
            {isLoopback ? (
              <LoopbackRow>
                {prev.node_id === 'qa' ||
                prev.node_id === 'canvas_qa_smoke' ||
                prev.node_id === 'canvas_data_validator' ||
                prev.node_id === 'qa_automation' ||
                prev.node_id === 'coverage_verify'
                  ? 'QA FAIL'
                  : 'Reviewer REQUEST_CHANGES'}{' '}
                looped back to Builder
              </LoopbackRow>
            ) : null}
            <StageGroup
              stage={stage}
              mode={mode}
              open={open}
              onToggle={() => onToggle && onToggle(key, !open)}
              register={(node) => {
                if (node) nodeRefs.current[key] = node;
                else delete nodeRefs.current[key];
              }}
              events={ev.events}
              // node_id first: the UT flow runs TWO stages on mode 'qa' (qa_automation /
              // coverage_verify) — a mode-keyed lookup would show both cards the same section.
              memorySection={memory[stage.node_id] ?? memory[stage.mode]}
              stats={stage.session_id ? stageStats(stage, ev) : null}
              now={now}
              skill={skillsByNode[stage.node_id]}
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
