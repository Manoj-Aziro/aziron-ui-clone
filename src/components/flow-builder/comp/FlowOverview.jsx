import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Play,
  Save,
  MoreHorizontal,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  ZoomIn,
  ZoomOut,
  Crosshair,
  CheckCircle2,
  AlertCircle,
  Clock,
  Circle,
  Bot,
  Database,
  Mail,
  Webhook,
  FileText,
  Globe,
  Zap,
  GitBranch,
  Terminal,
  History,
  X,
  Plus,
  Search,
  Layers,
  Settings2,
  Info,
  Activity,
  Cpu,
  RefreshCw,
  MousePointer,
  GitMerge,
  Trash2,
  Send,
  Sparkles,
  RotateCcw,
  ChevronUp,
  ListChecks,
  Braces,
  ScrollText,
  Hammer,
  Gauge,
  Copy,
  Download,
  Share2,
  Settings,
  Clock as ClockIcon,
  Pencil,
  Eye,
  Users,
  Loader2,
  PanelRight,
  PanelRightClose,
  Maximize2,
  Minimize2,
  Filter,
  Plug,
  Bell,
  UserCheck,
  Shield,
  Wrench,
  Brain,
  MessageCircle,
  Upload,
  HardDrive,
  Building2,
  SplitSquareHorizontal,
  Code2,
  Network,
  Shuffle,
  Timer,
  Variable,
  BarChart3,
  ImageIcon,
  Microscope,
  FolderInput,
  Archive,
  Boxes,
  BotMessageSquare,
  GripVertical,
  GitFork,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';

/* -------------------------------------------------------------------------- */
/* Sparkline                                                                  */
/* -------------------------------------------------------------------------- */

