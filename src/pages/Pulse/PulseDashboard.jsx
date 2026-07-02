import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  Check,
  ChevronRight,
  CircleDot,
  Bug,
  DownloadCloud,
  Ellipsis,
  FolderGit2,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  Inbox as InboxIcon,
  Play,
  Plus,
  Radio,
  RefreshCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  StopCircle,
  Target,
  TestTube2,
  Unlink,
  Wrench,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useHeaderActions } from '@/components/app-layout';
import { cn } from '@/lib/utils';
import { pulseApi } from '@/services/pulseApiService';
import { filterInbox, groupByRepo, inboxOwner, relativeTime, sortInbox } from '@/lib/pulse/format';
import {
  EmptyState,
  ItemOwnerAvatar,
  LiveDot,
  SeverityChip,
  StatusPill,
} from '@/components/pulse/atoms';
import PulseFilterBar from '@/components/pulse/PulseFilterBar';
import PulseRepoBoard from '@/components/pulse/PulseRepoBoard';
import PulseWorkbench from '@/components/pulse/PulseWorkbench';
import PulseCommandPalette from '@/components/pulse/PulseCommandPalette';
import { emptyFilters } from '@/lib/pulse/filters';
import { testRunDefaults } from '@/lib/pulse/runDefaults';
import { PulseStartRunDialog } from '@/pages/Pulse/PulseStartRun';

const EMPTY_LIST = [];
const EMPTY_OBJECT = {};
const LIVE_QUERY_OPTIONS = {
  staleTime: 30 * 1000,
  refetchInterval: 60 * 1000,
  refetchIntervalInBackground: false,
  refetchOnMount: false,
};
const PULSE_QUERY_KEYS = {
  dashboard: ['pulse', 'dashboard'],
  inboxAll: ['pulse', 'inbox', 'all', 200],
  sessionsOverview: ['pulse', 'sessions', 'overview', 50],
  gitConnections: ['pulse', 'git-connections'],
  repoIntelligence: ['pulse', 'repo-intelligence'],
  autonomy: ['pulse', 'autonomy'],
  recentFlowRuns: ['pulse', 'flow-runs', 'recent', 20],
  testRuns: ['pulse', 'test-runs', 'overview', 100],
  fleet: ['pulse', 'fleet'],
  testControlSettings: ['pulse', 'test-control-settings'],
  sessionsMetric: (metric) => ['pulse', 'sessions', 'metric', metric, 200],
};

const initialIncidentForm = {
  title: '',
  body: '',
  repo_full_name: '',
  html_url: '',
};

function compactRepoLabel(value) {
  const label = String(value || '');
  const parts = label.split('/');
  return parts.at(-1) || label;
}

function compactActivityTitle(value) {
  return String(value || 'Session').replace(
    /MsysTechnologiesllc\/([A-Za-z0-9._-]+)/g,
    (_, repo) => repo
  );
}

function sortRepoGroups(groups) {
  return [...groups].sort((a, b) => {
    const itemDelta = Number(b.items.length > 0) - Number(a.items.length > 0);
    if (itemDelta) return itemDelta;
    const countDelta = b.items.length - a.items.length;
    if (countDelta) return countDelta;
    return String(a.repo || '').localeCompare(String(b.repo || ''));
  });
}

function formatRuntimeStatus(fleet) {
  if (!fleet) {
    return {
      value: 'k8s',
      detail: 'runtime status unavailable',
    };
  }

  const runnersLive =
    typeof fleet.runners_live === 'number' ? fleet.runners_live : (fleet.runners || []).length;
  const slotsFree = fleet.capacity?.slots_free;

  if (runnersLive > 0) {
    const slotText =
      typeof slotsFree === 'number' ? ` · ${slotsFree} free slot${slotsFree === 1 ? '' : 's'}` : '';
    return {
      value: 'k8s',
      detail: `${runnersLive} runner${runnersLive === 1 ? '' : 's'} live${slotText}`,
    };
  }

  const githubBridge = (fleet.bridges || []).find((bridge) => bridge.key === 'github');
  return {
    value: 'k8s',
    detail: githubBridge?.configured ? 'warm pool offline · GitHub connected' : 'warm pool offline',
  };
}

// Global Auto Mode control: a master switch + per-capability gates. The core gates
// (PR Review / RCA / Fix) drive the autonomous workers; the Signal gates (Auto-select
// tests / Auto-enforce on merge-gate / Auto-quarantine flakes / Auto-fix flakes) drive
// test intelligence. These pause/resume globally; per-repo flags in repository settings still
// apply on top of the core gates (a capability runs only when global AND per-repo are on).
const AUTO_CAPS = [
  { key: 'review_enabled', label: 'PR Review', icon: GitPullRequest },
  { key: 'rca_enabled', label: 'RCA', icon: ShieldCheck },
  { key: 'fix_enabled', label: 'Fix', icon: Wrench },
];
// Signal test-intelligence gates — folded into the same Auto Mode panel.
const AUTO_SIGNAL_CAPS = [
  { key: 'auto_select_enabled', label: 'Auto-select tests', icon: TestTube2 },
  { key: 'merge_gate_enabled', label: 'Auto-enforce on merge-gate', icon: GitMerge },
  { key: 'quarantine_enabled', label: 'Auto-quarantine flakes', icon: ShieldAlert },
  { key: 'flake_fix_enabled', label: 'Auto-fix flakes', icon: Bug },
];
const ALL_AUTO_CAPS = [...AUTO_CAPS, ...AUTO_SIGNAL_CAPS];

// One capability toggle row inside the Auto Mode popover. A cap is only operable when
// the master switch is on; otherwise it renders dimmed + disabled (its value is preserved).
function AutoCapRow({ cap, checked, master, saving, onToggle }) {
  const Icon = cap.icon;
  return (
    <label className={cn('flex items-center justify-between gap-3', !master && 'opacity-50')}>
      <span className="flex items-center gap-2 text-sm">
        <Icon className="h-4 w-4 text-muted-foreground" />
        {cap.label}
      </span>
      <Switch
        checked={checked}
        disabled={saving || !master}
        onCheckedChange={(v) => onToggle({ [cap.key]: v })}
      />
    </label>
  );
}

function AutoModeControl({ settings, saving, loading, onToggle, className }) {
  const available = Boolean(settings);
  const isLoading = loading && !available;
  const master = available && !!settings.auto_mode_enabled;
  const activeCount = ALL_AUTO_CAPS.filter((c) => master && settings[c.key]).length;
  const statusLabel = !available
    ? isLoading
      ? 'Loading'
      : 'Unavailable'
    : !master
      ? 'Off'
      : activeCount === ALL_AUTO_CAPS.length
        ? 'On'
        : activeCount === 0
          ? 'Paused'
          : `${activeCount}/${ALL_AUTO_CAPS.length}`;
  const dotClass =
    !available || !master || activeCount === 0
      ? 'bg-muted-foreground'
      : activeCount === ALL_AUTO_CAPS.length
        ? 'bg-emerald-500'
        : 'bg-amber-500';
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            'h-9 min-w-0 justify-between gap-0 overflow-hidden px-0 py-0 pl-2 pr-0 text-xs sm:min-w-36',
            className
          )}
          title="Global Auto Mode"
          disabled={isLoading}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                'h-2 w-2 shrink-0 rounded-full',
                isLoading && 'animate-pulse',
                dotClass
              )}
            />
            <span className="truncate">Auto Mode</span>
          </span>
          <Badge
            variant="secondary"
            className="ml-1.5 flex h-full min-w-8 justify-center gap-1 rounded-none rounded-r-[5px] border-l border-border px-1 text-[10px]"
          >
            {isLoading ? <RefreshCcw className="h-3 w-3 animate-spin" /> : null}
            {statusLabel}
          </Badge>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(20rem,calc(100vw-1.5rem))]">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold">Auto Mode</div>
              <div className="text-xs text-muted-foreground">Master switch for all automation</div>
            </div>
            <Switch
              checked={master}
              disabled={saving || !available}
              onCheckedChange={(v) => onToggle({ auto_mode_enabled: v })}
            />
          </div>
          <div className="space-y-3 border-t pt-3">
            {AUTO_CAPS.map((c) => (
              <AutoCapRow
                key={c.key}
                cap={c}
                checked={master && !!settings?.[c.key]}
                master={master}
                saving={saving || !available}
                onToggle={onToggle}
              />
            ))}
          </div>
          <div className="space-y-3 border-t pt-3">
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Signal · test intelligence
            </div>
            {AUTO_SIGNAL_CAPS.map((c) => (
              <AutoCapRow
                key={c.key}
                cap={c}
                checked={master && !!settings?.[c.key]}
                master={master}
                saving={saving || !available}
                onToggle={onToggle}
              />
            ))}
          </div>
          <p className="text-[11px] leading-snug text-muted-foreground">
            When on, Signal selects + runs the affected tests on every merge-gate build, quarantines
            flakes, and (if enabled) opens fix PRs — without a human starting it. Off pauses
            automation globally; per-repo repository settings still apply.
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}

