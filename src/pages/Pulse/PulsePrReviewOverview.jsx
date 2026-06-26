import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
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
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useHeaderActions } from '@/components/app-layout';
import { cn } from '@/lib/utils';
import { pulseApi } from '@/services/pulseApiService';
import { LiveDot, VerdictBadge } from '@/components/pulse/atoms';
import { findingSeverityTone, relativeTime } from '@/lib/pulse/format';

// ──────────────────────────────────────────────────────────────────────────────
// PR Review · Mission Control
//
// Metrics-first overview scoped to autonomous PR review. Values are derived from
// the same live Pulse endpoints as the main Overview page, plus hydrated
// pr-review outputs where the backend exposes verdicts/findings.
// ──────────────────────────────────────────────────────────────────────────────

const RANGES = [
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
];

const SEVERITY_META = [
  { key: 'critical', label: 'Critical' },
  { key: 'error', label: 'Error' },
  { key: 'warning', label: 'Warning' },
  { key: 'info', label: 'Info' },
  { key: 'note', label: 'Note' },
];

const EMPTY_COUNTS = { approve: 0, comment: 0, request_changes: 0 };
const EMPTY_FINDINGS = { critical: 0, error: 0, warning: 0, info: 0, note: 0 };
const MODEL_TONES = ['bg-chart-4', 'bg-chart-3', 'bg-chart-2', 'bg-info', 'bg-success'];
const RANGE_MS = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

// ── formatting ────────────────────────────────────────────────────────────────
function fmtCompact(n) {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return String(n);
}
function pct(n) {
  return Number.isFinite(n) ? `${Math.round(n * 100)}%` : 'n/a';
}

function numberOrZero(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function parseTime(value) {
  const n = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(n) ? n : 0;
}

function rangeLabel(range) {
  if (range === '24h') return '24h';
  if (range === '7d') return '7d';
  return '30d';
}

function normalizeVerdict(value) {
  const v = String(value || '').toLowerCase();
  if (['approved', 'approve', 'pass'].includes(v)) return 'approve';
  if (['request_changes', 'changes_requested', 'request changes', 'changes'].includes(v)) {
    return 'request_changes';
  }
  if (['comment', 'commented', 'neutral'].includes(v)) return 'comment';
  return '';
}

function sessionUsage(session) {
  return session?.metadata?.llm_usage || session?.llm_usage || {};
}

function usageTokens(usage) {
  const total = numberOrZero(usage.total_tokens);
  if (total > 0) return total;
  return (
    numberOrZero(usage.input_tokens) +
    numberOrZero(usage.output_tokens) +
    numberOrZero(usage.cache_read_tokens) +
    numberOrZero(usage.cache_write_tokens)
  );
}

function sessionModel(session) {
  const metadata = session?.metadata || {};
  const usage = sessionUsage(session);
  return (
    usage.model ||
    metadata.llm_model ||
    metadata.model ||
    metadata.workspace?.llm_model ||
    session?.llm_model ||
    session?.model ||
    ''
  );
}

function sessionRepo(session, output) {
  return (
    output?.repo_full_name ||
    session?.repo_full_name ||
    session?.metadata?.repo_full_name ||
    session?.metadata?.repo ||
    ''
  );
}

function sessionPrLabel(session, output) {
  const repo = sessionRepo(session, output).split('/').at(-1) || 'PR';
  const number = output?.pr_number || session?.pr_number || session?.metadata?.pr_number;
  return number ? `${repo} #${number}` : repo;
}

function sessionTitle(session, output) {
  return (
    output?.summary?.title ||
    output?.title ||
    session?.title ||
    session?.metadata?.title ||
    session?.metadata?.pull_request_title ||
    'PR review'
  );
}

function sessionDurationMinutes(session, now) {
  const start = parseTime(session?.started_at) || parseTime(session?.created_at);
  const end = parseTime(session?.completed_at) || now;
  if (!start || end < start) return null;
  return (end - start) / 60000;
}

function formatMinutes(value) {
  if (!Number.isFinite(value)) return 'n/a';
  if (value < 1) return `${Math.max(Math.round(value * 60), 1)}s`;
  return `${value.toFixed(value >= 10 ? 0 : 1)}m`;
}

function percentile(values, p) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index];
}

