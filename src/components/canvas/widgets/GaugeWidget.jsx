import { arc } from 'd3-shape';

const PALETTE = ['#6050DC', '#22c55e', '#f59e0b', '#06b6d4', '#ec4899', '#a855f7'];
const AXIS = '#94a3b8';
const GRID = '#e2e8f0';
const VALUE_TEXT = '#0f172a';

const TAU = Math.PI / 180;
const START = -90 * TAU;
const END = 90 * TAU;

function formatValue(n) {
  if (!Number.isFinite(n)) return '';
  const abs = Math.abs(n);
  if (abs >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (Number.isInteger(n)) return String(n);
  return n.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

function pickColor(value, thresholds, fallback) {
  if (!Array.isArray(thresholds) || thresholds.length === 0) return fallback;
  const sorted = thresholds
    .filter((t) => t && Number.isFinite(Number(t.value)) && t.color)
    .sort((a, b) => Number(a.value) - Number(b.value));
  let color = fallback;
  for (const t of sorted) {
    if (value >= Number(t.value)) color = t.color;
  }
  return color;
}

export default function GaugeWidget({ widget, rows }) {
  const cfg = widget.config || {};
  const data = Array.isArray(rows) ? rows : widget.data || [];

  const valueKey = cfg.valueKey || 'value';
  const min = Number.isFinite(Number(cfg.min)) ? Number(cfg.min) : 0;
  const maxRaw = Number.isFinite(Number(cfg.max)) ? Number(cfg.max) : 100;
  const max = maxRaw === min ? min + 1 : maxRaw;
  const unit = cfg.unit || '';

  const first = data && data.length ? data[0] : null;
  const raw = first ? Number(first[valueKey]) : NaN;

  if (!first || !Number.isFinite(raw)) {
    return (
      <div className="flex h-full min-h-[160px] w-full items-center justify-center text-sm text-slate-400">
        No data
      </div>
    );
  }

  const value = Math.max(min, Math.min(max, raw));
  const fraction = (value - min) / (max - min);
  const valueAngle = START + (END - START) * fraction;

  const W = 320;
  const H = 190;
  const innerRadius = 70;
  const outerRadius = 95;
  const cx = W / 2;
  const cy = 130;

  const trackArc = arc()
    .innerRadius(innerRadius)
    .outerRadius(outerRadius)
    .startAngle(START)
    .endAngle(END)
    .cornerRadius(outerRadius - innerRadius);

  const valueArc = arc()
    .innerRadius(innerRadius)
    .outerRadius(outerRadius)
    .startAngle(START)
    .endAngle(valueAngle)
    .cornerRadius(outerRadius - innerRadius);

  const accent = pickColor(value, cfg.thresholds, PALETTE[0]);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      style={{ height: 'auto', display: 'block' }}
      role="img"
      aria-label={`Gauge ${formatValue(value)}${unit}`}
    >
      <g transform={`translate(${cx},${cy})`}>
        <path d={trackArc()} fill={GRID} />
        {fraction > 0 ? (
          <path d={valueArc()} fill={accent}>
            <title>{`${formatValue(value)}${unit}`}</title>
          </path>
        ) : null}
      </g>
      <text
        x={cx - innerRadius - (outerRadius - innerRadius) / 2}
        y={cy + 18}
        textAnchor="middle"
        fontSize="11"
        fill={AXIS}
      >
        {formatValue(min)}
      </text>
      <text
        x={cx + innerRadius + (outerRadius - innerRadius) / 2}
        y={cy + 18}
        textAnchor="middle"
        fontSize="11"
        fill={AXIS}
      >
        {formatValue(max)}
      </text>
      <text x={cx} y={cy + 38} textAnchor="middle" fontSize="34" fontWeight="600" fill={VALUE_TEXT}>
        {formatValue(value)}
        {unit ? <tspan fontSize="18">{unit}</tspan> : null}
      </text>
    </svg>
  );
}