const BAR_HEIGHTS = {
  steady: [30, 55, 40, 70, 45, 38],
  clear: [50, 35, 60, 20, 15, 4],
  low: [25, 18, 30, 12, 8, 4],
  strong: [40, 65, 50, 80, 60, 72],
};

const BAR_TONES = {
  primary: 'bg-chart-3/60 last:bg-chart-4',
  success: 'bg-destructive/35 last:bg-success',
  warning: 'bg-warning/40 last:bg-muted-foreground/50',
  muted: 'bg-muted-foreground/30 last:bg-muted-foreground/50',
};

const ATTENTION_TONES = {
  warning: {
    rail: 'bg-warning',
    chip: 'bg-warning/15 text-warning',
    badge: 'bg-warning/15 text-warning',
  },
  destructive: {
    rail: 'bg-destructive',
    chip: 'bg-destructive/15 text-destructive',
    badge: 'bg-destructive/15 text-destructive',
  },
  info: {
    rail: 'bg-info',
    chip: 'bg-info/15 text-info',
    badge: 'bg-info/15 text-info',
  },
  muted: {
    rail: 'bg-muted-foreground',
    chip: 'bg-muted text-muted-foreground',
    badge: 'bg-muted text-muted-foreground',
  },
  success: {
    rail: 'bg-success',
    chip: 'bg-success/15 text-success',
    badge: 'bg-success/15 text-success',
  },
};

function formatNumber(value, fallback = 0) {
  if (typeof value === 'number' && Number.isFinite(value)) return value.toLocaleString();
  return value ?? fallback;
}

function SparkBars({ bars = BAR_HEIGHTS.steady, tone = 'primary' }) {
  return (
    <div className="mt-2 flex h-6 items-end gap-[3px]" aria-hidden="true">
      {bars.map((height, index) => (
        <span
          key={`${height}-${index}`}
          className={cn('h-1 w-full rounded-sm transition-[height]', BAR_TONES[tone])}
          style={{ height: `${height}%` }}
        />
      ))}
    </div>
  );
}

function FleetPulseCard({
  label,
  value,
  valueClassName,
  detail,
  note,
  icon: Icon,
  bars,
  barTone,
  status,
  statusClassName,
  progress,
  to,
  onClick,
}) {
  const className =
    'group min-h-[9.5rem] border-b border-r border-border p-4 text-left transition-colors hover:bg-accent/40 md:last:border-r-0 xl:border-b-0 xl:last:border-r-0';
  const content = (
    <>
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className="mt-1.5 flex items-baseline gap-2">
        <span className={cn('font-mono text-2xl font-bold', valueClassName)}>
          {formatNumber(value)}
        </span>
        {detail ? (
          <span className="font-mono text-[10px] text-muted-foreground">{detail}</span>
        ) : null}
        {status ? (
          <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium', statusClassName)}>
            {status}
          </span>
        ) : null}
      </div>
      {typeof progress === 'number' ? (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div className="h-full bg-warning/70" style={{ width: `${progress}%` }} />
        </div>
      ) : (
        <SparkBars bars={bars} tone={barTone} />
      )}
      {note ? <div className="mt-1 text-[10px] text-muted-foreground">{note}</div> : null}
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {content}
      </button>
    );
  }

  if (to) {
    return (
      <Link to={to} className={className}>
        {content}
      </Link>
    );
  }

  return <div className={className}>{content}</div>;
}

function PulseSkeleton({ className, ...props }) {
  return <Skeleton className={cn('pulse-skeleton bg-muted/70', className)} {...props} />;
}

function FleetPulseSkeleton() {
  return (
    <section aria-label="Loading fleet pulse">
      <div className="grid overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="min-h-[9.5rem] border-b border-r border-border p-4 md:last:border-r-0 xl:border-b-0 xl:last:border-r-0"
          >
            <div className="flex items-center gap-2">
              <PulseSkeleton className="h-3.5 w-3.5 rounded" />
              <PulseSkeleton className="h-3 w-20" />
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <PulseSkeleton className="h-8 w-16" />
              <PulseSkeleton className="h-3 w-14" />
            </div>
            <div className="mt-4 flex h-6 items-end gap-[3px]">
              {[35, 62, 48, 76, 54, 42].map((height, barIndex) => (
                <PulseSkeleton
                  key={barIndex}
                  className="w-full rounded-sm"
                  style={{ height: `${height}%` }}
                />
              ))}
            </div>
            <PulseSkeleton className="mt-3 h-3 w-28" />
          </div>
        ))}
      </div>
    </section>
  );
}

function AttentionSkeleton() {
  return (
    <section
      aria-label="Loading needs attention"
      className="pulse-grid overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex items-center justify-between border-b border-border bg-card/60 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <PulseSkeleton className="h-4 w-4 rounded-full" />
          <PulseSkeleton className="h-4 w-32" />
          <PulseSkeleton className="h-5 w-7 rounded" />
        </div>
        <PulseSkeleton className="hidden h-6 w-16 sm:block" />
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="flex items-center gap-3 px-4 py-3">
            <PulseSkeleton className="h-12 w-1 rounded-full" />
            <PulseSkeleton className="h-8 w-8 rounded-lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-2">
                <PulseSkeleton className="h-5 w-16" />
                <PulseSkeleton className="h-4 w-2/5" />
              </div>
              <PulseSkeleton className="h-3 w-3/5" />
            </div>
            <PulseSkeleton className="hidden h-8 w-24 rounded-lg sm:block" />
          </div>
        ))}
      </div>
    </section>
  );
}

function InboxSkeleton() {
  return (
    <section
      aria-label="Loading Pulse inbox"
      className="flex min-h-[60vh] flex-col overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="shrink-0 space-y-3 border-b border-border px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <PulseSkeleton className="h-4 w-4 rounded" />
            <PulseSkeleton className="h-4 w-14" />
            <PulseSkeleton className="h-3 w-40" />
          </div>
          <div className="ml-auto hidden items-center gap-2 md:flex">
            <PulseSkeleton className="h-8 w-24 rounded-md" />
            <PulseSkeleton className="h-8 w-28 rounded-md" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PulseSkeleton className="h-8 w-40 rounded-lg" />
          <PulseSkeleton className="h-8 w-28 rounded-lg" />
          <PulseSkeleton className="h-8 w-24 rounded-lg" />
          <PulseSkeleton className="ml-auto h-8 w-32 rounded-lg" />
        </div>
      </div>
      <div className="grid gap-3 p-3 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="rounded-xl border border-border bg-card p-3">
            <div className="mb-3 flex items-center gap-2">
              <PulseSkeleton className="h-5 w-14 rounded-md" />
              <PulseSkeleton className="h-5 w-16 rounded-full" />
            </div>
            <PulseSkeleton className="h-4 w-4/5" />
            <PulseSkeleton className="mt-2 h-3 w-2/3" />
            <div className="mt-4 flex gap-2">
              <PulseSkeleton className="h-8 flex-1 rounded-md" />
              <PulseSkeleton className="h-8 flex-1 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function LiveStreamSkeleton() {
  return (
    <aside className="min-w-0" aria-label="Loading live stream">
      <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card xl:sticky xl:top-0 xl:h-[calc(100vh-6rem)]">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <PulseSkeleton className="h-4 w-4 rounded" />
            <PulseSkeleton className="h-4 w-24" />
          </div>
          <PulseSkeleton className="h-5 w-14 rounded-full" />
        </div>
        <div className="flex items-center gap-1 border-b border-border px-3 py-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <PulseSkeleton key={index} className="h-7 w-16 rounded-md" />
          ))}
        </div>
        <div className="flex-1 space-y-5 px-4 py-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="relative pl-6">
              <PulseSkeleton className="absolute left-0 top-1 h-4 w-4 rounded-full" />
              <div className="flex items-center gap-1.5">
                <PulseSkeleton className="h-5 w-16 rounded" />
                <PulseSkeleton className="h-5 w-14 rounded-full" />
              </div>
              <PulseSkeleton className="mt-2 h-4 w-4/5" />
              <PulseSkeleton className="mt-2 h-3 w-3/5" />
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}

