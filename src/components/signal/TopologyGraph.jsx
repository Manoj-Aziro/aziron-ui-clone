import { memo, useCallback, useMemo } from 'react';
import {
  BaseEdge,
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  getBezierPath,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useInternalNode,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { getEdgeParams } from './topologyFloating';

// TopologyGraph — the live service-dependency graph, rendered with React Flow
// (@xyflow/react, the same engine the flow-builder uses). The Go engine returns
// nodes already positioned by x/y and edges with provenance (source, observed,
// pinned, confidence, freshness) plus a live `impacted` flag; health is computed
// at read time (healthy | impacted | root). Nodes are health-colored cards with a
// liveness dot; edges are FLOATING — they anchor to the point on each node's
// border facing its peer, so lines connect cleanly to the cards and re-route as
// nodes are dragged (the fixed-offset hand-rolled SVG this replaced could not).

const KIND_ICON = { database: '🛢', cache: '▣', ingress: '⇅', worker: '⚙', service: '' };

// Health → card frame + fill. Literal hex so the graph reads the same in light
// and dark (a fixed palette); the surrounding chrome uses semantic tokens.
const HEALTH_STYLE = {
  root: { stroke: '#DC2626', fill: 'rgba(220,38,38,0.06)', text: '#B91C1C' },
  impacted: { stroke: '#F59E0B', fill: 'rgba(245,158,11,0.07)', text: '#B45309' },
  healthy: { stroke: '#BBF7D0', fill: 'rgba(22,163,74,0.05)', text: '#15803D' },
};

/**
 * edgeVisual — how one dependency edge is drawn, from fields the topology API
 * already serves per edge. Precedence, top wins:
 *   impacted   → amber dashed (suppression path)
 *   pinned     → solid + blue (operator-declared; engine normalizes pinned
 *                confidence to 1, so it also lands in the heavy tier)
 *   observed   → solid; inferred (neither) → dotted
 * Line weight/opacity encode the confidence tier so a decayed inference reads
 * faint-dotted while a ratified observed edge reads solid-heavy. Pure function,
 * exported for direct unit testing.
 */
export function edgeVisual(edge) {
  if (edge?.impacted) {
    return { stroke: '#F59E0B', strokeWidth: 2, strokeDasharray: '5 4', opacity: 0.9 };
  }
  const confidence = Number.isFinite(Number(edge?.confidence)) ? Number(edge.confidence) : 1;
  const tier =
    confidence >= 0.85
      ? { strokeWidth: 1.8, opacity: 0.8 }
      : confidence >= 0.6
        ? { strokeWidth: 1.4, opacity: 0.6 }
        : { strokeWidth: 1.1, opacity: 0.42 };
  if (edge?.pinned) {
    return { stroke: '#2563EB', ...tier, strokeDasharray: undefined };
  }
  return {
    stroke: '#94A3B8',
    ...tier,
    strokeDasharray: edge?.observed ? undefined : '2 4',
  };
}

function subLabel(node) {
  if (node.health === 'root') return `ROOT CAUSE · ${node.incident_id || ''}`.trim();
  if (node.health === 'impacted') return 'impacted · suppressing';
  const base = node.detail || node.kind || '';
  const icon = KIND_ICON[node.kind] || '';
  return `${base} ${icon}`.trim();
}

/**
 * buildTopologyFlow — map the API's nodes/edges to React Flow nodes/edges. Node
 * positions come straight from the engine's x/y layout; edges are typed
 * `floating` and styled by edgeVisual. Edges whose endpoints are not both
 * present are dropped (never draw a line to a missing node). Pure + exported.
 */
export function buildTopologyFlow(nodes = [], edges = []) {
  const rfNodes = nodes.map((n) => ({
    id: n.name,
    type: 'service',
    position: { x: Number(n.x) || 0, y: Number(n.y) || 0 },
    data: { ...n },
  }));
  const present = new Set(nodes.map((n) => n.name));
  const rfEdges = edges
    .filter((e) => present.has(e.service) && present.has(e.depends_on))
    .map((e, i) => {
      const v = edgeVisual(e);
      return {
        id: `${e.service}->${e.depends_on}-${i}`,
        source: e.service,
        target: e.depends_on,
        type: 'floating',
        style: {
          stroke: v.stroke,
          strokeWidth: v.strokeWidth,
          strokeDasharray: v.strokeDasharray,
          opacity: v.opacity,
        },
        markerEnd: { type: MarkerType.ArrowClosed, color: v.stroke, width: 14, height: 14 },
        data: { ...e },
      };
    });
  return { rfNodes, rfEdges };
}

const ServiceNode = memo(function ServiceNode({ data }) {
  const style = HEALTH_STYLE[data.health] || HEALTH_STYLE.healthy;
  return (
    <div
      className="relative rounded-[10px] px-3 py-1.5 text-center shadow-sm"
      style={{
        borderColor: style.stroke,
        background: style.fill,
        borderWidth: data.health === 'root' ? 2 : 1.5,
        borderStyle: 'solid',
        minWidth: 122,
      }}
    >
      {/* Hidden handles: floating edges compute their own anchor geometry, but
          React Flow still needs a handle on each node for edges to attach. */}
      <Handle type="target" position={Position.Left} style={{ opacity: 0 }} isConnectable={false} />
      <Handle type="source" position={Position.Right} style={{ opacity: 0 }} isConnectable={false} />
      {/* liveness dot: filled when observed up within the TTL, hollow when
          known-stale, nothing when no liveness source has reported. */}
      {data.live ? (
        <span
          title={`live — process observed up${data.last_seen ? ` (last seen ${data.last_seen})` : ''}`}
          style={{ position: 'absolute', top: 6, right: 6, width: 7, height: 7, borderRadius: '9999px', background: '#10B981' }}
        />
      ) : data.last_seen ? (
        <span
          title={`stale — last seen ${data.last_seen}`}
          style={{ position: 'absolute', top: 6, right: 6, width: 7, height: 7, borderRadius: '9999px', border: '1px solid #9CA3AF' }}
        />
      ) : null}
      <div className="font-mono text-[11px] font-bold text-foreground">{data.name}</div>
      <div className="text-[9px] font-semibold" style={{ color: style.text }}>
        {subLabel(data)}
      </div>
    </div>
  );
});

function FloatingEdge({ id, source, target, markerEnd, style }) {
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);
  if (!sourceNode || !targetNode) return null;
  const { sx, sy, tx, ty, sourcePos, targetPos } = getEdgeParams(sourceNode, targetNode);
  const [path] = getBezierPath({
    sourceX: sx,
    sourceY: sy,
    sourcePosition: sourcePos,
    targetPosition: targetPos,
    targetX: tx,
    targetY: ty,
  });
  return <BaseEdge id={id} path={path} markerEnd={markerEnd} style={style} />;
}