function reviewComments(output) {
  const comments = output?.findings?.comments;
  return Array.isArray(comments) ? comments : [];
}

function findingCounts(output) {
  return reviewComments(output).reduce(
    (acc, finding) => {
      const severity = String(finding?.severity || 'note').toLowerCase();
      acc[severity in acc ? severity : 'note'] += 1;
      return acc;
    },
    { ...EMPTY_FINDINGS }
  );
}

function buildSeries(rows, range, now) {
  const bucketCount = range === '24h' ? 6 : range === '7d' ? 7 : 4;
  const span = RANGE_MS[range];
  const bucketMs = span / bucketCount;
  const buckets = Array.from({ length: bucketCount }, (_, index) => ({
    t:
      range === '24h'
        ? `${Math.max(0, 24 - (bucketCount - index) * 4)}h`
        : range === '7d'
          ? new Date(now - (bucketCount - index - 1) * bucketMs).toLocaleDateString(undefined, {
              weekday: 'short',
            })
          : `W${index + 1}`,
    approve: 0,
    comment: 0,
    changes: 0,
  }));

  rows.forEach((row) => {
    const time = parseTime(row.session.created_at || row.session.completed_at);
    if (!time) return;
    const index = Math.min(
      bucketCount - 1,
      Math.max(0, Math.floor((time - (now - span)) / bucketMs))
    );
    const key = row.verdict === 'request_changes' ? 'changes' : row.verdict || 'comment';
    if (key in buckets[index]) buckets[index][key] += 1;
  });

  return buckets;
}

function buildAttention({ d, inbox }) {
  const openPrs = inbox.filter(
    (item) => item.item_type === 'pull_request' && item.status !== 'completed'
  );
  const critical = d.findings.critical + d.findings.error;
  const attention = [];

  if (critical > 0) {
    attention.push({
      key: 'blocking',
      icon: AlertTriangle,
      tone: {
        rail: 'bg-destructive',
        chip: 'bg-destructive/15 text-destructive',
        badge: 'bg-destructive/15 text-destructive',
      },
      badge: 'findings',
      title: `${critical} critical/error findings in hydrated PR reviews`,
      detail: `${d.findings.critical} critical · ${d.findings.error} error · ${d.findings.warning} warning`,
      action: 'Review',
    });
  }

  if (d.verdicts.request_changes > 0) {
    attention.push({
      key: 'changes',
      icon: FileDiff,
      tone: {
        rail: 'bg-warning',
        chip: 'bg-warning/15 text-warning',
        badge: 'bg-warning/15 text-warning',
      },
      badge: 'changes',
      title: `${d.verdicts.request_changes} reviews requested changes`,
      detail: 'Derived from live pr-review verdict payloads',
      action: 'Triage',
    });
  }

  if (openPrs.length > 0) {
    attention.push({
      key: 'open-prs',
      icon: Clock,
      tone: { rail: 'bg-info', chip: 'bg-info/15 text-info', badge: 'bg-info/15 text-info' },
      badge: 'inbox',
      title: `${openPrs.length} open PR inbox items can be reviewed`,
      detail: 'From the live Pulse inbox endpoint',
      action: 'Open inbox',
    });
  }

  return attention.slice(0, 3);
}

// ── small building blocks ───────────────────────────────────────────────────────
function DeltaPill({ value, invert }) {
  if (value == null) return null;
  const up = value >= 0;
  // For cost, a downward move is good — invert the tone.
  const good = invert ? !up : up;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold',
        good ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive'
      )}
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
    <Link to={to} className={className}>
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

