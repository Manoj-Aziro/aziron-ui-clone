import { scaleLinear, scaleSqrt } from 'd3-scale';
import { extent, max, min } from 'd3-array';

const PALETTE = ['#6050DC', '#22c55e', '#f59e0b', '#06b6d4', '#ec4899', '#a855f7'];
const AXIS = '#94a3b8';
const GRID = '#e2e8f0';

export default function ScatterWidget({ widget, rows }) {
  const cfg = widget.config || {};
  const data = Array.isArray(rows) ? rows : widget.data || [];

  const xKey = cfg.xKey || 'x';
  const yKey = cfg.yKey || 'y';
  const sizeKey = cfg.sizeKey;
  const groupKey = cfg.groupKey;

  const points = data
    .map((d) => ({
      x: Number(d[xKey]),
      y: Number(d[yKey]),
      size: sizeKey != null ? Number(d[sizeKey]) : null,
      group: groupKey != null ? d[groupKey] : null,
    }))
    .filter((d) => Number.isFinite(d.x) && Number.isFinite(d.y));

  if (points.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center text-slate-400">No data</div>
    );
  }

  const W = 640;
  const H = 320;
  const m = { top: 16, right: 16, bottom: 44, left: 52 };
  const iw = W - m.left - m.right;
  const ih = H - m.top - m.bottom;

  const xs = scaleLinear()
    .domain(extent(points, (d) => d.x))
    .nice()
    .range([0, iw]);
  const ys = scaleLinear()
    .domain(extent(points, (d) => d.y))
    .nice()
    .range([ih, 0]);

  let radius = () => 5;
  if (sizeKey != null) {
    const sizes = points.map((d) => d.size).filter((v) => Number.isFinite(v));
    if (sizes.length) {
      const rs = scaleSqrt()
        .domain([Math.max(0, min(sizes)), max(sizes)])
        .range([3, 16]);
      radius = (d) => (Number.isFinite(d.size) ? rs(d.size) : 3);
    }
  }

  const groups = groupKey != null ? Array.from(new Set(points.map((d) => d.group))) : [];
  const colorFor = (d) => {
    if (groupKey == null) return PALETTE[0];
    const idx = groups.indexOf(d.group);
    return PALETTE[idx % PALETTE.length];
  };

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      style={{ height: 'auto', display: 'block' }}
      role="img"
    >
      <g transform={`translate(${m.left},${m.top})`}>
        {ys.ticks(5).map((t) => (
          <g key={t} transform={`translate(0,${ys(t)})`}>
            <line x2={iw} stroke={GRID} />
            <text x={-8} dy="0.32em" textAnchor="end" fontSize="11" fill={AXIS}>
              {t}
            </text>
          </g>
        ))}
        {xs.ticks(5).map((t) => (
          <g key={t} transform={`translate(${xs(t)},0)`}>
            <line y1={ih} y2={ih + 6} stroke={GRID} />
            <text y={ih + 20} textAnchor="middle" fontSize="11" fill={AXIS}>
              {t}
            </text>
          </g>
        ))}
        <line x1={0} x2={iw} y1={ih} y2={ih} stroke={GRID} />
        <text x={iw / 2} y={ih + 38} textAnchor="middle" fontSize="12" fill={AXIS}>
          {xKey}
        </text>
        <text
          transform={`translate(${-40},${ih / 2}) rotate(-90)`}
          textAnchor="middle"
          fontSize="12"
          fill={AXIS}
        >
          {yKey}
        </text>
        {points.map((d, i) => (
          <circle
            key={i}
            cx={xs(d.x)}
            cy={ys(d.y)}
            r={radius(d)}
            fill={colorFor(d)}
            fillOpacity={0.7}
            stroke={colorFor(d)}
            strokeWidth={0.75}
          >
            <title>{groupKey != null ? `${d.group}: ${d.x}, ${d.y}` : `${d.x}, ${d.y}`}</title>
          </circle>
        ))}
        {groupKey != null &&
          groups.map((g, i) => (
            <g key={i} transform={`translate(${i * 110},${-2})`}>
              <circle cx={6} cy={6} r={5} fill={PALETTE[i % PALETTE.length]} fillOpacity={0.7} />
              <text x={16} y={6} dy="0.32em" fontSize="11" fill={AXIS}>
                {String(g)}
              </text>
            </g>
          ))}
      </g>
    </svg>
  );
}
