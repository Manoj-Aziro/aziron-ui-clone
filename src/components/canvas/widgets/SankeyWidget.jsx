import { sankey, sankeyLinkHorizontal } from 'd3-sankey';

const PALETTE = ['#6050DC', '#22c55e', '#f59e0b', '#06b6d4', '#ec4899', '#a855f7'];
const AXIS = '#94a3b8';

export default function SankeyWidget({ widget, rows }) {
  const cfg = widget.config || {};
  const sourceKey = cfg.sourceKey || 'source';
  const targetKey = cfg.targetKey || 'target';
  const valueKey = cfg.valueKey || 'value';
  const data = Array.isArray(rows) ? rows : widget.data || [];

  const W = 640;
  const H = 320;
  const m = { top: 8, right: 8, bottom: 8, left: 8 };
  const iw = W - m.left - m.right;
  const ih = H - m.top - m.bottom;

  const empty = (
    <div className="flex h-full min-h-[160px] w-full items-center justify-center text-sm text-slate-400">
      No data
    </div>
  );

  if (!Array.isArray(data) || data.length === 0) {
    return empty;
  }

  const nameToIndex = new Map();
  const nodes = [];
  const indexOf = (name) => {
    if (!nameToIndex.has(name)) {
      nameToIndex.set(name, nodes.length);
      nodes.push({ name });
    }
    return nameToIndex.get(name);
  };

  const links = [];
  for (const row of data) {
    if (!row) continue;
    const sName = row[sourceKey];
    const tName = row[targetKey];
    if (sName == null || tName == null) continue;
    const s = String(sName);
    const t = String(tName);
    if (s === t) continue;
    const v = Number(row[valueKey]);
    if (!Number.isFinite(v) || v <= 0) continue;
    links.push({ source: indexOf(s), target: indexOf(t), value: v });
  }

  if (nodes.length === 0 || links.length === 0) {
    return empty;
  }

  let layout;
  try {
    layout = sankey()
      .nodeWidth(14)
      .nodePadding(12)
      .extent([
        [1, 1],
        [iw - 1, ih - 1],
      ])({ nodes: nodes.map((n) => ({ ...n })), links: links.map((l) => ({ ...l })) });
  } catch (e) {
    return empty;
  }

  if (!layout || !layout.nodes || !layout.links) {
    return empty;
  }

  const colorFor = (i) => PALETTE[i % PALETTE.length];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      style={{ height: 'auto', display: 'block' }}
      role="img"
    >
      <g transform={`translate(${m.left},${m.top})`}>
        <g fill="none">
          {layout.links.map((link, i) => (
            <path
              key={i}
              d={sankeyLinkHorizontal()(link)}
              stroke={colorFor(link.source.index)}
              strokeOpacity={0.4}
              strokeWidth={Math.max(1, link.width)}
            >
              <title>{`${link.source.name} → ${link.target.name}: ${link.value}`}</title>
            </path>
          ))}
        </g>
        <g>
          {layout.nodes.map((node, i) => {
            const x0 = node.x0;
            const x1 = node.x1;
            const y0 = node.y0;
            const y1 = node.y1;
            const nodeW = Math.max(0, x1 - x0);
            const nodeH = Math.max(0, y1 - y0);
            const labelLeft = x0 < iw / 2;
            return (
              <g key={i}>
                <rect x={x0} y={y0} width={nodeW} height={nodeH} fill={colorFor(i)} rx={2}>
                  <title>{`${node.name}: ${node.value}`}</title>
                </rect>
                <text
                  x={labelLeft ? x1 + 6 : x0 - 6}
                  y={(y0 + y1) / 2}
                  dy="0.32em"
                  textAnchor={labelLeft ? 'start' : 'end'}
                  fontSize="11"
                  fill={AXIS}
                >
                  {node.name}
                </text>
              </g>
            );
          })}
        </g>
      </g>
    </svg>
  );
}
