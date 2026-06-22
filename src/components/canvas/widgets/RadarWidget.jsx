const PALETTE = ['#6050DC', '#22c55e', '#f59e0b', '#06b6d4', '#ec4899', '#a855f7'];
const AXIS = '#94a3b8';
const GRID = '#e2e8f0';

const W = 360;
const H = 360;
const CX = W / 2;
const CY = H / 2;
const R = 120;
const RINGS = 5;

const isNum = (v) => Number.isFinite(v);

function polarPoint(index, count, radius) {
  const angle = -Math.PI / 2 + (index / count) * 2 * Math.PI;
  return [CX + radius * Math.cos(angle), CY + radius * Math.sin(angle)];
}

function pointsAttr(coords) {
  return coords.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}

export default function RadarWidget({ widget, rows }) {
  const cfg = widget.config || {};
  const data = Array.isArray(rows) ? rows : widget.data || [];

  const axisKey = cfg.axisKey || 'axis';
  const valueKey = cfg.valueKey || 'value';

  const axes = [];
  for (const row of data) {
    if (!row || typeof row !== 'object') continue;
    const label = row[axisKey];
    if (label == null) continue;
    const text = String(label);
    if (!axes.includes(text)) axes.push(text);
  }

  let seriesKeys = Array.isArray(cfg.seriesKeys)
    ? cfg.seriesKeys.filter((k) => typeof k === 'string' && k.length > 0)
    : [];

  if (seriesKeys.length === 0) {
    const sample = data.find((row) => row && typeof row === 'object') || {};
    if (Object.prototype.hasOwnProperty.call(sample, valueKey)) {
      seriesKeys = [valueKey];
    } else {
      const numeric = Object.keys(sample).find((k) => k !== axisKey && isNum(Number(sample[k])));
      seriesKeys = numeric ? [numeric] : [];
    }
  }

  const valueByAxis = (key) => {
    const map = new Map();
    for (const row of data) {
      if (!row || typeof row !== 'object') continue;
      const label = row[axisKey];
      if (label == null) continue;
      const v = Number(row[key]);
      map.set(String(label), isNum(v) ? v : 0);
    }
    return map;
  };

  const seriesData = seriesKeys.map((key) => ({ key, values: valueByAxis(key) }));

  let maxValue = 0;
  for (const s of seriesData) {
    for (const axis of axes) {
      const v = s.values.get(axis);
      if (isNum(v) && v > maxValue) maxValue = v;
    }
  }
  if (maxValue <= 0) maxValue = 1;

  if (axes.length < 3 || seriesData.length === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center text-slate-400">No data</div>
    );
  }

  const scale = (v) => (Math.max(0, isNum(v) ? v : 0) / maxValue) * R;

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        style={{ height: 'auto', display: 'block' }}
        role="img"
      >
        {Array.from({ length: RINGS }, (_, ring) => {
          const radius = (R * (ring + 1)) / RINGS;
          const coords = axes.map((_, i) => polarPoint(i, axes.length, radius));
          return (
            <polygon
              key={`ring-${ring}`}
              points={pointsAttr(coords)}
              fill="none"
              stroke={GRID}
              strokeWidth={1}
            />
          );
        })}

        {axes.map((axis, i) => {
          const [x, y] = polarPoint(i, axes.length, R);
          const [lx, ly] = polarPoint(i, axes.length, R + 18);
          const anchor = Math.abs(lx - CX) < 1 ? 'middle' : lx > CX ? 'start' : 'end';
          return (
            <g key={`spoke-${axis}-${i}`}>
              <line x1={CX} y1={CY} x2={x} y2={y} stroke={GRID} strokeWidth={1} />
              <text x={lx} y={ly} dy="0.32em" textAnchor={anchor} fontSize="11" fill={AXIS}>
                {axis}
              </text>
            </g>
          );
        })}

        {seriesData.map((s, si) => {
          const color = PALETTE[si % PALETTE.length];
          const coords = axes.map((axis, i) =>
            polarPoint(i, axes.length, scale(s.values.get(axis)))
          );
          return (
            <g key={`series-${s.key}-${si}`}>
              <polygon
                points={pointsAttr(coords)}
                fill={color}
                fillOpacity={0.2}
                stroke={color}
                strokeWidth={2}
                strokeLinejoin="round"
              />
              {coords.map(([x, y], i) => (
                <circle key={`dot-${i}`} cx={x} cy={y} r={3} fill={color}>
                  <title>{`${s.key} · ${axes[i]}: ${s.values.get(axes[i])}`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>

      {seriesData.length > 1 ? (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          {seriesData.map((s, si) => (
            <span
              key={`legend-${s.key}-${si}`}
              className="flex items-center gap-1.5 text-xs text-slate-500"
            >
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm"
                style={{ background: PALETTE[si % PALETTE.length] }}
              />
              {s.key}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
