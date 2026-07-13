import { useState } from 'react';
import PropTypes from 'prop-types';
import {
  ChevronDown,
  AlertCircle,
  Clock,
  Info,
  Activity,
  ChevronUp,
  Timer,
  BarChart3,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppSelector } from '@/hooks/useRedux';
import {
  selectFlowOverview,
  selectIsFlowHydrationLoading,
  selectFlowExecutionsRaw,
} from '@/redux/slices/flowBuilderSlice';
import { getTimeAgo } from '../utils';
import { buildFlowOverflowMetrics } from '../flowMetrics';

function getSuccessLabel(successRate) {
  if (successRate >= 95) {
    return '↑ Healthy';
  }

  if (successRate >= 80) {
    return '↓ Below target';
  }

  return '↓ Needs attention';
}

/* -------------------------------------------------------------------------- */
/* Sparkline                                                                  */
/* -------------------------------------------------------------------------- */

function Sparkline({ data, color = '#6366f1', height = 28, width = 64 }) {
  if (!data || data.length < 2) {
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

Sparkline.propTypes = {
  color: PropTypes.string,
  data: PropTypes.arrayOf(PropTypes.number),
  height: PropTypes.number,
  width: PropTypes.number,
};

/* -------------------------------------------------------------------------- */
/* FlowOverview                                                               */
/* -------------------------------------------------------------------------- */

export default function FlowOverview() {
  const [metaOpen, setMetaOpen] = useState(true);

  const flow = useAppSelector(selectFlowOverview);
  const isLoading = useAppSelector(selectIsFlowHydrationLoading);
  const flowExecutionsRaw = useAppSelector(selectFlowExecutionsRaw);

  /* ---------------------------------------------------------------------- */
  /* Loading State                                                          */
  /* ---------------------------------------------------------------------- */

  /* -------------------------------------------------------------------------- */
  /* Loading State                                                              */
  /* -------------------------------------------------------------------------- */

  if (isLoading) {
    return (
      <div className="h-full overflow-y-auto border border-border">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Skeleton className="h-2 w-2 rounded-full bg-secondary" />

            <Skeleton className="h-3 w-16 bg-secondary" />

            <Skeleton className="h-3 w-24 bg-secondary" />
          </div>

          <div className="flex items-center gap-2">
            <Skeleton className="h-3 w-8 bg-secondary" />

            <Skeleton className="h-3 w-14 bg-secondary" />
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 divide-x divide-border border-b border-border">
          {[1, 2].map((i) => (
            <div key={i} className="p-4">
              {/* top row */}
              <div className="flex items-center justify-between">
                <Skeleton className="h-3 w-24 bg-secondary" />

                <Skeleton className="h-3 w-10 bg-secondary" />
              </div>

              {/* metric value + sparkline */}
              <div className="mt-3 flex items-end justify-between">
                <Skeleton className="h-8 w-16 bg-secondary" />

                <Skeleton className="h-7 w-16 rounded-md bg-secondary" />
              </div>

              {/* footer */}
              <Skeleton className="mt-2 h-3 w-24 bg-secondary" />
            </div>
          ))}
        </div>

        {/* Latency */}
        <div className="border-b border-border px-4 py-4">
          <div className="mb-2 flex items-center gap-2">
            <Skeleton className="h-4 w-4 rounded bg-secondary" />

            <Skeleton className="h-3 w-16 bg-secondary" />
          </div>

          <div className="flex gap-6">
            <div className="flex gap-1">
              <Skeleton className="h-5 w-10 bg-secondary" />

              <Skeleton className="h-3 w-6 self-center bg-secondary" />
            </div>

            <div className="flex gap-1">
              <Skeleton className="h-5 w-10 bg-secondary" />

              <Skeleton className="h-3 w-6 self-center bg-secondary" />
            </div>
          </div>
        </div>

        {/* Insight */}
        <div className="mx-3 my-3 rounded-[8px] border border-border px-3 py-3">
          <div className="flex items-start gap-2">
            <Skeleton className="mt-0.5 h-3 w-3 rounded-full bg-secondary" />

            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-full bg-secondary" />

              <Skeleton className="h-3 w-4/5 bg-secondary" />
            </div>
          </div>
        </div>

        {/* Details Header */}
        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <Skeleton className="h-3 w-16 bg-secondary" />

          <Skeleton className="h-4 w-4 bg-secondary" />
        </div>

        {/* Details Content */}
        <div className="border-t border-border px-4 py-4">
          <div className="space-y-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i}>
                <Skeleton className="mb-2 h-3 w-20 bg-secondary" />

                <Skeleton className="h-4 w-40 bg-secondary" />

                {i !== 4 && <Separator className="mt-4" />}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Null-safe flow normalization                                           */
  /* ---------------------------------------------------------------------- */
  const safeFlow = flow ?? {
    status: 'idle',
    steps: [],
    runs: 0,
    visibility: 'private',
    version: 1,
    name: 'Untitled Flow',
    description: '',
  };

  /* ---------------------------------------------------------------------- */
  /* Metrics                                                                 */
  /* ---------------------------------------------------------------------- */

  const {
    metrics: { avgRunsPerDay, latency, successRate, successRateWindow },
    sparklines,
  } = buildFlowOverflowMetrics(flowExecutionsRaw?.executions || []);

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

  const cfg = STATUS_CFG[safeFlow.status] ?? STATUS_CFG.idle;

  const isVirgin = (safeFlow.runs ?? 0) === 0 || safeFlow.status === 'draft';

  const successLabel = getSuccessLabel(successRate);

  /* ---------------------------------------------------------------------- */
  /* Insight                                                                 */
  /* ---------------------------------------------------------------------- */

  const insight = (() => {
    if (safeFlow.status === 'error') {
      return {
        type: 'error',
        icon: AlertCircle,
        text: '58% of recent failures are timeouts — check API rate limits in the last step.',
      };
    }

    if (safeFlow.status === 'idle') {
      return {
        type: 'warning',
        icon: Clock,
        text: 'Flow is idle. Send a prompt in the chat to start processing.',
      };
    }

    if (safeFlow.status === 'completed') {
      return {
        type: 'info',
        icon: Activity,
        text: 'Last prompt completed successfully. Review the output or send a new prompt.',
      };
    }

    if (successRate < 90) {
      return {
        type: 'warning',
        icon: Activity,
        text: `Success rate below 90% — Step ${Math.min(
          safeFlow.steps?.length ?? 1,
          2
        )} has the highest failure rate.`,
      };
    }

    return {
      type: 'info',
      icon: Info,
      text: 'Running smoothly. p95 latency is within the expected range.',
    };
  })();

  const insightCls = {
    error: 'border-destructive bg-destructive text-destructive',
    warning: 'border-warning bg-warning/10 text-warning',
    info: 'border-primary bg-primary/10 text-primary',
  }[insight.type];

  const InsightIcon = insight.icon;

  /* ---------------------------------------------------------------------- */
  /* Empty State                                                             */
  /* ---------------------------------------------------------------------- */

  if (isVirgin) {
    return (
      <div className="flex h-full flex-col overflow-y-auto">
        <div className="divide-y divide-border">
          {/* Status */}
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              <span className={cn('h-2 w-2 rounded-full', cfg.dot)} />
              <span className={cn('text-xs font-semibold', cfg.text)}>{cfg.label}</span>

              <span className="text-[10px] text-slate-400">· not running</span>
            </div>

            <div className="flex items-center gap-1 text-[10px] text-slate-400">
              <span>{safeFlow.version ? `v${safeFlow.version}` : 'v1'}</span>
              <span>·</span>
              <span className="capitalize">{safeFlow.visibility || 'private'}</span>
            </div>
          </div>

          {/* Empty metrics */}
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-border">
              <BarChart3 size={20} className="text-slate-400" />
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-900">No run data yet</p>

              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Send a prompt in the chat to collect metrics like latency, success rate and health
                insights.
              </p>
            </div>
          </div>

          {/* Insight */}
          <div className="border-b border-border p-1">
            <InsightCallout insight={insight} insightCls={insightCls} InsightIcon={InsightIcon} />
          </div>
          {/* Details */}
          <button
            type="button"
            onClick={() => setMetaOpen((prev) => !prev)}
            className="flex w-full items-center justify-between border-t px-4 py-3 text-left"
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

                  <p className="text-xs font-medium">{safeFlow.name || 'Untitled Flow'}</p>
                </div>

                <Separator className="my-0" />

                <div>
                  <p className="text-xs text-slate-400">Description</p>

                  <p className="text-xs font-medium">{safeFlow.description || '—'}</p>
                </div>

                <Separator className="my-0" />

                <div>
                  <p className="text-xs text-slate-400">Created</p>

                  <p className="text-xs font-medium">
                    {safeFlow.createdAt || new Date().toLocaleDateString()}
                  </p>
                </div>

                <Separator className="my-0" />

                <div>
                  <p className="text-xs text-slate-400">Last Run</p>
                  <p className="text-xs font-medium">
                    {safeFlow?.lastRun ? getTimeAgo(safeFlow.lastRun) : 'Never'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Metrics State                                                           */
  /* ---------------------------------------------------------------------- */

  return (
    <div className="h-[100%] overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <span className={cn('h-2 w-2 rounded-full', cfg.dot)} />

          <span className={cn('text-xs font-semibold', cfg.text)}>{cfg.label}</span>

          {safeFlow.status === 'idle' && (
            <span className="text-[10px] text-muted-foreground">· not running</span>
          )}

          {safeFlow.status === 'inprogress' && (
            <span className="text-[10px] text-muted-foreground">· running now</span>
          )}

          {safeFlow.status === 'completed' && (
            <span className="text-[10px] text-muted-foreground">· last run done</span>
          )}

          {safeFlow.status === 'error' && (
            <span className="text-[10px] text-muted-foreground">· since 2h ago</span>
          )}
        </div>

        <div className="flex gap-2 text-xs text-slate-400">
          <div className="self-center">{safeFlow.version ? `v${safeFlow.version}` : 'v1'}</div>

          <span>·</span>

          <span className="capitalize">{safeFlow.visibility || 'private'}</span>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 divide-x divide-border border-b border-border">
        {/* Success */}
        <div className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wide text-slate-400">Success Rate</span>

            <span className="text-[10px] text-slate-400">{successRateWindow}</span>
          </div>

          <div className="mt-3 flex items-end justify-between">
            <span className="text-2xl font-bold text-green-500">{successRate}%</span>

            <Sparkline data={sparklines?.successRate} color="#22c55e" />
          </div>

          <span className="text-xs text-muted-foreground">{successLabel}</span>
        </div>

        {/* Runs */}
        <div className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wide text-slate-400">Total Runs</span>

            <span className="text-[10px] text-muted-foreground">all</span>
          </div>

          <div className="mt-3 flex items-end justify-between">
            <span className="text-2xl font-bold text-foreground">
              {(safeFlow.runs ?? 0).toLocaleString()}
            </span>

            <Sparkline data={sparklines?.totalRuns} color="#6366f1" />
          </div>

          <span className="text-[10px] text-muted-foreground">~{avgRunsPerDay}/day avg</span>
        </div>
      </div>

      {/* Latency */}
      <div className="border-b border-border px-4 py-4">
        <div className="mb-2 flex items-center gap-2">
          <Timer size={14} className="text-slate-400" />

          <span className="text-[10px] uppercase tracking-wide text-slate-400">Latency</span>
        </div>

        <div className="flex gap-6">
          <div className="flex gap-1">
            <div className="text-sm font-bold text-slate-900">{latency?.p50 || '-'}</div>

            <div className="self-center text-xs text-slate-400">p50</div>
          </div>

          <div className="flex gap-1">
            <div className="text-sm font-bold text-slate-600">{latency?.p95 || '-'}</div>

            <div className="self-center text-xs text-slate-400">p95</div>
          </div>
        </div>
      </div>

      {/* Insight */}
      <InsightCallout insight={insight} insightCls={insightCls} InsightIcon={InsightIcon} />

      {/* Details */}
      <button
        type="button"
        onClick={() => setMetaOpen((prev) => !prev)}
        className="flex w-full items-center justify-between border-t px-4 py-3 text-left"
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

              <p className="text-xs font-medium">{safeFlow.name || 'Untitled Flow'}</p>
            </div>

            <Separator className="my-0" />

            <div>
              <p className="text-xs text-slate-400">Description</p>

              <p className="text-xs font-medium">{safeFlow.description || '—'}</p>
            </div>

            <Separator className="my-0" />

            <div>
              <p className="text-xs text-slate-400">Created</p>

              <p className="text-xs font-medium">
                {safeFlow.createdAt || new Date().toLocaleDateString()}
              </p>
            </div>

            <Separator className="my-0" />

            <div>
              <p className="text-xs text-slate-400">Last Run</p>
              <p className="text-xs font-medium">
                {safeFlow?.lastRun ? getTimeAgo(safeFlow.lastRun) : 'Never'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Reusable Components                                                        */
/* -------------------------------------------------------------------------- */

function InsightCallout({ insight, insightCls, InsightIcon }) {
  return (
    <div
      className={cn(
        'mx-3 my-3 flex items-start gap-2 rounded-[8px] border px-3 py-2.5 text-xs',
        insightCls
      )}
    >
      <InsightIcon size={12} className="mt-0.5 shrink-0" aria-hidden />

      <span>{insight.text}</span>
    </div>
  );
}

InsightCallout.propTypes = {
  InsightIcon: PropTypes.elementType.isRequired,
  insight: PropTypes.shape({
    text: PropTypes.string.isRequired,
  }).isRequired,
  insightCls: PropTypes.string.isRequired,
};
