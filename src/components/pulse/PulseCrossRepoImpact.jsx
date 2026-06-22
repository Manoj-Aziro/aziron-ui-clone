import { useMemo, useState } from 'react';
import { MousePointerClick, Radius, RotateCcw } from 'lucide-react';

import PulseImpactView from '@/components/pulse/PulseImpactView';
import { cn } from '@/lib/utils';

// ── Full-width cross-repo blast-radius section ───────────────────────────────
// HONESTY MANDATE: this view derives EVERY repo, symbol, route, edge and call-site
// from output.findings.cross_repo. There are NO hardcoded repos/symbols/routes/edges.
//   • no cross_repo (running, no output) → "Computing cross-repo impact…" state
//   • cross_repo present but cross_repo_impacts empty/absent → honest single-repo
//     PulseImpactView (the production replacement for the prototype's fabricated SVG)
//   • cross_repo_impacts.length > 0 → real multi-lane graph
//
// findings.cross_repo shape (serialized server-side from CodeImpactReport):
//   {
//     repo_full_name, index_status, max_depth,
//     changed_symbols: [{name, file, kind}],
//     served_routes: [string],
//     cross_repo_impacts: [{consumer_repo, via_routes:[string], calling_files:[string],
//                           tests_total:int, risk_level:string, linked:bool, indexed:bool}],
//     unlinked_dependencies: [{service, reason}]
//   }

const LANE_COLORS = [
  { stroke: '#10b981', fill: '#10b98122', text: 'text-emerald-600 dark:text-emerald-400' }, // changed-here lane
  { stroke: '#3b82f6', fill: '#3b82f622', text: 'text-sky-600 dark:text-sky-400' },
  { stroke: '#8b5cf6', fill: '#8b5cf622', text: 'text-violet-600 dark:text-violet-400' },
  { stroke: '#f59e0b', fill: '#f59e0b22', text: 'text-amber-600 dark:text-amber-400' },
  { stroke: '#ec4899', fill: '#ec489922', text: 'text-pink-600 dark:text-pink-400' },
];

const repoShort = (full) =>
  String(full || '')
    .split('/')
    .pop() || String(full || '');

