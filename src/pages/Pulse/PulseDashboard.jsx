import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bug,
  DownloadCloud,
  GitMerge,
  GitPullRequest,
  History,
  Play,
  Plus,
  StopCircle,
  RefreshCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  TestTube2,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import PulsePipelineStepper from '@/components/pulse/PulsePipelineStepper';
import { pulseApi } from '@/services/pulseApiService';
import { filterInbox, groupByRepo, inboxOwner, relativeTime, sortInbox } from '@/lib/pulse/format';
import { deriveSparkline } from '@/lib/pulse/trends';
import {
  IconChip,
  ItemOwnerAvatar,
  LiveDot,
  SeverityChip,
  StatusPill,
} from '@/components/pulse/atoms';
import PulseFilterBar from '@/components/pulse/PulseFilterBar';
import PulseRepoBoard from '@/components/pulse/PulseRepoBoard';
import PulseWorkbench from '@/components/pulse/PulseWorkbench';
import PulseCommandPalette from '@/components/pulse/PulseCommandPalette';
import KpiSparkline from '@/components/pulse/KpiSparkline';
import { emptyFilters } from '@/lib/pulse/filters';
import { PulseStartRunDialog } from '@/pages/Pulse/PulseStartRun';

const initialIncidentForm = {
  title: '',
  body: '',
  repo_full_name: '',
  html_url: '',
};

// Per-tone styling for KPI tiles: the tinted icon chip + the sparkline stroke color.
// Sparkline colors are concrete hex (recharts strokes can't resolve CSS vars); the PR-reviews
// indigo tracks the --primary token visually.
const KPI_TONE = {
  danger: {
    chip: 'bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300',
    spark: '#ef4444',
    card: 'border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10',
  },
  blue: {
    chip: 'bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
    spark: '#2563eb',
  },
  primary: { chip: 'bg-primary/10 text-primary', spark: '#6366f1' },
  amber: {
    chip: 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
    spark: '#f59e0b',
  },
  green: {
    chip: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
    spark: '#10b981',
  },
  neutral: { chip: 'bg-muted text-muted-foreground', spark: '#94a3b8' },
};

// Colored icon chip per session type, for the Recent activity rows.
const RECENT_TONE = {
  pr_review: { icon: GitPullRequest, chip: 'bg-primary/10 text-primary' },
  rca: {
    icon: ShieldCheck,
    chip: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
  fix: {
    icon: Wrench,
    chip: 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  },
};

function formatMetricDetailValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value.toLocaleString();
  return value ?? 0;
}

