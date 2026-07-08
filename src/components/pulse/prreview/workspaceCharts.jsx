import { useState } from 'react';

import { cn } from '@/lib/utils';

// Hand-rolled SVG charts for the PR Review workspace. Theme-aware via
// text-*/fill-*/stroke-* token classes + currentColor so every chart follows
// the active theme without a charting dependency.

// ── mini bar sparkline (KPI cards) ────────────────────────────────────────────
export function MiniBarSpark({ data = [], toneClass = 'text-primary', width = 82, height = 34 }) {
  const bars = data.length ? data : [0];
  const max = Math.max(...bars, 1);
  const gap = 2;
  const barW = (width - gap * (bars.length - 1)) / bars.length;
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn('shrink-0 opacity-90', toneClass)}
      aria-hidden="true"
    >
      {bars.map((v, i) => {
        const h = Math.max(1.5, (Math.max(0, v) / max) * height);
        return (
          <rect
            key={i}
            x={i * (barW + gap)}
            y={height - h}
            width={barW}
            height={h}
            rx="1"
            fill="currentColor"
          />
        );
      })}
    </svg>
  );
}

// ── radial progress ring (traceability linked %) ─────────────────────────────
export function RadialRing({ pct = 0, size = 96, toneClass, label }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const tone =
    toneClass ||
    (clamped >= 80 ? 'text-success' : clamped >= 60 ? 'text-warning' : 'text-destructive');
  const stroke = size >= 110 ? 10 : 8;
  const r = (size - stroke) / 2 - 2;
  const c = 2 * Math.PI * r;
  return (
    <div
      className="relative grid place-items-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={label || `${Math.round(clamped)}% linked`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="stroke-muted"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          className={cn('stroke-current transition-[stroke-dashoffset] duration-500', tone)}
          strokeDasharray={c}
          strokeDashoffset={c - (clamped / 100) * c}
        />
      </svg>
      <span className="absolute font-mono font-bold" style={{ fontSize: size >= 110 ? 20 : 15 }}>
        {Math.round(clamped)}%
      </span>
    </div>
  );
}

// ── review throughput: smooth area + dashed comparison line ──────────────────
function smoothPath(pts) {
  if (!pts.length) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  return pts.reduce((path, p, i) => {
    if (i === 0) return `M ${p.x} ${p.y}`;
    const prev = pts[i - 1];
    const midX = (prev.x + p.x) / 2;
    return `${path} Q ${prev.x} ${prev.y} ${midX} ${(prev.y + p.y) / 2} T ${p.x} ${p.y}`;
  }, '');
}

