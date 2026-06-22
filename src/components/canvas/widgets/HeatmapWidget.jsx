import { useMemo } from 'react';
import { scaleBand } from 'd3-scale';

const PALETTE = ['#6050DC', '#22c55e', '#f59e0b', '#06b6d4', '#ec4899', '#a855f7'];
const AXIS = '#94a3b8';
const GRID = '#e2e8f0';
const LOW = '#eef0ff';
const HIGH = '#6050DC';

function hexToRgb(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(hex || ''));
  if (!m) return { r: 99, g: 102, b: 241 };
  return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
}

function lerpColor(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  const r = clamp(ca.r + (cb.r - ca.r) * t);
  const g = clamp(ca.g + (cb.g - ca.g) * t);
  const bl = clamp(ca.b + (cb.b - ca.b) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

export default function HeatmapWidget({ widget, rows }) {
  const cfg = widget.config || {};
  const xKey = cfg.xKey || 'x';
  const yKey = cfg.yKey || 'y';
  const valueKey = cfg.valueKey || 'value';
  const data = Array.isArray(rows) ? rows : widget.data || [];

  const model = useMemo(() => {
    const xValues = [];
    const yValues = [];
    const seenX = new Set();
    const seenY = new Set();
    const cells = [];
    let lo = Infinity;
    let hi = -Infinity;

    for (const row of data) {
      if (!row || typeof row !== 'object') continue;
      const xv = row[xKey];
      const yv = row[yKey];
      if (xv == null || yv == null) continue;
      const xs = String(xv);
      const ys = String(yv);
      if (!seenX.has(xs)) {
        seenX.add(xs);
        xValues.push(xs);
      }
      if (!seenY.has(ys)) {
        seenY.add(ys);
        yValues.push(ys);
      }
      const value = Number(row[valueKey]);
      if (!Number.isFinite(value)) continue;
      if (value < lo) lo = value;
      if (value > hi) hi = value;
      cells.push({ x: xs, y: ys, value });
    }

    return { xValues, yValues, cells, lo, hi };
  }, [data, xKey, yKey, valueKey]);

  if (!model.cells.length || !model.xValues.length || !model.yValues.length) {
    return (
      <div className="flex h-full min-h-[160px] w-full items-center justify-center text-sm text-slate-400">
        No data
      </div>
    );
  }

  const W = 640;
  const H = 320;
  const rotateX = model.xValues.length > 8;
  const m = { top: 12, right: 16, bottom: rotateX ? 64 : 36, left: 84 };
  const iw = W - m.left - m.right;
  const ih = H - m.top - m.bottom;

  const xs = scaleBand().domain(model.xValues).range([0, iw]).padding(0.06);
  const ys = scaleBand().domain(model.yValues).range([0, ih]).padding(0.06);

  const lo = model.lo;
  const hi = model.hi;
  const span = hi - lo;

  const colorFor = (value) => {
    const t = span > 0 ? (value - lo) / span : 1;
    return lerpColor(LOW, HIGH, t);
  };

  const everyY = Math.max(1, Math.ceil(model.yValues.length / 16));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      style={{ height: 'auto', display: 'block' }}
      role="img"
      aria-label="Heatmap"
    >
      <g transform={`translate(${m.left},${m.top})`}>
        {model.cells.map((cell, i) => {
          const cx = xs(cell.x);
          const cy = ys(cell.y);
          if (cx == null || cy == null) return null;
          return (
            <rect
              key={i}
              x={cx}
              y={cy}
              width={xs.bandwidth()}
              height={ys.bandwidth()}
              rx={2}
              fill={colorFor(cell.value)}
              stroke={GRID}
              strokeWidth={0.5}
            >
              <title>{`${cell.x} / ${cell.y}: ${cell.value}`}</title>
            </rect>
          );
        })}
        {model.yValues.map((yv, i) =>
          i % everyY === 0 ? (
            <text
              key={yv}
              x={-8}
              y={(ys(yv) || 0) + ys.bandwidth() / 2}
              dy="0.32em"
              textAnchor="end"
              fontSize="10"
              fill={AXIS}
            >
              {yv}
            </text>
          ) : null
        )}
        {model.xValues.map((xv) => {
          const cx = (xs(xv) || 0) + xs.bandwidth() / 2;
          return (
            <text
              key={xv}
              x={rotateX ? 0 : cx}
              y={rotateX ? 0 : ih + 16}
              dy={rotateX ? '0.32em' : 0}
              textAnchor={rotateX ? 'end' : 'middle'}
              fontSize="10"
              fill={AXIS}
              transform={rotateX ? `translate(${cx},${ih + 12}) rotate(-45)` : undefined}
            >
              {xv}
            </text>
          );
        })}
      </g>
    </svg>
  );
}
