import {
  Bot,
  Bug,
  DownloadCloud,
  Ellipsis,
  FolderGit2,
  GitMerge,
  GitPullRequest,
  Play,
  RefreshCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  TestTube2,
  Wrench,
} from 'lucide-react';

import SidebarCollapseToggle from '@/components/SidebarCollapseToggle';
import { LiveDot } from '@/components/pulse/atoms';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { relativeTime } from '@/lib/pulse/format';

import { formatNumber } from './pulseDashboardData';

const AUTO_CAPS = [
  { key: 'review_enabled', label: 'PR Review', icon: GitPullRequest },
  { key: 'rca_enabled', label: 'RCA', icon: ShieldCheck },
  { key: 'fix_enabled', label: 'Fix', icon: Wrench },
];

const AUTO_SIGNAL_CAPS = [
  { key: 'auto_select_enabled', label: 'Auto-select tests', icon: TestTube2 },
  { key: 'merge_gate_enabled', label: 'Auto-enforce on merge-gate', icon: GitMerge },
  { key: 'quarantine_enabled', label: 'Auto-quarantine flakes', icon: ShieldAlert },
  { key: 'flake_fix_enabled', label: 'Auto-fix flakes', icon: Bug },
];

const ALL_AUTO_CAPS = [...AUTO_CAPS, ...AUTO_SIGNAL_CAPS];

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
        onCheckedChange={(value) => onToggle({ [cap.key]: value })}
      />
    </label>
  );
}

function AutoModeControl({ settings, saving, loading, onToggle, className }) {
  const available = Boolean(settings);
  const isLoading = loading && !available;
  const master = available && !!settings.auto_mode_enabled;
  const activeCount = ALL_AUTO_CAPS.filter((cap) => master && settings[cap.key]).length;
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
            'h-9 min-w-[2.25rem] justify-center overflow-hidden px-0 py-0 text-xs sm:min-w-36 sm:justify-between sm:gap-0 sm:pl-2 sm:pr-0',
            className
          )}
          aria-label="Global Auto Mode"
          title="Global Auto Mode"
          disabled={isLoading}
        >
          <Bot
            className={cn('h-4 w-4 text-muted-foreground sm:hidden', isLoading && 'animate-pulse')}
          />
          <span className="hidden min-w-0 items-center gap-2 sm:flex">
            <span
              className={cn(
                'h-2 w-2 shrink-0 rounded-full',
                isLoading && 'animate-pulse',
                dotClass
              )}
            />
            <span className="hidden truncate sm:inline">Auto Mode</span>
          </span>
          <Badge
            variant="secondary"
            className="ml-1.5 hidden h-full min-w-8 justify-center gap-1 rounded-none rounded-r-[5px] border-l border-border px-1 text-[10px] sm:flex"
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
              onCheckedChange={(value) => onToggle({ auto_mode_enabled: value })}
            />
          </div>
          <div className="space-y-3 border-t pt-3">
            {AUTO_CAPS.map((cap) => (
              <AutoCapRow
                key={cap.key}
                cap={cap}
                checked={master && !!settings?.[cap.key]}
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
            {AUTO_SIGNAL_CAPS.map((cap) => (
              <AutoCapRow
                key={cap.key}
                cap={cap}
                checked={master && !!settings?.[cap.key]}
                master={master}
                saving={saving || !available}
                onToggle={onToggle}
              />
            ))}
          </div>
          <p className="text-[11px] leading-snug text-muted-foreground">
            When on, Signal selects + runs the affected tests on every merge-gate build, quarantines
            flakes, and opens fix PRs when enabled. Off pauses automation globally.
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default function PulseDashboardHeader({
  autonomy,
  autonomyLoading,
  connectionsCount,
  isRefreshing,
  isSavingAutonomy,
  isSyncingInbox,
  lastUpdated,
  onManageRepos,
  onNewIncident,
  onOpenCommandPalette,
  onRefresh,
  onStartRun,
  onSyncInbox,
  onToggleAutonomy,
  openBacklog,
  readyRepos,
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
      <div className="flex min-h-16 items-center gap-1.5 px-2 py-2 sm:gap-2 sm:px-5 xl:h-16 xl:gap-3 xl:py-0">
        <div className="order-1 flex min-w-[11rem] flex-1 items-center gap-2 sm:min-w-[12.5rem] sm:gap-2.5 lg:min-w-[14rem] xl:min-w-[18rem]">
          <SidebarCollapseToggle />
          <LiveDot size="h-2.5 w-2.5" />
          <h1 className="shrink-0 whitespace-nowrap text-[15px] font-semibold">Mission Control</h1>
          {lastUpdated ? (
            <span className="hidden min-w-0 truncate whitespace-nowrap font-mono text-[11px] text-muted-foreground xl:inline xl:max-w-none">
              · updated {relativeTime(lastUpdated.toISOString())}
            </span>
          ) : null}
        </div>

        <AutoModeControl
          settings={autonomy}
          saving={isSavingAutonomy}
          loading={autonomyLoading}
          onToggle={onToggleAutonomy}
          className="order-3 w-9 shrink-0 sm:w-36 xl:flex-none"
        />

        <div className="order-4 flex h-9 min-w-0 shrink-0 items-center justify-end gap-2 xl:w-auto">
          <Button
            onClick={onStartRun}
            className="h-9 w-9 shrink-0 gap-2 px-0 sm:w-auto sm:px-3"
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
            onClick={onNewIncident}
          >
            <ShieldAlert className="h-4 w-4 text-destructive" />
          </Button>

          <Button
            variant="outline"
            size="icon"
            className="hidden h-9 w-9 lg:inline-flex"
            aria-label="Refresh"
            data-testid="pulse-refresh-button"
            onClick={onRefresh}
            disabled={isRefreshing}
          >
            <RefreshCcw className={cn('h-4 w-4', isRefreshing && 'animate-spin')} />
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
              <DropdownMenuItem onClick={onNewIncident}>
                <ShieldAlert className="h-4 w-4 text-destructive" />
                New incident
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onRefresh} disabled={isRefreshing}>
                <RefreshCcw
                  className={cn('h-4 w-4 text-muted-foreground', isRefreshing && 'animate-spin')}
                />
                Refresh
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={onSyncInbox}
                disabled={isSyncingInbox || connectionsCount === 0}
              >
                <DownloadCloud
                  className={cn('h-4 w-4 text-muted-foreground', isSyncingInbox && 'animate-pulse')}
                />
                <span className="flex-1">{isSyncingInbox ? 'Syncing inbox' : 'Sync inbox'}</span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {formatNumber(openBacklog)}
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onManageRepos}>
                <FolderGit2 className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1">Manage repos</span>
                <span className="font-mono text-[10px] text-success">
                  {readyRepos}/{connectionsCount}
                </span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onOpenCommandPalette}>
                <Search className="h-4 w-4 text-muted-foreground" />
                Command search
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Search runs, repos, findings"
          className="group order-2 grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-input bg-muted/50 p-0 text-sm text-muted-foreground transition-colors hover:border-ring/50 lg:flex lg:w-[min(18rem,24vw)] lg:max-w-xs lg:items-center lg:justify-start lg:gap-2 lg:px-3"
        >
          <Search className="h-4 w-4 shrink-0" />
          <span className="hidden truncate lg:inline">Search runs, repos, findings...</span>
          <kbd className="ml-auto hidden rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] xl:inline">
            ⌘K
          </kbd>
        </button>
      </div>
    </header>
  );
}