// Build the lane/node/edge graph model purely from a cross_repo payload.
function buildGraph(cr) {
  const impacts = Array.isArray(cr?.cross_repo_impacts) ? cr.cross_repo_impacts : [];
  const changedSymbols = Array.isArray(cr?.changed_symbols) ? cr.changed_symbols : [];

  const LANE_W = 260;
  const LANE_GAP = 36;
  const LANE_TOP = 48;
  const NODE_H = 44;
  const NODE_GAP = 16;
  const NODE_PAD_X = 26;
  const NODE_W = LANE_W - NODE_PAD_X * 2;

  const lanes = [];
  const nodes = [];
  const edges = [];

  // Lane 0 — the changed repo ("changed here"), seeded by changed_symbols.
  const sourceLane = {
    id: 'src',
    repo: cr?.repo_full_name || 'this repository',
    role: 'changed here',
    x: 0,
    w: LANE_W,
    colorIdx: 0,
  };
  lanes.push(sourceLane);

  // Seed nodes from changed_symbols (label = name, sub = file). These are the symbols
  // a consumer can be wired to; the first one is the clickable "seed".
  const seedNodes = changedSymbols.length
    ? changedSymbols
    : // honest fallback: a single repo node if symbols weren't resolved but impacts exist
      [{ name: repoShort(cr?.repo_full_name) || 'changed code', file: '', kind: '' }];

  seedNodes.forEach((s, i) => {
    nodes.push({
      id: `src-${i}`,
      laneId: 'src',
      label: s.name || 'symbol',
      sub: s.file || s.kind || '',
      kind: s.kind || 'symbol',
      seed: i === 0,
      colorIdx: 0,
      x: sourceLane.x + NODE_PAD_X,
      y: LANE_TOP + i * (NODE_H + NODE_GAP),
      w: NODE_W,
      h: NODE_H,
    });
  });

  // One downstream lane per consumer repo.
  impacts.forEach((imp, li) => {
    const laneIdx = li + 1;
    const colorIdx = laneIdx % LANE_COLORS.length;
    const lane = {
      id: `c${li}`,
      repo: imp.consumer_repo || `consumer ${li + 1}`,
      role: 'downstream',
      x: laneIdx * (LANE_W + LANE_GAP),
      w: LANE_W,
      colorIdx,
      riskLevel: imp.risk_level || '',
      testsTotal: Number(imp.tests_total) || 0,
      linked: Boolean(imp.linked),
      indexed: Boolean(imp.indexed),
    };
    lanes.push(lane);

    // Downstream nodes: API routes (via_routes) and SDK call-sites (calling_files).
    const viaRoutes = Array.isArray(imp.via_routes) ? imp.via_routes : [];
    const callingFiles = Array.isArray(imp.calling_files) ? imp.calling_files : [];
    const items = [
      ...viaRoutes.map((r) => ({ label: r, sub: 'API route → handler', edgeType: 'route' })),
      ...callingFiles.map((f) => ({ label: repoShort(f), sub: f, edgeType: 'call' })),
    ];
    const list = items.length
      ? items
      : [{ label: repoShort(lane.repo), sub: 'consumer', edgeType: 'call' }];

    list.forEach((item, ni) => {
      const nodeId = `${lane.id}-${ni}`;
      nodes.push({
        id: nodeId,
        laneId: lane.id,
        label: item.label,
        sub: item.sub,
        kind: item.edgeType === 'route' ? 'route' : 'call-site',
        colorIdx,
        x: lane.x + NODE_PAD_X,
        y: LANE_TOP + ni * (NODE_H + NODE_GAP),
        w: NODE_W,
        h: NODE_H,
      });
      // edge from the seed symbol → this downstream node
      edges.push({
        id: `e-${nodeId}`,
        from: 'src-0',
        to: nodeId,
        type: item.edgeType,
      });
    });
  });

  // canvas height = tallest lane
  const maxNodesPerLane = lanes.reduce((max, lane) => {
    const n = nodes.filter((x) => x.laneId === lane.id).length;
    return Math.max(max, n);
  }, 1);
  const height = LANE_TOP + maxNodesPerLane * (NODE_H + NODE_GAP) + 12;
  const width = lanes.length * (LANE_W + LANE_GAP) - LANE_GAP;

  return { lanes, nodes, edges, width: Math.max(width, LANE_W), height, LANE_W };
}

function nodeCenter(n) {
  return { cx: n.x + n.w / 2, cy: n.y + n.h / 2, lx: n.x, rx: n.x + n.w };
}

