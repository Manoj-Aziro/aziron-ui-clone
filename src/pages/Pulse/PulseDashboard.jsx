import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  DownloadCloud,
  GitPullRequest,
  Play,
  Plus,
  RefreshCcw,
  Search,
  Settings,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import PulseRepoManager from '@/components/pulse/PulseRepoManager';
import { pulseApi } from '@/services/pulseApiService';
import {
  approvalSummaryText,
  filterInbox,
  groupByRepo,
  inboxOwner,
  relativeTime,
  sortInbox,
} from '@/lib/pulse/format';
import { deriveSparkline } from '@/lib/pulse/trends';
import { ItemOwnerAvatar, SeverityChip, StatusPill } from '@/components/pulse/atoms';
import PulseFilterBar, { emptyFilters } from '@/components/pulse/PulseFilterBar';
import PulseRepoBoard from '@/components/pulse/PulseRepoBoard';
import PulseWorkbench from '@/components/pulse/PulseWorkbench';
import PulseCommandPalette from '@/components/pulse/PulseCommandPalette';
import KpiSparkline from '@/components/pulse/KpiSparkline';

const initialIncidentForm = {
  title: '',
  body: '',
  repo_full_name: '',
  html_url: '',
};

function Metric({ label, value, icon: Icon, sublabel, tone = 'neutral', onClick, spark }) {
  const toneClass =
    tone === 'danger'
      ? 'border-red-200 bg-red-50'
      : tone === 'warning'
        ? 'border-amber-200 bg-amber-50'
        : 'bg-card';
  const valueClass =
    tone === 'danger' ? 'text-red-700' : tone === 'warning' ? 'text-amber-700' : '';
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'flex flex-col rounded-xl border p-4 text-left shadow-sm transition',
        toneClass,
        onClick && 'cursor-pointer hover:border-foreground/30 hover:shadow-md'
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{label}</span>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className={cn('mt-2 text-3xl font-semibold', valueClass)}>{value ?? 0}</div>
      {sublabel ? <div className="mt-1 text-xs text-muted-foreground">{sublabel}</div> : null}
      {spark ? <KpiSparkline data={spark.data} color={spark.color} /> : null}
    </Tag>
  );
}

// Per-tile drilldown config. `kind` selects the row renderer; `fetch` returns the rows.
const DRILLDOWNS = {
  needs_you: {
    title: 'Needs You',
    description: 'Approvals waiting on a human decision.',
    kind: 'approval',
    empty: 'Nothing waiting on you right now 🎉',
    fetch: () =>
      pulseApi.approvals({ status: 'pending', limit: 200 }).then((r) => r?.approvals || []),
  },
  open_inbox: {
    title: 'Open Inbox',
    description: 'New and queued GitHub PRs, issues, and incidents.',
    kind: 'inbox',
    empty: 'Inbox is clear — new GitHub PRs, issues, and incidents land here.',
    fetch: () =>
      pulseApi.inbox({ status: 'open', limit: 200 }).then((r) => sortInbox(r?.items || [])),
  },
  pr_reviews: {
    title: 'PR Reviews',
    description: 'PR review sessions.',
    kind: 'session',
    empty: 'No PR review sessions yet.',
    fetch: () =>
      pulseApi
        .sessions({ limit: 200 })
        .then((r) => (r?.sessions || []).filter((s) => s.session_type === 'pr_review')),
  },
  in_progress: {
    title: 'In Progress',
    description: 'Sessions currently pending or running.',
    kind: 'session',
    empty: 'Nothing in progress right now.',
    fetch: () =>
      pulseApi
        .sessions({ limit: 200 })
        .then((r) => (r?.sessions || []).filter((s) => ['pending', 'running'].includes(s.status))),
  },
  rcas: {
    title: 'RCAs',
    description: 'Root cause analysis sessions.',
    kind: 'session',
    empty: 'No RCA sessions yet.',
    fetch: () =>
      pulseApi
        .sessions({ limit: 200 })
        .then((r) => (r?.sessions || []).filter((s) => s.session_type === 'rca')),
  },
};

