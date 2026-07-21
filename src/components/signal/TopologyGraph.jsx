import { useMemo } from 'react';

import { cn } from '@/lib/utils';

// TopologyGraph — the live service-dependency graph from the Topology view of the
// prototype (aziron-signal/web/index.html #view-topology). The Go engine returns
// nodes already positioned by x/y and edges with an `impacted` flag; health is
// computed at read time (healthy | impacted | root). We render an SVG identical in
// behavior to the prototype: rounded node cards colored by health, curved
// dependency edges (bad edges tinted + arrow-headed), and a click-to-incident on
// any node carrying an incident_id.
//
// Node/edge geometry mirrors the prototype exactly: node card is 52px tall, width
// scales with the label, edges anchor at the node's vertical middle and are drawn
// as a cubic bezier between dependent → dependency.

const NODE_HEIGHT = 52;
const KIND_ICON = { database: '🛢', cache: '▣', ingress: '⇅', worker: '⚙', service: '' };

// Health → card frame + fill. Kept as literal hex so the graph reads the same in
// light and dark (the prototype's fixed palette); the surrounding chrome uses
// semantic tokens.
const HEALTH_STYLE = {
  root: { stroke: '#DC2626', fill: 'rgba(220,38,38,0.06)', text: '#B91C1C' },
  impacted: { stroke: '#F59E0B', fill: 'rgba(245,158,11,0.07)', text: '#B45309' },
  healthy: { stroke: '#BBF7D0', fill: 'rgba(22,163,74,0.05)', text: '#15803D' },
};

function nodeWidth(name) {
  return Math.max(120, String(name || '').length * 8 + 30);
}

/**
 * edgeVisual — how one dependency edge is drawn, from fields the topology API
 * already serves per edge. Precedence, top wins:
 *   impacted   → amber dashed (unchanged product meaning: suppression path)
 *   pinned     → solid + anchor glyph (operator-declared; engine normalizes
 *                pinned confidence to 1, so it also lands in the heavy tier)
 *   observed   → solid;  inferred (neither) → dotted
 * Line weight/opacity encode the confidence tier so a decayed inference reads
 * faint-dotted while a ratified Atlas edge reads solid-heavy — scannable
 * without a tooltip. Pure function, exported for direct unit testing.
 */
export function edgeVisual(edge) {
  if (edge?.impacted) {
    return {
      stroke: '#F59E0B',
      strokeWidth: 2,
      strokeDasharray: '5 4',
      opacity: 0.9,
      anchor: false,
    };
  }
  const confidence = Number.isFinite(Number(edge?.confidence)) ? Number(edge.confidence) : 1;
  const tier =
    confidence >= 0.85
      ? { strokeWidth: 1.8, opacity: 0.75 }
      : confidence >= 0.6
        ? { strokeWidth: 1.4, opacity: 0.55 }
        : { strokeWidth: 1.1, opacity: 0.38 };
  if (edge?.pinned) {
    return { stroke: '#2563EB', ...tier, strokeDasharray: undefined, anchor: true };
  }
  return {
    stroke: '#CBD5E1',
    ...tier,
    strokeDasharray: edge?.observed ? undefined : '1.5 3.5',
    anchor: false,
  };
}

function subLabel(node) {
  if (node.health === 'root') return `ROOT CAUSE · ${node.incident_id || ''}`.trim();
  if (node.health === 'impacted') return 'impacted · suppressing';
  const base = node.detail || node.kind || '';
  const icon = KIND_ICON[node.kind] || '';
  return `${base} ${icon}`.trim();
}

