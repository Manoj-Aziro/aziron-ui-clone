import { Code2, Compass, FlaskConical, Gauge, Microscope, ShieldCheck } from 'lucide-react';

// Canonical fallback pipeline order + per-mode glyph. Backend graph nodes override this where a
// flow definition exposes graph data.
export const FLOW_PIPELINE = [
  { mode: 'rca', label: 'RCA', sub: 'root cause', Icon: Microscope, tone: 'text-amber-500' },
  { mode: 'architect', label: 'Architect', sub: 'plan', Icon: Compass, tone: 'text-indigo-500' },
  { mode: 'coder', label: 'Coder', sub: 'implement', Icon: Code2, tone: 'text-sky-500' },
  { mode: 'qa', label: 'QA', sub: 'test', Icon: FlaskConical, tone: 'text-emerald-500' },
  {
    mode: 'reviewer',
    label: 'Reviewer',
    sub: 'verdict + PR',
    Icon: ShieldCheck,
    tone: 'text-violet-500',
  },
];

const ACTIVE = new Set(['running', 'dispatched', 'queued']);
export const LOOP_EDGE_LABEL = { reviewer: 'request changes', qa: 'qa fail' };
const EDGE_CONDITION_LABEL = {
  qa_fail: 'qa fail',
  review_changes: 'request changes',
  data_error: 'data fail',
  always: 'loop',
};

function titleize(value) {
  return String(value || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

// UT fix-flow nodes (dispatched from a test run): both run as mode 'qa', so without a node-id
// entry the stepper/mini-map would render two identical "QA" steps. Keyed by node_id; mirrors
// UT_NODE in PulseFlowTimeline.
const NODE_PIPELINE = {
  qa_automation: {
    label: 'QA Automation',
    sub: 'coverage triage',
    Icon: FlaskConical,
    tone: 'text-emerald-500',
  },
  coverage_verify: {
    label: 'Coverage Verify',
    sub: 'rerun · pass/fail',
    Icon: Gauge,
    tone: 'text-teal-500',
  },
};

export function buildFlowPipeline(graphNodes = []) {
  if (!Array.isArray(graphNodes) || graphNodes.length === 0) return FLOW_PIPELINE;
  return graphNodes.map((node) => {
    const id = node.id || node.mode;
    const nodeBase = NODE_PIPELINE[id];
    const base = FLOW_PIPELINE.find((p) => p.mode === id || p.mode === node.mode);
    return {
      mode: id,
      label: nodeBase?.label || node.label || base?.label || titleize(node.mode || id),
      sub: nodeBase?.sub || base?.sub || titleize(node.mode || 'stage').toLowerCase(),
      Icon: nodeBase?.Icon || base?.Icon || Code2,
      tone: nodeBase?.tone || base?.tone || 'text-muted-foreground',
    };
  });
}

export function buildLoopEdgeLabel(graphEdges = []) {
  if (!Array.isArray(graphEdges) || graphEdges.length === 0) return LOOP_EDGE_LABEL;
  return graphEdges.reduce((acc, edge) => {
    const from = edge.from || edge.source;
    const condition = String(edge.condition || '').toLowerCase();
    if (!from || condition === 'always') return acc;
    return {
      ...acc,
      [from]: EDGE_CONDITION_LABEL[condition] || titleize(condition || 'loop').toLowerCase(),
    };
  }, {});
}

// Each pipeline item carries a stable identity in `p.mode` (the fix-flow modes rca/architect/etc.,
// or for Canvas the per-node ids canvas_datasource/canvas_coder/etc.).
const stageKey = (stage, matchKey) => stage?.[matchKey];

export function derivePipelineState(
  pipeline,
  { stages, runStatus = '', currentNodeId = '', matchKey = 'mode' } = {}
) {
  const lcRun = String(runStatus).toLowerCase();
  if (Array.isArray(stages) && stages.length) {
    return pipeline.map((p) => {
      const attempts = stages.filter((s) => stageKey(s, matchKey) === p.mode);
      const latest = attempts[attempts.length - 1];
      const st = String(latest?.status || '').toLowerCase();
      return {
        ...p,
        attempts: attempts.length,
        status: !latest ? 'pending' : ACTIVE.has(st) ? 'running' : st || 'pending',
      };
    });
  }
  const curIdx = pipeline.findIndex((p) => p.mode === currentNodeId);
  return pipeline.map((p, i) => {
    let status = 'pending';
    if (lcRun === 'completed') status = 'completed';
    else if (curIdx >= 0 && i < curIdx) status = 'completed';
    else if (curIdx >= 0 && i === curIdx)
      status = lcRun === 'failed' ? 'failed' : lcRun === 'cancelled' ? 'cancelled' : 'running';
    return { ...p, attempts: 1, status };
  });
}

export function deriveLoopArcs(
  pipeline,
  stages = [],
  { matchKey = 'mode', loopEdgeLabel = LOOP_EDGE_LABEL } = {}
) {
  const pos = new Map(pipeline.map((p, i) => [p.mode, i]));
  const arcs = new Map();
  for (let i = 1; i < stages.length; i += 1) {
    const prevKey = stageKey(stages[i - 1], matchKey);
    const curKey = stageKey(stages[i], matchKey);
    if (!pos.has(prevKey) || !pos.has(curKey)) continue;
    if (pos.get(curKey) > pos.get(prevKey)) continue;
    const key = `${prevKey}->${curKey}`;
    const entry = arcs.get(key) || {
      from: prevKey,
      to: curKey,
      count: 0,
      live: false,
      label: loopEdgeLabel[prevKey] || 'loop',
    };
    entry.count += 1;
    entry.live = ACTIVE.has(String(stages[i].status).toLowerCase());
    arcs.set(key, entry);
  }
  return [...arcs.values()];
}
