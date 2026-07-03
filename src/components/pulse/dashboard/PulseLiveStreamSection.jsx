import {
  AlertOctagon,
  Check,
  ChevronRight,
  Radio,
  Search,
  StopCircle,
  Wrench,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';

import { EmptyState, LiveDot, StatusPill } from '@/components/pulse/atoms';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { LiveStreamSkeleton } from './PulseDashboardSkeletons';
import { activityTypeLabel, normalizeActivityStatus } from './pulseDashboardData';

function ActivityStatusIcon({ status, type }) {
  const bucket = normalizeActivityStatus(status);
  if (bucket === 'completed') return <Check className="h-2.5 w-2.5" />;
  if (bucket === 'cancelled') return <X className="h-2.5 w-2.5" />;
  if (type === 'fix') return <Wrench className="h-2.5 w-2.5" />;
  return <Radio className="h-2.5 w-2.5" />;
}

function activityStatusTone(status) {
  const bucket = normalizeActivityStatus(status);
  if (bucket === 'completed') return 'bg-success/15 text-success';
  if (bucket === 'cancelled') return 'bg-muted text-muted-foreground';
  return 'bg-warning/15 text-warning';
}

function activityTypeTone(type) {
  if (type === 'fix') return 'bg-accent text-accent-foreground';
  if (type === 'pr_review') return 'bg-info/15 text-info';
  if (type === 'flow') return 'bg-primary/10 text-primary';
  return 'bg-info/15 text-info';
}

function ActivityTimelineRow({ row, isLast }) {
  return (
    <li className="relative pl-6">
      <span
        className={cn(
          'absolute left-0 top-1 grid h-4 w-4 place-items-center rounded-full',
          activityStatusTone(row.status)
        )}
      >
        <ActivityStatusIcon status={row.status} type={row.type} />
      </span>
      {!isLast ? (
        <span className="absolute bottom-[-16px] left-[7px] top-5 w-px bg-border" />
      ) : null}
      <div className="flex items-center gap-1.5">
        <span
          className={cn(
            'rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
            activityTypeTone(row.type)
          )}
        >
          {activityTypeLabel(row.type)}
        </span>
        <StatusPill value={row.status} className="border-0" />
      </div>
      <Link
        to={row.to}
        title={row.fullTitle || row.title}
        className="mt-1 block truncate text-[13px] font-medium leading-snug underline-offset-4 hover:underline"
      >
        {row.title}
      </Link>
      <div className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">{row.meta}</div>
    </li>
  );
}

export default function PulseLiveStreamSection({
  activityFilter,
  activityFilterChips,
  activityRows,
  error,
  hasRunningSessions,
  isStoppingAllSessions,
  loading,
  onActivityFilterChange,
  onStopAllSessions,
  viewportRef,
  visibleActivityRows,
}) {
  return (
    <aside ref={viewportRef} className="min-w-0" aria-label="Live stream">
      {loading ? (
        <LiveStreamSkeleton />
      ) : (
        <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card xl:sticky xl:top-20 xl:h-[calc(100svh-6.25rem)]">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Live stream</h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
              <LiveDot size="h-1.5 w-1.5" />
              live
            </span>
          </div>
          <div className="flex items-center gap-1 border-b border-border px-3 py-2 text-[11px]">
            {activityFilterChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => onActivityFilterChange(chip.id)}
                title={chip.id === 'cancelled' ? 'Cancelled + failed' : undefined}
                className={cn(
                  'rounded-md px-2 py-1 transition-colors hover:bg-accent',
                  activityFilter === chip.id
                    ? 'bg-accent font-medium text-accent-foreground'
                    : 'text-muted-foreground'
                )}
              >
                {chip.label} <span className="font-mono">{chip.count}</span>
              </button>
            ))}
            {hasRunningSessions ? (
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-7 gap-1 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={onStopAllSessions}
                disabled={isStoppingAllSessions}
                title="Stop all running and queued sessions"
              >
                <StopCircle className="h-3.5 w-3.5" />
                {isStoppingAllSessions ? 'Stopping...' : 'Stop all'}
              </Button>
            ) : null}
          </div>
          <ol className="relative max-h-[560px] flex-1 space-y-4 overflow-y-auto px-4 py-3 xl:max-h-none xl:min-h-0">
            {error ? (
              <li>
                <EmptyState icon={AlertOctagon} title="Live stream unavailable" className="py-10">
                  {error.message || 'Pulse could not load recent activity right now.'}
                </EmptyState>
              </li>
            ) : visibleActivityRows.length === 0 ? (
              <li>
                {activityRows.length === 0 ? (
                  <EmptyState icon={Radio} title="No sessions yet" className="py-10">
                    Start a run from an inbox item and live activity will appear here.
                  </EmptyState>
                ) : (
                  <EmptyState icon={Search} title={`No ${activityFilter} jobs`} className="py-10">
                    Switch the activity filter to see other recent Pulse work.
                  </EmptyState>
                )}
              </li>
            ) : (
              visibleActivityRows.map((row, index) => (
                <ActivityTimelineRow
                  key={row.key}
                  row={row}
                  isLast={index === visibleActivityRows.length - 1}
                />
              ))
            )}
          </ol>
          <div className="border-t border-border px-4 py-2.5">
            <Link
              to="/pulse/runs"
              className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg text-xs text-muted-foreground transition-colors hover:bg-accent"
            >
              View all activity
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}
    </aside>
  );
}
