// Helpers for the Pulse multi-mode flow builder: the flagship Auto-Fix preset and conversion from
// the backend flow graph ({entry, nodes:[{id,mode,...}], edges:[{from,to,condition}]}) into the
// @xyflow nodes/edges the shared FlowNodes canvas renders.

// The flagship rca → architect → coder → qa → reviewer graph with qa→coder and
// reviewer→coder loopbacks. Mirrors the backend BuiltinFixFlowGraph
// (flow_orchestrator.go) the Fix action dispatches.
export const AUTO_FIX_FLOW = {
  entry: 'rca',
  nodes: [
    { id: 'rca', mode: 'rca', label: 'RCA' },
    { id: 'architect', mode: 'architect', label: 'Architect' },
    { id: 'coder', mode: 'coder', label: 'Coder' },
    { id: 'qa', mode: 'qa', label: 'QA', on_fail: 'coder' },
    { id: 'reviewer', mode: 'reviewer', label: 'Reviewer', on_fail: 'coder' },
  ],
  edges: [
    { from: 'rca', to: 'architect', condition: 'always' },
    { from: 'architect', to: 'coder', condition: 'always' },
    { from: 'coder', to: 'qa', condition: 'always' },
    { from: 'qa', to: 'reviewer', condition: 'qa_pass' },
    { from: 'qa', to: 'coder', condition: 'qa_fail' },
    { from: 'reviewer', to: 'coder', condition: 'review_changes' },
  ],
};

// Map a backend flow_stage_run / session status to the Capitalized label the canvas CSS styles
// (data-status: Idle | Pending | Executing | Completed | Failed).
export function stageStatusLabel(status) {
  switch ((status || '').toLowerCase()) {
    case 'dispatched':
      return 'Pending';
    case 'running':
      return 'Executing';
    case 'completed':
      return 'Completed';
    case 'failed':
      return 'Failed';
    default:
      return 'Idle';
  }
}

// pulseGraphToReactFlow converts a backend graph into { nodes, edges } for <ReactFlow>. A simple
// layered left-to-right layout is computed by BFS depth from the entry node. Optional opts:
//   stageByNode    — { [nodeId]: stageRun } to drive per-node status badges (run detail view)
//   currentNodeId  — the run's current node, rendered Executing if its stage is not yet terminal
export function pulseGraphToReactFlow(graph, opts = {}) {
  const g = graph || {};
  const nodes = Array.isArray(g.nodes) ? g.nodes : [];
  const edges = Array.isArray(g.edges) ? g.edges : [];
  const { stageByNode = {}, currentNodeId = null } = opts;

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const entry = g.entry && byId.has(g.entry) ? g.entry : nodes[0]?.id;

  // Forward adjacency, ignoring loopback (qa_fail) edges so the layered layout stays a clean DAG.
  const forward = new Map(nodes.map((n) => [n.id, []]));
  for (const e of edges) {
    if (e.condition === 'qa_fail') continue;
    if (forward.has(e.from)) forward.get(e.from).push(e.to);
  }

  // BFS depth from entry; unreached nodes fall to the end in declaration order.
  const depth = new Map();
  if (entry) {
    const queue = [[entry, 0]];
    depth.set(entry, 0);
    while (queue.length) {
      const [id, d] = queue.shift();
      for (const next of forward.get(id) || []) {
        if (!depth.has(next)) {
          depth.set(next, d + 1);
          queue.push([next, d + 1]);
        }
      }
    }
  }
  let trailing = depth.size;
  nodes.forEach((n) => {
    if (!depth.has(n.id)) depth.set(n.id, trailing++);
  });

  // Lane assignment: multiple nodes at the same depth stack vertically.
  const laneAtDepth = new Map();
  const rfNodes = nodes.map((n) => {
    const d = depth.get(n.id) || 0;
    const lane = laneAtDepth.get(d) || 0;
    laneAtDepth.set(d, lane + 1);
    const stage = stageByNode[n.id];
    let statusLabel = stageStatusLabel(stage?.status);
    if (statusLabel === 'Pending' && currentNodeId === n.id) statusLabel = 'Executing';
    return {
      id: n.id,
      type: 'base-node',
      position: { x: d * 280, y: lane * 130 },
      data: {
        nodeType: `pulse_${n.mode}`,
        label: n.label || roleLabel(n.mode),
        status: statusLabel,
        showTargetHandle: n.id !== entry,
        showSourceHandle: true,
        isStarter: n.id === entry,
        sessionId: stage?.session_id || null,
      },
    };
  });

  const rfEdges = edges.map((e, i) => {
    const srcStage = stageByNode[e.from];
    const edgeStatus = srcStage?.status === 'completed' ? 'completed' : 'idle';
    return {
      id: `${e.from}-${e.to}-${e.condition || 'always'}-${i}`,
      source: e.from,
      target: e.to,
      sourceHandle: 'source',
      targetHandle: 'target',
      type: 'addable-edge',
      label:
        e.condition && e.condition !== 'always' ? e.condition.replace('qa_', 'qa ') : undefined,
      data: { status: edgeStatus },
    };
  });

  return { nodes: rfNodes, edges: rfEdges };
}

function roleLabel(mode) {
  const m = (mode || '').toLowerCase();
  return m ? m.charAt(0).toUpperCase() + m.slice(1) : 'Role';
}
