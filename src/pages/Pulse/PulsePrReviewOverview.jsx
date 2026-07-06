import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Bot,
  ChevronRight,
  Clock,
  Coins,
  Cpu,
  FileDiff,
  GitMerge,
  GitPullRequest,
  MessageSquare,
  Radio,
  RefreshCcw,
  ScanSearch,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

import SidebarCollapseToggle from '@/components/SidebarCollapseToggle';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useHeaderActions } from '@/components/app-layout';
import { useViewportGate } from '@/components/pulse/dashboard/useViewportGate';
import { cn } from '@/lib/utils';
import { LiveDot, VerdictBadge } from '@/components/pulse/atoms';
import PulseCommandPalette from '@/components/pulse/PulseCommandPalette';
import { findingSeverityTone, relativeTime } from '@/lib/pulse/format';
import { toast } from 'sonner';
import {
  fmtCompact,
  formatMinutes,
  rangeLabel,
  RANGES,
  usePulsePrReviewOverviewData,
} from '@/pages/Pulse/hooks/usePulsePrReviewOverview';

// ──────────────────────────────────────────────────────────────────────────────
// PR Review overview
//
// Metrics-first overview scoped to autonomous PR review. Values are derived from
// the same live Pulse endpoints as the main Overview page, plus hydrated
// pr-review outputs where the backend exposes verdicts/findings.
// ──────────────────────────────────────────────────────────────────────────────

const SEVERITY_META = [
  { key: 'critical', label: 'Critical' },
  { key: 'error', label: 'Error' },
  { key: 'warning', label: 'Warning' },
  { key: 'info', label: 'Info' },
  { key: 'note', label: 'Note' },
];

function pct(n) {
  return Number.isFinite(n) ? `${Math.round(n * 100)}%` : 'n/a';
}

// ── small building blocks ───────────────────────────────────────────────────────
// Percent change vs the previous window; tone flags whether the move is an
// improvement. For metrics where lower is better (time, cost), pass `invert`.
function DeltaPill({ value, invert }) {
  if (value == null) return null;
  if (value === 0) {
    return (
      <span
        className="inline-flex items-center rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground"
        title="No change vs previous period"
      >
        ±0%
      </span>
    );
  }
  const up = value > 0;
  const good = invert ? !up : up;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold',
        good ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive'
      )}
      title={`${up ? 'Up' : 'Down'} ${Math.abs(value)}% vs previous period`}
    >
      <Icon className="h-3 w-3" />
      {Math.abs(value)}%
    </span>
  );
}

const SPARK_TONES = {
  primary: 'bg-chart-3/60 last:bg-chart-4',
  violet: 'bg-chart-4/50 last:bg-chart-4',
  success: 'bg-success/40 last:bg-success',
  warning: 'bg-warning/45 last:bg-warning',
  info: 'bg-info/45 last:bg-info',
};

const ATTENTION_VIEW_META = {
  blocking: {
    icon: AlertTriangle,
    tone: {
      rail: 'bg-destructive',
      chip: 'bg-destructive/15 text-destructive',
      badge: 'bg-destructive/15 text-destructive',
    },
  },
  changes: {
    icon: FileDiff,
    tone: {
      rail: 'bg-warning',
      chip: 'bg-warning/15 text-warning',
      badge: 'bg-warning/15 text-warning',
    },
  },
  failed: {
    icon: AlertTriangle,
    tone: {
      rail: 'bg-destructive',
      chip: 'bg-destructive/15 text-destructive',
      badge: 'bg-destructive/15 text-destructive',
    },
  },
  'open-prs': {
    icon: Clock,
    tone: {
      rail: 'bg-info',
      chip: 'bg-info/15 text-info',
      badge: 'bg-info/15 text-info',
    },
  },
  running: {
    icon: Radio,
    tone: {
      rail: 'bg-info',
      chip: 'bg-info/15 text-info',
      badge: 'bg-info/15 text-info',
    },
  },
};

function SparkBars({ bars, tone = 'primary' }) {
  return (
    <div className="mt-auto flex h-6 items-end gap-[3px] pt-3" aria-hidden="true">
      {bars.map((h, i) => (
        <span
          key={`${h}-${i}`}
          className={cn('w-full rounded-sm', SPARK_TONES[tone])}
          style={{ height: `${h}%` }}
        />
      ))}
    </div>
  );
}