export default function TopologyGraph({ nodes = [], edges = [], onNodeClick }) {
  // Index node positions by name so edges can anchor to their endpoints — the
  // exact lookup the prototype builds before drawing paths.
  const pos = useMemo(() => {
    const map = {};
    nodes.forEach((n) => {
      map[n.name] = { x: n.x || 100, y: n.y || 100 };
    });
    return map;
  }, [nodes]);

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox="0 0 860 560"
        className="h-auto w-full min-w-[640px]"
        role="img"
        aria-label="Service dependency topology"
      >
        <defs>
          <marker
            id="signal-topo-arrow"
            markerWidth="7"
            markerHeight="7"
            refX="6"
            refY="3.5"
            orient="auto"
          >
            <path d="M0,0 L7,3.5 L0,7 Z" fill="#CBD5E1" />
          </marker>
        </defs>

        {/* edges first, so nodes paint on top */}
        <g>
          {edges.map((e, i) => {
            const a = pos[e.service];
            const b = pos[e.depends_on];
            if (!a || !b) return null;
            const ax = a.x + 70;
            const ay = a.y + NODE_HEIGHT / 2;
            const bx = b.x + 70;
            const by = b.y + NODE_HEIGHT / 2;
            const d = `M${ax} ${ay} C ${(ax + bx) / 2} ${ay}, ${(ax + bx) / 2} ${by}, ${bx} ${by}`;
            const visual = edgeVisual(e);
            // The cubic's midpoint (t=0.5) with these symmetric control points
            // is exactly the average of the endpoints — no bezier math needed
            // to place the pinned anchor glyph.
            const midX = (ax + bx) / 2;
            const midY = (ay + by) / 2;
            return (
              <g key={`${e.service}->${e.depends_on}-${i}`}>
                <path
                  d={d}
                  fill="none"
                  stroke={visual.stroke}
                  strokeWidth={visual.strokeWidth}
                  strokeDasharray={visual.strokeDasharray}
                  markerEnd="url(#signal-topo-arrow)"
                  opacity={visual.opacity}
                />
                {visual.anchor ? (
                  <rect
                    x={midX - 3}
                    y={midY - 3}
                    width={6}
                    height={6}
                    transform={`rotate(45 ${midX} ${midY})`}
                    fill="#2563EB"
                    data-testid="pinned-anchor"
                  >
                    <title>pinned edge — operator-declared, never decays</title>
                  </rect>
                ) : null}
              </g>
            );
          })}
        </g>

        {/* nodes */}
        <g>
          {nodes.map((n) => {
            const w = nodeWidth(n.name);
            const style = HEALTH_STYLE[n.health] || HEALTH_STYLE.healthy;
            const clickable = Boolean(n.incident_id);
            return (
              <g
                key={n.name}
                className={cn(clickable && 'cursor-pointer')}
                onClick={clickable ? () => onNodeClick?.(n.incident_id) : undefined}
                role={clickable ? 'button' : undefined}
                tabIndex={clickable ? 0 : undefined}
                onKeyDown={
                  clickable
                    ? (event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onNodeClick?.(n.incident_id);
                        }
                      }
                    : undefined
                }
              >
                <rect
                  x={n.x}
                  y={n.y}
                  width={w}
                  height={NODE_HEIGHT}
                  rx={10}
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeWidth={n.health === 'root' ? 2 : 1.5}
                />
                <text
                  x={n.x + w / 2}
                  y={n.y + 22}
                  textAnchor="middle"
                  className="fill-foreground font-mono text-[10.5px] font-bold"
                >
                  {n.name}
                </text>
                <text
                  x={n.x + w / 2}
                  y={n.y + 38}
                  textAnchor="middle"
                  className="text-[8.5px] font-semibold"
                  fill={style.text}
                >
                  {subLabel(n)}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {/* legend — mirrors the prototype's swatch row */}
      <div className="mt-3 flex flex-wrap items-center gap-4 px-1 text-[11px] text-muted-foreground">
        <LegendSwatch color="#DC2626" fill="rgba(220,38,38,0.06)" label="root cause" />
        <LegendSwatch
          color="#F59E0B"
          fill="rgba(245,158,11,0.07)"
          label="impacted (suppression path)"
        />
        <LegendSwatch color="#BBF7D0" fill="rgba(22,163,74,0.05)" label="healthy" />
      </div>
      {/* edge legend — the encodings edgeVisual() draws */}
      <div className="mt-1.5 flex flex-wrap items-center gap-4 px-1 text-[11px] text-muted-foreground">
        <LegendLine color="#2563EB" showAnchor label="pinned (anchored)" />
        <LegendLine color="#CBD5E1" label="observed" />
        <LegendLine color="#CBD5E1" dash="1.5 3.5" label="inferred (dotted)" />
        <LegendLine color="#F59E0B" dash="5 4" label="impacted (suppression path)" />
        <span className="text-[10px]">line weight = edge confidence</span>
      </div>
    </div>
  );
}

function LegendSwatch({ color, fill, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className="inline-block h-3 w-3 rounded-[3px] border"
        style={{ borderColor: color, background: fill }}
      />
      {label}
    </span>
  );
}

function LegendLine({ color, dash, showAnchor = false, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="22" height="8" aria-hidden>
        <line
          x1="0"
          y1="4"
          x2="22"
          y2="4"
          stroke={color}
          strokeWidth="1.6"
          strokeDasharray={dash}
        />
        {showAnchor ? (
          <rect x="8" y="1" width="5" height="5" transform="rotate(45 10.5 3.5)" fill={color} />
        ) : null}
      </svg>
      {label}
    </span>
  );
}