export default function PulseCrossRepoImpact({ output = null, sessionActive = false }) {
  const cr = output?.findings?.cross_repo || null;
  const [activeRepo, setActiveRepo] = useState('all');
  const [traced, setTraced] = useState(false);

  const impacts = useMemo(
    () => (Array.isArray(cr?.cross_repo_impacts) ? cr.cross_repo_impacts : []),
    [cr]
  );
  const hasCrossRepo = impacts.length > 0;

  const graph = useMemo(() => (hasCrossRepo ? buildGraph(cr) : null), [cr, hasCrossRepo]);

  // Downstream call-sites (real): flat list of calling_files across all consumers.
  const callSites = useMemo(() => {
    const list = [];
    impacts.forEach((imp) => {
      (Array.isArray(imp.calling_files) ? imp.calling_files : []).forEach((f) => {
        list.push({ repo: imp.consumer_repo || '', file: f });
      });
    });
    return list;
  }, [impacts]);

  const repoCount = 1 + impacts.length;
  const callSiteCount = callSites.length;

  // ── State 1 · running, no impact computed yet ──
  if (!cr) {
    if (sessionActive && !output) {
      return (
        <div className="rounded-xl border bg-background p-4 shadow-sm">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            <Radius className="h-3.5 w-3.5 text-violet-500" />
            Cross-repo blast radius
          </div>
          <div className="mt-3 flex items-center gap-2.5 rounded-lg border bg-muted/20 p-4 text-[12.5px] text-muted-foreground">
            <span className="h-2 w-2 animate-pulse rounded-full bg-violet-500" />
            Computing cross-repo impact… the code-intelligence graph appears here once the index is
            ready.
          </div>
        </div>
      );
    }
    // completed run that produced no cross_repo block at all → honest single-repo view
    return (
      <div className="rounded-xl border bg-background p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          <Radius className="h-3.5 w-3.5 text-violet-500" />
          Cross-repo blast radius
        </div>
        <PulseImpactView output={output} />
      </div>
    );
  }

  // ── State 2 · honest single-repo (cross_repo present but no consumers) ──
  if (!hasCrossRepo) {
    return (
      <div className="rounded-xl border bg-background p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          <Radius className="h-3.5 w-3.5 text-violet-500" />
          Cross-repo blast radius
          <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-violet-700 dark:text-violet-300">
            Pulse only
          </span>
        </div>
        <PulseImpactView output={output} />
      </div>
    );
  }

  // ── State 3 · real multi-lane graph ──
  const lanesToShow =
    activeRepo === 'all'
      ? graph.lanes
      : graph.lanes.filter((l) => l.id === 'src' || l.repo === activeRepo);

  const visibleLaneIds = new Set(lanesToShow.map((l) => l.id));
  const nodesToShow = graph.nodes.filter((n) => visibleLaneIds.has(n.laneId));
  const visibleNodeIds = new Set(nodesToShow.map((n) => n.id));
  const edgesToShow = graph.edges.filter(
    (e) => visibleNodeIds.has(e.from) && visibleNodeIds.has(e.to)
  );

  const nodeById = new Map(nodesToShow.map((n) => [n.id, n]));

  return (
    <div className="overflow-hidden rounded-xl border bg-background shadow-sm">
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/20 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Radius className="h-4 w-4 text-violet-500" />
          <div>
            <div className="flex items-center gap-2 text-[14px] font-bold">
              Cross-repo blast radius
              <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                Pulse only
              </span>
            </div>
            <div className="text-[11px] text-muted-foreground">
              Code-intelligence impact graph — what the changed symbol can break beyond this repo.
            </div>
          </div>
        </div>
        {/* per-repo tab strip */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg border bg-background p-1">
          <button
            type="button"
            onClick={() => setActiveRepo('all')}
            className={cn(
              'rounded-md px-2.5 py-1 text-[11.5px] font-semibold',
              activeRepo === 'all'
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:bg-muted/40'
            )}
          >
            All repos
          </button>
          {impacts.map((imp) => (
            <button
              key={imp.consumer_repo}
              type="button"
              onClick={() => setActiveRepo(imp.consumer_repo)}
              className={cn(
                'rounded-md px-2.5 py-1 text-[11.5px] font-semibold',
                activeRepo === imp.consumer_repo
                  ? 'bg-muted text-foreground'
                  : 'text-muted-foreground hover:bg-muted/40'
              )}
              title={imp.consumer_repo}
            >
              {repoShort(imp.consumer_repo)}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_280px]">
        {/* ── graph ── */}
        <div className="relative overflow-x-auto border-b lg:border-b-0 lg:border-r">
          <svg
            viewBox={`0 0 ${graph.width} ${graph.height}`}
            className="block w-full"
            style={{ minHeight: 360 }}
            role="img"
            aria-label="Cross-repo impact graph"
          >
            {/* lane backgrounds + headers */}
            {lanesToShow.map((lane) => {
              const c = LANE_COLORS[lane.colorIdx] || LANE_COLORS[0];
              return (
                <g key={lane.id} data-repo={lane.repo}>
                  <rect
                    x={lane.x}
                    y={8}
                    width={lane.w}
                    height={graph.height - 16}
                    rx={12}
                    fill={c.fill}
                    stroke={c.stroke}
                    strokeOpacity={0.25}
                  />
                  <text x={lane.x + 14} y={28} fontSize={12} fontWeight={700} fill={c.stroke}>
                    {repoShort(lane.repo)}
                  </text>
                  <text
                    x={lane.x + lane.w - 12}
                    y={28}
                    fontSize={10}
                    textAnchor="end"
                    fill="currentColor"
                    className="text-muted-foreground"
                  >
                    {lane.role}
                  </text>
                </g>
              );
            })}

            {/* edges */}
            {edgesToShow.map((e) => {
              const from = nodeById.get(e.from);
              const to = nodeById.get(e.to);
              if (!from || !to) return null;
              const a = nodeCenter(from);
              const b = nodeCenter(to);
              const x1 = a.rx;
              const y1 = a.cy;
              const x2 = b.lx;
              const y2 = b.cy;
              const mx = (x1 + x2) / 2;
              const isRoute = e.type === 'route';
              return (
                <path
                  key={e.id}
                  d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke={isRoute ? '#3b82f6' : '#8b5cf6'}
                  strokeWidth={traced ? 2 : 1.5}
                  strokeOpacity={0.7}
                  strokeDasharray={isRoute ? '5 4' : undefined}
                />
              );
            })}

            {/* nodes */}
            {nodesToShow.map((n) => {
              const c = LANE_COLORS[n.colorIdx] || LANE_COLORS[0];
              const highlight = traced && (n.seed || n.laneId !== 'src');
              return (
                <g
                  key={n.id}
                  className={n.seed ? 'cursor-pointer' : undefined}
                  onClick={n.seed ? () => setTraced((v) => !v) : undefined}
                >
                  <rect
                    x={n.x}
                    y={n.y}
                    width={n.w}
                    height={n.h}
                    rx={9}
                    fill="var(--background, #fff)"
                    stroke={c.stroke}
                    strokeWidth={n.seed ? 2 : 1}
                    strokeOpacity={highlight || n.seed ? 0.9 : 0.5}
                  />
                  <text x={n.x + 12} y={n.y + 18} fontSize={11.5} fontWeight={700} fill={c.stroke}>
                    {n.label.length > 30 ? `${n.label.slice(0, 29)}…` : n.label}
                  </text>
                  {n.sub ? (
                    <text
                      x={n.x + 12}
                      y={n.y + 33}
                      fontSize={9.5}
                      fill="currentColor"
                      className="text-muted-foreground"
                    >
                      {n.sub.length > 36 ? `…${n.sub.slice(-35)}` : n.sub}
                      {n.seed ? ' · click to trace' : ''}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>

          {/* legend */}
          <div className="absolute bottom-2 left-3 flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-px w-4" style={{ background: '#8b5cf6' }} />
              SDK function call
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-px w-4" style={{ borderTop: '1px dashed #3b82f6' }} />
              API route → handler
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MousePointerClick className="h-3 w-3" />
              click the changed symbol
            </span>
          </div>
        </div>

        {/* ── readout rail ── */}
        <div className="p-4">
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            Blast radius
          </div>
          <div className="mb-3 flex items-end gap-2">
            <div className="font-mono text-[40px] font-black leading-none text-violet-600 dark:text-violet-400">
              {repoCount}
            </div>
            <div className="pb-1.5 text-xs text-muted-foreground">
              repos
              <br />
              <span className="font-mono text-foreground">{callSiteCount}</span> downstream
              call-sites
            </div>
          </div>
          <div className="mb-3 rounded-lg border bg-muted/20 p-2.5 text-[12px] leading-relaxed text-muted-foreground">
            {traced ? (
              <>
                <b className="text-rose-600 dark:text-rose-400">Blast radius traced.</b> A change to{' '}
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  {graph.nodes.find((n) => n.seed)?.label || 'this symbol'}
                </span>{' '}
                propagates across <b>{repoCount} repos</b> and <b>{callSiteCount} call-sites</b>.
              </>
            ) : (
              <>
                Click{' '}
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  {graph.nodes.find((n) => n.seed)?.label || 'the changed symbol'}
                </span>{' '}
                in the <b>{repoShort(cr.repo_full_name)}</b> lane to trace everything it can break
                downstream.
              </>
            )}
          </div>
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            Downstream call-sites
          </div>
          {callSiteCount ? (
            <ul className="space-y-1.5">
              {callSites.map((cs, i) => (
                <li
                  key={`${cs.repo}-${cs.file}-${i}`}
                  className="flex items-center gap-1.5 text-[11px]"
                >
                  <span className="h-1.5 w-1.5 flex-none rounded-full bg-violet-500" />
                  <span className="min-w-0 truncate font-mono text-[10.5px]" title={cs.file}>
                    {repoShort(cs.file)}
                  </span>
                  <span className="ml-auto flex-none text-[9.5px] text-muted-foreground">
                    {repoShort(cs.repo)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-[11px] text-muted-foreground">
              No direct call-sites resolved — impact is via routed contracts only.
            </p>
          )}
          <div className="my-3 border-t" />
          <button
            type="button"
            onClick={() => setTraced(false)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-[11.5px] font-semibold text-muted-foreground hover:bg-muted/40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset trace
          </button>
        </div>
      </div>
    </div>
  );
}
