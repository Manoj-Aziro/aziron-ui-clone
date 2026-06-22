import { Card, CardContent } from '@/components/ui/card';

const PALETTE = ['#6050DC', '#22c55e', '#f59e0b', '#06b6d4', '#ec4899', '#a855f7'];

function isFinef(n) {
  return Number.isFinite(n);
}

function formatValue(raw, unit) {
  if (raw === null || raw === undefined || raw === '') return '—';
  const n = Number(raw);
  if (!isFinef(n)) return String(raw);
  if (unit === '$') return `$${n.toLocaleString()}`;
  if (unit === '%') return `${n.toLocaleString()}%`;
  return unit ? `${n.toLocaleString()} ${unit}` : n.toLocaleString();
}

function Sparkline({ values, color }) {
  const nums = (Array.isArray(values) ? values : [])
    .map((v) => Number(v))
    .filter((v) => isFinef(v));
  if (nums.length < 2) return null;
  const w = 80;
  const h = 24;
  const pad = 2;
  const lo = Math.min(...nums);
  const hi = Math.max(...nums);
  const span = hi - lo || 1;
  const step = (w - pad * 2) / (nums.length - 1);
  const points = nums
    .map((v, i) => {
      const x = pad + i * step;
      const y = pad + (h - pad * 2) * (1 - (v - lo) / span);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width="80"
      height="24"
      style={{ display: 'block' }}
      role="img"
      aria-hidden="true"
    >
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Tile({ tile, accent, showBorder }) {
  const value = formatValue(tile.value, tile.unit);
  const hasDelta = tile.delta !== undefined && tile.delta !== null && tile.delta !== '';
  const deltaNum = Number(tile.delta);
  const up = isFinef(deltaNum) ? deltaNum >= 0 : true;
  return (
    <div
      className={
        'flex min-w-[150px] flex-1 flex-col gap-1.5 px-4 first:pl-0 last:pr-0' +
        (showBorder ? ' border-l border-slate-200' : '')
      }
    >
      <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
        {tile.label}
      </span>
      <span className="text-2xl font-semibold leading-tight text-slate-900">{value}</span>
      {tile.spark ? <Sparkline values={tile.spark} color={accent} /> : null}
      {hasDelta && isFinef(deltaNum) ? (
        <span
          className={
            'mt-0.5 w-fit text-xs font-medium ' + (up ? 'text-emerald-600' : 'text-red-500')
          }
        >
          {up ? '▲' : '▼'} {up ? '+' : ''}
          {deltaNum}%
        </span>
      ) : null}
    </div>
  );
}

export default function KpiWidget({ widget, rows }) {
  const cfg = widget.config || {};
  const data = Array.isArray(rows) ? rows : widget.data || [];

  const labelKey = cfg.labelKey || 'label';
  const valueKey = cfg.valueKey || 'value';
  const deltaKey = cfg.deltaKey || 'delta';

  const tiles =
    Array.isArray(cfg.items) && cfg.items.length
      ? cfg.items.map((item, i) => {
          const row = data[i] || {};
          return {
            label: row[item.labelKey || labelKey] ?? item.label ?? '—',
            value: row[item.valueKey || valueKey],
            delta: row[item.deltaKey || deltaKey],
            unit: item.unit ?? cfg.unit,
            spark: row.spark,
          };
        })
      : data.map((row) => ({
          label: row[labelKey] ?? '—',
          value: row[valueKey],
          delta: row[deltaKey],
          unit: cfg.unit,
          spark: row.spark,
        }));

  const usable = tiles.filter((t) => t.value !== undefined && t.value !== null && t.value !== '');

  return (
    <Card className="h-full">
      <CardContent className="p-4">
        {widget.title ? (
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-slate-500">
            {widget.title}
          </p>
        ) : null}
        {usable.length === 0 ? (
          <div className="flex h-20 items-center justify-center text-sm text-slate-400">
            No data
          </div>
        ) : (
          <div className="flex flex-wrap gap-4">
            {usable.map((tile, i) => (
              <Tile key={i} tile={tile} accent={PALETTE[i % PALETTE.length]} showBorder={i > 0} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