function PulseDashboardSkeleton() {
  return (
    <div
      className="pulse-grid flex-1 overflow-y-auto px-5 py-5"
      role="status"
      aria-label="Loading Pulse overview"
    >
      <div className="mx-auto grid w-full max-w-[1500px] grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <FleetPulseSkeleton />
          <AttentionSkeleton />
          <InboxSkeleton />
        </div>
        <LiveStreamSkeleton />
      </div>
    </div>
  );
}

function AttentionRow({ item }) {
  const tone = ATTENTION_TONES[item.tone] || ATTENTION_TONES.muted;
  const Icon = item.icon;
  const Action = item.to ? Link : 'button';
  const actionProps = item.to
    ? { to: item.to }
    : { type: 'button', onClick: item.onAction, disabled: item.actionDisabled };
  return (
    <li className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40">
      <span className={cn('w-1 self-stretch rounded-full', tone.rail)} />
      <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg', tone.chip)}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
              tone.badge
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
      {item.actionLabel ? (
        <Action
          {...actionProps}
          className={cn(
            'hidden h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors sm:inline-flex',
            item.primary
              ? 'bg-primary text-primary-foreground hover:opacity-90'
              : 'border border-border bg-card hover:bg-accent',
            item.actionDisabled && 'pointer-events-none opacity-60'
          )}
        >
          {item.actionLabel}
          <ChevronRight className="h-3.5 w-3.5" />
        </Action>
      ) : null}
    </li>
  );
}

function normalizeActivityStatus(status) {
  const value = String(status || '').toLowerCase();
  if (['running', 'queued', 'pending', 'dispatched'].includes(value)) return 'running';
  if (value === 'failed' || value === 'cancelled') return 'cancelled';
  return 'completed';
}

function activityTypeLabel(type) {
  return String(type || 'session').replace('_', '-');
}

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

// Per-tile drilldown config. `kind` selects the row renderer; `fetch` returns the rows.
const DRILLDOWNS = {
  open_inbox: {
    title: 'Open Inbox',
    description: 'New and queued GitHub PRs, issues, and incidents.',
    kind: 'inbox',
    empty: 'Inbox is clear — new GitHub PRs, issues, and incidents land here.',
    queryKey: PULSE_QUERY_KEYS.inboxAll,
    queryFn: () => pulseApi.inbox({ status: 'all', limit: 200 }),
    selectRows: (data) => sortInbox(data?.items || []),
  },
  failed_sessions: {
    title: 'Failed sessions',
    description: 'Pulse sessions that ended in failure — triage and re-run.',
    kind: 'session',
    empty: 'No failed sessions — the estate is green.',
    // `metric` mirrors the dashboard failed_sessions count server-side (status='failed', tenant-scoped,
    // non-canvas) so the Triage drill-down matches the tile instead of client-filtering a capped page.
    queryKey: PULSE_QUERY_KEYS.sessionsMetric('failed_sessions'),
    queryFn: () => pulseApi.sessions({ metric: 'failed_sessions', limit: 200 }),
    selectRows: (data) => data?.sessions || [],
  },
  pr_reviews: {
    title: 'PR Reviews',
    description: 'PR review sessions.',
    kind: 'session',
    empty: 'No PR review sessions yet.',
    // `metric` mirrors the tile's count source server-side (sessions that produced a
    // pr_review output), so the drill-down matches the tile instead of client-filtering a
    // recency-capped page that's dominated by failed pr_review sessions.
    queryKey: PULSE_QUERY_KEYS.sessionsMetric('pr_reviews'),
    queryFn: () => pulseApi.sessions({ metric: 'pr_reviews', limit: 200 }),
    selectRows: (data) => data?.sessions || [],
  },
  in_progress: {
    title: 'In Progress',
    description: 'Sessions currently pending or running.',
    kind: 'session',
    empty: 'Nothing in progress right now.',
    // `metric` mirrors the tile's active_sessions count server-side (pending OR running,
    // tenant-scoped) so the drill-down matches the tile rather than client-filtering a
    // recency-capped page that can exclude older active sessions.
    queryKey: PULSE_QUERY_KEYS.sessionsMetric('in_progress'),
    queryFn: () => pulseApi.sessions({ metric: 'in_progress', limit: 200 }),
    selectRows: (data) => data?.sessions || [],
  },
  rcas: {
    title: 'RCAs',
    description: 'Root cause analysis sessions.',
    kind: 'session',
    empty: 'No RCA sessions yet.',
    // `metric` mirrors the tile's rcas_completed count server-side (sessions with an rca
    // output that's approved/pending), so the drill-down matches the tile instead of
    // returning 0 when no RCA session is within the recency-capped page.
    queryKey: PULSE_QUERY_KEYS.sessionsMetric('rcas'),
    queryFn: () => pulseApi.sessions({ metric: 'rcas', limit: 200 }),
    selectRows: (data) => data?.sessions || [],
  },
};

// SourceBadge labels where an inbox item came from (GitHub vs Gerrit) so the
// overview makes the provider obvious at a glance. Unknown/empty sources render
// nothing.
function SourceBadge({ source }) {
  const key = String(source || '').toLowerCase();
  const label = key === 'gerrit' ? 'Gerrit' : key === 'github' ? 'GitHub' : '';
  if (!label) return null;
  return (
    <Badge
      variant="outline"
      className={cn(
        'shrink-0 text-[10px] font-medium uppercase',
        key === 'gerrit' ? 'border-sky-500/40 text-sky-600' : 'border-border text-muted-foreground'
      )}
    >
      {label}
    </Badge>
  );
}