export function ThroughputChart({ categories = [], reviews = [], cleared = [], height = 200 }) {
  const [hover, setHover] = useState(null);
  const width = 640;
  const pad = { left: 30, right: 12, top: 12, bottom: 26 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const baseline = pad.top + plotH;
  const n = Math.max(categories.length, reviews.length, cleared.length);
  const max = Math.max(...reviews, ...cleared, 4);
  const xFor = (i) => (n <= 1 ? pad.left + plotW / 2 : pad.left + (plotW * i) / (n - 1));
  const yFor = (v) => baseline - (Math.max(0, v) / max) * plotH;
  const rPts = reviews.map((v, i) => ({ x: xFor(i), y: yFor(v) }));
  const cPts = cleared.map((v, i) => ({ x: xFor(i), y: yFor(v) }));
  const active = hover != null && hover < n ? hover : null;
  const empty = n === 0 || (reviews.every((v) => !v) && cleared.every((v) => !v));

  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        style={{ height }}
        role="img"
        aria-label="Reviews over time"
      >
        <defs>
          {/* currentColor in gradient stops resolves at the gradient element, so the
              tone class must live on the gradient itself, not the referencing path. */}
          <linearGradient id="ws-area" x1="0" x2="0" y1="0" y2="1" className="text-primary">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.32" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75, 1].map((t) => (
          <line
            key={t}
            x1={pad.left}
            x2={width - pad.right}
            y1={baseline - plotH * t}
            y2={baseline - plotH * t}
            className="stroke-border"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
        ))}
        <line
          x1={pad.left}
          x2={width - pad.right}
          y1={baseline}
          y2={baseline}
          className="stroke-border"
          strokeWidth="1"
        />
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <text
            key={t}
            x={pad.left - 8}
            y={baseline - plotH * t + 3}
            textAnchor="end"
            className="fill-muted-foreground text-[10px]"
          >
            {Math.round(max * t)}
          </text>
        ))}

        {rPts.length ? (
          <g className="text-primary">
            <path
              d={`${smoothPath(rPts)} L ${rPts.at(-1).x} ${baseline} L ${rPts[0].x} ${baseline} Z`}
              fill="url(#ws-area)"
            />
            <path
              d={smoothPath(rPts)}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        ) : null}
        {cPts.length ? (
          <path
            d={smoothPath(cPts)}
            fill="none"
            className="stroke-success"
            strokeWidth="2"
            strokeDasharray="4 4"
            strokeLinecap="round"
          />
        ) : null}

        {categories.map((c, i) => (
          <text
            key={`${c}-${i}`}
            x={xFor(i)}
            y={height - 8}
            textAnchor="middle"
            className={cn(
              'fill-muted-foreground font-mono text-[10px]',
              active === i && 'fill-foreground'
            )}
          >
            {c}
          </text>
        ))}

        {active != null ? (
          <g className="pointer-events-none">
            <line
              x1={xFor(active)}
              x2={xFor(active)}
              y1={pad.top}
              y2={baseline}
              className="stroke-muted-foreground/50"
              strokeDasharray="4 4"
            />
            <circle
              cx={xFor(active)}
              cy={yFor(reviews[active] || 0)}
              r="4.5"
              className="fill-primary stroke-background"
              strokeWidth="2"
            />
            <circle
              cx={xFor(active)}
              cy={yFor(cleared[active] || 0)}
              r="4"
              className="fill-success stroke-background"
              strokeWidth="2"
            />
            <g
              transform={`translate(${xFor(active) > width - 150 ? xFor(active) - 132 : xFor(active) + 12}, ${pad.top})`}
            >
              <rect width="120" height="52" rx="8" className="fill-background/95 stroke-border" />
              <text x="10" y="15" className="fill-muted-foreground font-mono text-[9px]">
                {categories[active] || ''}
              </text>
              <circle cx="14" cy="26" r="3" className="fill-primary" />
              <text x="22" y="29.5" className="fill-foreground text-[10px] font-semibold">
                {reviews[active] || 0} reviews
              </text>
              <circle cx="14" cy="40" r="3" className="fill-success" />
              <text x="22" y="43.5" className="fill-foreground text-[10px] font-semibold">
                {cleared[active] || 0} auto-cleared
              </text>
            </g>
          </g>
        ) : null}

        {empty ? (
          <text
            x={width / 2}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            className="fill-muted-foreground text-[11px]"
          >
            No review activity in this range yet
          </text>
        ) : null}

        {Array.from({ length: n }).map((_, i) => (
          <rect
            key={i}
            x={i === 0 ? pad.left - 10 : (xFor(i - 1) + xFor(i)) / 2}
            y={0}
            width={
              n <= 1
                ? plotW
                : i === 0
                  ? (xFor(0) + xFor(1)) / 2 - (pad.left - 10)
                  : i === n - 1
                    ? width - (xFor(i - 1) + xFor(i)) / 2
                    : (xFor(i + 1) - xFor(i - 1)) / 2
            }
            height={height}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            tabIndex={-1}
          />
        ))}
      </svg>
    </div>
  );
}

// ── donut (verdict mix) ───────────────────────────────────────────────────────
export function DonutChart({ segments = [], total, size = 150, centerLabel = 'verdicts' }) {
  const sum = segments.reduce((a, s) => a + (s.value || 0), 0) || 1;
  const shownTotal = total ?? segments.reduce((a, s) => a + (s.value || 0), 0);
  const stroke = size * 0.15;
  const r = (size - stroke) / 2 - 2;
  const c = 2 * Math.PI * r;
  // Precompute each segment's arc length + start offset (cumulative) outside JSX.
  const arcs = segments.reduce((acc, s) => {
    const start = acc.length ? acc[acc.length - 1].start + acc[acc.length - 1].len : 0;
    acc.push({ ...s, len: ((s.value || 0) / sum) * c, start });
    return acc;
  }, []);
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="stroke-muted"
        />
        {arcs.map((s) =>
          s.value ? (
            <circle
              key={s.key}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              strokeWidth={stroke}
              className={cn('stroke-current', s.toneClass)}
              strokeDasharray={`${s.len} ${c - s.len}`}
              strokeDashoffset={-s.start}
            />
          ) : null
        )}
      </svg>
      <div className="absolute text-center">
        <div className="font-mono text-[22px] font-bold leading-none">{shownTotal}</div>
        <div className="mt-0.5 text-[10px] text-muted-foreground">{centerLabel}</div>
      </div>
    </div>
  );
}

// ── distributed horizontal bars (findings severity / model usage) ────────────
export function HBarRow({ label, value, display, pctOfMax, toneClass, trackMax = true }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-24 shrink-0 truncate text-[11.5px] text-muted-foreground">{label}</span>
      <div className="relative h-4 flex-1">
        <div
          className={cn('absolute inset-y-0 left-0 rounded', trackMax && 'bg-muted/60')}
          style={{ width: '100%' }}
          aria-hidden="true"
        />
        <div
          className={cn(
            'absolute inset-y-0 left-0 rounded bg-current transition-[width] duration-500',
            toneClass
          )}
          style={{ width: `${Math.max(value > 0 ? 3 : 0, Math.min(100, pctOfMax))}%` }}
        />
      </div>
      <span className="w-12 shrink-0 text-right font-mono text-[11.5px] font-bold">
        {display ?? value}
      </span>
    </div>
  );
}