function Metric({ label, value, icon: Icon, sublabel, tone = 'neutral', onClick, spark, details }) {
  const t = KPI_TONE[tone] || KPI_TONE.neutral;
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'flex h-full min-h-[13rem] flex-col rounded-xl border bg-card p-4 text-left shadow-sm transition',
        t.card,
        onClick && 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md'
      )}
    >
      <div className="flex items-center gap-2">
        <IconChip icon={Icon} size="h-7 w-7" iconClassName="h-3.5 w-3.5" className={t.chip} />
        <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      </div>
      <div className="mt-2 text-[27px] font-bold leading-none tracking-tight">{value ?? 0}</div>
      {sublabel ? <div className="mt-1 text-[11px] text-muted-foreground">{sublabel}</div> : null}
      {spark ? <KpiSparkline data={spark.data} color={t.spark} height={36} /> : null}
      {details?.length ? (
        <div className="mt-3 grid grid-cols-3 gap-1.5 border-t pt-3">
          {details.map((detail) => (
            <div key={detail.label} className="min-w-0 rounded-lg bg-muted/40 px-2 py-1.5">
              <div className="truncate text-[10px] font-medium text-muted-foreground">
                {detail.label}
              </div>
              <div className="mt-0.5 truncate text-sm font-semibold leading-none">
                {formatMetricDetailValue(detail.value)}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </Tag>
  );
}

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
// test intelligence. These pause/resume globally; per-repo flags (Manage Repos) still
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
const AUTO_CAP_DEFAULTS = ALL_AUTO_CAPS.reduce((acc, c) => ({ ...acc, [c.key]: true }), {
  auto_mode_enabled: true,
});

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

function AutoModeControl({ settings, saving, onToggle }) {
  const s = settings || AUTO_CAP_DEFAULTS;
  const master = !!s.auto_mode_enabled;
  const activeCount = ALL_AUTO_CAPS.filter((c) => master && s[c.key]).length;
  const statusLabel = !master
    ? 'Off'
    : activeCount === ALL_AUTO_CAPS.length
      ? 'On'
      : activeCount === 0
        ? 'Paused'
        : `${activeCount}/${ALL_AUTO_CAPS.length}`;
  const dotClass =
    !master || activeCount === 0
      ? 'bg-muted-foreground'
      : activeCount === ALL_AUTO_CAPS.length
        ? 'bg-emerald-500'
        : 'bg-amber-500';
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-8 gap-1.5 px-2.5 text-xs" title="Global Auto Mode">
          <span className={cn('h-2 w-2 rounded-full', dotClass)} />
          Auto Mode
          <Badge variant="secondary" className="ml-0.5 rounded-md px-1.5 text-[10px]">
            {statusLabel}
          </Badge>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold">Auto Mode</div>
              <div className="text-xs text-muted-foreground">Master switch for all automation</div>
            </div>
            <Switch
              checked={master}
              disabled={saving}
              onCheckedChange={(v) => onToggle({ auto_mode_enabled: v })}
            />
          </div>
          <div className="space-y-3 border-t pt-3">
            {AUTO_CAPS.map((c) => (
              <AutoCapRow
                key={c.key}
                cap={c}
                checked={master && !!s[c.key]}
                master={master}
                saving={saving}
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
                checked={master && !!s[c.key]}
                master={master}
                saving={saving}
                onToggle={onToggle}
              />
            ))}
          </div>
          <p className="text-[11px] leading-snug text-muted-foreground">
            When on, Signal selects + runs the affected tests on every merge-gate build, quarantines
            flakes, and (if enabled) opens fix PRs — without a human starting it. Off pauses
            automation globally; per-repo settings in Manage Repos still apply.
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}

// Per-tile drilldown config. `kind` selects the row renderer; `fetch` returns the rows.
const DRILLDOWNS = {
  open_inbox: {
    title: 'Open Inbox',
    description: 'New and queued GitHub PRs, issues, and incidents.',
    kind: 'inbox',
    empty: 'Inbox is clear — new GitHub PRs, issues, and incidents land here.',
    fetch: () =>
      pulseApi.inbox({ status: 'all', limit: 200 }).then((r) => sortInbox(r?.items || [])),
  },
  pr_reviews: {
    title: 'PR Reviews',
    description: 'PR review sessions.',
    kind: 'session',
    empty: 'No PR review sessions yet.',
    // `metric` mirrors the tile's count source server-side (sessions that produced a
    // pr_review output), so the drill-down matches the tile instead of client-filtering a
    // recency-capped page that's dominated by failed pr_review sessions.
    fetch: () =>
      pulseApi.sessions({ metric: 'pr_reviews', limit: 200 }).then((r) => r?.sessions || []),
  },
  in_progress: {
    title: 'In Progress',
    description: 'Sessions currently pending or running.',
    kind: 'session',
    empty: 'Nothing in progress right now.',
    // `metric` mirrors the tile's active_sessions count server-side (pending OR running,
    // tenant-scoped) so the drill-down matches the tile rather than client-filtering a
    // recency-capped page that can exclude older active sessions.
    fetch: () =>
      pulseApi.sessions({ metric: 'in_progress', limit: 200 }).then((r) => r?.sessions || []),
  },
  rcas: {
    title: 'RCAs',
    description: 'Root cause analysis sessions.',
    kind: 'session',
    empty: 'No RCA sessions yet.',
    // `metric` mirrors the tile's rcas_completed count server-side (sessions with an rca
    // output that's approved/pending), so the drill-down matches the tile instead of
    // returning 0 when no RCA session is within the recency-capped page.
    fetch: () => pulseApi.sessions({ metric: 'rcas', limit: 200 }).then((r) => r?.sessions || []),
  },
};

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

function SessionRow({ session }) {
  const tone = RECENT_TONE[session.session_type] || RECENT_TONE.pr_review;
  const rowTitle =
    session.status === 'failed' && session.error_message
      ? `${session.title || 'Session'} - ${session.error_message}`
      : session.title;
  const displayTitle = compactActivityTitle(session.title);
  return (
    <Link
      to={`/pulse/sessions/${session.id}`}
      title={rowTitle}
      className="flex h-14 items-center gap-3 overflow-hidden px-3 py-2 hover:bg-muted/40"
    >
      <IconChip icon={tone.icon} className={tone.chip} />
      <div className="min-w-0 flex-1 overflow-hidden">
        <div className="truncate text-sm font-medium">{displayTitle}</div>
        <div className="text-xs text-muted-foreground">
          {session.session_type}
          {session.created_at ? ` · ${relativeTime(session.created_at)}` : ''}
        </div>
      </div>
      <StatusPill value={session.status} />
      <Play className="h-4 w-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

// ONE recent-activity row per FLOW RUN (its ~8 stage sessions are hidden from the rail) with the
// pipeline miniature: dots fill as stages complete, the current stage pulses while running.
function FlowRunRow({ run }) {
  const issue = String(run.trigger_url || '').match(/(\d+)\s*$/)?.[1];
  const running = run.status === 'running' || run.status === 'queued';
  const title = `${issue ? `issue #${issue}` : 'manual trigger'}${
    run.repo_full_name ? ` - ${compactRepoLabel(run.repo_full_name)}` : ''
  }`;
  const rowTitle =
    run.status === 'failed' && run.error_message ? `${title} - ${run.error_message}` : title;
  return (
    <Link
      to={`/pulse/flows/${run.flow_definition_id}/runs/${run.id}`}
      title={rowTitle}
      className="flex h-14 items-center gap-3 overflow-hidden px-3 py-2 hover:bg-muted/40"
    >
      <IconChip icon={GitMerge} className="bg-primary/10 text-primary" />
      <div className="min-w-0 flex-1 overflow-hidden">
        <div className="flex items-center gap-2">
          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-primary">
            FIX FLOW
          </span>
          <span className="truncate text-sm font-medium">
            {issue ? `issue #${issue}` : 'manual trigger'}
            {run.repo_full_name ? ` · ${compactRepoLabel(run.repo_full_name)}` : ''}
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <PulsePipelineStepper
            size="mini"
            runStatus={run.status}
            currentNodeId={run.current_node_id || ''}
            cycleCount={run.cycle_count || 0}
          />
          <span className="truncate text-xs text-muted-foreground">
            {running && run.current_node_id
              ? `${run.current_node_id} running`
              : run.pr_url
                ? `PR ${String(run.pr_url).match(/(\d+)\s*$/)?.[1] ? `#${String(run.pr_url).match(/(\d+)\s*$/)[1]} ` : ''}opened`
                : run.status}
            {run.created_at ? ` · ${relativeTime(run.created_at)}` : ''}
          </span>
        </div>
      </div>
      <StatusPill value={run.status} />
      <Play className="h-4 w-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

export default function PulseDashboard() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState({});
  const [connections, setConnections] = useState([]);
  const [repoIntelligence, setRepoIntelligence] = useState([]);
  const [inbox, setInbox] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [flowRuns, setFlowRuns] = useState([]);
  const [testRuns, setTestRuns] = useState([]);
  const [fleet, setFleet] = useState(null);
  const [autonomy, setAutonomy] = useState(null);
  const [savingAutonomy, setSavingAutonomy] = useState(false);
  const [incidentForm, setIncidentForm] = useState(initialIncidentForm);
  const [incidentSheetOpen, setIncidentSheetOpen] = useState(false);
  const [startRunOpen, setStartRunOpen] = useState(false);
  const [startingItem, setStartingItem] = useState(null);
  // Recent-activity status filter: all | running | completed | cancelled (cancelled ∪ failed).
  const [activityFilter, setActivityFilter] = useState('all');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [filters, setFilters] = useState(() => emptyFilters());
  const [view, setView] = useState('board');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [drilldown, setDrilldown] = useState(null);
  const [drilldownRows, setDrilldownRows] = useState([]);
  const [drilldownLoading, setDrilldownLoading] = useState(false);
  const [syncingInbox, setSyncingInbox] = useState(false);
  const [stoppingAll, setStoppingAll] = useState(false);
  const loadingRef = useRef(false);

  const load = async () => {
    loadingRef.current = true;
    setLoading(true);
    try {
      const [
        dash,
        inboxRes,
        sessionsRes,
        connectionsRes,
        repoIntelRes,
        autonomyRes,
        flowRunsRes,
        testRunsRes,
        fleetRes,
      ] = await Promise.all([
        pulseApi.dashboard(),
        // Load every inbox item (not just new/queued) so the client-side Status
        // filter can surface completed/failed; the dropdown filters this set below.
        pulseApi.inbox({ status: 'all', limit: 200 }),
        pulseApi.sessions({ limit: 50 }),
        pulseApi.gitConnections(),
        pulseApi.repoIntelligence(),
        pulseApi.autonomy().catch(() => null),
        pulseApi.recentFlowRuns(20).catch(() => null),
        pulseApi.testRuns({ limit: 100 }).catch(() => null),
        pulseApi.fleet().catch(() => null),
      ]);
      setDashboard(dash || {});
      setInbox(inboxRes?.items || []);
      setSessions(sessionsRes?.sessions || []);
      setFlowRuns(flowRunsRes?.runs || []);
      setTestRuns(testRunsRes?.runs || []);
      setFleet(fleetRes);
      setConnections(connectionsRes?.connections || []);
      setRepoIntelligence(repoIntelRes?.repositories || []);
      if (autonomyRes) setAutonomy(autonomyRes);
      setLastUpdated(new Date());
    } catch (error) {
      toast.error(error.message || 'Failed to load Pulse');
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  };

  // Flip one or more Auto Mode switches. Optimistic so the toggle feels instant; rolls
  // back on error. The backend PATCH-merges, so we only send what changed.
  const toggleAutonomy = async (patch) => {
    const prev = autonomy;
    setAutonomy((cur) => ({ ...(cur || {}), ...patch }));
    setSavingAutonomy(true);
    try {
      const saved = await pulseApi.updateAutonomy(patch);
      setAutonomy(saved);
    } catch (error) {
      setAutonomy(prev);
      toast.error(error.message || 'Failed to update Auto Mode');
    } finally {
      setSavingAutonomy(false);
    }
  };

  // Pull already-open PRs/issues from GitHub into the inbox. The inbox is
  // otherwise webhook-only, so repos linked before a hook went live — or quiet
  // since — never surface their existing items until this runs. Fans out over
  // every linked repo; idempotent on the backend.
  const syncInbox = async () => {
    if (syncingInbox) return;
    const repos = connections.filter((c) => c.id);
    if (repos.length === 0) {
      toast.info('Link a repository first to sync its PRs and issues.');
      return;
    }
    setSyncingInbox(true);
    const toastId = toast.loading(
      `Syncing ${repos.length} ${repos.length === 1 ? 'repo' : 'repos'} from GitHub…`
    );
    let inserted = 0;
    let updated = 0;
    let failed = 0;
    await Promise.all(
      repos.map(async (c) => {
        try {
          const res = await pulseApi.backfillInbox(c.id);
          inserted += res?.inserted || 0;
          updated += res?.updated || 0;
        } catch {
          failed += 1;
        }
      })
    );
    setSyncingInbox(false);
    if (failed === repos.length) {
      toast.error('Inbox sync failed — check repo access and tokens.', { id: toastId });
    } else {
      const parts = [`${inserted} new`, `${updated} refreshed`];
      if (failed) parts.push(`${failed} repo${failed === 1 ? '' : 's'} failed`);
      toast.success(`Inbox synced — ${parts.join(', ')}.`, { id: toastId });
    }
    await load();
  };

  const stopAllSessions = async () => {
    if (stoppingAll) return;
    setStoppingAll(true);
    try {
      const res = await pulseApi.cancelAllSessions();
      toast.success(`Stopped ${res?.stopped ?? 0} session${res?.stopped === 1 ? '' : 's'}.`);
      await load();
    } catch (err) {
      toast.error(err.message || 'Failed to stop sessions.');
    } finally {
      setStoppingAll(false);
    }
  };

  useEffect(() => {
    load();
    const id = window.setInterval(() => {
      if (!loadingRef.current && !document.hidden) load();
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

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

  const openDrilldown = useCallback(async (key) => {
    const cfg = DRILLDOWNS[key];
    if (!cfg) return;
    setDrilldown(key);
    setDrilldownLoading(true);
    setDrilldownRows([]);
    try {
      const rows = await cfg.fetch();
      setDrilldownRows(rows || []);
    } catch (error) {
      toast.error(error.message || 'Failed to load details');
    } finally {
      setDrilldownLoading(false);
    }
  }, []);

  const metrics = useMemo(() => {
    const activeSessions = dashboard.active_sessions || 0;
    const prSessions = sessions.filter((s) => s.session_type === 'pr_review');
    const rcaSessions = sessions.filter((s) => s.session_type === 'rca');
    const repoStats = repoIntelligence.reduce(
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
    const indexedRepos = dashboard.indexed_repos ?? repoStats.ready;
    const totalRepos = dashboard.repositories ?? repoIntelligence.length;
    const indexedSymbols = dashboard.indexed_symbols ?? repoStats.symbols;
    return [
      {
        label: 'Open Inbox',
        value: dashboard.inbox_open,
        icon: Activity,
        tone: 'blue',
        sublabel: 'PRs · issues · incidents',
        onClick: () => openDrilldown('open_inbox'),
        spark: { data: deriveSparkline(inbox) },
        details: [
          { label: 'Repos', value: totalRepos },
          { label: 'Indexed', value: indexedRepos },
          { label: 'Links', value: dashboard.repo_links },
        ],
      },
      {
        label: 'PR Reviews',
        value: dashboard.pr_reviews,
        icon: GitPullRequest,
        tone: 'primary',
        sublabel: 'all time',
        onClick: () => openDrilldown('pr_reviews'),
        spark: { data: deriveSparkline(prSessions) },
        details: [
          { label: 'Completed', value: dashboard.completed_sessions },
          { label: 'Failed', value: dashboard.failed_sessions },
          { label: 'Fixes', value: dashboard.fix_sessions },
        ],
      },
      {
        label: 'In Progress',
        value: activeSessions,
        icon: Wrench,
        tone: 'amber',
        sublabel: 'pending or running',
        onClick: () => openDrilldown('in_progress'),
        spark: { data: deriveSparkline(sessions) },
        details: [
          { label: 'Active', value: activeSessions },
          { label: 'Ready', value: repoStats.ready || indexedRepos },
          { label: 'Indexing', value: repoStats.indexing },
        ],
      },
      {
        label: 'RCAs',
        value: dashboard.rcas_completed,
        icon: ShieldCheck,
        tone: 'green',
        sublabel: 'completed',
        onClick: () => openDrilldown('rcas'),
        spark: { data: deriveSparkline(rcaSessions) },
        details: [
          { label: 'Symbols', value: indexedSymbols },
          { label: 'Files', value: repoStats.files },
          { label: 'Edges', value: repoStats.edges },
        ],
      },
    ];
  }, [dashboard, inbox, repoIntelligence, sessions, openDrilldown]);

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
      // Faulty-change recall requires a calibrated risk model trained on labeled merge-window
      // outcomes. In shadow mode there is no merge-window outcome data yet, the estate risk models
      // are still cold (empty_model), and the backend emits no recall field. So we surface the honest
      // 'n/a' here — matching the risk-model lens (PulseTestControlPage) — instead of a fabricated
      // number. Wire this to a server-computed metric once a calibrated model exists.
      recall: 'n/a',
    };
  }, [testRuns, dashboard]);
  const runtimeStatus = useMemo(() => formatRuntimeStatus(fleet), [fleet]);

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
        const bundle = await pulseApi.createTestRun({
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
          riskBudget: 'balanced',
          includeQuarantined: false,
          runtime: {
            pool: 'pulse-fleet-ut',
            runnerCount: 4,
          },
          metadata: {
            entryPoint: 'pulse_inbox_run_ut',
            inboxItemId: item.id,
            repoFullName: item.repo_full_name,
            fleetLeaseRequested: true,
          },
        });
        const runId = bundle?.run?.id || bundle?.id;
        toast.success('Unit-test run queued from Fleet');
        if (runId) navigate(`/pulse/runs/${runId}`);
        return;
      }
      const payload = {
        inbox_item_id: item.id,
        ...(type === 'pr_review' ? { force: true } : {}),
      };
      const session =
        type === 'pr_review'
          ? await pulseApi.startPRReview(payload)
          : type === 'rca'
            ? await pulseApi.startRCA(payload)
            : await pulseApi.startFix({
                ...payload,
                git_connection_id: item.git_connection_id || undefined,
                issue_url: item.html_url,
                repo_url: item.repo_url,
                provision_pod: Boolean(item.git_connection_id),
              });
      // A Fix may return a multi-mode FLOW run (architect→rca→coder→qa→reviewer) instead of a single
      // session — land on the flow-run view (per-stage conversation), else the session page.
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
      await pulseApi.createInboxItem({
        ...incidentForm,
        item_type: 'incident',
        labels: ['manual'],
      });
      toast.success('Incident added');
      setIncidentForm(initialIncidentForm);
      setIncidentSheetOpen(false);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to add incident');
    }
  };

  const updateIncident = (field, value) =>
    setIncidentForm((current) => ({ ...current, [field]: value }));

  const drilldownConfig = drilldown ? DRILLDOWNS[drilldown] : null;
  const readyRepos = repoIntelligence.filter((repo) => repo.status === 'ready').length;

  return (
    <div className="pulse-root pulse-grid flex min-h-full flex-col gap-5 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center text-2xl font-semibold tracking-tight">
            Aziron Pulse
            <LiveDot className="ml-2" />
          </h1>
          <p className="text-sm text-muted-foreground">
            Engineering AI operations — PR review, RCA, fix &amp; test runs across linked repos.
            {lastUpdated ? (
              <span className="ml-1">· Updated {relativeTime(lastUpdated.toISOString())}</span>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setStartRunOpen(true)}>
            <Play className="h-4 w-4" />
            Start run
          </Button>
          <Button
            variant="outline"
            onClick={() => setCmdOpen(true)}
            className="h-8 gap-1.5 px-2.5 text-xs"
          >
            <Search className="h-3.5 w-3.5" />
            Search
            <kbd className="rounded border bg-muted px-1.5 text-[10px] text-muted-foreground">
              ⌘K
            </kbd>
          </Button>
          <Button onClick={() => setIncidentSheetOpen(true)} className="h-8 px-2.5 text-xs">
            <Plus className="h-3.5 w-3.5" />
            New Incident
          </Button>
          <Button
            variant="outline"
            onClick={load}
            disabled={loading}
            className="h-8 px-2.5 text-xs"
          >
            <RefreshCcw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            variant="outline"
            onClick={syncInbox}
            disabled={syncingInbox || connections.length === 0}
            title="Pull open PRs & issues from all linked repos into the inbox"
            className="h-8 px-2.5 text-xs"
          >
            <DownloadCloud className={`h-3.5 w-3.5 ${syncingInbox ? 'animate-pulse' : ''}`} />
            {syncingInbox ? 'Syncing…' : 'Sync inbox'}
          </Button>
          <Button
            variant="outline"
            onClick={() => navigate('/pulse/settings/repositories')}
            className="h-7 px-2 text-[11px] md:text-[11px]"
          >
            <Settings className="h-3.5 w-3.5" />
            Manage Repos
            <Badge variant="secondary" className="ml-0.5 rounded-md px-1.5 text-[10px]">
              {readyRepos}/{connections.length}
            </Badge>
          </Button>
          <AutoModeControl settings={autonomy} saving={savingAutonomy} onToggle={toggleAutonomy} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          {
            label: 'Runs today',
            value: testRunStats.runsToday,
            detail: `${testRunStats.running} queued/running`,
            icon: TestTube2,
            tone: 'text-emerald-600',
            to: '/pulse/runs',
          },
          {
            label: 'Standing red',
            value: testRunStats.attention,
            detail: 'blocked or failed manual runs',
            icon: ShieldCheck,
            tone: 'text-amber-600',
            to: '/pulse/runs',
          },
          {
            label: 'Flake-quarantined',
            value: testRunStats.flakeQuarantined,
            detail: 'from execution artifacts',
            icon: GitMerge,
            tone: 'text-blue-600',
            to: '/pulse/flake',
          },
          {
            label: 'Faulty-change recall',
            value: testRunStats.recall,
            detail: 'shadow — risk model not yet calibrated',
            icon: ShieldCheck,
            tone: 'text-muted-foreground',
            to: '/pulse/risk-model',
          },
          {
            label: 'Runtime',
            value: runtimeStatus.value,
            detail: runtimeStatus.detail,
            icon: Wrench,
            tone: 'text-primary',
            to: '/pulse/settings/runtime',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              to={item.to}
              className="rounded-xl border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                <Icon className={cn('h-4 w-4', item.tone)} />
                {item.label}
              </div>
              <div className="mt-2 text-3xl font-bold tracking-tight">{item.value}</div>
              <div className="mt-1 text-xs text-muted-foreground">{item.detail}</div>
            </Link>
          );
        })}
      </div>

      {/* KPI strip + compact recent activity */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(380px,0.58fr)] xl:items-center">
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
          {metrics.map((metric) => (
            <Metric key={metric.label} {...metric} />
          ))}
        </div>

        {/* Recent activity, compact top-right rail */}
        <section className="flex h-full min-h-[20rem] flex-col overflow-hidden rounded-xl border bg-background">
          {(() => {
            // One row per FLOW RUN; per-stage sessions (flow_run_id set) are hidden so one
            // fix flow does not flood the compact activity panel.
            const bucketOf = (status) => {
              const s = String(status || '').toLowerCase();
              if (['running', 'queued', 'pending', 'dispatched'].includes(s)) return 'running';
              if (s === 'cancelled' || s === 'failed') return 'cancelled';
              return 'completed';
            };
            const all = [
              ...flowRuns.map((r) => ({
                key: `flow-${r.id}`,
                at: r.created_at,
                bucket: bucketOf(r.status),
                run: r,
              })),
              ...sessions
                .filter((s) => !s.flow_run_id)
                .map((s) => ({
                  key: s.id,
                  at: s.created_at,
                  bucket: bucketOf(s.status),
                  session: s,
                })),
            ].sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));
            const counts = all.reduce(
              (acc, row) => ({ ...acc, [row.bucket]: (acc[row.bucket] || 0) + 1 }),
              {}
            );
            const filterChips = [
              { id: 'all', label: 'All', count: all.length },
              { id: 'running', label: 'Running', count: counts.running || 0 },
              { id: 'completed', label: 'Completed', count: counts.completed || 0 },
              { id: 'cancelled', label: 'Cancelled', count: counts.cancelled || 0 },
            ];
            const rows = all
              .filter((row) => activityFilter === 'all' || row.bucket === activityFilter)
              .slice(0, 20);
            return (
              <>
                <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2">
                  <History className="h-4 w-4 text-muted-foreground" />
                  <h2 className="mr-1 shrink-0 text-base font-semibold">Recent activity</h2>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {filterChips.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setActivityFilter(chip.id)}
                        title={chip.id === 'cancelled' ? 'Cancelled + failed' : undefined}
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors',
                          activityFilter === chip.id
                            ? 'border-primary/50 bg-primary/10 text-primary'
                            : 'border-border text-muted-foreground hover:bg-muted/50'
                        )}
                      >
                        {chip.label}
                        <span className="font-mono text-[10px] opacity-70">{chip.count}</span>
                      </button>
                    ))}
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
                    <LiveDot size="h-1.5 w-1.5" />
                    live
                  </span>
                  {sessions.some((s) => s.status === 'running' || s.status === 'queued') && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={stopAllSessions}
                      disabled={stoppingAll}
                      title="Stop all running and queued sessions"
                    >
                      <StopCircle className="h-3.5 w-3.5" />
                      {stoppingAll ? 'Stopping...' : 'Stop all'}
                    </Button>
                  )}
                </div>
                <div className="h-[17.5rem] min-h-0 divide-y overflow-y-auto rounded-b-xl">
                  {rows.length === 0 ? (
                    <div className="p-6 text-sm text-muted-foreground">
                      {all.length === 0
                        ? 'No sessions yet - start one from an inbox item.'
                        : `No ${activityFilter} jobs right now.`}
                    </div>
                  ) : (
                    rows.map((row) =>
                      row.run ? (
                        <FlowRunRow key={row.key} run={row.run} />
                      ) : (
                        <SessionRow key={row.key} session={row.session} />
                      )
                    )
                  )}
                </div>
              </>
            );
          })()}
        </section>
      </div>

      {/* Inbox / PR board — full-width work surface */}
      <section className="flex min-h-[60vh] flex-col rounded-xl border bg-background lg:min-h-[calc(100vh-21rem)]">
        <div className="relative shrink-0 flex flex-col gap-3 border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold">Pulse Inbox</h2>
            <span className="hidden text-xs text-muted-foreground sm:inline">
              PRs, issues &amp; incidents across linked repos
            </span>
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
        <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto p-3">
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
            <div className="rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
              {inbox.length === 0
                ? 'Inbox is clear — new GitHub PRs, issues, and incidents land here.'
                : 'No items match your filters.'}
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
            <Button type="submit">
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
        rows={drilldownRows}
        loading={drilldownLoading}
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