function InboxItemRow({ item, startingItem, onStart }) {
  const owner = inboxOwner(item);
  const age = relativeTime(item.created_at);
  const reviewing = startingItem === `${item.id}:pr_review`;
  const rcaing = startingItem === `${item.id}:rca`;
  const fixing = startingItem === `${item.id}:fix`;
  const busy = Boolean(startingItem && startingItem.startsWith(`${item.id}:`));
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
        {item.item_type === 'pull_request' && (
          <Button size="sm" disabled={busy} onClick={() => onStart(item, 'pr_review')}>
            {reviewing ? (
              <RefreshCcw className="h-4 w-4 animate-spin" />
            ) : (
              <GitPullRequest className="h-4 w-4" />
            )}
            {reviewing ? 'Starting…' : 'Review'}
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={busy} onClick={() => onStart(item, 'rca')}>
          {rcaing ? (
            <RefreshCcw className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldCheck className="h-4 w-4" />
          )}
          {rcaing ? 'Starting…' : 'RCA'}
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => onStart(item, 'fix')}>
          {fixing ? (
            <RefreshCcw className="h-4 w-4 animate-spin" />
          ) : (
            <Wrench className="h-4 w-4" />
          )}
          {fixing ? 'Starting…' : 'Fix'}
        </Button>
      </div>
    </div>
  );
}