function MetricTile({
  icon: Icon,
  label,
  value,
  valueClass,
  detail,
  status,
  statusClass,
  delta,
  deltaInvert,
  bars,
  barTone,
  progress,
  to,
}) {
  const body = (
    <>
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
        <span className={cn('font-mono text-2xl font-bold', valueClass)}>{value}</span>
        {detail ? (
          <span className="font-mono text-[10px] text-muted-foreground">{detail}</span>
        ) : null}
        {status ? (
          <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium', statusClass)}>
            {status}
          </span>
        ) : null}
        {delta != null ? <DeltaPill value={delta} invert={deltaInvert} /> : null}
      </div>
      {typeof progress === 'number' ? (
        <div className="mt-auto h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div className="h-full bg-success/70" style={{ width: `${progress}%` }} />
        </div>
      ) : (
        <SparkBars bars={bars} tone={barTone} />
      )}
    </>
  );
  const className =
    'group flex min-h-[9.5rem] flex-col border-b border-r border-border p-4 text-left transition-colors hover:bg-accent/40 md:last:border-r-0 xl:border-b-0 xl:last:border-r-0';
  return to ? (
    <Link
      to={to}
      className={cn(
        className,
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring'
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

function PanelHeader({ icon: Icon, title, count, right }) {
  return (
    <div className="flex items-center justify-between border-b border-border px-4 py-3">
      <div className="flex items-center gap-2.5">
        <Icon className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold">{title}</h2>
        {count != null ? (
          <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[11px] text-primary">
            {count}
          </span>
        ) : null}
      </div>
      {right}
    </div>
  );
}

function smoothPath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  return points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const prev = points[index - 1];
    const midX = (prev.x + point.x) / 2;
    return `${path} Q ${prev.x} ${prev.y} ${midX} ${(prev.y + point.y) / 2} T ${point.x} ${point.y}`;
  }, '');
}

function areaPath(points, baseline) {
  if (!points.length) return '';
  return `${smoothPath(points)} L ${points.at(-1).x} ${baseline} L ${points[0].x} ${baseline} Z`;
}

const CHART_CADENCE = {
  '24h': '4-hour volume · last 24h',
  '7d': 'Daily volume · last 7d',
  '30d': 'Weekly volume · last 30d',
};

// ── review-throughput chart: line graph from live review buckets ──────────────
function ThroughputChart({ series, range }) {
  const [hoverIndex, setHoverIndex] = useState(null);
  const width = 640;
  const height = 220;
  const pad = { left: 28, right: 24, top: 56, bottom: 34 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const baseline = pad.top + plotH;
  const max = Math.max(
    ...series.map((d) => d.approve + d.comment + d.changes),
    ...series.map((d) => d.completed || 0),
    1
  );
  const allZero = series.every((d) => d.approve + d.comment + d.changes === 0);
  const xFor = (index) =>
    series.length <= 1 ? pad.left + plotW / 2 : pad.left + (plotW * index) / (series.length - 1);
  const yFor = (value) => baseline - (value / max) * plotH;
  const reviewPoints = series.map((d, index) => ({
    x: xFor(index),
    y: yFor(d.approve + d.comment + d.changes),
    value: d.approve + d.comment + d.changes,
    label: d.t,
  }));
  const completedPoints = series.map((d, index) => ({
    x: xFor(index),
    y: yFor(d.completed || 0),
    value: d.completed || 0,
    label: d.t,
  }));
  const activeIndex = hoverIndex ?? Math.max(series.length - 1, 0);
  const active = series[activeIndex];
  const activeX = xFor(activeIndex);
  const activeTotal = active ? active.approve + active.comment + active.changes : 0;
  const activeCompleted = active?.completed || 0;
  const activeY = yFor(activeTotal);

  return (
    <div
      className="relative h-72 overflow-hidden rounded-lg border border-border/70 bg-background"
      onMouseLeave={() => setHoverIndex(null)}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(59, 130, 246, 0.04) 0%, rgba(59, 130, 246, 0) 58%)',
        }}
      />
      <style>
        {`
          @keyframes pr-review-line-draw {
            from { stroke-dashoffset: 1; opacity: .35; }
            to { stroke-dashoffset: 0; opacity: 1; }
          }
          @keyframes pr-review-guide-glow {
            0%, 100% { opacity: .35; }
            50% { opacity: .75; }
          }
        `}
      </style>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="relative h-full w-full"
        role="img"
        aria-label="Reviews over time line chart"
      >
        <defs>
          <linearGradient id="pr-review-blue-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id="pr-review-green-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#22c55e" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
          </linearGradient>
        </defs>

        <text x={pad.left} y={30} className="fill-foreground text-[13px] font-semibold">
          Reviews Over Time
        </text>
        <text x={pad.left} y={50} className="fill-muted-foreground text-[11px]">
          {CHART_CADENCE[range] || `Review volume · last ${series.length} buckets`}
        </text>

        <g className="text-[11px]">
          <rect x={width - 150} y="22" width="7" height="7" rx="2" fill="#3b82f6" />
          <text x={width - 138} y="29" className="fill-muted-foreground">
            Reviews
          </text>
          <rect x={width - 88} y="22" width="7" height="7" rx="2" fill="#22c55e" />
          <text x={width - 76} y="29" className="fill-muted-foreground">
            Completed
          </text>
        </g>
        <text
          x={width - pad.right}
          y={50}
          textAnchor="end"
          className="fill-muted-foreground font-mono text-[10px]"
        >
          {active?.t}: {activeTotal} reviews · {activeCompleted} completed
        </text>

        {[0.25, 0.5, 0.75, 1].map((tick) => (
          <line
            key={tick}
            x1={pad.left}
            x2={width - pad.right}
            y1={baseline - plotH * tick}
            y2={baseline - plotH * tick}
            className="stroke-border/80"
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

        <path d={areaPath(reviewPoints, baseline)} fill="url(#pr-review-blue-area)" />
        <path d={areaPath(completedPoints, baseline)} fill="url(#pr-review-green-area)" />

        <path
          d={smoothPath(reviewPoints)}
          fill="none"
          pathLength="1"
          stroke="#3b82f6"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            strokeDasharray: 1,
            animation: 'pr-review-line-draw 900ms ease-out both',
          }}
        />
        <path
          d={smoothPath(completedPoints)}
          fill="none"
          pathLength="1"
          stroke="#22c55e"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            strokeDasharray: 1,
            animation: 'pr-review-line-draw 900ms 80ms ease-out both',
          }}
        />

        {allZero ? (
          <g className="pointer-events-none">
            <rect
              x={pad.left + 12}
              y={pad.top + 24}
              width="220"
              height="38"
              rx="8"
              className="fill-background/90 stroke-border"
            />
            <text x={pad.left + 26} y={pad.top + 46} className="fill-foreground text-[11px]">
              No review throughput yet
            </text>
            <text
              x={pad.left + 26}
              y={pad.top + 60}
              className="fill-muted-foreground font-mono text-[9px]"
            >
              Live review buckets will appear here.
            </text>
          </g>
        ) : null}

        {active ? (
          <g className="pointer-events-none">
            <line
              x1={activeX}
              x2={activeX}
              y1={pad.top}
              y2={baseline}
              className="stroke-muted-foreground/60"
              strokeDasharray="4 5"
              style={{ animation: 'pr-review-guide-glow 1.4s ease-in-out infinite' }}
            />
            <circle
              cx={activeX}
              cy={activeY}
              r="5"
              fill="#3b82f6"
              className="stroke-background"
              strokeWidth="2"
            />
            <circle
              cx={activeX}
              cy={yFor(activeCompleted)}
              r="4.5"
              fill="#22c55e"
              className="stroke-background"
              strokeWidth="2"
            />
          </g>
        ) : null}

        {active && hoverIndex != null ? (
          <g
            className="pointer-events-none"
            transform={`translate(${activeX > width - 160 ? activeX - 136 : activeX + 14}, ${pad.top + 4})`}
          >
            <rect width="122" height="56" rx="8" className="fill-background/95 stroke-border" />
            <text x="10" y="16" className="fill-muted-foreground font-mono text-[9px]">
              {active.t}
            </text>
            <circle cx="14" cy="28" r="3" fill="#3b82f6" />
            <text x="22" y="31.5" className="fill-foreground text-[10px] font-semibold">
              {activeTotal} {activeTotal === 1 ? 'review' : 'reviews'}
            </text>
            <circle cx="14" cy="43" r="3" fill="#22c55e" />
            <text x="22" y="46.5" className="fill-foreground text-[10px] font-semibold">
              {activeCompleted} completed
            </text>
          </g>
        ) : null}

        {series.map((d, index) => {
          const showLabel = series.length <= 7 || index === 0 || index === series.length - 1;
          return (
            <g key={d.t}>
              <text
                x={xFor(index)}
                y={height - 18}
                textAnchor="middle"
                className={cn(
                  'fill-muted-foreground font-mono text-[10px] transition-colors',
                  activeIndex === index && 'fill-foreground'
                )}
              >
                {showLabel ? d.t : ''}
              </text>
              <rect
                x={index === 0 ? 0 : (xFor(index - 1) + xFor(index)) / 2}
                y={0}
                width={
                  index === 0
                    ? (xFor(0) + xFor(1)) / 2
                    : index === series.length - 1
                      ? width - (xFor(index - 1) + xFor(index)) / 2
                      : (xFor(index + 1) - xFor(index - 1)) / 2
                }
                height={height}
                fill="transparent"
                onMouseEnter={() => setHoverIndex(index)}
                onFocus={() => setHoverIndex(index)}
                tabIndex={0}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function AnimatedMeter({ value, className }) {
  return (
    <div
      className={cn('h-full rounded-full transition-[width] duration-700 ease-out', className)}
      style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
    />
  );
}

function VerdictDonut({ verdicts, total }) {
  const safeTotal = total || 1;
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const segments = [
    { key: 'approve', value: verdicts.approve, className: 'stroke-success' },
    { key: 'comment', value: verdicts.comment, className: 'stroke-info' },
    { key: 'request_changes', value: verdicts.request_changes, className: 'stroke-warning' },
  ];
  let offset = 0;

  return (
    <div className="flex items-center justify-center py-1">
      <div className="relative h-28 w-28">
        <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90">
          <circle cx="48" cy="48" r={radius} fill="none" className="stroke-muted" strokeWidth="9" />
          {segments.map((segment) => {
            const length = (segment.value / safeTotal) * circumference;
            const strokeDasharray = `${length} ${circumference - length}`;
            const strokeDashoffset = -offset;
            offset += length;
            // A zero-length rounded stroke still paints a dot — skip empty segments.
            if (!segment.value) return null;
            return (
              <circle
                key={segment.key}
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                strokeWidth="9"
                strokeLinecap="round"
                className={cn(
                  'transition-[stroke-dasharray,stroke-dashoffset] duration-700 ease-out',
                  segment.className
                )}
                style={{ strokeDasharray, strokeDashoffset }}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="font-mono text-xl font-bold">{total}</div>
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
              verdicts
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatRow({ label, value, sub, accent }) {
  return (
    <div className="flex items-center justify-between border-b border-border/60 py-2 last:border-0">
      <span className="text-[12.5px] text-muted-foreground">{label}</span>
      <span className="text-right">
        <span className={cn('font-mono text-sm font-semibold', accent)}>{value}</span>
        {sub ? (
          <span className="ml-2 font-mono text-[10px] text-muted-foreground">{sub}</span>
        ) : null}
      </span>
    </div>
  );
}

function AttentionRow({ item }) {
  const meta = ATTENTION_VIEW_META[item.key] || ATTENTION_VIEW_META['open-prs'];
  const Icon = meta.icon;
  const Wrapper = item.to ? Link : 'div';
  return (
    <li>
      <Wrapper
        {...(item.to ? { to: item.to } : {})}
        className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className={cn('w-1 self-stretch rounded-full', meta.tone.rail)} />
        <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg', meta.tone.chip)}>
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                meta.tone.badge
              )}
            >
              {item.badge}
            </span>
            <span className="truncate text-sm font-medium">{item.title}</span>
          </div>
          <div className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
            {item.detail}
          </div>
        </div>
        <span className="hidden h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium transition-colors group-hover:bg-accent sm:inline-flex">
          {item.action}
          <ChevronRight className="h-3.5 w-3.5" />
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground sm:hidden" />
      </Wrapper>
    </li>
  );
}

function StreamRow({ row, isLast }) {
  const failed = row.status === 'failed';
  return (
    <li className="relative pl-6">
      <span
        className={cn(
          'absolute left-0 top-1 grid h-4 w-4 place-items-center rounded-full',
          failed
            ? 'bg-destructive/15 text-destructive'
            : row.verdict === 'approve'
              ? 'bg-success/15 text-success'
              : row.verdict === 'request_changes'
                ? 'bg-warning/15 text-warning'
                : 'bg-info/15 text-info'
        )}
      >
        {failed ? (
          <AlertTriangle className="h-2.5 w-2.5" />
        ) : row.live ? (
          <Radio className="h-2.5 w-2.5" />
        ) : (
          <ScanSearch className="h-2.5 w-2.5" />
        )}
      </span>
      {!isLast ? (
        <span className="absolute bottom-[-16px] left-[7px] top-5 w-px bg-border" />
      ) : null}
      <Link
        to={`/pulse/sessions/${row.id}`}
        aria-label={`Open review ${row.pr}: ${row.title}`}
        className="group -mx-2 -my-1 block rounded-lg px-2 py-1 transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px] text-muted-foreground">{row.pr}</span>
          <VerdictBadge verdict={row.verdict} />
          {failed ? (
            <span className="rounded-full border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-destructive">
              failed
            </span>
          ) : null}
          {row.live ? <LiveDot size="h-1.5 w-1.5" /> : null}
          <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
        </div>
        <div className="mt-1 truncate text-[13px] font-medium leading-snug">{row.title}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1" title="Tokens used">
            <Coins className="h-3 w-3" />
            {row.tokens}
          </span>
          <span className="inline-flex items-center gap-1" title="Review duration">
            <Clock className="h-3 w-3" />
            {row.mins}
          </span>
          <span
            className="inline-flex items-center gap-1"
            title={`${row.findings} ${plural(row.findings, 'finding')}`}
          >
            <AlertTriangle className="h-3 w-3" />
            {row.findings}
          </span>
          <span className="inline-flex items-center gap-1" title="Model">
            <Cpu className="h-3 w-3" />
            {row.model}
          </span>
          <span>· {row.ago}</span>
        </div>
      </Link>
    </li>
  );
}

function SkeletonPanel({ className, rows = 4 }) {
  return (
    <section className={cn('overflow-hidden rounded-xl border border-border bg-card', className)}>
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-4 w-4 rounded" />
          <Skeleton className="h-4 w-36" />
        </div>
        <Skeleton className="h-4 w-14" />
      </div>
      <div className="space-y-3 p-4">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-3 w-12" />
            </div>
            <Skeleton className="h-2 w-full rounded-full" />
          </div>
        ))}
      </div>
    </section>
  );
}

function PrReviewOverviewSkeleton() {
  return (
    <div
      className="mx-auto grid w-full max-w-[1500px] grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]"
      aria-label="Loading PR review overview"
    >
      <div className="min-w-0 space-y-5">
        <section aria-label="Loading review metrics">
          <div className="grid overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="flex min-h-[9.5rem] flex-col border-b border-r border-border p-4 md:last:border-r-0 xl:border-b-0 xl:last:border-r-0"
              >
                <div className="flex items-center gap-1.5">
                  <Skeleton className="h-3.5 w-3.5 rounded" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <Skeleton className="h-7 w-20" />
                  <Skeleton className="h-3 w-16" />
                </div>
                <div className="mt-auto flex h-6 items-end gap-[3px] pt-3">
                  {[45, 70, 55, 82, 48, 64].map((height, barIndex) => (
                    <Skeleton
                      key={barIndex}
                      className="w-full rounded-sm"
                      style={{ height: `${Math.max(18, height - index * 5)}%` }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-4 w-4 rounded" />
              <Skeleton className="h-4 w-32" />
            </div>
            <Skeleton className="h-4 w-8" />
          </div>
          <div className="divide-y divide-border">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 px-4 py-3">
                <Skeleton className="h-10 w-1 rounded-full" />
                <Skeleton className="h-8 w-8 rounded-lg" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-3 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="hidden h-8 w-24 rounded-lg sm:block" />
              </div>
            ))}
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-4 w-4 rounded" />
              <Skeleton className="h-4 w-36" />
            </div>
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="grid gap-5 p-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div className="flex h-44 items-end gap-2">
              {[40, 62, 78, 52, 86, 45, 68].map((height, index) => (
                <div key={index} className="flex flex-1 flex-col items-center gap-2">
                  <Skeleton
                    className="w-full max-w-10 rounded-md"
                    style={{ height: `${height}%` }}
                  />
                  <Skeleton className="h-2 w-8" />
                </div>
              ))}
            </div>
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="flex items-center justify-between gap-4">
                  <Skeleton className="h-3 w-32" />
                  <Skeleton className="h-4 w-16" />
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <SkeletonPanel rows={5} />
          <SkeletonPanel rows={4} />
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <SkeletonPanel rows={3} />
          <SkeletonPanel rows={5} />
        </div>
      </div>

      <aside className="min-w-0">
        <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card xl:sticky xl:top-0 xl:h-[calc(100vh-6rem)]">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-4 rounded" />
              <Skeleton className="h-4 w-36" />
            </div>
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
          <div className="flex items-center gap-3 border-b border-border px-4 py-2.5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-20" />
            <Skeleton className="ml-auto h-5 w-16" />
          </div>
          <div className="flex-1 space-y-5 overflow-hidden px-4 py-3">
            {Array.from({ length: 7 }).map((_, index) => (
              <div key={index} className="relative pl-6">
                <Skeleton className="absolute left-0 top-1 h-4 w-4 rounded-full" />
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-4 w-16 rounded-full" />
                  </div>
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-4/5" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

function plural(count, singular, pluralForm = `${singular}s`) {
  return count === 1 ? singular : pluralForm;
}

function newestRow(rows, predicate) {
  return rows
    .filter(predicate)
    .sort(
      (a, b) =>
        (new Date(b.session.created_at || b.session.completed_at).getTime() || 0) -
        (new Date(a.session.created_at || a.session.completed_at).getTime() || 0)
    )[0];
}

function buildSurfaceAttention({ derived, inbox, range }) {
  const items = [];
  const openPrs = inbox.filter(
    (item) => item.item_type === 'pull_request' && item.status !== 'completed'
  );
  const blocking = derived.findings.critical + derived.findings.error;

  if (derived.failed > 0) {
    items.push({
      key: 'failed',
      badge: 'failed',
      title: `${derived.failed} review ${plural(derived.failed, 'session')} failed and ${plural(derived.failed, 'needs', 'need')} triage`,
      detail: `${derived.completed} completed · ${derived.running} running in the last ${rangeLabel(range)}`,
      action: 'Open runs',
      to: '/pulse/runs',
    });
  }

  if (blocking > 0) {
    const blockingRow = newestRow(
      derived.rows,
      (row) => row.findings.critical + row.findings.error > 0
    );
    items.push({
      key: 'blocking',
      badge: 'findings',
      title: `${blocking} blocking ${plural(blocking, 'finding')} raised across recent reviews`,
      detail: `${derived.findings.critical} critical · ${derived.findings.error} error · ${derived.findings.warning} warning`,
      action: 'Review',
      to: blockingRow ? `/pulse/sessions/${blockingRow.session.id}` : '/pulse/runs',
    });
  }

  if (derived.verdicts.request_changes > 0) {
    const changesRow = newestRow(derived.rows, (row) => row.verdict === 'request_changes');
    items.push({
      key: 'changes',
      badge: 'changes',
      title: `${derived.verdicts.request_changes} ${plural(derived.verdicts.request_changes, 'review')} requested changes`,
      detail: changesRow?.output?.summary?.title || 'Authors need to address findings before merge',
      action: 'Triage',
      to: changesRow ? `/pulse/sessions/${changesRow.session.id}` : '/pulse/runs',
    });
  }

  if (derived.running > 0) {
    items.push({
      key: 'running',
      badge: 'live',
      title: `${derived.running} ${plural(derived.running, 'review is', 'reviews are')} still in progress`,
      detail: 'Follow along in the live review stream',
      action: 'Watch',
      to: '/pulse/runs',
    });
  }

  if (openPrs.length > 0) {
    items.push({
      key: 'open-prs',
      badge: 'inbox',
      title: `${openPrs.length} open ${plural(openPrs.length, 'PR')} waiting in the review inbox`,
      detail: 'Trigger reviews from the Pulse inbox',
      action: 'Open inbox',
      to: '/pulse',
    });
  }

  return items.slice(0, 4);
}

function SummaryMetricsSection({ derived, loading, range }) {
  if (loading) {
    return (
      <section aria-label="Loading review metrics">
        <div className="grid overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className="flex min-h-[9.5rem] flex-col border-b border-r border-border p-4 md:last:border-r-0 xl:border-b-0 xl:last:border-r-0"
            >
              <div className="flex items-center gap-1.5">
                <Skeleton className="h-3.5 w-3.5 rounded" />
                <Skeleton className="h-3 w-24" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <Skeleton className="h-7 w-20" />
                <Skeleton className="h-3 w-16" />
              </div>
              <div className="mt-auto flex h-6 items-end gap-[3px] pt-3">
                {[45, 70, 55, 82, 48, 64].map((height, barIndex) => (
                  <Skeleton
                    key={barIndex}
                    className="w-full rounded-sm"
                    style={{ height: `${Math.max(18, height - index * 5)}%` }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  const allTimeReviews =
    Number.isFinite(derived.reviews) && derived.reviews > derived.loadedReviews
      ? `${fmtCompact(derived.reviews)} all-time`
      : `in the last ${rangeLabel(range)}`;

  return (
    <section aria-label="Review metrics">
      <div className="grid overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        <MetricTile
          icon={GitPullRequest}
          label="PRs reviewed"
          value={derived.loadedReviews.toLocaleString()}
          detail={allTimeReviews}
          delta={derived.deltas?.reviews}
          bars={derived.sparkBars.reviews}
          barTone="primary"
          to="/pulse/runs"
        />
        <MetricTile
          icon={GitMerge}
          label="Completed reviews"
          value={derived.completed.toLocaleString()}
          detail={`${derived.running} running · ${derived.failed} failed`}
          delta={derived.deltas?.completed}
          bars={derived.sparkBars.completed}
          barTone="success"
          to="/pulse/runs"
        />
        <MetricTile
          icon={Clock}
          label="Median review time"
          value={formatMinutes(derived.medianMins)}
          detail={`p90 ${formatMinutes(derived.p90Mins)}`}
          delta={derived.deltas?.medianMins}
          deltaInvert
          bars={derived.sparkBars.reviewTime}
          barTone="info"
        />
        <MetricTile
          icon={BadgeCheck}
          label="Approval rate"
          value={derived.approvalRate == null ? 'n/a' : pct(derived.approvalRate)}
          detail={`${derived.verdicts.approve} of ${derived.verdictTotal} ${plural(derived.verdictTotal, 'verdict')}`}
          delta={derived.deltas?.approvalRate}
          bars={derived.sparkBars.approvals}
          barTone="violet"
        />
        <MetricTile
          icon={AlertTriangle}
          label="Failed reviews"
          value={derived.failed.toLocaleString()}
          status={derived.failed === 0 ? 'clear' : 'watch'}
          statusClass={
            derived.failed === 0
              ? 'bg-success/15 text-success'
              : 'bg-destructive/15 text-destructive'
          }
          progress={derived.loadedReviews ? (derived.completed / derived.loadedReviews) * 100 : 0}
          to="/pulse/runs"
        />
      </div>
    </section>
  );
}

function AttentionSection({ attention, loading, viewportRef }) {
  return (
    <section
      ref={viewportRef}
      aria-label="Needs attention"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <PanelHeader icon={Activity} title="Needs attention" count={attention.length || null} />
      {loading ? (
        <div className="divide-y divide-border">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="h-10 w-1 rounded-full" />
              <Skeleton className="h-8 w-8 rounded-lg" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <Skeleton className="hidden h-8 w-24 rounded-lg sm:block" />
            </div>
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {attention.length ? (
            attention.map((item) => <AttentionRow key={item.key} item={item} />)
          ) : (
            <li className="flex items-center gap-3 px-4 py-6">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-success/15 text-success">
                <BadgeCheck className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-medium">All clear</div>
                <div className="text-xs text-muted-foreground">
                  No failed runs, blocking findings, or waiting PRs right now.
                </div>
              </div>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

function DetailedAnalyticsSection({ derived, loading, range, viewportRef }) {
  const tokensPerReview = derived.tokensPerReview;
  const findingsTotal = derived.findingTotal;
  const verdictTotal = derived.verdictTotal || 1;

  return (
    <div ref={viewportRef} className="space-y-5" aria-label="PR review analytics">
      {loading ? (
        <>
          <section className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="flex items-center gap-2.5">
                <Skeleton className="h-4 w-4 rounded" />
                <Skeleton className="h-4 w-36" />
              </div>
              <Skeleton className="h-4 w-24" />
            </div>
            <div className="grid gap-5 p-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <div className="flex h-44 items-end gap-2">
                {[40, 62, 78, 52, 86, 45, 68].map((height, index) => (
                  <div key={index} className="flex flex-1 flex-col items-center gap-2">
                    <Skeleton
                      className="w-full max-w-10 rounded-md"
                      style={{ height: `${height}%` }}
                    />
                    <Skeleton className="h-2 w-8" />
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="flex items-center justify-between gap-4">
                    <Skeleton className="h-3 w-32" />
                    <Skeleton className="h-4 w-16" />
                  </div>
                ))}
              </div>
            </div>
          </section>
          <div className="grid gap-5 lg:grid-cols-2">
            <SkeletonPanel rows={5} />
            <SkeletonPanel rows={4} />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <SkeletonPanel rows={3} />
            <SkeletonPanel rows={5} />
          </div>
        </>
      ) : (
        <>
          <section
            aria-label="Review throughput"
            className="overflow-hidden rounded-xl border border-border bg-card"
          >
            <PanelHeader
              icon={GitPullRequest}
              title="Review throughput"
              right={
                <span className="font-mono text-[11px] text-muted-foreground">
                  {derived.loadedReviews.toLocaleString()} {plural(derived.loadedReviews, 'review')}{' '}
                  · last {rangeLabel(range)}
                </span>
              }
            />
            <div className="grid gap-5 p-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <ThroughputChart series={derived.prSeries} range={range} />
              <div>
                <StatRow
                  label="Approve"
                  value={derived.verdicts.approve.toLocaleString()}
                  sub={pct(derived.verdicts.approve / verdictTotal)}
                  accent="text-success"
                />
                <StatRow
                  label="Changes requested"
                  value={derived.verdicts.request_changes.toLocaleString()}
                  sub={pct(derived.verdicts.request_changes / verdictTotal)}
                  accent="text-warning"
                />
                <StatRow
                  label="Comment-only"
                  value={derived.verdicts.comment.toLocaleString()}
                  sub={pct(derived.verdicts.comment / verdictTotal)}
                  accent="text-info"
                />
                <StatRow
                  label="Median time to review"
                  value={formatMinutes(derived.medianMins)}
                  sub={`p90 ${formatMinutes(derived.p90Mins)}`}
                />
                <StatRow
                  label="Avg findings / PR"
                  value={
                    derived.loadedReviews ? (findingsTotal / derived.loadedReviews).toFixed(1) : '0'
                  }
                  sub={`${findingsTotal.toLocaleString()} total`}
                  accent="text-foreground"
                />
                <StatRow
                  label="LLM cost"
                  value={derived.totalCost ? `$${derived.totalCost.toFixed(2)}` : 'n/a'}
                  sub={`last ${rangeLabel(range)}`}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-px border-t border-border bg-border sm:grid-cols-4">
              {[
                {
                  icon: GitMerge,
                  label: 'Completed reviews',
                  value: derived.completed.toLocaleString(),
                  tone: 'text-success',
                },
                {
                  icon: MessageSquare,
                  label: 'Inline comments',
                  value: findingsTotal.toLocaleString(),
                },
                {
                  icon: Clock,
                  label: 'Median turnaround',
                  value: formatMinutes(derived.medianMins),
                },
                {
                  icon: Coins,
                  label: 'Tokens / review',
                  value: fmtCompact(Math.round(tokensPerReview)),
                },
              ].map((s) => (
                <div key={s.label} className="bg-card px-4 py-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <s.icon className="h-3.5 w-3.5" />
                    {s.label}
                  </div>
                  <div className={cn('mt-1 font-mono text-lg font-bold', s.tone)}>{s.value}</div>
                </div>
              ))}
            </div>
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="overflow-hidden rounded-xl border border-border bg-card">
              <PanelHeader
                icon={AlertTriangle}
                title="Findings by severity"
                count={findingsTotal}
              />
              <div className="space-y-3 p-4">
                {SEVERITY_META.map((s) => {
                  const v = derived.findings[s.key] || 0;
                  return (
                    <div key={s.key}>
                      <div className="mb-1 flex items-center justify-between text-[12px]">
                        <span
                          className={cn(
                            'rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                            findingSeverityTone[s.key]
                          )}
                        >
                          {s.label}
                        </span>
                        <span className="font-mono text-muted-foreground">{v}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <AnimatedMeter
                          className={cn(
                            s.key === 'critical'
                              ? 'bg-destructive'
                              : s.key === 'error'
                                ? 'bg-orange-500'
                                : s.key === 'warning'
                                  ? 'bg-warning'
                                  : s.key === 'info'
                                    ? 'bg-info'
                                    : 'bg-muted-foreground/50'
                          )}
                          value={findingsTotal ? (v / findingsTotal) * 100 : 0}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-border bg-card">
              <PanelHeader icon={GitMerge} title="Verdict mix" count={derived.verdictTotal} />
              <div className="p-4">
                <VerdictDonut verdicts={derived.verdicts} total={derived.verdictTotal} />
                <div className="flex h-3 overflow-hidden rounded-full">
                  <span
                    className="bg-success transition-[width] duration-700 ease-out"
                    style={{ width: `${(derived.verdicts.approve / verdictTotal) * 100}%` }}
                  />
                  <span
                    className="bg-info transition-[width] delay-75 duration-700 ease-out"
                    style={{ width: `${(derived.verdicts.comment / verdictTotal) * 100}%` }}
                  />
                  <span
                    className="bg-warning transition-[width] delay-100 duration-700 ease-out"
                    style={{
                      width: `${(derived.verdicts.request_changes / verdictTotal) * 100}%`,
                    }}
                  />
                </div>
                <div className="mt-4 space-y-1">
                  <StatRow
                    label="Approve"
                    value={derived.verdicts.approve}
                    sub={pct(derived.verdicts.approve / verdictTotal)}
                    accent="text-success"
                  />
                  <StatRow
                    label="Comment"
                    value={derived.verdicts.comment}
                    sub={pct(derived.verdicts.comment / verdictTotal)}
                    accent="text-info"
                  />
                  <StatRow
                    label="Request changes"
                    value={derived.verdicts.request_changes}
                    sub={pct(derived.verdicts.request_changes / verdictTotal)}
                    accent="text-warning"
                  />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <GitMerge className="h-3.5 w-3.5" />
                      Approved
                    </div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-success">
                      {derived.verdicts.approve}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <FileDiff className="h-3.5 w-3.5" />
                      Changes req.
                    </div>
                    <div className="mt-0.5 font-mono text-lg font-bold text-warning">
                      {derived.verdicts.request_changes}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="overflow-hidden rounded-xl border border-border bg-card">
              <PanelHeader icon={Cpu} title="Model usage" />
              <div className="space-y-4 p-4">
                {derived.models.length ? (
                  derived.models.map((m) => (
                    <div key={m.name}>
                      <div className="mb-1 flex items-center justify-between text-[12.5px]">
                        <span className="inline-flex items-center gap-1.5 font-mono font-medium">
                          <Sparkles className="h-3.5 w-3.5 text-chart-4" />
                          {m.name}
                        </span>
                        <span className="font-mono text-muted-foreground">
                          {fmtCompact(m.tokens)} · {m.reviews} PRs
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <AnimatedMeter className={m.tone} value={m.share * 100} />
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-lg border border-border bg-muted/30 px-3 py-4 text-sm text-muted-foreground">
                    No model usage reported for reviews in this range yet.
                  </div>
                )}
                <p className="pt-1 text-[11px] leading-snug text-muted-foreground">
                  Token share by model across reviews in the last {rangeLabel(range)}.
                </p>
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-border bg-card">
              <PanelHeader icon={Bot} title="Top repositories" count={derived.repos.length} />
              <div className="divide-y divide-border">
                {derived.repos.length ? (
                  derived.repos.map((r) => (
                    <div key={r.repo} className="flex items-center gap-3 px-4 py-2.5">
                      <BadgeCheck className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-medium">{r.repo}</div>
                        <div className="font-mono text-[10px] text-muted-foreground">
                          {r.reviews} reviews · {fmtCompact(r.tokens)} tokens · {r.findings}{' '}
                          findings
                        </div>
                      </div>
                      <VerdictBadge verdict={r.verdict} />
                    </div>
                  ))
                ) : (
                  <div className="px-4 py-6 text-sm text-muted-foreground">
                    No repository activity in this range yet.
                  </div>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function LiveStreamSection({ derived, stream, loading, range, viewportRef }) {
  return (
    <aside ref={viewportRef} className="min-w-0" aria-label="Live review stream">
      <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card xl:sticky xl:top-0 xl:h-[calc(100vh-6rem)]">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Live review stream</h2>
          </div>
          {derived.running > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
              <LiveDot size="h-1.5 w-1.5" />
              {derived.running} live
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
              idle
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 border-b border-border px-4 py-2.5 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <GitMerge className="h-3.5 w-3.5" />
            {derived.completed.toLocaleString()} complete
          </span>
          <span className="inline-flex items-center gap-1">
            <Radio className="h-3.5 w-3.5" />
            {derived.running.toLocaleString()} live
          </span>
          <span className="ml-auto inline-flex items-center gap-1">
            <Badge variant="secondary" className="h-5 px-1.5 font-mono text-[10px]">
              {derived.loadedReviews}
            </Badge>
            reviews
          </span>
        </div>
        {loading ? (
          <div className="flex-1 space-y-5 overflow-hidden px-4 py-3">
            {Array.from({ length: 7 }).map((_, index) => (
              <div key={index} className="relative pl-6">
                <Skeleton className="absolute left-0 top-1 h-4 w-4 rounded-full" />
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-4 w-16 rounded-full" />
                  </div>
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-4/5" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <ol className="relative flex-1 space-y-4 overflow-y-auto px-4 py-3">
            {stream.length ? (
              stream.map((row, i) => (
                <StreamRow key={row.id} row={row} isLast={i === stream.length - 1} />
              ))
            ) : (
              <li className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-muted text-muted-foreground">
                  <ScanSearch className="h-5 w-5" />
                </span>
                <p className="text-sm font-medium">No reviews in the last {rangeLabel(range)}</p>
                <p className="text-xs leading-snug text-muted-foreground">
                  New PR review sessions will stream in here automatically.
                </p>
              </li>
            )}
          </ol>
        )}
        <div className="border-t border-border px-4 py-2.5">
          <Link
            to="/pulse/runs"
            className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg text-xs text-muted-foreground transition-colors hover:bg-accent"
          >
            View all reviews
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </aside>
  );
}

const RANGE_STORAGE_KEY = 'aziron-pulse-pr-review-range';

function readStoredRange() {
  try {
    const stored = window.localStorage.getItem(RANGE_STORAGE_KEY);
    return RANGES.some((r) => r.id === stored) ? stored : '7d';
  } catch {
    return '7d';
  }
}

export default function PulsePrReviewOverview() {
  const navigate = useNavigate();
  const { setHideAppHeader } = useHeaderActions();
  const loadErrorRef = useRef(new Set());
  const [range, setRange] = useState(readStoredRange);
  const [cmdOpen, setCmdOpen] = useState(false);

  const changeRange = (id) => {
    setRange(id);
    try {
      window.localStorage.setItem(RANGE_STORAGE_KEY, id);
    } catch {
      // Range persistence is best-effort; private mode may block storage.
    }
  };
  const { ref: attentionGateRef, isActive: isAttentionActive } = useViewportGate();
  const { ref: detailsGateRef, isActive: isDetailsActive } = useViewportGate();
  const { ref: liveGateRef, isActive: isLiveActive } = useViewportGate();

  const summaryData = usePulsePrReviewOverviewData({
    range,
    dashboardEnabled: true,
    sessionsEnabled: true,
  });
  const attentionData = usePulsePrReviewOverviewData({
    range,
    dashboardEnabled: false,
    sessionsEnabled: isAttentionActive,
    inboxEnabled: isAttentionActive,
  });
  const detailsData = usePulsePrReviewOverviewData({
    range,
    dashboardEnabled: false,
    sessionsEnabled: isDetailsActive,
    reviewDetailsEnabled: isDetailsActive,
  });
  const liveData = usePulsePrReviewOverviewData({
    range,
    dashboardEnabled: false,
    sessionsEnabled: isLiveActive,
  });
  const paletteData = usePulsePrReviewOverviewData({
    range,
    dashboardEnabled: false,
    sessionsEnabled: cmdOpen,
    inboxEnabled: cmdOpen,
    connectionsEnabled: cmdOpen,
  });

  useEffect(() => {
    setHideAppHeader(true);
    return () => setHideAppHeader(false);
  }, [setHideAppHeader]);

  useEffect(() => {
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && (event.key === 'k' || event.key === 'K')) {
        event.preventDefault();
        setCmdOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    [
      summaryData.loadError,
      attentionData.loadError,
      detailsData.loadError,
      liveData.loadError,
      paletteData.loadError,
    ]
      .filter(Boolean)
      .forEach((error) => {
        const message = error?.message || 'Failed to load PR review overview';
        if (loadErrorRef.current.has(message)) return;
        loadErrorRef.current.add(message);
        toast.error(message);
      });
  }, [
    attentionData.loadError,
    detailsData.loadError,
    liveData.loadError,
    paletteData.loadError,
    summaryData.loadError,
  ]);

  const headerDerived = summaryData.derived;
  const attention = buildSurfaceAttention({
    derived: attentionData.derived,
    inbox: attentionData.inbox,
    range,
  });
  const detailsLoading =
    isDetailsActive &&
    (detailsData.initialLoading ||
      (detailsData.refreshing && detailsData.derived.hydratedCount === 0));
  const attentionLoading = !isAttentionActive || attentionData.initialLoading;
  const analyticsLoading = !isDetailsActive || detailsLoading;
  const liveLoading = isLiveActive && liveData.initialLoading;
  const streamLoading = !isLiveActive || liveLoading;

  return (
    <div className="pulse-root flex min-h-full flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
        <div className="flex min-h-16 items-center gap-1.5 px-2 py-2 sm:gap-2 sm:px-5 xl:h-16 xl:gap-3 xl:py-0">
          <div className="order-1 flex min-w-[8.5rem] flex-1 items-center gap-2 sm:min-w-[10rem] sm:gap-2.5 lg:min-w-[12rem]">
            <SidebarCollapseToggle />
            <LiveDot size="h-2.5 w-2.5" />
            <h1 className="shrink-0 whitespace-nowrap text-[15px] font-semibold">PR Review</h1>
            <span className="hidden min-w-0 truncate whitespace-nowrap font-mono text-[11px] text-muted-foreground lg:inline">
              · {headerDerived.loadedReviews} {plural(headerDerived.loadedReviews, 'review')} in the
              last {rangeLabel(range)}
              {summaryData.lastUpdated ? ` · updated ${relativeTime(summaryData.lastUpdated)}` : ''}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            aria-label="Search reviews, repos, findings"
            className="group order-2 grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-input bg-muted/50 p-0 text-sm text-muted-foreground transition-colors hover:border-ring/50 lg:flex lg:w-[min(18rem,24vw)] lg:max-w-xs lg:items-center lg:justify-start lg:gap-2 lg:px-3"
          >
            <Search className="h-4 w-4 shrink-0" />
            <span className="hidden truncate lg:inline">Search reviews, repos, findings…</span>
            <kbd className="ml-auto hidden rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] xl:inline">
              ⌘K
            </kbd>
          </button>

          <div className="order-3 inline-flex shrink-0 gap-0.5 rounded-lg border border-border bg-muted/40 p-1 sm:gap-1">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={range === r.id}
                onClick={() => changeRange(r.id)}
                className={cn(
                  'rounded-md px-2 py-1 text-xs font-medium transition-colors sm:px-2.5',
                  range === r.id
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {r.label}
              </button>
            ))}
          </div>

          <Button
            variant="outline"
            size="icon"
            className="order-4 h-9 w-9 shrink-0"
            aria-label="Refresh"
            onClick={summaryData.refresh}
            disabled={summaryData.refreshing}
          >
            <RefreshCcw className={cn('h-4 w-4', summaryData.refreshing && 'animate-spin')} />
          </Button>
        </div>
      </header>

      <div className="pulse-grid flex-1 overflow-y-auto px-5 py-5">
        {summaryData.initialLoading ? (
          <PrReviewOverviewSkeleton />
        ) : (
          <div className="mx-auto grid w-full max-w-[1500px] grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-w-0 space-y-5">
              <SummaryMetricsSection
                derived={summaryData.derived}
                loading={summaryData.initialLoading}
                range={range}
              />
              <AttentionSection
                attention={attention}
                loading={attentionLoading}
                viewportRef={attentionGateRef}
              />
              <DetailedAnalyticsSection
                derived={detailsData.derived}
                loading={analyticsLoading}
                range={range}
                viewportRef={detailsGateRef}
              />
            </div>
            <LiveStreamSection
              derived={liveData.derived}
              stream={liveData.stream}
              loading={streamLoading}
              range={range}
              viewportRef={liveGateRef}
            />
          </div>
        )}
      </div>
      {cmdOpen ? (
        <PulseCommandPalette
          open
          onOpenChange={setCmdOpen}
          inbox={paletteData.inbox}
          sessions={paletteData.sessions}
          connections={paletteData.connections}
          onOpenItem={(item) => {
            if (item.html_url) window.open(item.html_url, '_blank', 'noopener');
          }}
          onOpenSession={(session) => navigate(`/pulse/sessions/${session.id}`)}
          onFilterRepo={() => navigate('/pulse')}
        />
      ) : null}
    </div>
  );
}
