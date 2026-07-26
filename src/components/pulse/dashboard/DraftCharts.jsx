import { useMemo, useRef, useState } from 'react';

/**
 * DraftCharts — raw inline-SVG chart kit for the Pulse Overview [draft] dashboard.
 * Ports the approved prototype chart-kit visual language: 2px lines, hairline grid,
 * end dot + direct label, crosshair + shared tooltip, <=24px stacked bars with 4px
 * rounded data-end + 2px surface gaps, one-hue module cluster graph. Every chart has
 * a "View as table" twin (accessibility) and renders an honest empty state when the
 * series/graph has no real data — never a fabricated point.
 *
 * Theme via currentColor and Tailwind text/fill/stroke utility classes. FE only
 * draws; all formulas + bucketing are server-side.
 */

const fmt = (n, d = 0) =>
  n == null || Number.isNaN(n)
    ? '—'
    : Number(n).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });

const niceMax = (m) => {
  if (!m || m <= 0) return 1;
  const q = m / 4;
  const p = Math.pow(10, Math.floor(Math.log10(q || 1)));
  const n = q / p;
  for (const s of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (n <= s) return s * p * 4;
  return 40 * p;
};

// ============================================================ LineChart

// props: title, sub, labels:[str], series:[{name,color,data:[num|null],unit?}], unit?, dp?
export function LineChart({ title, sub, labels = [], series = [], unit = '', dp = 0 }) {
  const [asTable, setAsTable] = useState(false);
  const [tip, setTip] = useState(null); // {x,y,i,label,rows}
  const svgRef = useRef(null);

  const allVals = series.flatMap((s) => s.data).filter((v) => v != null && !Number.isNaN(v));
  const hasData = labels.length > 0 && allVals.length > 0;
  const W = 560;
  const H = 210;
  const m = { t: 14, r: 58, b: 24, l: 38 };
  const max = useMemo(() => niceMax(Math.max(1, ...allVals) * 1.05), [allVals]);
  const X = (i) => m.l + (W - m.l - m.r) * (labels.length === 1 ? 0.5 : i / (labels.length - 1));
  const Y = (v) => m.t + (H - m.t - m.b) * (1 - (v ?? 0) / max);
  const step = Math.max(1, Math.ceil(labels.length / 7));
  const lastIdxWithVal = (d) => {
    for (let i = d.length - 1; i >= 0; i--) if (d[i] != null) return i;
    return -1;
  };

  const onMove = (e) => {
    const svg = svgRef.current;
    if (!svg || labels.length === 0) return;
    const r = svg.getBoundingClientRect();
    const sx = (e.clientX - r.left) * (W / r.width);
    const i = Math.max(
      0,
      Math.min(
        labels.length - 1,
        Math.round((sx - m.l) / ((W - m.l - m.r) / (labels.length - 1 || 1)))
      )
    );
    setTip({
      x: e.clientX,
      y: e.clientY,
      i,
      label: labels[i],
      rows: series.map((s) => ({
        name: s.name,
        color: s.color,
        val: fmt(s.data[i], dp) + (s.unit ?? unit),
      })),
    });
  };

  return (
    <figure className="relative">
      <div className="mb-1 flex items-baseline gap-2">
        <figcaption className="text-[13.5px] font-semibold">{title}</figcaption>
        {sub && <span className="text-xs text-muted-foreground">{sub}</span>}
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          aria-pressed={asTable}
          className="ml-auto rounded border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
        >
          {asTable ? 'View as chart' : 'View as table'}
        </button>
      </div>
      <div className="mb-1 flex min-h-[20px] flex-wrap gap-3.5">
        {series.length > 1 &&
          series.map((s) => (
            <span
              key={s.name}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
            >
              <span
                className="inline-block h-[3px] w-3.5 rounded"
                style={{ background: s.color }}
              />
              {s.name}
            </span>
          ))}
      </div>
      {!hasData ? (
        <div className="flex h-[160px] items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
          No data for this metric yet
        </div>
      ) : asTable ? (
        <div className="overflow-auto" style={{ maxHeight: H }}>
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr>
                <th className="border-b py-1.5 pr-2.5 text-left font-semibold text-muted-foreground">
                  Day
                </th>
                {series.map((s) => (
                  <th
                    key={s.name}
                    className="border-b py-1.5 pr-2.5 text-right font-semibold tabular-nums text-muted-foreground"
                  >
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {labels.map((w, i) => (
                <tr key={w}>
                  <td className="border-b border-muted py-1.5 pr-2.5">{w}</td>
                  {series.map((s) => (
                    <td
                      key={s.name}
                      className="border-b border-muted py-1.5 pr-2.5 text-right tabular-nums"
                    >
                      {fmt(s.data[i], dp) + (s.unit ?? unit)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full"
          role="img"
          aria-label={title}
          onMouseMove={onMove}
          onMouseLeave={() => setTip(null)}
        >
          {[0, 1, 2, 3, 4].map((g) => {
            const y = m.t + ((H - m.t - m.b) * g) / 4;
            return (
              <g key={g}>
                <line
                  x1={m.l}
                  x2={W - m.r}
                  y1={y}
                  y2={y}
                  className="stroke-border"
                  strokeWidth={1}
                />
                <text
                  x={m.l - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-muted-foreground text-[10.5px] tabular-nums"
                >
                  {fmt(max * (1 - g / 4), max < 10 ? 1 : 0)}
                </text>
              </g>
            );
          })}
          <line
            x1={m.l}
            x2={W - m.r}
            y1={H - m.b}
            y2={H - m.b}
            className="stroke-muted-foreground/40"
            strokeWidth={1}
          />
          {labels.map((w, i) =>
            i % step === 0 || i === labels.length - 1 ? (
              <text
                key={w}
                x={X(i)}
                y={H - m.b + 14}
                textAnchor="middle"
                className="fill-muted-foreground text-[10.5px] tabular-nums"
              >
                {w.length > 5 ? w.slice(5) : w}
              </text>
            ) : null
          )}
          {series.map((s) => {
            const pts = s.data
              .map((v, i) => (v == null ? null : `${X(i)},${Y(v)}`))
              .filter(Boolean)
              .join(' ');
            const li = lastIdxWithVal(s.data);
            return (
              <g key={s.name}>
                <polyline
                  points={pts}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {li >= 0 && (
                  <>
                    <circle
                      cx={X(li)}
                      cy={Y(s.data[li])}
                      r={4}
                      fill={s.color}
                      className="stroke-card"
                      strokeWidth={2}
                    />
                    <text
                      x={X(li) + 8}
                      y={Y(s.data[li]) + 4}
                      className="fill-muted-foreground text-[11px] font-semibold"
                    >
                      {fmt(s.data[li], dp) + (s.unit ?? unit)}
                    </text>
                  </>
                )}
              </g>
            );
          })}
          {tip && (
            <line
              x1={X(tip.i)}
              x2={X(tip.i)}
              y1={m.t}
              y2={H - m.b}
              className="stroke-muted-foreground/40"
              strokeWidth={1}
            />
          )}
        </svg>
      )}
      {tip && !asTable && (
        <div
          className="pointer-events-none fixed z-10 min-w-[130px] rounded-lg border bg-popover px-2.5 py-2 text-xs shadow-lg"
          style={{
            left: Math.min(tip.x + 14, window.innerWidth - 160),
            top: Math.max(8, tip.y - 80),
          }}
        >
          <div className="mb-1 font-semibold">{tip.label}</div>
          {tip.rows.map((r) => (
            <div key={r.name} className="flex items-center gap-1.5 py-0.5 text-muted-foreground">
              <span className="h-2 w-2 rounded-sm" style={{ background: r.color }} />
              <span>{r.name}</span>
              <b className="ml-auto pl-3 tabular-nums text-foreground">{r.val}</b>
            </div>
          ))}
        </div>
      )}
    </figure>
  );
}

// ============================================================ StackedBar

const SEV_META = [
  { key: 'critical', label: 'Critical', className: 'fill-rose-600' },
  { key: 'error', label: 'Error', className: 'fill-orange-500' },
  { key: 'warning', label: 'Warning', className: 'fill-amber-400' },
  { key: 'info', label: 'Info', className: 'fill-sky-500' },
  { key: 'unspecified', label: 'Unspecified', className: 'fill-muted-foreground/40' },
];

export function StackedBar({ buckets = [], seriesKeys, dataGraph = 'severity-over-time' }) {
  const [asTable, setAsTable] = useState(false);
  const [hover, setHover] = useState(null); // {i, x, y}
  const svgRef = useRef(null);
  const keys = (seriesKeys && seriesKeys.length ? seriesKeys : SEV_META.map((s) => s.key)).map(
    (k) => SEV_META.find((s) => s.key === k) || { key: k, label: k, className: 'fill-muted' }
  );
  const totals = buckets.map((b) => b.total ?? keys.reduce((a, s) => a + (b[s.key] || 0), 0));
  const grand = totals.reduce((a, x) => a + x, 0);

  const W = 560;
  const H = 210;
  const m = { t: 16, r: 10, b: 24, l: 38 };
  const max = useMemo(() => niceMax(Math.max(0, ...totals) * 1.05), [totals]);
  const Y = (v) => m.t + (H - m.t - m.b) * (1 - v / max);
  const band = (W - m.l - m.r) / Math.max(1, buckets.length);
  const bw = Math.min(24, band * 0.55);
  const step = Math.max(1, Math.ceil(buckets.length / 7));

  if (grand === 0) {
    return (
      <div data-graph={dataGraph} className="text-xs text-muted-foreground/60">
        No findings in this range yet.
      </div>
    );
  }
  return (
    <div data-graph={dataGraph}>
      <div className="mb-1 flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Findings by severity over time</span>
        <div className="ml-auto flex flex-wrap gap-2">
          {keys.map((s) => (
            <span
              key={s.key}
              className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"
            >
              <svg width="10" height="10" aria-hidden="true">
                <rect width="10" height="10" rx="2" className={s.className} />
              </svg>
              {s.label}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          className="rounded border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
          aria-pressed={asTable}
        >
          {asTable ? 'View as chart' : 'View as table'}
        </button>
      </div>

      <div className="relative aspect-[560/210] w-full">
        {asTable ? (
          <div className="absolute inset-0 overflow-auto">
            <table data-table="severity-over-time" className="w-full text-xs tabular-nums">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="py-1 pr-3 text-left font-medium">Day</th>
                  {keys.map((s) => (
                    <th key={s.key} className="py-1 pr-3 text-right font-medium">
                      {s.label}
                    </th>
                  ))}
                  <th className="py-1 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {buckets.map((b, i) => (
                  <tr key={b.bucket} className="border-b border-muted">
                    <td className="py-1 pr-3">{b.bucket}</td>
                    {keys.map((s) => (
                      <td key={s.key} className="py-1 pr-3 text-right">
                        {b[s.key] || 0}
                      </td>
                    ))}
                    <td className="py-1 text-right font-medium">{totals[i]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <>
            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              className="block h-full w-full"
              role="img"
              aria-label="Findings by severity over time"
            >
              {[0, 1, 2, 3, 4].map((g) => {
                const y = m.t + ((H - m.t - m.b) * g) / 4;
                return (
                  <g key={g}>
                    <line
                      x1={m.l}
                      x2={W - m.r}
                      y1={y}
                      y2={y}
                      className="stroke-border"
                      strokeWidth="1"
                    />
                    <text
                      x={m.l - 6}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-muted-foreground text-[10px] tabular-nums"
                    >
                      {Math.round(max * (1 - g / 4))}
                    </text>
                  </g>
                );
              })}
              <line
                x1={m.l}
                x2={W - m.r}
                y1={H - m.b}
                y2={H - m.b}
                className="stroke-muted-foreground/40"
                strokeWidth="1"
              />
              {buckets.map((b, i) => {
                const x = m.l + band * i + (band - bw) / 2;
                let acc = 0;
                const segs = keys.map((s, si) => {
                  const v = b[s.key] || 0;
                  if (!v) return null;
                  const y1 = Y(acc + v);
                  const h = Y(acc) - Y(acc + v);
                  const isTop = keys.slice(si + 1).every((t) => !(b[t.key] || 0));
                  const rTop = isTop ? 4 : 0;
                  acc += v;
                  return (
                    <path
                      key={s.key}
                      className={`${s.className} stroke-card`}
                      strokeWidth="2"
                      d={`M${x},${y1 + h} L${x},${y1 + rTop} Q${x},${y1} ${x + rTop},${y1} L${x + bw - rTop},${y1} Q${x + bw},${y1} ${x + bw},${y1 + rTop} L${x + bw},${y1 + h} Z`}
                    />
                  );
                });
                return (
                  <g key={b.bucket}>
                    {segs}
                    {(i % step === 0 || i === buckets.length - 1) && (
                      <text
                        x={x + bw / 2}
                        y={H - m.b + 14}
                        textAnchor="middle"
                        className="fill-muted-foreground text-[10px] tabular-nums"
                      >
                        {b.bucket.slice(5)}
                      </text>
                    )}
                    <rect
                      x={m.l + band * i}
                      y={m.t}
                      width={band}
                      height={H - m.t - m.b}
                      fill="transparent"
                      onMouseMove={(e) => {
                        const r = svgRef.current.getBoundingClientRect();
                        setHover({ i, x: e.clientX - r.left, y: e.clientY - r.top });
                      }}
                      onMouseLeave={() => setHover(null)}
                    />
                  </g>
                );
              })}
            </svg>
            {hover && (
              <div
                className="pointer-events-none absolute z-10 rounded-md border bg-popover px-2 py-1.5 text-xs shadow-md"
                style={{ left: Math.min(hover.x + 12, W - 130), top: Math.max(0, hover.y - 60) }}
              >
                <div className="mb-1 font-medium">{buckets[hover.i].bucket}</div>
                {keys.map((s) => (
                  <div key={s.key} className="flex items-center gap-2 text-muted-foreground">
                    <svg width="8" height="8" aria-hidden="true">
                      <rect width="8" height="8" rx="2" className={s.className} />
                    </svg>
                    <span>{s.label}</span>
                    <b className="ml-auto tabular-nums text-foreground">
                      {buckets[hover.i][s.key] || 0}
                    </b>
                  </div>
                ))}
                <div className="mt-1 flex justify-between border-t pt-1">
                  <span>Total</span>
                  <b className="tabular-nums">{totals[hover.i]}</b>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ============================================================ MiniSpark + delta

// Compact sparkline for a tile: data:[num], plus optional vs-prior delta glyph.
export function MiniSpark({ data = [], color = 'currentColor', w = 72, h = 22 }) {
  const vals = data.filter((v) => v != null && !Number.isNaN(v));
  if (vals.length < 2) return null;
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  const span = max - min || 1;
  const X = (i) => (w * i) / (data.length - 1);
  const Y = (v) => h - 2 - (h - 4) * ((v - min) / span);
  const pts = data
    .map((v, i) => (v == null ? null : `${X(i)},${Y(v)}`))
    .filter(Boolean)
    .join(' ');
  const li = data.length - 1;
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="overflow-visible"
      aria-hidden="true"
    >
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        opacity={0.85}
      />
      <circle cx={X(li)} cy={Y(data[li])} r={2} fill={color} />
    </svg>
  );
}

export function Delta({ current, prior, goodDir = 'up', dp = 0, unit = '' }) {
  if (current == null || prior == null || Number.isNaN(current) || Number.isNaN(prior)) return null;
  const diff = current - prior;
  if (diff === 0) {
    return <span className="text-[11px] text-muted-foreground/60">no change</span>;
  }
  const up = diff > 0;
  const good = goodDir === 'up' ? up : !up;
  return (
    <span
      className={cnLite(
        'text-[11px] font-medium tabular-nums',
        good ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
      )}
    >
      {up ? '▲' : '▼'} {fmt(Math.abs(diff), dp)}
      {unit}
    </span>
  );
}

// tiny local classnames join (avoids importing cn into a pure chart module)
function cnLite(...xs) {
  return xs.filter(Boolean).join(' ');
}

// ============================================================ ClusterGraph (module map)

const SCORE_BINS = [
  { min: 90, color: '#104281', label: '90+' },
  { min: 80, color: '#256abf', label: '80–89' },
  { min: 70, color: '#5598e7', label: '70–79' },
  { min: 0, color: '#86b6ef', label: '<70' },
];
const UNSCORED = 'var(--muted-foreground, #9ca3af)';
const scoreColor = (s) => (s == null ? UNSCORED : SCORE_BINS.find((b) => s >= b.min).color);
// node radius: >=8px marks (prototype rule), sqrt-scaled by symbol count, capped so a
// huge repo node cannot dominate / overflow the 560x360 viewBox.
const nodeR = (tests) => Math.min(46, 8 + Math.sqrt(Math.max(tests, 1)) / 2.2);

function layout(nodes, W, H) {
  const cx = W / 2;
  const cy = H / 2;
  const n = nodes.length || 1;
  const R = Math.min(W, H) * 0.36;
  return nodes.map((nd, i) => {
    const ang = (i / n) * Math.PI * 2 * 2.4;
    const rad = R * Math.sqrt((i + 0.5) / n);
    return { ...nd, _x: cx + rad * Math.cos(ang), _y: cy + rad * Math.sin(ang) };
  });
}

export function ClusterGraph({ data, onExpand, W = 560, H = 360 }) {
  const [table, setTable] = useState(false);
  const [tip, setTip] = useState(null); // {x,y,node}
  const nodes = data?.nodes ?? [];
  const edges = data?.edges ?? [];
  const scored = data?.scored ?? 0;
  const laid = useMemo(
    () =>
      layout(
        [...nodes].sort((a, b) => b.tests - a.tests),
        W,
        H
      ),
    [nodes, W, H]
  );
  const byId = useMemo(() => Object.fromEntries(laid.map((n) => [n.id, n])), [laid]);

  if (!nodes.length) {
    return (
      <div className="rounded-lg border border-dashed bg-muted/20 px-4 py-8 text-center text-sm text-muted-foreground">
        Module test map — no indexed repositories for this tenant yet.
      </div>
    );
  }

  return (
    <figure className="relative">
      <div className="mb-1 flex items-baseline gap-2">
        <figcaption className="text-sm font-semibold">Module test map</figcaption>
        <span className="text-xs text-muted-foreground">
          {data.child_count > nodes.length
            ? `showing ${nodes.length} of ${data.child_count}`
            : `${nodes.length} nodes`}
          {` · ${scored} scored`}
        </span>
        <div className="ml-auto flex gap-2">
          {onExpand && (
            <button
              type="button"
              onClick={onExpand}
              className="rounded border px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground"
            >
              Expand ⤢
            </button>
          )}
          <button
            type="button"
            aria-pressed={table}
            onClick={() => setTable((t) => !t)}
            className="rounded border px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground"
          >
            {table ? 'View as chart' : 'View as table'}
          </button>
        </div>
      </div>

      <div className="mb-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
        {SCORE_BINS.map((b) => (
          <span key={b.label} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: b.color }} />
            {b.label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: UNSCORED }} />
          no test data
        </span>
        <span className="ml-auto">node size = symbol count</span>
      </div>

      {table ? (
        <div className="overflow-x-auto max-h-[40rem] mb-10">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-1 pr-3">Module</th>
                <th className="py-1 pr-3">Repository</th>
                <th className="py-1 pr-3 text-right">Symbols</th>
                <th className="py-1 text-right">UT score</th>
              </tr>
            </thead>
            <tbody>
              {[...nodes]
                .sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
                .map((n) => (
                  <tr key={n.id + n.repo} className="border-b">
                    <td className="py-1 pr-3">{n.id}</td>
                    <td className="py-1 pr-3 text-muted-foreground">{n.repo.split('/').pop()}</td>
                    <td className="py-1 pr-3 text-right tabular-nums">
                      {n.tests.toLocaleString()}
                    </td>
                    <td className="py-1 text-right tabular-nums">
                      {n.score == null ? '—' : n.score.toFixed(1)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full"
          role="img"
          aria-label="Module test map"
        >
          {edges.map(([a, b], i) => {
            const na = byId[a];
            const nb = byId[b];
            if (!na || !nb) return null;
            return (
              <line
                key={i}
                x1={na._x}
                y1={na._y}
                x2={nb._x}
                y2={nb._y}
                stroke="var(--border, #d4d4d8)"
                strokeWidth={1}
                opacity={0.7}
              />
            );
          })}
          {laid.map((n) => (
            <g
              key={n.id + n.repo}
              onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, node: n })}
              onMouseLeave={() => setTip(null)}
            >
              <circle
                cx={n._x}
                cy={n._y}
                r={nodeR(n.tests)}
                fill={scoreColor(n.score)}
                className="stroke-card"
                strokeWidth={2}
              />
              {(n.tests >= 300 || n.score != null) && (
                <text
                  x={n._x}
                  y={n._y + nodeR(n.tests) + 11}
                  textAnchor="middle"
                  className="fill-foreground"
                  style={{ fontSize: 11, fontWeight: 600 }}
                >
                  {n.id}
                </text>
              )}
            </g>
          ))}
        </svg>
      )}

      {tip && (
        <div
          className="pointer-events-none fixed z-50 rounded-md border bg-card px-2.5 py-2 text-xs shadow-md"
          style={{
            left: Math.min(tip.x + 14, window.innerWidth - 180),
            top: Math.max(8, tip.y - 70),
          }}
        >
          <div className="mb-1 font-semibold">{tip.node.id}</div>
          <div className="text-muted-foreground">{tip.node.repo}</div>
          <div className="mt-1 flex justify-between gap-4">
            <span>UT score</span>
            <b>{tip.node.score == null ? 'no data' : tip.node.score.toFixed(1)}</b>
          </div>
          <div className="flex justify-between gap-4">
            <span>Symbols</span>
            <b className="tabular-nums">{tip.node.tests.toLocaleString()}</b>
          </div>
        </div>
      )}
    </figure>
  );
}