function InboxItemRow({ item, startingItem, onStart }) {
  const owner = inboxOwner(item);
  const age = relativeTime(item.created_at);
  const reviewing = startingItem === `${item.id}:pr_review`;
  const testing = startingItem === `${item.id}:run_ut`;
  const rcaing = startingItem === `${item.id}:rca`;
  const fixing = startingItem === `${item.id}:fix`;
  const busy = Boolean(startingItem && startingItem.startsWith(`${item.id}:`));
  const isPR = item.item_type === 'pull_request';
  return (
    <div className="flex flex-col gap-3 p-4 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityChip item={item} />
          <StatusPill value={item.status} />
        </div>
        {item.html_url ? (
          <a
            href={item.html_url}
            target="_blank"
            rel="noreferrer"
            className="mt-1 block truncate text-sm font-medium underline-offset-4 hover:underline"
          >
            {item.title}
          </a>
        ) : (
          <div className="mt-1 truncate text-sm font-medium">{item.title}</div>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="uppercase">{(item.item_type || '').replace('_', ' ') || 'item'}</span>
          <SourceBadge source={item.source} />
          {item.repo_full_name ? <span>{item.repo_full_name}</span> : null}
          {owner ? (
            <span className="inline-flex items-center gap-1">
              <ItemOwnerAvatar item={item} size="h-5 w-5" />
              {owner}
            </span>
          ) : null}
          {age ? <span>{age}</span> : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {isPR ? (
          <>
            <Button size="sm" disabled={busy} onClick={() => onStart(item, 'run_ut')}>
              {testing ? (
                <RefreshCcw className="h-4 w-4 animate-spin" />
              ) : (
                <TestTube2 className="h-4 w-4" />
              )}
              {testing ? 'Leasing…' : 'Run UT'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => onStart(item, 'pr_review')}
            >
              {reviewing ? (
                <RefreshCcw className="h-4 w-4 animate-spin" />
              ) : (
                <GitPullRequest className="h-4 w-4" />
              )}
              {reviewing ? 'Starting…' : 'Review'}
            </Button>
          </>
        ) : (
          <>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => onStart(item, 'rca')}
            >
              {rcaing ? (
                <RefreshCcw className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              {rcaing ? 'Starting…' : 'RCA'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => onStart(item, 'fix')}
            >
              {fixing ? (
                <RefreshCcw className="h-4 w-4 animate-spin" />
              ) : (
                <Wrench className="h-4 w-4" />
              )}
              {fixing ? 'Starting…' : 'Fix'}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export default function PulseDashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { setHideAppHeader } = useHeaderActions();
  const loadErrorRef = useRef(null);
  const drilldownErrorRef = useRef(null);
  const [incidentForm, setIncidentForm] = useState(initialIncidentForm);
  const [incidentSheetOpen, setIncidentSheetOpen] = useState(false);
  const [startRunOpen, setStartRunOpen] = useState(false);
  const [startingItem, setStartingItem] = useState(null);
  // Recent-activity status filter: all | running | completed | cancelled (cancelled ∪ failed).
  const [activityFilter, setActivityFilter] = useState('all');
  const [filters, setFilters] = useState(() => emptyFilters());
  const [view, setView] = useState('board');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [drilldown, setDrilldown] = useState(null);
  const dashboardQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.dashboard,
    queryFn: () => pulseApi.dashboard(),
    ...LIVE_QUERY_OPTIONS,
  });
  const inboxQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.inboxAll,
    queryFn: () => pulseApi.inbox({ status: 'all', limit: 200 }),
    ...LIVE_QUERY_OPTIONS,
  });
  const sessionsQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.sessionsOverview,
    queryFn: () => pulseApi.sessions({ limit: 50 }),
    ...LIVE_QUERY_OPTIONS,
  });
  const connectionsQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.gitConnections,
    queryFn: () => pulseApi.gitConnections(),
    ...LIVE_QUERY_OPTIONS,
  });
  const repoIntelligenceQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.repoIntelligence,
    queryFn: () => pulseApi.repoIntelligence(),
    ...LIVE_QUERY_OPTIONS,
  });
  const autonomyQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.autonomy,
    queryFn: async () => {
      try {
        return await pulseApi.autonomy();
      } catch {
        return null;
      }
    },
    ...LIVE_QUERY_OPTIONS,
  });
  const flowRunsQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.recentFlowRuns,
    queryFn: async () => {
      try {
        return await pulseApi.recentFlowRuns(20);
      } catch {
        return null;
      }
    },
    ...LIVE_QUERY_OPTIONS,
  });
  const testRunsQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.testRuns,
    queryFn: async () => {
      try {
        return await pulseApi.testRuns({ limit: 100 });
      } catch {
        return null;
      }
    },
    ...LIVE_QUERY_OPTIONS,
  });
  const fleetQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.fleet,
    queryFn: async () => {
      try {
        return await pulseApi.fleet();
      } catch {
        return null;
      }
    },
    ...LIVE_QUERY_OPTIONS,
  });
  const testControlSettingsQuery = useQuery({
    queryKey: PULSE_QUERY_KEYS.testControlSettings,
    queryFn: async () => {
      try {
        return await pulseApi.testControlSettings();
      } catch {
        return null;
      }
    },
    ...LIVE_QUERY_OPTIONS,
  });

  const dashboard = useMemo(() => dashboardQuery.data || EMPTY_OBJECT, [dashboardQuery.data]);
  const inbox = useMemo(() => inboxQuery.data?.items || EMPTY_LIST, [inboxQuery.data]);
  const sessions = useMemo(() => sessionsQuery.data?.sessions || EMPTY_LIST, [sessionsQuery.data]);
  const connections = useMemo(
    () => connectionsQuery.data?.connections || EMPTY_LIST,
    [connectionsQuery.data]
  );
  const repoIntelligence = useMemo(
    () => repoIntelligenceQuery.data?.repositories || EMPTY_LIST,
    [repoIntelligenceQuery.data]
  );
  const autonomy = autonomyQuery.data ?? null;
  const flowRuns = useMemo(() => flowRunsQuery.data?.runs || EMPTY_LIST, [flowRunsQuery.data]);
  const testRuns = useMemo(() => testRunsQuery.data?.runs || EMPTY_LIST, [testRunsQuery.data]);
  const fleet = fleetQuery.data ?? null;
  const testControlSettings = useMemo(
    () => testControlSettingsQuery.data?.settings || EMPTY_OBJECT,
    [testControlSettingsQuery.data]
  );

  const topLevelQueries = [
    dashboardQuery,
    inboxQuery,
    sessionsQuery,
    connectionsQuery,
    repoIntelligenceQuery,
    autonomyQuery,
    flowRunsQuery,
    testRunsQuery,
    fleetQuery,
    testControlSettingsQuery,
  ];
  const loadError =
    dashboardQuery.error ||
    inboxQuery.error ||
    sessionsQuery.error ||
    connectionsQuery.error ||
    repoIntelligenceQuery.error;
  const loading = topLevelQueries.some((query) => query.isFetching);
  const lastUpdatedAt = topLevelQueries.reduce(
    (latest, query) => Math.max(latest, query.dataUpdatedAt || 0),
    0
  );
  const lastUpdated = lastUpdatedAt ? new Date(lastUpdatedAt) : null;
  const isInitialLoading = !lastUpdatedAt && topLevelQueries.some((query) => query.isPending);

  useEffect(() => {
    if (!loadError || loadErrorRef.current === loadError) {
      return;
    }
    loadErrorRef.current = loadError;
    toast.error(loadError.message || 'Failed to load Pulse');
  }, [loadError]);

  const refreshPulseQueries = useCallback(
    (refetchType = 'active') =>
      queryClient.invalidateQueries({
        queryKey: ['pulse'],
        refetchType,
      }),
    [queryClient]
  );

  const { mutate: toggleAutonomyMutate, isPending: isSavingAutonomy } = useMutation({
    mutationFn: (patch) => pulseApi.updateAutonomy(patch),
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: PULSE_QUERY_KEYS.autonomy, exact: true });
      const previous = queryClient.getQueryData(PULSE_QUERY_KEYS.autonomy);
      queryClient.setQueryData(PULSE_QUERY_KEYS.autonomy, (current) => ({
        ...((current && typeof current === 'object' ? current : EMPTY_OBJECT) || EMPTY_OBJECT),
        ...patch,
      }));
      return { previous };
    },
    onError: (error, _patch, context) => {
      queryClient.setQueryData(PULSE_QUERY_KEYS.autonomy, context?.previous ?? null);
      toast.error(error.message || 'Failed to update Auto Mode');
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(PULSE_QUERY_KEYS.autonomy, saved);
    },
    onSettled: () => refreshPulseQueries(),
  });

  const { mutateAsync: syncInboxAsync, isPending: isSyncingInbox } = useMutation({
    mutationFn: async (repos) => {
      const results = await Promise.allSettled(
        repos.map((repo) => pulseApi.backfillInbox(repo.id))
      );
      return results.reduce(
        (summary, result) => {
          if (result.status === 'fulfilled') {
            summary.inserted += result.value?.inserted || 0;
            summary.updated += result.value?.updated || 0;
            return summary;
          }
          summary.failed += 1;
          return summary;
        },
        { inserted: 0, updated: 0, failed: 0 }
      );
    },
  });

  const { mutateAsync: stopAllSessionsAsync, isPending: isStoppingAllSessions } = useMutation({
    mutationFn: () => pulseApi.cancelAllSessions(),
  });

  const { mutateAsync: calibrateAsync, isPending: isCalibrating } = useMutation({
    mutationFn: () => pulseApi.calibrateRiskModel(),
  });

  const { mutateAsync: startInboxAsync } = useMutation({
    mutationFn: async ({ item, type }) => {
      if (type === 'run_ut') {
        return pulseApi.createTestRun({
          triggerSource: 'manual',
          source: {
            type: 'pr',
            repoId: item.git_connection_id || '',
            prUrl: item.html_url,
          },
          scope: {
            unit: true,
            e2e: false,
          },
          selectionMode: 'pulse_selected',
          riskBudget: runDefaults.riskBudget,
          includeQuarantined: runDefaults.includeQuarantined,
          runtime: {
            pool: runDefaults.runtimePool,
            runnerCount: runDefaults.runnerCount,
          },
          metadata: {
            entryPoint: 'pulse_inbox_run_ut',
            inboxItemId: item.id,
            repoFullName: item.repo_full_name,
            fleetLeaseRequested: true,
          },
        });
      }

      const payload = {
        inbox_item_id: item.id,
        ...(type === 'pr_review' ? { force: true } : {}),
      };
      if (type === 'pr_review') return pulseApi.startPRReview(payload);
      if (type === 'rca') return pulseApi.startRCA(payload);
      return pulseApi.startFix({
        ...payload,
        git_connection_id: item.git_connection_id || undefined,
        issue_url: item.html_url,
        repo_url: item.repo_url,
        provision_pod: Boolean(item.git_connection_id),
      });
    },
  });

  const { mutateAsync: createIncidentAsync, isPending: isCreatingIncident } = useMutation({
    mutationFn: (payload) => pulseApi.createInboxItem(payload),
  });

  useEffect(() => {
    setHideAppHeader(true);
    return () => setHideAppHeader(false);
  }, [setHideAppHeader]);

  useEffect(() => {
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && (event.key === 'k' || event.key === 'K')) {
        event.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openDrilldown = useCallback((key) => {
    if (!DRILLDOWNS[key]) return;
    setDrilldown(key);
  }, []);

  // Calibrate the faulty-change risk model from accumulated labelled run history, then refresh so the
  // recall metric (and the attention item) reflect the freshly trained model.
  const calibrate = useCallback(async () => {
    if (isCalibrating) return;
    try {
      const res = await calibrateAsync();
      const recallPct =
        res?.estate_recall != null ? `${Math.round(res.estate_recall * 100)}% recall` : null;
      if (res?.repos_calibrated > 0) {
        toast.success(
          `Calibrated ${res.repos_calibrated} repo${res.repos_calibrated === 1 ? '' : 's'}${
            recallPct ? ` · ${recallPct}` : ''
          }`
        );
      } else {
        toast.message('Not enough labelled run history yet', {
          description: `${formatNumber(res?.labelled_runs || 0)} labelled changes · need ${
            res?.min_labels ?? 5
          } faulty per repo to calibrate.`,
        });
      }
      await refreshPulseQueries();
    } catch (error) {
      toast.error(error.message || 'Calibration failed');
    }
  }, [calibrateAsync, isCalibrating, refreshPulseQueries]);

  const drilldownConfig = drilldown ? DRILLDOWNS[drilldown] : null;
  const drilldownQuery = useQuery({
    queryKey: drilldownConfig?.queryKey || ['pulse', 'dashboard', 'drilldown', 'idle'],
    queryFn: drilldownConfig?.queryFn || (() => Promise.resolve(null)),
    enabled: Boolean(drilldownConfig),
    select: drilldownConfig?.selectRows,
    ...LIVE_QUERY_OPTIONS,
  });

  useEffect(() => {
    if (!drilldownQuery.error || drilldownErrorRef.current === drilldownQuery.error) {
      return;
    }
    drilldownErrorRef.current = drilldownQuery.error;
    toast.error(drilldownQuery.error.message || 'Failed to load details');
  }, [drilldownQuery.error]);

  const toggleAutonomy = useCallback(
    (patch) => {
      if (!autonomy) return;
      toggleAutonomyMutate(patch);
    },
    [autonomy, toggleAutonomyMutate]
  );

  // Pull already-open PRs/issues from GitHub into the inbox. The inbox is
  // otherwise webhook-only, so repos linked before a hook went live — or quiet
  // since — never surface their existing items until this runs. Fans out over
  // every linked repo; idempotent on the backend.
  const syncInbox = useCallback(async () => {
    if (isSyncingInbox) return;
    const repos = connections.filter((connection) => connection.id);
    if (repos.length === 0) {
      toast.info('Link a repository first to sync its PRs and issues.');
      return;
    }
    const toastId = toast.loading(
      `Syncing ${repos.length} ${repos.length === 1 ? 'repo' : 'repos'} from GitHub…`
    );
    try {
      const { inserted, updated, failed } = await syncInboxAsync(repos);
      if (failed === repos.length) {
        toast.error('Inbox sync failed — check repo access and tokens.', { id: toastId });
      } else {
        const parts = [`${inserted} new`, `${updated} refreshed`];
        if (failed) parts.push(`${failed} repo${failed === 1 ? '' : 's'} failed`);
        toast.success(`Inbox synced — ${parts.join(', ')}.`, { id: toastId });
      }
      await refreshPulseQueries();
    } catch (error) {
      toast.error(error.message || 'Inbox sync failed — check repo access and tokens.', {
        id: toastId,
      });
    }
  }, [connections, isSyncingInbox, refreshPulseQueries, syncInboxAsync]);

  const stopAllSessions = useCallback(async () => {
    if (isStoppingAllSessions) return;
    try {
      const res = await stopAllSessionsAsync();
      toast.success(`Stopped ${res?.stopped ?? 0} session${res?.stopped === 1 ? '' : 's'}.`);
      await refreshPulseQueries();
    } catch (error) {
      toast.error(error.message || 'Failed to stop sessions.');
    }
  }, [isStoppingAllSessions, refreshPulseQueries, stopAllSessionsAsync]);

  const repoSummary = useMemo(() => {
    const stats = repoIntelligence.reduce(
      (acc, repo) => {
        const status = String(repo.status || '').toLowerCase();
        if (status === 'ready') acc.ready += 1;
        if (status.includes('running') || status.includes('indexing')) acc.indexing += 1;
        acc.files += Number(repo.file_count || 0);
        acc.symbols += Number(repo.symbol_count || 0);
        acc.edges += Number(repo.edge_count || 0);
        return acc;
      },
      { ready: 0, indexing: 0, files: 0, symbols: 0, edges: 0 }
    );
    return {
      ...stats,
      indexedRepos: dashboard.indexed_repos ?? stats.ready,
      totalRepos: dashboard.repositories ?? repoIntelligence.length,
      indexedSymbols: dashboard.indexed_symbols ?? stats.symbols,
      repoLinks: dashboard.repo_links ?? connections.length,
    };
  }, [dashboard, repoIntelligence, connections.length]);

  const testRunStats = useMemo(() => {
    const today = new Date().toDateString();
    const runsToday = testRuns.filter(
      (run) => run.created_at && new Date(run.created_at).toDateString() === today
    );
    // Prefer the server-computed KPIs (estate-wide, reconciled with the Test-Control lenses); fall
    // back to the loaded page of runs only when the server value is absent.
    return {
      runsToday: dashboard.test_runs_today ?? runsToday.length,
      attention:
        dashboard.standing_red ??
        testRuns.filter((run) => ['blocked', 'failed'].includes(run.status)).length,
      running: testRuns.filter((run) => ['queued', 'running'].includes(run.status)).length,
      flakeQuarantined:
        dashboard.flake_quarantined ??
        testRuns.filter((run) => run.verdict === 'fail_flake_quarantined').length,
      // Faulty-change recall comes from the calibrated risk model: the backend computes it from the
      // labelled run history (REAL/FLAKE outcomes joined to run verdicts) and surfaces the estate
      // average as dashboard.risk_recall (null until a repo crosses the calibration threshold). We
      // show the honest 'n/a' only while uncalibrated; the "Calibrate" action trains it.
      recall: dashboard.risk_recall != null ? `${Math.round(dashboard.risk_recall * 100)}%` : 'n/a',
    };
  }, [testRuns, dashboard]);
  const runtimeStatus = useMemo(() => formatRuntimeStatus(fleet), [fleet]);
  const runDefaults = testRunDefaults({ settings: testControlSettings, fleet });

  const fleetStats = useMemo(
    () => [
      {
        label: 'Runs today',
        value: testRunStats.runsToday,
        detail: `${testRunStats.running} queued · ${Math.max(
          Number(dashboard.active_sessions || 0) - testRunStats.running,
          0
        )} running`,
        icon: Play,
        bars: BAR_HEIGHTS.steady,
        barTone: 'primary',
        note: `${formatNumber(dashboard.test_runs_7d_avg, 'n/a')} 7-day avg`,
        to: '/pulse/runs',
      },
      {
        label: 'Standing red',
        value: testRunStats.attention,
        icon: AlertOctagon,
        bars: BAR_HEIGHTS.clear,
        barTone: 'success',
        valueClassName: testRunStats.attention === 0 ? 'text-success' : 'text-destructive',
        status: testRunStats.attention === 0 ? 'all clear' : 'needs triage',
        statusClassName:
          testRunStats.attention === 0
            ? 'bg-success/15 text-success'
            : 'bg-destructive/15 text-destructive',
        note: 'blocked / failed manual runs',
        to: '/pulse/runs',
      },
      {
        label: 'Flake quarantine',
        value: testRunStats.flakeQuarantined,
        detail: 'from artifacts',
        icon: Bug,
        bars: BAR_HEIGHTS.low,
        barTone: 'warning',
        note:
          testRunStats.flakeQuarantined === 0
            ? 'no quarantined tests'
            : 'quarantined from execution artifacts',
        to: '/pulse/flake',
      },
      {
        label: 'PR Reviews',
        value: dashboard.pr_reviews,
        detail: 'all time',
        icon: GitPullRequest,
        bars: BAR_HEIGHTS.strong,
        barTone: 'primary',
        note: `${formatNumber(dashboard.completed_sessions)} completed · ${formatNumber(
          dashboard.failed_sessions
        )} failed · ${formatNumber(dashboard.fix_sessions)} fixes`,
        onClick: () => openDrilldown('pr_reviews'),
      },
      {
        label: 'Risk model',
        value: testRunStats.recall,
        icon: Target,
        valueClassName: 'text-warning',
        status: 'shadow',
        statusClassName: 'bg-warning/15 text-warning',
        progress: testRunStats.recall === 'n/a' ? 34 : 68,
        note: `recall not yet calibrated · ${runtimeStatus.value} runtime`,
        to: '/pulse/risk-model',
      },
    ],
    [dashboard, openDrilldown, runtimeStatus.value, testRunStats]
  );

  const repoStatusByName = useMemo(
    () => new Map(repoIntelligence.map((repo) => [repo.repo_full_name?.toLowerCase(), repo])),
    [repoIntelligence]
  );

  const repoOptions = useMemo(() => {
    const set = new Set();
    connections.forEach((c) => c.repo_full_name && set.add(c.repo_full_name));
    inbox.forEach((i) => i.repo_full_name && set.add(i.repo_full_name));
    return [...set].sort();
  }, [connections, inbox]);

  const repoFilterOptions = useMemo(
    () =>
      repoOptions.map((repo) => {
        const status = repoStatusByName.get(repo.toLowerCase())?.status;
        return {
          value: repo,
          label: repo,
          meta: status && status !== 'ready' ? status : null,
        };
      }),
    [repoOptions, repoStatusByName]
  );

  const filteredInbox = useMemo(() => filterInbox(inbox, filters), [inbox, filters]);
  const boardRepoNames = useMemo(() => {
    if (!filters.repos.size) return repoOptions;
    return repoOptions.filter((repo) => filters.repos.has(repo));
  }, [filters.repos, repoOptions]);
  const boardConnections = useMemo(() => {
    if (!filters.repos.size) return connections;
    const selectedRepos = new Set([...filters.repos].map((repo) => String(repo).toLowerCase()));
    return connections.filter((connection) =>
      selectedRepos.has(String(connection?.repo_full_name || '').toLowerCase())
    );
  }, [connections, filters.repos]);
  const groups = useMemo(
    () => sortRepoGroups(groupByRepo(filteredInbox, boardConnections, boardRepoNames)),
    [filteredInbox, boardConnections, boardRepoNames]
  );
  const sortedFiltered = useMemo(() => sortInbox(filteredInbox), [filteredInbox]);
  // Latest session per inbox item, so a card can link to its running/finished
  // RCA/Fix/Review session instead of only offering to start a new one.
  const sessionByItemId = useMemo(() => {
    const map = new Map();
    for (const s of sessions) {
      if (!s.inbox_item_id) continue;
      const existing = map.get(s.inbox_item_id);
      if (!existing || (s.created_at || '') > (existing.created_at || '')) {
        map.set(s.inbox_item_id, s);
      }
    }
    return map;
  }, [sessions]);

  const startFromInbox = async (item, type) => {
    setStartingItem(`${item.id}:${type}`);
    try {
      if (type === 'run_ut') {
        if (!item.html_url) {
          toast.error('This PR is missing a GitHub URL.');
          return;
        }
        const bundle = await startInboxAsync({ item, type });
        const runId = bundle?.run?.id || bundle?.id;
        toast.success('Unit-test run queued from Fleet');
        queryClient.invalidateQueries({ queryKey: ['pulse'], refetchType: 'none' });
        if (runId) navigate(`/pulse/runs/${runId}`);
        return;
      }
      const session = await startInboxAsync({ item, type });
      // A Fix may return a multi-mode FLOW run (architect→rca→coder→qa→reviewer) instead of a single
      // session — land on the flow-run view (per-stage conversation), else the session page.
      queryClient.invalidateQueries({ queryKey: ['pulse'], refetchType: 'none' });
      if (session?.flow_run_id) {
        toast.success('Multi-mode fix flow started');
        navigate(`/pulse/flows/${session.flow_definition_id}/runs/${session.flow_run_id}`);
      } else {
        toast.success('Pulse session created');
        navigate(`/pulse/sessions/${session.id}`);
      }
    } catch (error) {
      toast.error(error.message || 'Failed to start session');
    } finally {
      setStartingItem(null);
    }
  };

  const createIncident = async (event) => {
    event.preventDefault();
    try {
      await createIncidentAsync({
        ...incidentForm,
        item_type: 'incident',
        labels: ['manual'],
      });
      toast.success('Incident added');
      setIncidentForm(initialIncidentForm);
      setIncidentSheetOpen(false);
      await refreshPulseQueries();
    } catch (error) {
      toast.error(error.message || 'Failed to add incident');
    }
  };

  const updateIncident = (field, value) =>
    setIncidentForm((current) => ({ ...current, [field]: value }));
  const readyRepos = repoIntelligence.filter((repo) => repo.status === 'ready').length;
  const openBacklog = dashboard.inbox_open ?? inbox.length;
  // Open inbox items not yet claimed by a session — the genuinely actionable backlog. Server computes
  // it (status new/queued AND no session.inbox_item_id); fall back to the client-side join.
  const unassignedBacklog =
    dashboard.inbox_unassigned ?? inbox.filter((item) => !sessionByItemId.has(item.id)).length;
  const syncedCount = dashboard.inbox_synced ?? inbox.length;
  const firstReviewCandidate = inbox.find(
    (item) => item.item_type === 'pull_request' && !sessionByItemId.has(item.id)
  );
  const hasRunningSessions = sessions.some((s) => s.status === 'running' || s.status === 'queued');
  const activityRows = useMemo(() => {
    const flowRows = flowRuns.map((run) => {
      const issue = String(run.trigger_url || '').match(/(\d+)\s*$/)?.[1];
      const title = `${issue ? `issue #${issue}` : 'manual trigger'}${
        run.repo_full_name ? ` - ${compactRepoLabel(run.repo_full_name)}` : ''
      }`;
      return {
        key: `flow-${run.id}`,
        at: run.created_at,
        bucket: normalizeActivityStatus(run.status),
        status: run.status,
        type: 'flow',
        title,
        fullTitle:
          run.status === 'failed' && run.error_message ? `${title} - ${run.error_message}` : title,
        meta: `${run.created_at ? relativeTime(run.created_at) : 'recent'} · ${
          run.current_node_id || run.status || 'flow run'
        }`,
        to: `/pulse/flows/${run.flow_definition_id}/runs/${run.id}`,
      };
    });
    const sessionRows = sessions
      .filter((session) => !session.flow_run_id)
      .map((session) => {
        const title = compactActivityTitle(session.title);
        return {
          key: session.id,
          at: session.created_at,
          bucket: normalizeActivityStatus(session.status),
          status: session.status,
          type: session.session_type,
          title,
          fullTitle:
            session.status === 'failed' && session.error_message
              ? `${session.title || 'Session'} - ${session.error_message}`
              : session.title,
          meta: `${session.created_at ? relativeTime(session.created_at) : 'recent'} · ${
            session.repo_full_name ? compactRepoLabel(session.repo_full_name) : session.session_type
          }`,
          to: `/pulse/sessions/${session.id}`,
        };
      });
    return [...flowRows, ...sessionRows].sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));
  }, [flowRuns, sessions]);
  const activityCounts = activityRows.reduce(
    (acc, row) => ({ ...acc, [row.bucket]: (acc[row.bucket] || 0) + 1 }),
    {}
  );
  const activityFilterChips = [
    { id: 'all', label: 'All', count: activityRows.length },
    { id: 'running', label: 'Running', count: activityCounts.running || 0 },
    { id: 'completed', label: 'Done', count: activityCounts.completed || 0 },
    { id: 'cancelled', label: 'Cancelled', count: activityCounts.cancelled || 0 },
  ];
  const visibleActivityRows = activityRows
    .filter((row) => activityFilter === 'all' || row.bucket === activityFilter)
    .slice(0, 20);
  const attentionItems = [];

  if (connections.length === 0) {
    attentionItems.push({
      key: 'repo-links',
      tone: 'warning',
      icon: Unlink,
      badge: 'needs setup',
      title: 'No repositories linked for autonomous runs',
      detail: `Repos ${formatNumber(repoSummary.totalRepos)} · Indexed ${formatNumber(
        repoSummary.indexedRepos
      )} · Links 0`,
      actionLabel: 'Link repos',
      to: '/pulse/settings/repositories',
      primary: true,
    });
  } else if (Number(repoSummary.repoLinks || 0) === 0 && repoSummary.totalRepos > 0) {
    attentionItems.push({
      key: 'repo-intel-links',
      tone: 'warning',
      icon: Unlink,
      badge: 'map links',
      title: 'Repository intelligence links are not mapped yet',
      detail: `Repos ${formatNumber(repoSummary.totalRepos)} · Indexed ${formatNumber(
        repoSummary.indexedRepos
      )} · Links ${formatNumber(repoSummary.repoLinks)}`,
      actionLabel: 'Manage repos',
      to: '/pulse/settings/repositories',
      primary: true,
    });
  }

  if (testRunStats.recall === 'n/a') {
    attentionItems.push({
      key: 'risk-model',
      tone: 'warning',
      icon: Target,
      badge: 'calibrate',
      title: 'Faulty-change recall is uncalibrated',
      detail: `Risk model running in shadow · recall ${testRunStats.recall} · ${formatNumber(
        dashboard.labelled_runs || 0
      )} labelled changes`,
      actionLabel: isCalibrating ? 'Calibrating…' : 'Calibrate',
      actionDisabled: isCalibrating,
      onAction: calibrate,
    });
  }

  if (Number(dashboard.failed_sessions || 0) > 0) {
    attentionItems.push({
      key: 'failed-sessions',
      tone: 'destructive',
      icon: GitPullRequestClosed,
      badge: 'failed',
      title: `${formatNumber(dashboard.failed_sessions)} Pulse sessions failed across linked repos`,
      detail: `${formatNumber(dashboard.completed_sessions)} completed · ${formatNumber(
        dashboard.fixes_applied ?? dashboard.fix_sessions ?? 0
      )} fixes applied`,
      actionLabel: 'Triage',
      onAction: () => openDrilldown('failed_sessions'),
    });
  }

  if (firstReviewCandidate) {
    attentionItems.push({
      key: `review-${firstReviewCandidate.id}`,
      tone: 'info',
      icon: GitPullRequest,
      badge: 'new pr',
      title: `${firstReviewCandidate.title || 'Pull request'} - awaiting first review`,
      detail: `${firstReviewCandidate.repo_full_name || 'unlinked repo'} · ${
        firstReviewCandidate.status || 'open'
      } · no review run yet`,
      actionLabel: 'Review',
      onAction: () => startFromInbox(firstReviewCandidate, 'pr_review'),
    });
  }

  if (unassignedBacklog > 0) {
    attentionItems.push({
      key: 'inbox-backlog',
      tone: 'muted',
      icon: InboxIcon,
      badge: 'backlog',
      title: `${formatNumber(unassignedBacklog)} open inbox items unassigned to a run`,
      detail: `${formatNumber(syncedCount)} items synced · PRs / issues / incidents`,
      actionLabel: 'Open Inbox',
      onAction: () => openDrilldown('open_inbox'),
    });
  }

  if (attentionItems.length === 0) {
    attentionItems.push({
      key: 'clear',
      tone: 'success',
      icon: ShieldCheck,
      badge: 'clear',
      title: 'No urgent Pulse actions',
      detail: `Runtime ${runtimeStatus.value} · ${runtimeStatus.detail}`,
      actionLabel: 'View runs',
      to: '/pulse/runs',
    });
  }

  return (
    <div className="pulse-root flex min-h-full flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
        <div className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-x-2 gap-y-2 px-3 py-2 sm:px-5 md:grid-cols-[minmax(0,1fr)_auto_auto] xl:flex xl:h-16 xl:flex-row xl:items-center xl:gap-3 xl:py-0">
          <div className="flex min-w-0 items-center gap-2.5 xl:order-1">
            <LiveDot size="h-2.5 w-2.5" />
            <h1 className="min-w-0 truncate text-[15px] font-semibold">Mission Control</h1>
            {lastUpdated ? (
              <span className="hidden min-w-0 truncate whitespace-nowrap font-mono text-[11px] text-muted-foreground lg:inline xl:max-w-none">
                · updated {relativeTime(lastUpdated.toISOString())}
              </span>
            ) : null}
          </div>

          <AutoModeControl
            settings={autonomy}
            saving={isSavingAutonomy}
            loading={autonomyQuery.isPending && !autonomy}
            onToggle={toggleAutonomy}
            className="col-start-2 row-start-1 w-32 sm:w-36 xl:order-3 xl:flex-none"
          />

          <div className="col-start-4 row-start-1 flex h-9 min-w-0 items-center justify-end gap-2 md:col-start-3 xl:order-4 xl:w-auto xl:shrink-0">
            <Button
              onClick={() => setStartRunOpen(true)}
              className="h-9 shrink-0 gap-2 px-2 sm:px-3"
              aria-label="Start run"
            >
              <Play className="h-4 w-4" />
              <span className="hidden sm:inline">Start run</span>
            </Button>

            <Button
              variant="outline"
              size="icon"
              className="hidden h-9 w-9 lg:inline-flex"
              aria-label="New Incident"
              onClick={() => setIncidentSheetOpen(true)}
            >
              <ShieldAlert className="h-4 w-4 text-destructive" />
            </Button>

            <Button
              variant="outline"
              size="icon"
              className="hidden h-9 w-9 lg:inline-flex"
              aria-label="Refresh"
              onClick={() => refreshPulseQueries()}
              disabled={loading}
            >
              <RefreshCcw className={cn('h-4 w-4', loading && 'animate-spin')} />
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  aria-label="More actions"
                >
                  <Ellipsis className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onClick={() => setIncidentSheetOpen(true)}>
                  <ShieldAlert className="h-4 w-4 text-destructive" />
                  New incident
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => refreshPulseQueries()} disabled={loading}>
                  <RefreshCcw
                    className={cn('h-4 w-4 text-muted-foreground', loading && 'animate-spin')}
                  />
                  Refresh
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={syncInbox}
                  disabled={isSyncingInbox || connections.length === 0}
                >
                  <DownloadCloud
                    className={cn(
                      'h-4 w-4 text-muted-foreground',
                      isSyncingInbox && 'animate-pulse'
                    )}
                  />
                  <span className="flex-1">{isSyncingInbox ? 'Syncing inbox' : 'Sync inbox'}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {formatNumber(openBacklog)}
                  </span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate('/pulse/settings/repositories')}>
                  <FolderGit2 className="h-4 w-4 text-muted-foreground" />
                  <span className="flex-1">Manage repos</span>
                  <span className="font-mono text-[10px] text-success">
                    {readyRepos}/{connections.length}
                  </span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setCmdOpen(true)}>
                  <Search className="h-4 w-4 text-muted-foreground" />
                  Command search
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            aria-label="Search runs, repos, findings"
            className="group col-start-3 row-start-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-input bg-muted/50 p-0 text-sm text-muted-foreground transition-colors hover:border-ring/50 md:col-span-full md:col-start-1 md:row-start-2 md:flex md:w-full md:items-center md:justify-start md:gap-2 md:px-3 xl:order-2 xl:ml-auto xl:max-w-xs"
          >
            <Search className="h-4 w-4 shrink-0" />
            <span className="hidden truncate md:inline">Search runs, repos, findings...</span>
            <kbd className="ml-auto hidden rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] md:inline">
              ⌘K
            </kbd>
          </button>
        </div>
      </header>

      {isInitialLoading ? (
        <PulseDashboardSkeleton />
      ) : (
        <div className="pulse-grid flex-1 overflow-y-auto px-5 py-5">
          <div className="mx-auto grid w-full max-w-[1500px] grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-w-0 space-y-5">
              <section aria-label="Fleet pulse">
                <div className="grid overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
                  {fleetStats.map((stat) => (
                    <FleetPulseCard key={stat.label} {...stat} />
                  ))}
                </div>
              </section>

              <section
                aria-label="Needs attention"
                className="pulse-grid overflow-hidden rounded-xl border border-border bg-card"
              >
                <div className="flex items-center justify-between border-b border-border bg-card/60 px-4 py-3 backdrop-blur">
                  <div className="flex items-center gap-2.5">
                    <CircleDot className="h-4 w-4 text-primary" />
                    <h2 className="text-sm font-semibold">Needs attention</h2>
                    <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[11px] text-primary">
                      {attentionItems.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openDrilldown('open_inbox')}
                    className="hidden rounded-md px-2 py-1 text-[11px] font-medium hover:bg-accent sm:inline-flex"
                  >
                    severity
                  </button>
                </div>
                <ul className="divide-y divide-border">
                  {attentionItems.map((item) => (
                    <AttentionRow key={item.key} item={item} />
                  ))}
                </ul>
              </section>

              <section
                aria-label="Pulse inbox"
                className="flex h-[clamp(32rem,72vh,48rem)] flex-col overflow-hidden rounded-xl border border-border bg-card"
              >
                <div className="relative flex shrink-0 flex-col gap-3 border-b border-border px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                      <InboxIcon className="h-4 w-4 text-muted-foreground" />
                      <h2 className="text-sm font-semibold">Inbox</h2>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {formatNumber(inbox.length)} items · across linked repos
                      </span>
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={syncInbox}
                        disabled={isSyncingInbox || connections.length === 0}
                        className="hidden h-8 gap-1.5 text-xs md:inline-flex"
                      >
                        <DownloadCloud
                          className={cn('h-3.5 w-3.5', isSyncingInbox && 'animate-pulse')}
                        />
                        {isSyncingInbox ? 'Syncing inbox...' : 'Sync inbox'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate('/pulse/settings/repositories')}
                        className="hidden h-8 gap-1.5 text-xs md:inline-flex"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Manage Repos
                      </Button>
                    </div>
                  </div>
                  <PulseFilterBar
                    filters={filters}
                    setFilters={setFilters}
                    repoOptions={repoFilterOptions}
                    view={view}
                    onViewChange={setView}
                    shown={filteredInbox.length}
                    total={inbox.length}
                  />
                </div>
                <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto overscroll-contain p-3">
                  {view === 'board' && groups.length > 0 ? (
                    <PulseRepoBoard
                      groups={groups}
                      startingItem={startingItem}
                      onStart={startFromInbox}
                      repoStatusByName={repoStatusByName}
                      sessionByItemId={sessionByItemId}
                      onViewSession={(s) => navigate(`/pulse/sessions/${s.id}`)}
                    />
                  ) : filteredInbox.length === 0 ? (
                    <div className="rounded-lg border bg-card">
                      {inbox.length === 0 ? (
                        <EmptyState icon={InboxIcon} title="Inbox is clear" className="py-12">
                          New GitHub PRs, issues, and incidents land here after repositories are
                          linked and synced.
                        </EmptyState>
                      ) : (
                        <EmptyState
                          icon={Search}
                          title="No items match your filters"
                          className="py-12"
                        >
                          Adjust the repo, status, severity, or owner filters to bring matching
                          inbox items back into view.
                        </EmptyState>
                      )}
                    </div>
                  ) : (
                    <div className="min-w-[52rem] divide-y rounded-lg border bg-card">
                      {sortedFiltered.map((item) => (
                        <InboxItemRow
                          key={item.id}
                          item={item}
                          startingItem={startingItem}
                          onStart={startFromInbox}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>

            <aside className="min-w-0">
              <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card xl:sticky xl:top-0 xl:h-[calc(100vh-6rem)]">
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
                      onClick={() => setActivityFilter(chip.id)}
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
                      onClick={stopAllSessions}
                      disabled={isStoppingAllSessions}
                      title="Stop all running and queued sessions"
                    >
                      <StopCircle className="h-3.5 w-3.5" />
                      {isStoppingAllSessions ? 'Stopping...' : 'Stop all'}
                    </Button>
                  ) : null}
                </div>
                <ol className="relative max-h-[560px] flex-1 space-y-4 overflow-y-auto px-4 py-3 xl:max-h-none xl:min-h-0">
                  {visibleActivityRows.length === 0 ? (
                    <li>
                      {activityRows.length === 0 ? (
                        <EmptyState icon={Radio} title="No sessions yet" className="py-10">
                          Start a run from an inbox item and live activity will appear here.
                        </EmptyState>
                      ) : (
                        <EmptyState
                          icon={Search}
                          title={`No ${activityFilter} jobs`}
                          className="py-10"
                        >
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
            </aside>
          </div>
        </div>
      )}

      <Sheet open={incidentSheetOpen} onOpenChange={setIncidentSheetOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>New Incident</SheetTitle>
            <SheetDescription>
              Log an incident manually to trigger RCA and fix workflows.
            </SheetDescription>
          </SheetHeader>
          <form className="mt-4 grid gap-3" onSubmit={createIncident}>
            <Input
              value={incidentForm.title}
              onChange={(event) => updateIncident('title', event.target.value)}
              placeholder="Incident title"
              required
            />
            <Input
              value={incidentForm.repo_full_name}
              onChange={(event) => updateIncident('repo_full_name', event.target.value)}
              placeholder="org/repo"
            />
            <Input
              value={incidentForm.html_url}
              onChange={(event) => updateIncident('html_url', event.target.value)}
              placeholder="Source URL"
            />
            <Textarea
              value={incidentForm.body}
              onChange={(event) => updateIncident('body', event.target.value)}
              placeholder="Impact, symptoms, logs, or customer signal"
              rows={4}
            />
            <Button type="submit" disabled={isCreatingIncident}>
              <Plus className="h-4 w-4" />
              Add Incident
            </Button>
          </form>
        </SheetContent>
      </Sheet>

      <PulseWorkbench
        open={Boolean(drilldown)}
        onOpenChange={(open) => {
          if (!open) setDrilldown(null);
        }}
        config={drilldownConfig}
        rows={drilldownQuery.data || EMPTY_LIST}
        loading={drilldownQuery.isPending || drilldownQuery.isFetching}
        startingItem={startingItem}
        onStart={startFromInbox}
      />

      <PulseStartRunDialog open={startRunOpen} onOpenChange={setStartRunOpen} />

      {cmdOpen ? (
        <PulseCommandPalette
          open
          onOpenChange={setCmdOpen}
          inbox={inbox}
          sessions={sessions}
          connections={connections}
          onOpenItem={(item) => {
            if (item.html_url) window.open(item.html_url, '_blank', 'noopener');
          }}
          onOpenSession={(session) => navigate(`/pulse/sessions/${session.id}`)}
          onFilterRepo={(repo) => {
            setView('board');
            setFilters((current) => ({ ...current, repos: new Set([repo]) }));
          }}
        />
      ) : null}
    </div>
  );
}