function SessionRow({ session }) {
  return (
    <Link
      to={`/pulse/sessions/${session.id}`}
      className="flex items-center justify-between gap-3 p-4 hover:bg-muted/40"
    >
      <div className="min-w-0">
        <div className="truncate text-sm font-medium">{session.title}</div>
        <div className="text-xs text-muted-foreground">
          {session.session_type}
          {session.created_at ? ` · ${relativeTime(session.created_at)}` : ''}
        </div>
        {session.status === 'failed' && session.error_message ? (
          <div className="mt-1 truncate text-xs text-red-600">{session.error_message}</div>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <StatusPill value={session.status} />
        <Play className="h-4 w-4 text-muted-foreground" />
      </div>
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
  const [approvals, setApprovals] = useState([]);
  const [incidentForm, setIncidentForm] = useState(initialIncidentForm);
  const [repoSheetOpen, setRepoSheetOpen] = useState(false);
  const [incidentSheetOpen, setIncidentSheetOpen] = useState(false);
  const [startingItem, setStartingItem] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [filters, setFilters] = useState(() => emptyFilters());
  const [view, setView] = useState('board');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [drilldown, setDrilldown] = useState(null);
  const [drilldownRows, setDrilldownRows] = useState([]);
  const [drilldownLoading, setDrilldownLoading] = useState(false);
  const [syncingInbox, setSyncingInbox] = useState(false);
  const loadingRef = useRef(false);

  const load = async () => {
    loadingRef.current = true;
    setLoading(true);
    try {
      const [dash, inboxRes, sessionsRes, approvalsRes, connectionsRes, repoIntelRes] =
        await Promise.all([
          pulseApi.dashboard(),
          pulseApi.inbox({ status: 'open', limit: 200 }),
          pulseApi.sessions({ limit: 50 }),
          pulseApi.approvals({ status: 'pending', limit: 50 }),
          pulseApi.gitConnections(),
          pulseApi.repoIntelligence(),
        ]);
      setDashboard(dash || {});
      setInbox(inboxRes?.items || []);
      setSessions(sessionsRes?.sessions || []);
      setApprovals(approvalsRes?.approvals || []);
      setConnections(connectionsRes?.connections || []);
      setRepoIntelligence(repoIntelRes?.repositories || []);
      setLastUpdated(new Date());
    } catch (error) {
      toast.error(error.message || 'Failed to load Pulse');
    } finally {
      loadingRef.current = false;
      setLoading(false);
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
    const pendingApprovals = Math.max(dashboard.pending_approvals || 0, approvals.length);
    const oldestApproval = approvals.reduce((oldest, approval) => {
      const time = approval.created_at ? new Date(approval.created_at).getTime() : null;
      if (!time) return oldest;
      return oldest === null || time < oldest ? time : oldest;
    }, null);
    const activeSessions = dashboard.active_sessions || 0;
    const fixSessions = dashboard.fix_sessions || 0;
    const prSessions = sessions.filter((s) => s.session_type === 'pr_review');
    const rcaSessions = sessions.filter((s) => s.session_type === 'rca');
    return [
      {
        label: 'Needs You',
        value: pendingApprovals,
        icon: AlertTriangle,
        tone: pendingApprovals > 0 ? 'danger' : 'neutral',
        sublabel:
          pendingApprovals > 0 && oldestApproval
            ? `oldest ${relativeTime(new Date(oldestApproval).toISOString())}`
            : 'nothing waiting',
        onClick: () => openDrilldown('needs_you'),
        spark: { data: deriveSparkline(approvals), color: '#ef4444' },
      },
      {
        label: 'Open Inbox',
        value: dashboard.inbox_open,
        icon: Activity,
        onClick: () => openDrilldown('open_inbox'),
        spark: { data: deriveSparkline(inbox), color: '#4468ae' },
      },
      {
        label: 'PR Reviews',
        value: dashboard.pr_reviews,
        icon: GitPullRequest,
        onClick: () => openDrilldown('pr_reviews'),
        spark: { data: deriveSparkline(prSessions), color: '#6366f1' },
      },
      {
        label: 'In Progress',
        value: activeSessions + fixSessions,
        icon: Wrench,
        sublabel: `${activeSessions} active · ${fixSessions} fix`,
        onClick: () => openDrilldown('in_progress'),
        spark: { data: deriveSparkline(sessions), color: '#f59e0b' },
      },
      {
        label: 'RCAs',
        value: dashboard.rcas_completed,
        icon: ShieldCheck,
        onClick: () => openDrilldown('rcas'),
        spark: { data: deriveSparkline(rcaSessions), color: '#10b981' },
      },
    ];
  }, [dashboard, approvals, inbox, sessions, openDrilldown]);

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

  const filteredInbox = useMemo(() => filterInbox(inbox, filters), [inbox, filters]);
  const groups = useMemo(
    () => groupByRepo(filteredInbox, connections),
    [filteredInbox, connections]
  );
  const sortedFiltered = useMemo(() => sortInbox(filteredInbox), [filteredInbox]);

  const startFromInbox = async (item, type) => {
    setStartingItem(`${item.id}:${type}`);
    try {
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
      toast.success('Pulse session created');
      navigate(`/pulse/sessions/${session.id}`);
    } catch (error) {
      toast.error(error.message || 'Failed to start session');
    } finally {
      setStartingItem(null);
    }
  };

  const decideApproval = async (id, action) => {
    try {
      if (action === 'approve') {
        await pulseApi.approve(id);
      } else {
        await pulseApi.reject(id);
      }
      toast.success(action === 'approve' ? 'Approved' : 'Rejected');
      load();
      if (drilldown) openDrilldown(drilldown);
    } catch (error) {
      toast.error(error.message || 'Failed to update approval');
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
    <div className="flex min-h-full flex-col gap-5 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Aziron Pulse</h1>
          <p className="text-sm text-muted-foreground">
            Engineering AI operations for PR review, RCA, and fix sessions.
            {lastUpdated ? (
              <span className="ml-1">· Updated {relativeTime(lastUpdated.toISOString())}</span>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setCmdOpen(true)} className="gap-2">
            <Search className="h-4 w-4" />
            Search
            <kbd className="rounded border bg-muted px-1.5 text-[10px] text-muted-foreground">
              ⌘K
            </kbd>
          </Button>
          <Button onClick={() => setIncidentSheetOpen(true)}>
            <Plus className="h-4 w-4" />
            New Incident
          </Button>
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCcw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            variant="outline"
            onClick={syncInbox}
            disabled={syncingInbox || connections.length === 0}
            title="Pull open PRs & issues from all linked repos into the inbox"
          >
            <DownloadCloud className={`h-4 w-4 ${syncingInbox ? 'animate-pulse' : ''}`} />
            {syncingInbox ? 'Syncing…' : 'Sync inbox'}
          </Button>
          <Button variant="outline" onClick={() => setRepoSheetOpen(true)}>
            <Settings className="h-4 w-4" />
            Manage Repos
            <Badge variant="secondary" className="ml-1">
              {readyRepos}/{connections.length}
            </Badge>
          </Button>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {metrics.map((metric) => (
          <Metric key={metric.label} {...metric} />
        ))}
      </div>

      {/* Needs You rail — only when something is waiting */}
      {approvals.length > 0 ? (
        <section className="rounded-xl border border-red-200 bg-red-50/60">
          <div className="flex items-center gap-2 border-b border-red-200/70 px-4 py-2.5">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            <h2 className="text-sm font-semibold text-red-900">Needs You</h2>
            <Badge variant="secondary">{approvals.length}</Badge>
            <button
              type="button"
              onClick={() => openDrilldown('needs_you')}
              className="ml-auto text-xs text-red-700 underline-offset-4 hover:underline"
            >
              View all
            </button>
          </div>
          <div className="flex gap-3 overflow-x-auto p-3">
            {approvals.slice(0, 10).map((approval) => (
              <div
                key={approval.id}
                className="flex w-72 shrink-0 flex-col rounded-lg border bg-card p-3"
              >
                <div className="truncate text-sm font-medium">{approval.title}</div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {approval.approval_type}
                  {approval.created_at ? ` · ${relativeTime(approval.created_at)}` : ''}
                </div>
                {approvalSummaryText(approval) ? (
                  <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {approvalSummaryText(approval)}
                  </div>
                ) : null}
                <div className="mt-auto flex gap-2 pt-3">
                  <Button size="sm" onClick={() => decideApproval(approval.id, 'approve')}>
                    <CheckCircle2 className="h-4 w-4" />
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => decideApproval(approval.id, 'reject')}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Inbox / PR board — the hero */}
      <section className="rounded-xl border bg-background">
        <div className="flex flex-col gap-3 border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold">Pulse Inbox</h2>
            <span className="text-xs text-muted-foreground">
              PRs, issues &amp; incidents across linked repos
            </span>
          </div>
          <PulseFilterBar
            filters={filters}
            setFilters={setFilters}
            repoOptions={repoOptions}
            view={view}
            onViewChange={setView}
            shown={filteredInbox.length}
            total={inbox.length}
          />
        </div>
        <div className="p-3">
          {filteredInbox.length === 0 ? (
            <div className="rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
              {inbox.length === 0
                ? 'Inbox is clear — new GitHub PRs, issues, and incidents land here.'
                : 'No items match your filters.'}
            </div>
          ) : view === 'board' ? (
            <PulseRepoBoard
              groups={groups}
              startingItem={startingItem}
              onStart={startFromInbox}
              repoStatusByName={repoStatusByName}
            />
          ) : (
            <div className="divide-y rounded-lg border bg-card">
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

      {/* Recent activity */}
      <section className="rounded-xl border bg-background">
        <div className="border-b px-4 py-3">
          <h2 className="text-base font-semibold">Recent activity</h2>
        </div>
        <div className="divide-y">
          {sessions.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              No sessions yet — start one from an inbox item.
            </div>
          ) : (
            sessions.slice(0, 8).map((session) => <SessionRow key={session.id} session={session} />)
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

      <Sheet open={repoSheetOpen} onOpenChange={setRepoSheetOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-3xl lg:max-w-4xl">
          <SheetHeader>
            <SheetTitle>Pulse Repositories</SheetTitle>
            <SheetDescription>
              Connect, index, and manage repositories for PR review, RCA, and fix sessions.
            </SheetDescription>
          </SheetHeader>
          {repoSheetOpen ? (
            <div className="mt-4">
              <PulseRepoManager onChanged={load} />
            </div>
          ) : null}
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
        onDecide={decideApproval}
      />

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