const nodeTypes = { service: ServiceNode };
const edgeTypes = { floating: FloatingEdge };

export default function TopologyGraph({ nodes = [], edges = [], onNodeClick }) {
  const { rfNodes, rfEdges } = useMemo(() => buildTopologyFlow(nodes, edges), [nodes, edges]);

  const handleNodeClick = useCallback(
    (_event, node) => {
      if (node?.data?.incident_id) onNodeClick?.(node.data.incident_id);
    },
    [onNodeClick]
  );

  return (
    <div className="w-full">
      <div className="h-[600px] w-full overflow-hidden rounded-lg border border-border bg-background">
        <ReactFlowProvider>
          <ReactFlow
            nodes={rfNodes}
            edges={rfEdges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            connectionMode={ConnectionMode.Loose}
            onNodeClick={handleNodeClick}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            minZoom={0.2}
            nodesConnectable={false}
            elementsSelectable={false}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1} />
            <Controls showInteractive={false} />
          </ReactFlow>
        </ReactFlowProvider>
      </div>

      {/* legend — health/liveness swatches + edge encodings */}
      <div className="mt-3 flex flex-wrap items-center gap-4 px-1 text-[11px] text-muted-foreground">
        <LegendSwatch color="#DC2626" fill="rgba(220,38,38,0.06)" label="root cause" />
        <LegendSwatch color="#F59E0B" fill="rgba(245,158,11,0.07)" label="impacted (suppression path)" />
        <LegendSwatch color="#BBF7D0" fill="rgba(22,163,74,0.05)" label="healthy" />
        <span className="inline-flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden>
            <circle cx="5" cy="5" r="3.5" fill="#10B981" />
          </svg>
          live (process observed up)
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-4 px-1 text-[11px] text-muted-foreground">
        <LegendLine color="#2563EB" label="pinned" />
        <LegendLine color="#94A3B8" label="observed" />
        <LegendLine color="#94A3B8" dash="2 4" label="inferred (dotted)" />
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

function LegendLine({ color, dash, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="22" height="8" aria-hidden>
        <line x1="0" y1="4" x2="22" y2="4" stroke={color} strokeWidth="1.6" strokeDasharray={dash} />
      </svg>
      {label}
    </span>
  );
}