// ── review-throughput chart: animated verdict trend from live review buckets ───
function ThroughputChart({ series }) {
  const [hoverIndex, setHoverIndex] = useState(null);
  const width = 640;
  const height = 220;
  const pad = { left: 28, right: 24, top: 18, bottom: 34 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const baseline = pad.top + plotH;
  const max = Math.max(
    ...series.map((d) =>
      Math.max(d.approve, d.comment, d.changes, d.approve + d.comment + d.changes)
    ),
    1
  );
  const allZero = series.every((d) => d.approve + d.comment + d.changes === 0);
  const zeroLanes = {
    approve: baseline - plotH * 0.34,
    comment: baseline - plotH * 0.22,
    changes: baseline - plotH * 0.1,
    total: baseline - plotH * 0.44,
  };
  const xFor = (index) =>
    series.length <= 1 ? pad.left + plotW / 2 : pad.left + (plotW * index) / (series.length - 1);
  const yFor = (value) => baseline - (value / max) * plotH;
  const displayYFor = (key, value) => (allZero ? zeroLanes[key] : yFor(value));
  const withPoints = (key) =>
    series.map((d, index) => ({
      x: xFor(index),
      y: displayYFor(key, d[key]),
      value: d[key],
      label: d.t,
    }));
  const totalPoints = series.map((d, index) => ({
    x: xFor(index),
    y: displayYFor('total', d.approve + d.comment + d.changes),
    value: d.approve + d.comment + d.changes,
    label: d.t,
  }));
  const paths = [
    {
      key: 'approve',
      label: 'Approve',
      points: withPoints('approve'),
      stroke: 'stroke-success',
      dot: 'fill-success',
    },
    {
      key: 'comment',
      label: 'Comment',
      points: withPoints('comment'),
      stroke: 'stroke-info',
      dot: 'fill-info',
    },
    {
      key: 'changes',
      label: 'Changes',
      points: withPoints('changes'),
      stroke: 'stroke-warning',
      dot: 'fill-warning',
    },
  ];
  const activeIndex = hoverIndex ?? Math.max(series.length - 1, 0);
  const active = series[activeIndex];
  const activeX = xFor(activeIndex);
  const activeTotal = active ? active.approve + active.comment + active.changes : 0;
  const activeY = displayYFor('total', activeTotal);

  return (
    <div>
      <div
        className="relative h-60 overflow-hidden rounded-lg border border-border/70 bg-background"
        onMouseLeave={() => setHoverIndex(null)}
      >
        <style>
          {`
            @keyframes pr-review-line-draw {
              from { stroke-dashoffset: 1; opacity: .35; }
              to { stroke-dashoffset: 0; opacity: 1; }
            }
            @keyframes pr-review-area-rise {
              from { opacity: 0; transform: translateY(10px); }
              to { opacity: 1; transform: translateY(0); }
            }
            @keyframes pr-review-point-pulse {
              0%, 100% { opacity: .16; transform: scale(.75); }
              50% { opacity: .5; transform: scale(1.45); }
            }
            @keyframes pr-review-guide-glow {
              0%, 100% { opacity: .45; }
              50% { opacity: .9; }
            }
          `}
        </style>
        <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full">
          <defs>
            <linearGradient id="pr-throughput-area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
            </linearGradient>
            <filter id="pr-throughput-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <text x={pad.left} y={18} className="fill-foreground text-[11px] font-semibold">
            Live verdict trend
          </text>
          <text
            x={width - pad.right}
            y={18}
            textAnchor="end"
            className="fill-muted-foreground font-mono text-[10px]"
          >
            {activeTotal} active bucket reviews
          </text>

          {[0.25, 0.5, 0.75, 1].map((tick) => (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={baseline - plotH * tick}
                y2={baseline - plotH * tick}
                className="stroke-border/80"
                strokeDasharray="4 8"
              />
              <text
                x={pad.left - 8}
                y={baseline - plotH * tick + 3}
                textAnchor="end"
                className="fill-muted-foreground/80 font-mono text-[9px]"
              >
                {Math.round(max * tick)}
              </text>
            </g>
          ))}
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={baseline}
            y2={baseline}
            className="stroke-border"
          />

          <path
            d={areaPath(totalPoints, baseline)}
            className="text-primary"
            fill="url(#pr-throughput-area)"
            style={{ animation: 'pr-review-area-rise 700ms ease-out both' }}
          />

          {paths.map((path, pathIndex) => (
            <g key={path.key}>
              <path
                d={smoothPath(path.points)}
                fill="none"
                pathLength="1"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter="url(#pr-throughput-glow)"
                className={cn(path.stroke)}
                style={{
                  strokeDasharray: 1,
                  animation: `pr-review-line-draw 900ms ${pathIndex * 100}ms ease-out both`,
                }}
              />
              {path.points.map((point, index) => {
                const activePoint = activeIndex === index;
                return (
                  <g key={`${path.key}-${point.label}`}>
                    {activePoint ? (
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r="9"
                        className={cn(path.dot, 'origin-center')}
                        style={{
                          transformBox: 'fill-box',
                          animation: 'pr-review-point-pulse 1.5s ease-in-out infinite',
                        }}
                      />
                    ) : null}
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r={activePoint ? 6.5 : 4}
                      className={cn(
                        path.dot,
                        'stroke-background transition-[r,opacity] duration-200',
                        activePoint ? 'opacity-100' : 'opacity-75'
                      )}
                      strokeWidth="2.5"
                    />
                  </g>
                );
              })}
            </g>
          ))}

          {allZero ? (
            <g className="pointer-events-none">
              <rect
                x={pad.left + 12}
                y={pad.top + 34}
                width="220"
                height="38"
                rx="8"
                className="fill-background/80 stroke-border"
              />
              <text x={pad.left + 26} y={pad.top + 56} className="fill-foreground text-[11px]">
                No review throughput yet
              </text>
              <text
                x={pad.left + 26}
                y={pad.top + 70}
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
                className="stroke-primary/50"
                strokeDasharray="4 5"
                style={{ animation: 'pr-review-guide-glow 1.4s ease-in-out infinite' }}
              />
              <foreignObject
                x={Math.min(Math.max(activeX - 72, 8), width - 152)}
                y={Math.max(pad.top + 8, activeY - 78)}
                width="144"
                height="74"
              >
                <div className="rounded-lg border border-border bg-card/95 p-2 text-[10px] shadow-lg backdrop-blur">
                  <div className="mb-1 flex items-center justify-between gap-2 font-mono font-semibold">
                    <span>{active.t}</span>
                    <span>{activeTotal} reviews</span>
                  </div>
                  <div className="space-y-0.5 font-mono text-muted-foreground">
                    <div className="flex justify-between gap-2">
                      <span className="text-success">Approve</span>
                      <span>{active.approve}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-info">Comment</span>
                      <span>{active.comment}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-warning">Changes</span>
                      <span>{active.changes}</span>
                    </div>
                  </div>
                </div>
              </foreignObject>
            </g>
          ) : null}

          {series.map((d, index) => (
            <g key={d.t}>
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
              <title>
                {`${d.t}: ${d.approve} approve, ${d.comment} comment, ${d.changes} changes`}
              </title>
              <text
                x={xFor(index)}
                y={height - 12}
                textAnchor="middle"
                className={cn(
                  'fill-muted-foreground font-mono text-[10px] transition-colors',
                  activeIndex === index && 'fill-foreground'
                )}
              >
                {d.t}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <Legend className="bg-success" label="Approve" />
        <Legend className="bg-info" label="Comment" />
        <Legend className="bg-warning" label="Changes" />
      </div>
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

function Legend({ className, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('h-2.5 w-2.5 rounded-sm', className)} />
      {label}
    </span>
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
  const Icon = item.icon;
  return (
    <li className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40">
      <span className={cn('w-1 self-stretch rounded-full', item.tone.rail)} />
      <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg', item.tone.chip)}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
              item.tone.badge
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
      <button
        type="button"
        className="hidden h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium transition-colors hover:bg-accent sm:inline-flex"
      >
        {item.action}
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </li>
  );
}

function StreamRow({ row, isLast }) {
  return (
    <li className="relative pl-6">
      <span
        className={cn(
          'absolute left-0 top-1 grid h-4 w-4 place-items-center rounded-full',
          row.verdict === 'approve'
            ? 'bg-success/15 text-success'
            : row.verdict === 'request_changes'
              ? 'bg-warning/15 text-warning'
              : 'bg-info/15 text-info'
        )}
      >
        {row.live ? <Radio className="h-2.5 w-2.5" /> : <ScanSearch className="h-2.5 w-2.5" />}
      </span>
      {!isLast ? (
        <span className="absolute bottom-[-16px] left-[7px] top-5 w-px bg-border" />
      ) : null}
      <div className="flex items-center gap-1.5">
        <span className="font-mono text-[10px] text-muted-foreground">{row.pr}</span>
        <VerdictBadge verdict={row.verdict} />
        {row.live ? <LiveDot size="h-1.5 w-1.5" /> : null}
      </div>
      <div className="mt-1 truncate text-[13px] font-medium leading-snug">{row.title}</div>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Coins className="h-3 w-3" />
          {row.tokens}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3 w-3" />
          {row.mins}
        </span>
        <span className="inline-flex items-center gap-1">
          <AlertTriangle className="h-3 w-3" />
          {row.findings}
        </span>
        <span className="inline-flex items-center gap-1">
          <Cpu className="h-3 w-3" />
          {row.model}
        </span>
        <span>· {row.ago}</span>
      </div>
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

export default function PulsePrReviewOverview() {
  const { setHideAppHeader } = useHeaderActions();
  const [range, setRange] = useState('7d');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dashboard, setDashboard] = useState({});
  const [inbox, setInbox] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [reviewOutputs, setReviewOutputs] = useState({});
  const [lastUpdated, setLastUpdated] = useState(null);
  const [asOf, setAsOf] = useState(() => Date.now());

  useEffect(() => {
    setHideAppHeader(true);
    return () => setHideAppHeader(false);
  }, [setHideAppHeader]);

  const load = async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    setRefreshing(true);
    try {
      const [dash, inboxRes, sessionsRes] = await Promise.all([
        pulseApi.dashboard(),
        pulseApi.inbox({ status: 'all', limit: 200 }),
        pulseApi.sessions({ metric: 'pr_reviews', limit: 200 }),
      ]);
      const nextSessions = sessionsRes?.sessions || [];
      const hydrateTargets = nextSessions.slice(0, 80);
      const hydrated = await Promise.allSettled(
        hydrateTargets.map((session) => pulseApi.prReview(session.id))
      );
      const nextOutputs = {};
      hydrated.forEach((result, index) => {
        if (result.status === 'fulfilled' && result.value) {
          nextOutputs[hydrateTargets[index].id] = result.value;
        }
      });
      setDashboard(dash || {});
      setInbox(inboxRes?.items || []);
      setSessions(nextSessions);
      setReviewOutputs(nextOutputs);
      const loadedAt = Date.now();
      setAsOf(loadedAt);
      setLastUpdated(new Date(loadedAt));
    } catch (error) {
      toast.error(error.message || 'Failed to load PR review overview');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
    const id = window.setInterval(() => {
      if (!document.hidden) load({ quiet: true });
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  const derived = useMemo(() => {
    const cutoff = asOf - RANGE_MS[range];
    const rows = sessions
      .map((session) => {
        const output = reviewOutputs[session.id];
        const usage = sessionUsage(session);
        const tokens = usageTokens(usage);
        const findings = findingCounts(output);
        return {
          session,
          output,
          usage,
          tokens,
          cost: numberOrZero(usage.cost_usd),
          model: sessionModel(session),
          repo: sessionRepo(session, output),
          verdict: normalizeVerdict(output?.verdict || session?.verdict),
          findings,
          findingTotal: Object.values(findings).reduce((sum, n) => sum + n, 0),
          duration: sessionDurationMinutes(session, asOf),
        };
      })
      .filter((row) => {
        const time = parseTime(row.session.created_at || row.session.completed_at);
        return !time || time >= cutoff;
      });

    const verdicts = { ...EMPTY_COUNTS };
    const findings = { ...EMPTY_FINDINGS };
    const durations = [];
    const modelMap = new Map();
    const repoMap = new Map();

    rows.forEach((row) => {
      if (row.verdict) verdicts[row.verdict] += 1;
      Object.keys(findings).forEach((key) => {
        findings[key] += row.findings[key] || 0;
      });
      if (Number.isFinite(row.duration) && row.session.status === 'completed') {
        durations.push(row.duration);
      }
      if (row.model) {
        const current = modelMap.get(row.model) || { name: row.model, tokens: 0, reviews: 0 };
        current.tokens += row.tokens;
        current.reviews += 1;
        modelMap.set(row.model, current);
      }
      if (row.repo) {
        const current = repoMap.get(row.repo) || {
          repo: row.repo,
          reviews: 0,
          tokens: 0,
          findings: 0,
          verdicts: { ...EMPTY_COUNTS },
        };
        current.reviews += 1;
        current.tokens += row.tokens;
        current.findings += row.findingTotal;
        if (row.verdict) current.verdicts[row.verdict] += 1;
        repoMap.set(row.repo, current);
      }
    });

    const totalTokens = rows.reduce((sum, row) => sum + row.tokens, 0);
    const totalCost = rows.reduce((sum, row) => sum + row.cost, 0);
    const findingTotal = Object.values(findings).reduce((sum, n) => sum + n, 0);
    const hydratedCount = rows.filter((row) => row.output).length;
    const verdictTotal = Object.values(verdicts).reduce((sum, n) => sum + n, 0);
    const models = [...modelMap.values()]
      .sort((a, b) => b.tokens - a.tokens)
      .slice(0, 5)
      .map((model, index) => ({
        ...model,
        share: totalTokens ? model.tokens / totalTokens : 0,
        tone: MODEL_TONES[index % MODEL_TONES.length],
      }));
    const repos = [...repoMap.values()]
      .sort((a, b) => b.reviews - a.reviews)
      .slice(0, 5)
      .map((repo) => {
        const topVerdict = Object.entries(repo.verdicts).sort((a, b) => b[1] - a[1])[0]?.[0];
        return { ...repo, verdict: repo.verdicts[topVerdict] ? topVerdict : '' };
      });

    return {
      rows,
      reviews: dashboard.pr_reviews ?? rows.length,
      loadedReviews: rows.length,
      completed: rows.filter((row) => row.session.status === 'completed').length,
      failed: rows.filter((row) => row.session.status === 'failed').length,
      running: rows.filter((row) => ['pending', 'running'].includes(row.session.status)).length,
      hydratedCount,
      totalTokens,
      totalCost,
      tokensPerReview: rows.length ? totalTokens / rows.length : 0,
      medianMins: percentile(durations, 50),
      p90Mins: percentile(durations, 90),
      approvalRate: verdictTotal ? verdicts.approve / verdictTotal : null,
      findings,
      findingTotal,
      verdicts,
      verdictTotal,
      models,
      repos,
      prSeries: buildSeries(rows, range, asOf),
    };
  }, [asOf, dashboard.pr_reviews, range, reviewOutputs, sessions]);

  const attention = useMemo(() => buildAttention({ d: derived, inbox }), [derived, inbox]);
  const stream = useMemo(
    () =>
      derived.rows
        .slice()
        .sort(
          (a, b) =>
            parseTime(b.session.created_at || b.session.completed_at) -
            parseTime(a.session.created_at || a.session.completed_at)
        )
        .slice(0, 12)
        .map((row) => ({
          id: row.session.id,
          pr: sessionPrLabel(row.session, row.output),
          title: sessionTitle(row.session, row.output),
          verdict: row.verdict,
          findings: row.findingTotal,
          tokens: row.tokens ? fmtCompact(row.tokens) : 'n/a',
          mins: formatMinutes(row.duration),
          model: row.model || 'n/a',
          ago: relativeTime(row.session.created_at || row.session.completed_at) || 'recently',
          live: ['pending', 'running'].includes(row.session.status),
        })),
    [derived.rows]
  );

  const tokensPerReview = derived.tokensPerReview;
  const findingsTotal = derived.findingTotal;
  const verdictTotal = derived.verdictTotal || 1;
  const initialLoading = loading && !lastUpdated;

  const refresh = () => {
    load({ quiet: true });
  };

  return (
    <div className="pulse-root flex min-h-full flex-col bg-background text-foreground">
      {/* ── header ─────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
        <div className="flex h-16 items-center gap-3 px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <LiveDot size="h-2.5 w-2.5" />
            <h1 className="truncate text-[15px] font-semibold">PR Review · Mission Control</h1>
            <span className="hidden font-mono text-[11px] text-muted-foreground md:inline">
              · {derived.loadedReviews} loaded reviews this {rangeLabel(range)}
              {lastUpdated ? ` · updated ${relativeTime(lastUpdated)}` : ''}
            </span>
          </div>

          <button
            type="button"
            className="group ml-auto hidden h-9 w-full max-w-xs items-center gap-2 rounded-lg border border-input bg-muted/50 px-3 text-sm text-muted-foreground transition-colors hover:border-ring/50 md:flex"
          >
            <Search className="h-4 w-4" />
            <span className="truncate">Search reviews, repos, findings…</span>
            <kbd className="ml-auto rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
              ⌘K
            </kbd>
          </button>

          <div className="inline-flex gap-1 rounded-lg border border-border bg-muted/40 p-1">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRange(r.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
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
            className="h-9 w-9"
            aria-label="Refresh"
            onClick={refresh}
            disabled={refreshing}
          >
            <RefreshCcw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
          </Button>
        </div>
      </header>

      <div className="pulse-grid flex-1 overflow-y-auto px-5 py-5">
        {initialLoading ? (
          <PrReviewOverviewSkeleton />
        ) : (
          <div className="mx-auto grid w-full max-w-[1500px] grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            {/* ── main column ──────────────────────────────────────────────── */}
            <div className="min-w-0 space-y-5">
              {/* metric tiles */}
              <section aria-label="Review metrics">
                <div className="grid overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
                  <MetricTile
                    icon={GitPullRequest}
                    label="PRs reviewed"
                    value={derived.reviews?.toLocaleString?.() || '0'}
                    detail={`${derived.loadedReviews} loaded · ${derived.hydratedCount} hydrated`}
                    bars={[30, 55, 40, 70, 50, 72]}
                    barTone="primary"
                  />
                  <MetricTile
                    icon={GitMerge}
                    label="Approved verdicts"
                    value={pct(derived.approvalRate)}
                    detail={`${derived.verdicts.approve} approve · ${derived.verdictTotal} verdicts`}
                    bars={[40, 48, 52, 46, 60, 64]}
                    barTone="success"
                  />
                  <MetricTile
                    icon={Clock}
                    label="Median review time"
                    value={formatMinutes(derived.medianMins)}
                    detail={`p90 ${formatMinutes(derived.p90Mins)}`}
                    bars={[52, 46, 44, 40, 37, 33]}
                    barTone="info"
                  />
                  <MetricTile
                    icon={AlertTriangle}
                    label="Findings / PR"
                    value={
                      derived.loadedReviews
                        ? (findingsTotal / derived.loadedReviews).toFixed(1)
                        : '0'
                    }
                    detail={`${findingsTotal.toLocaleString()} total`}
                    bars={[30, 42, 38, 50, 44, 40]}
                    barTone="warning"
                  />
                  <MetricTile
                    icon={ShieldCheck}
                    label="Approval rate"
                    value={pct(derived.approvalRate)}
                    status={
                      derived.approvalRate == null
                        ? 'n/a'
                        : derived.approvalRate >= 0.7
                          ? 'healthy'
                          : 'watch'
                    }
                    statusClass={
                      derived.approvalRate == null
                        ? 'bg-muted text-muted-foreground'
                        : derived.approvalRate >= 0.7
                          ? 'bg-success/15 text-success'
                          : 'bg-warning/15 text-warning'
                    }
                    progress={
                      derived.approvalRate == null ? 0 : Math.round(derived.approvalRate * 100)
                    }
                  />
                </div>
              </section>

              {/* needs attention */}
              <section
                aria-label="Needs attention"
                className="overflow-hidden rounded-xl border border-border bg-card"
              >
                <PanelHeader icon={Activity} title="Needs attention" count={attention.length} />
                <ul className="divide-y divide-border">
                  {attention.length ? (
                    attention.map((item) => <AttentionRow key={item.key} item={item} />)
                  ) : (
                    <li className="px-4 py-6 text-sm text-muted-foreground">
                      No live PR review attention items in the loaded data.
                    </li>
                  )}
                </ul>
              </section>

              {/* review throughput — PR-focused; token detail kept minimal (one cell) */}
              <section
                aria-label="Review throughput"
                className="overflow-hidden rounded-xl border border-border bg-card"
              >
                <PanelHeader
                  icon={GitPullRequest}
                  title="Review throughput"
                  right={
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {derived.loadedReviews.toLocaleString()} loaded reviews
                    </span>
                  }
                />
                <div className="grid gap-5 p-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                  <ThroughputChart series={derived.prSeries} />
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
                        derived.loadedReviews
                          ? (findingsTotal / derived.loadedReviews).toFixed(1)
                          : '0'
                      }
                      sub={`${findingsTotal.toLocaleString()} total`}
                      accent="text-foreground"
                    />
                    <StatRow
                      label="LLM cost"
                      value={derived.totalCost ? `$${derived.totalCost.toFixed(2)}` : 'n/a'}
                      sub="from llm_usage.cost_usd"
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
                      <div className={cn('mt-1 font-mono text-lg font-bold', s.tone)}>
                        {s.value}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* findings + verdicts */}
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
                  <PanelHeader icon={GitMerge} title="Verdict mix" count={verdictTotal} />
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

              {/* models + repos */}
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
                        Model usage is not available in the loaded session metadata.
                      </div>
                    )}
                    <p className="pt-1 text-[11px] leading-snug text-muted-foreground">
                      Model mix is calculated from live session metadata llm_usage.model when
                      present.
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
                        Repository names are not available in the loaded PR review data.
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </div>

            {/* ── live stream aside ─────────────────────────────────────────── */}
            <aside className="min-w-0">
              <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card xl:sticky xl:top-0 xl:h-[calc(100vh-6rem)]">
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Radio className="h-4 w-4 text-muted-foreground" />
                    <h2 className="text-sm font-semibold">Live review stream</h2>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
                    <LiveDot size="h-1.5 w-1.5" />
                    live
                  </span>
                </div>
                <div className="flex items-center gap-3 border-b border-border px-4 py-2.5 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <GitMerge className="h-3.5 w-3.5" />
                    {derived.verdicts.approve.toLocaleString()} approve
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <FileDiff className="h-3.5 w-3.5" />
                    {derived.verdicts.request_changes.toLocaleString()} changes
                  </span>
                  <span className="ml-auto inline-flex items-center gap-1">
                    <Badge variant="secondary" className="h-5 px-1.5 font-mono text-[10px]">
                      {derived.loadedReviews}
                    </Badge>
                    reviews
                  </span>
                </div>
                <ol className="relative flex-1 space-y-4 overflow-y-auto px-4 py-3">
                  {stream.length ? (
                    stream.map((row, i) => (
                      <StreamRow key={row.id} row={row} isLast={i === stream.length - 1} />
                    ))
                  ) : (
                    <li className="px-1 py-6 text-sm text-muted-foreground">
                      No PR review sessions found in the loaded data.
                    </li>
                  )}
                </ol>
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
          </div>
        )}
      </div>
    </div>
  );
}