function Sparkline({ data, color = '#6366f1', height = 28, width = 64 }) {
  if (!data || data.length < 2) {
    // Generate minimal fallback data for visual consistency
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="shrink-0 overflow-visible opacity-30"
      >
        <line
          x1="0"
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke={color}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - 2 - ((v - min) / range) * (height - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
    >
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Mock Icons Map                                                             */
/* -------------------------------------------------------------------------- */

const ICON_MAP = {
  Bot,
  Database,
  Mail,
  Webhook,
  FileText,
  Globe,
  Zap,
  GitBranch,
  GitMerge,
  Terminal,
  Cpu,
  Filter,
  Code2,
  Network,
  Braces,
  Bell,
  UserCheck,
  Shield,
  Wrench,
  Brain,
  MessageCircle,
  Upload,
  HardDrive,
  Building2,
  SplitSquareHorizontal,
  Shuffle,
  Timer,
  Variable,
  BarChart3,
  ImageIcon,
  Microscope,
  FolderInput,
  Archive,
  Boxes,
  BotMessageSquare,
  Plug,
  Layers,
};

/* -------------------------------------------------------------------------- */
/* FlowOverview                                                               */
/* -------------------------------------------------------------------------- */

export default function FlowOverview({ flow, executeOnly = false, onRunFlow, isLoading = false }) {
  // Loading skeleton state
  if (isLoading) {
    return (
      <div className="flex h-full flex-col overflow-y-auto border border-slate-200 bg-white">
        <div className="divide-y divide-slate-100">
          {/* Status skeleton */}
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              <Skeleton className="h-2 w-2 rounded-full bg-secondary" />
              <Skeleton className="h-3 w-16 bg-secondary" />
              <Skeleton className="h-2.5 w-24 bg-secondary" />
            </div>
            <Skeleton className="h-2.5 w-20 bg-secondary" />
          </div>

          {/* Metrics skeleton */}
          <div className="grid grid-cols-3 gap-4 px-4 py-4">
            <div className="space-y-2">
              <Skeleton className="h-3 w-16 bg-secondary" />
              <Skeleton className="h-6 w-20 bg-secondary" />
              <Skeleton className="h-10 w-full bg-secondary" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-3 w-16 bg-secondary" />
              <Skeleton className="h-6 w-20 bg-secondary" />
              <Skeleton className="h-10 w-full bg-secondary" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-3 w-16 bg-secondary" />
              <Skeleton className="h-6 w-20 bg-secondary" />
              <Skeleton className="h-10 w-full bg-secondary" />
            </div>
          </div>

          {/* Insight skeleton */}
          <div className="px-4 py-3">
            <Skeleton className="h-12 w-full rounded-lg bg-secondary" />
          </div>

          {/* Steps skeleton */}
          <div className="px-4 py-4 space-y-3">
            <Skeleton className="h-4 w-24 bg-secondary" />
            <div className="space-y-2">
              <Skeleton className="h-16 w-full rounded-lg bg-secondary" />
              <Skeleton className="h-16 w-full rounded-lg bg-secondary" />
              <Skeleton className="h-16 w-full rounded-lg bg-secondary" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const [metaOpen, setMetaOpen] = useState(false);
  const seed = 1;
  const successRate = flow?.success ?? 95;

  const avgPerDay = Math.max(1, Math.round((flow?.runs ?? 0) / 30));

  const p50ms = 800 + (seed % 7) * 200;
  const p95ms = 1800 + (seed % 5) * 400;

  const fmtMs = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`);

  const successSpark = generateSparkline(1, 14, successRate, 4);
  const runsSpark = generateSparkline(1 + 100, 14, avgPerDay, Math.max(3, avgPerDay * 0.4));
  const successLabel =
    successRate >= 95 ? '↑ Healthy' : successRate >= 80 ? '↓ Below target' : '↓ Needs attention';
  const STATUS_CFG = {
    idle: {
      label: 'Idle',
      dot: 'bg-slate-400',
      text: 'text-slate-500',
    },
    inprogress: {
      label: 'In Progress',
      dot: 'bg-indigo-500',
      text: 'text-indigo-500',
    },
    completed: {
      label: 'Completed',
      dot: 'bg-green-500',
      text: 'text-green-500',
    },
    error: {
      label: 'Error',
      dot: 'bg-red-500',
      text: 'text-red-500',
    },
    draft: {
      label: 'Draft',
      dot: 'bg-slate-400',
      text: 'text-slate-500',
    },
  };

  const cfg = STATUS_CFG[flow?.status || 'idle'] ?? STATUS_CFG.idle;
  const isVirgin = (flow?.runs ?? 0) === 0 || flow?.status === 'draft';

  const hasSteps = (flow?.steps?.length ?? 0) > 0;

  const stepHealth = (flow.steps ?? []).map((step, i) => {
    const r = seededRand(1 * 31 + 7, i);
    const h =
      flow.status === 'error' && i === (flow.steps?.length ?? 1) - 1
        ? Math.round(40 + r * 20)
        : Math.min(100, Math.round(successRate + (r - 0.5) * 10));
    return { ...step, health: h };
  });
  const stepBarColor = (h) =>
    h >= 95 ? 'bg-success' : h >= 80 ? 'bg-success/60' : h >= 60 ? 'bg-warning' : 'bg-destructive';

  const errorBreakdown =
    flow.status === 'error'
      ? [
          { label: 'Timeout', pct: 58 },
          { label: 'Validation', pct: 29 },
          { label: 'Auth', pct: 13 },
        ]
      : [];

  // Insight strip — one contextual callout based on status
  const insight = (() => {
    if (flow.status === 'error')
      return {
        type: 'error',
        icon: AlertCircle,
        text: '58% of recent failures are timeouts — check API rate limits in the last step.',
      };
    if (flow.status === 'idle')
      return {
        type: 'warning',
        icon: Clock,
        text: 'Flow is idle. Trigger a run or schedule it to start processing.',
      };
    if (flow.status === 'completed')
      return {
        type: 'info',
        icon: Activity,
        text: 'Last run completed successfully. Review the output or trigger a new run.',
      };
    if (successRate < 90)
      return {
        type: 'warning',
        icon: Activity,
        text: `Success rate below 90% — Step ${Math.min(flow.steps?.length ?? 1, 2)} has the highest failure rate.`,
      };
    return {
      type: 'info',
      icon: Info,
      text: 'Running smoothly. p95 latency is within the expected range.',
    };
  })();

  const insightCls = {
    error: 'border-destructive/25 bg-destructive/10 text-destructive',
    warning: 'border-warning/25 bg-warning/10 text-warning',
    info: 'border-primary/25 bg-primary/10 text-primary',
  }[insight.type];

  const InsightIcon = insight.icon;

  // Per-step health (deterministic from seed + index)

  /* ---------------------------------------------------------------------- */
  /* Empty State                                                            */
  /* ---------------------------------------------------------------------- */

  if (isVirgin) {
    return (
      <div className="flex h-full flex-col overflow-y-auto rounded-xl border border-slate-200 bg-white">
        <div className="divide-y divide-slate-100">
          {/* Status */}
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              <span className={cn('h-2 w-2 rounded-full', cfg.dot)} />
              <span className={cn('text-xs font-semibold', cfg.text)}>{cfg.label}</span>
              <span className="text-[10px] text-slate-400">· not running</span>
            </div>

            <div className="flex items-center gap-1 text-[10px] text-slate-400">
              <span>{flow?.version || 'v1.0'}</span>
              <span>·</span>
              <span className="capitalize">{flow?.visibility || 'private'}</span>
            </div>
          </div>

          {/* Empty Metrics */}
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
              <BarChart3 size={20} className="text-slate-400" />
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-900">No run data yet</p>

              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Trigger a run to collect metrics like latency, success rate and health insights.
              </p>
            </div>

            {hasSteps && onRunFlow && (
              <button
                onClick={onRunFlow}
                className="mt-2 flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-700"
              >
                <Play size={12} fill="white" />
                Run flow
              </button>
            )}

            {!hasSteps && (
              <p className="text-[10px] italic text-slate-400">
                Add steps to start building your flow.
              </p>
            )}
          </div>

          {/* Steps */}
          {hasSteps && (
            <div className="px-4 py-4">
              <p className="mb-3 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Steps ({flow?.steps.length})
              </p>

              <div className="space-y-2">
                {flow?.steps.map((step, index) => {
                  const Icon = ICON_MAP[step.icon];

                  return (
                    <div key={index} className="flex items-center gap-2">
                      <span className="w-4 text-right text-[10px] text-slate-400">{index + 1}</span>

                      <span
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor: step.color || '#94a3b8',
                        }}
                      />

                      <span className="flex-1 truncate text-[11px] text-slate-800">
                        {step?.data?.label}
                      </span>

                      {Icon && <Icon size={11} className="text-slate-400" />}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Step health heatmap ── */}
          {stepHealth.length > 0 && (
            <div className="flex flex-col gap-2 px-4 py-3">
              <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Step Health
              </span>
              <div className="flex flex-col gap-1.5">
                {stepHealth.map((step, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="w-3.5 shrink-0 text-right text-[10px] text-muted-foreground">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[10px] text-foreground">
                      {step?.data?.label}
                    </span>
                    <div className="h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn('h-full rounded-full', stepBarColor(step.health))}
                        style={{ width: `${step.health}%` }}
                      />
                    </div>
                    <span className="w-7 text-right text-[10px] font-semibold tabular-nums text-muted-foreground">
                      {step.health}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Insight callout ── */}
          <div
            className={cn(
              'mx-3 my-3 flex items-start gap-2 rounded-[8px] border px-3 py-2.5 text-xs',
              insightCls
            )}
          >
            <InsightIcon size={12} className="mt-0.5 shrink-0" aria-hidden />
            <span>{insight.text}</span>
          </div>

          {/* Details */}
          <button
            onClick={() => setMetaOpen((prev) => !prev)}
            className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
          >
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Details
            </span>

            {metaOpen ? (
              <ChevronUp size={14} className="text-slate-400" />
            ) : (
              <ChevronDown size={14} className="text-slate-400" />
            )}
          </button>

          {metaOpen && (
            <dl className="px-4 pb-4">
              {[
                ['Name', flow?.name || 'Untitled Flow'],
                ['Description', flow?.description || '—'],
                ['Last Run', flow?.lastRun || 'Never'],
                ['Created', flow?.createdAt || new Date().toLocaleDateString()],
                ['Steps', flow?.steps?.length ?? 0],
              ].map(([label, value]) => (
                <div key={label} className="border-b border-slate-100 py-2 last:border-none">
                  <dt className="text-[10px] text-slate-400">{label}</dt>

                  <dd className="text-xs font-medium text-slate-800">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Metrics State                                                          */
  /* ---------------------------------------------------------------------- */

  return (
    <div className="overflow-y-auto bg-white h-[100%]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className={cn('h-2 w-2 rounded-full', cfg.dot)} />

          <span className={cn('text-xs font-semibold', cfg.text)}>{cfg.label}</span>
          {flow.status === 'idle' && (
            <span className="text-[10px] text-muted-foreground">· not running</span>
          )}
          {flow.status === 'inprogress' && (
            <span className="text-[10px] text-muted-foreground">· running now</span>
          )}
          {flow.status === 'completed' && (
            <span className="text-[10px] text-muted-foreground">· last run done</span>
          )}
          {flow.status === 'error' && (
            <span className="text-[10px] text-muted-foreground">· since 2h ago</span>
          )}
        </div>

        <div className="flex gap-2 text-slate-400 text-xs">
          <div className="self-center">{flow?.version ? `v${flow?.version}` : ''}</div>
          <span>·</span>
          <span className="capitalize">{flow?.visibility || 'private'}</span>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 divide-x divide-slate-100 border-b border-slate-100">
        {/* Success */}
        <div className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wide text-slate-400">Success Rate</span>

            <span className="text-[10px] text-slate-400">7d</span>
          </div>

          <div className="mt-3 flex items-end justify-between">
            <span className="text-2xl font-bold text-green-500">{successRate}%</span>

            <Sparkline data={successSpark} color="#22c55e" />
          </div>
          <span className="text-xs text-muted-foreground">{successLabel}</span>
        </div>

        {/* Runs */}
        <div className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wide text-slate-400">Total Runs</span>

            <span className="text-[10px] text-slate-400">all</span>
          </div>

          <div className="mt-3 flex items-end justify-between">
            <span className="text-2xl font-bold text-slate-900">
              {(flow?.runs ?? 0).toLocaleString()}
            </span>

            <Sparkline data={runsSpark} color="#6366f1" />
          </div>
          <span className="text-[10px] text-muted-foreground">~{avgPerDay}/day avg</span>
        </div>
      </div>

      {/* Latency */}
      <div className="border-b border-slate-100 px-4 py-4">
        <div className="mb-2 flex items-center gap-2">
          <Timer size={14} className="text-slate-400" />

          <span className="text-[10px] uppercase tracking-wide text-slate-400">Latency</span>
        </div>

        <div className="flex gap-6">
          <div className="flex gap-1">
            <div className="text-sm font-bold text-slate-900">{fmtMs(p50ms)}</div>

            <div className="text-xs text-slate-400 self-center">p50</div>
          </div>

          <div className="flex gap-1">
            <div className="text-sm font-bold text-slate-600">{fmtMs(p95ms)}</div>

            <div className="text-xs text-slate-400 self-center">p95</div>
          </div>
        </div>
      </div>

      {/* ── Step health heatmap ── */}
      {stepHealth.length > 0 && (
        <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3">
          <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Step Health
          </span>
          <div className="flex flex-col gap-1.5">
            {stepHealth.map((step, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-3.5 shrink-0 text-right text-[10px] text-muted-foreground">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-[10px] text-foreground">
                  {step?.data?.label}
                </span>
                <div className="h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn('h-full rounded-full', stepBarColor(step.health))}
                    style={{ width: `${step.health}%` }}
                  />
                </div>
                <span className="w-7 text-right text-[10px] font-semibold tabular-nums text-muted-foreground">
                  {step.health}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Insight callout ── */}
      <div
        className={cn(
          'mx-3 my-3 flex items-start gap-2 rounded-[8px] border px-3 py-2.5 text-xs',
          insightCls
        )}
      >
        <InsightIcon size={12} className="mt-0.5 shrink-0" aria-hidden />
        <span>{insight.text}</span>
      </div>

      {/* Details */}
      <button
        onClick={() => setMetaOpen((prev) => !prev)}
        className="flex w-full items-center justify-between border-t border-slate-100 px-4 py-3 text-left hover:bg-slate-50"
      >
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          Details
        </span>

        {metaOpen ? (
          <ChevronUp size={14} className="text-slate-400" />
        ) : (
          <ChevronDown size={14} className="text-slate-400" />
        )}
      </button>

      {metaOpen && (
        <div className="border-t px-4 py-4">
          <div className="space-y-3">
            <div>
              <p className="text-xs text-slate-400">Name</p>

              <p className="text-xs font-medium">{flow?.name || 'Untitled Flow'}</p>
            </div>
            <Separator className="my-0" />
            <div>
              <p className="text-xs text-slate-400">Description</p>

              <p className="text-xs font-medium">{flow?.description || '—'}</p>
            </div>
            <Separator className="my-0" />

            <div>
              <p className="text-xs text-slate-400">Created</p>

              <p className="text-xs font-medium">
                {flow?.createdAt || new Date().toLocaleDateString()}
              </p>
            </div>
            <Separator className="my-0" />

            <div>
              <p className="text-xs text-slate-400">Last Run</p>

              <p className="text-xs font-medium">{flow?.lastRun || 'Never'}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function generateSparkline(seed, length, base, spread) {
  const data = [];
  let val = base;
  for (let i = 0; i < length; i++) {
    const r = seededRand(seed, i);
    val = Math.max(base - spread, Math.min(base + spread, val + (r - 0.5) * spread * 0.7));
    data.push(Math.round(val));
  }
  return data;
}

function seededRand(seed, i) {
  const x = Math.sin(seed * 9301 + i * 49297 + 233) * 10000;
  return x - Math.floor(x);
}
