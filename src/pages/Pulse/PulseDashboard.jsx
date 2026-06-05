import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  GitBranch,
  GitPullRequest,
  Play,
  Plus,
  RefreshCcw,
  Settings,
  ShieldCheck,
  Terminal,
  User,
  Wrench,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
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
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import PulseRepoManager from '@/components/pulse/PulseRepoManager';
import { pulseApi, pulseIndexEventsUrl } from '@/services/pulseApiService';

const statusTone = {
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  running: 'bg-blue-50 text-blue-700 border-blue-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  new: 'bg-slate-100 text-slate-700 border-slate-200',
  queued: 'bg-blue-50 text-blue-700 border-blue-200',
};

const severityTone = {
  P0: 'bg-red-100 text-red-700 border-red-200',
  P1: 'bg-orange-100 text-orange-700 border-orange-200',
  P2: 'bg-amber-100 text-amber-700 border-amber-200',
  P3: 'bg-slate-100 text-slate-700 border-slate-200',
  Unprioritized: 'border-transparent text-muted-foreground',
};

const SEVERITY_RANK = { P0: 0, P1: 1, P2: 2, P3: 3, Unprioritized: 4 };

const initialIncidentForm = {
  title: '',
  body: '',
  repo_full_name: '',
  html_url: '',
};

// Inbox items carry no severity field, so derive one from GitHub labels. Falls back to
// "Unprioritized" when nothing matches (honest, not misleading).
function deriveSeverity(item) {
  const labels = (item?.labels || []).map((label) => String(label).toLowerCase());
  const has = (...keys) => labels.some((label) => keys.some((key) => label.includes(key)));
  if (has('p0', 'critical', 'sev1', 'outage'))
    return { key: 'P0', label: 'P0', tone: severityTone.P0 };
  if (has('p1', 'high', 'urgent')) return { key: 'P1', label: 'P1', tone: severityTone.P1 };
  if (has('p2', 'bug', 'medium')) return { key: 'P2', label: 'P2', tone: severityTone.P2 };
  if (has('p3', 'low', 'chore')) return { key: 'P3', label: 'P3', tone: severityTone.P3 };
  return { key: 'Unprioritized', label: 'Unprioritized', tone: severityTone.Unprioritized };
}

const relativeTime = (value) => {
  if (!value) return '';
  try {
    return formatDistanceToNow(new Date(value), { addSuffix: true });
  } catch {
    return '';
  }
};

const visibleIndexMetadata = (metadata = {}) => {
  const hidden = new Set(['repo_path', 'repo_url', 'repoIndexID', 'repo_index_id', 'job_id']);
  const visible = Object.fromEntries(
    Object.entries(metadata).filter(([key, value]) => {
      if (hidden.has(key)) return false;
      if (typeof value === 'string' && value.includes('/tmp/')) return false;
      if (typeof value === 'string' && value.includes('/var/')) return false;
      return true;
    })
  );
  return Object.keys(visible).length ? visible : null;
};

function StatusPill({ value }) {
  return (
    <span
      className={`rounded-full border px-2 py-0.5 text-xs ${statusTone[value] || statusTone.new}`}
    >
      {value || 'new'}
    </span>
  );
}

function Metric({ label, value, icon: Icon, sublabel, tone = 'neutral', onClick }) {
  const toneClass =
    tone === 'danger'
      ? 'border-red-200 bg-red-50'
      : tone === 'warning'
        ? 'border-amber-200 bg-amber-50'
        : 'bg-background';
  const valueClass =
    tone === 'danger' ? 'text-red-700' : tone === 'warning' ? 'text-amber-700' : '';
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'rounded-lg border p-4 text-left transition',
        toneClass,
        onClick && 'cursor-pointer hover:border-foreground/30 hover:shadow-sm'
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{label}</span>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className={cn('mt-2 text-3xl font-semibold', valueClass)}>{value ?? 0}</div>
      {sublabel ? <div className="mt-1 text-xs text-muted-foreground">{sublabel}</div> : null}
    </Tag>
  );
}

function approvalSummaryText(approval) {
  const payload = approval?.proposed_payload || {};
  if (approval?.approval_type !== 'pr_review') {
    return approval?.summary || '';
  }
  const inline =
    payload.inline_comments_count ?? payload.findings?.comment_mapping?.mapped_count ?? 0;
  const suggestions =
    payload.suggested_changes_count ??
    payload.findings?.comment_mapping?.suggested_changes_count ??
    0;
  const fixCandidates =
    payload.fix_session_candidates ??
    payload.findings?.comment_mapping?.fix_session_candidates ??
    0;
  return `${inline} inline comment(s), ${suggestions} suggested change(s), ${fixCandidates} fix candidate(s)`;
}

// Severity-then-recency ordering, shared by the main inbox panel and the inbox drilldown.
const sortInbox = (items) =>
  [...items].sort((a, b) => {
    const rankA = SEVERITY_RANK[deriveSeverity(a).key] ?? 4;
    const rankB = SEVERITY_RANK[deriveSeverity(b).key] ?? 4;
    if (rankA !== rankB) return rankA - rankB;
    const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
    return timeB - timeA;
  });

// Per-tile drilldown config. `kind` selects the row renderer; `fetch` returns the rows.
// The sessions endpoint has no server-side type filter, so type tiles fetch the list
// (limit 200) and filter client-side — exact at current volumes.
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
  const severity = deriveSeverity(item);
  const owner = item.assignee || item.author;
  const age = relativeTime(item.created_at);
  const reviewing = startingItem === `${item.id}:pr_review`;
  const rcaing = startingItem === `${item.id}:rca`;
  const fixing = startingItem === `${item.id}:fix`;
  const busy = Boolean(startingItem && startingItem.startsWith(`${item.id}:`));
  return (
    <div className="flex flex-col gap-3 p-4 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {severity.key !== 'Unprioritized' ? (
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-medium ${severity.tone}`}
            >
              {severity.label}
            </span>
          ) : null}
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
              <User className="h-3 w-3" />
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

function approvalFindings(approval) {
  const comments = approval?.proposed_payload?.findings?.comments;
  return Array.isArray(comments) ? comments : [];
}

const verdictTone = {
  approve: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  comment: 'bg-blue-50 text-blue-700 border-blue-200',
  request_changes: 'bg-amber-50 text-amber-700 border-amber-200',
};

function ApprovalRow({ approval, onDecide }) {
  const [open, setOpen] = useState(false);
  const findings = approvalFindings(approval);
  const verdict = approval?.proposed_payload?.verdict;
  const sessionId = approval.session_id;
  return (
    <div className="space-y-3 p-4">
      <div>
        <div className="text-sm font-medium">{approval.title}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>{approval.approval_type}</span>
          {approval.created_at ? <span>· {relativeTime(approval.created_at)}</span> : null}
          {verdict ? (
            <span
              className={`rounded-full border px-2 py-0.5 font-medium ${verdictTone[verdict] || 'border-border'}`}
            >
              {verdict.replace('_', ' ')}
            </span>
          ) : null}
        </div>
        {approvalSummaryText(approval) ? (
          <div className="mt-1 text-xs text-muted-foreground">{approvalSummaryText(approval)}</div>
        ) : null}
      </div>

      {findings.length > 0 || sessionId ? (
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {findings.length > 0 ? (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
            >
              {open ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              {open
                ? 'Hide preview'
                : `Preview ${findings.length} finding${findings.length === 1 ? '' : 's'}`}
            </button>
          ) : null}
          {sessionId ? (
            <Link
              to={`/pulse/sessions/${sessionId}`}
              className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
            >
              Open full review <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>
      ) : null}

      {open && findings.length > 0 ? (
        <div className="max-h-80 space-y-2 overflow-y-auto rounded-md border bg-muted/30 p-3">
          {findings.map((finding, index) => {
            const location = `${finding.path || 'general'}${finding.line ? `:${finding.line}` : ''}`;
            return (
              <div
                key={finding.finding_id || `${location}-${index}`}
                className="border-b pb-2 last:border-0 last:pb-0"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                    {finding.severity || 'warning'}
                  </span>
                  <span className="font-mono text-[11px] text-foreground/80">{location}</span>
                  {finding.confidence ? (
                    <span className="text-[10px] text-muted-foreground">
                      confidence {finding.confidence}
                    </span>
                  ) : null}
                </div>
                {finding.body ? (
                  <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">
                    {finding.body}
                  </p>
                ) : null}
                {finding.fix_mode === 'suggestion' && finding.suggested_change ? (
                  <pre className="mt-1 overflow-x-auto rounded bg-slate-950 p-2 text-[11px] leading-4 text-slate-100">
                    <code>{finding.suggested_change}</code>
                  </pre>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="flex gap-2">
        <Button size="sm" onClick={() => onDecide(approval.id, 'approve')}>
          <CheckCircle2 className="h-4 w-4" />
          Approve
        </Button>
        <Button size="sm" variant="outline" onClick={() => onDecide(approval.id, 'reject')}>
          Reject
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
  const [indexingRepo, setIndexingRepo] = useState('');
  const [indexLogs, setIndexLogs] = useState({});
  const [openIndexLogs, setOpenIndexLogs] = useState({});
  const [incidentForm, setIncidentForm] = useState(initialIncidentForm);
  const [repoSheetOpen, setRepoSheetOpen] = useState(false);
  const [incidentSheetOpen, setIncidentSheetOpen] = useState(false);
  const [startingItem, setStartingItem] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [drilldown, setDrilldown] = useState(null);
  const [drilldownRows, setDrilldownRows] = useState([]);
  const [drilldownLoading, setDrilldownLoading] = useState(false);
  const loadingRef = useRef(false);

  const appendIndexLog = (connectionId, event) => {
    setIndexLogs((current) => {
      const existing = current[connectionId] || [];
      return { ...current, [connectionId]: [...existing, event].slice(-200) };
    });
  };

  const load = async () => {
    loadingRef.current = true;
    setLoading(true);
    try {
      const [dash, inboxRes, sessionsRes, approvalsRes, connectionsRes, repoIntelRes] =
        await Promise.all([
          pulseApi.dashboard(),
          pulseApi.inbox({ status: 'open', limit: 25 }),
          pulseApi.sessions({ limit: 25 }),
          pulseApi.approvals({ status: 'pending', limit: 10 }),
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

  useEffect(() => {
    load();
    const id = window.setInterval(() => {
      if (!loadingRef.current && !document.hidden) load();
    }, 60000);
    return () => window.clearInterval(id);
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
    // Reconcile the (sometimes stale) backend aggregate with the live approvals list so the
    // hero tile never under-reports work that is visibly waiting in the panel.
    const pendingApprovals = Math.max(dashboard.pending_approvals || 0, approvals.length);
    const oldestApproval = approvals.reduce((oldest, approval) => {
      const time = approval.created_at ? new Date(approval.created_at).getTime() : null;
      if (!time) return oldest;
      return oldest === null || time < oldest ? time : oldest;
    }, null);
    const activeSessions = dashboard.active_sessions || 0;
    const fixSessions = dashboard.fix_sessions || 0;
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
      },
      {
        label: 'Open Inbox',
        value: dashboard.inbox_open,
        icon: Activity,
        onClick: () => openDrilldown('open_inbox'),
      },
      {
        label: 'PR Reviews',
        value: dashboard.pr_reviews,
        icon: GitPullRequest,
        onClick: () => openDrilldown('pr_reviews'),
      },
      {
        label: 'In Progress',
        value: activeSessions + fixSessions,
        icon: Wrench,
        sublabel: `${activeSessions} active · ${fixSessions} fix`,
        onClick: () => openDrilldown('in_progress'),
      },
      {
        label: 'RCAs',
        value: dashboard.rcas_completed,
        icon: ShieldCheck,
        onClick: () => openDrilldown('rcas'),
      },
    ];
  }, [dashboard, approvals, openDrilldown]);

  const readyRepos = useMemo(
    () => repoIntelligence.filter((repo) => repo.status === 'ready').length,
    [repoIntelligence]
  );

  const repoStatusByName = useMemo(
    () => new Map(repoIntelligence.map((repo) => [repo.repo_full_name?.toLowerCase(), repo])),
    [repoIntelligence]
  );

  const sortedInbox = useMemo(() => sortInbox(inbox), [inbox]);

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

  const triggerIndex = async (connection) => {
    const connectionId = connection.id;
    let source;
    setIndexingRepo(connectionId);
    setOpenIndexLogs((current) => ({ ...current, [connectionId]: true }));
    setIndexLogs((current) => ({
      ...current,
      [connectionId]: [
        {
          id: `local-${Date.now()}`,
          step: 'ui',
          status: 'running',
          message: 'Opening index event stream',
          occurred_at: new Date().toISOString(),
        },
      ],
    }));
    try {
      const streamURL = await pulseIndexEventsUrl(connectionId, { history: false });
      source = new window.EventSource(streamURL);
      source.addEventListener('index_log', (event) => {
        try {
          appendIndexLog(connectionId, JSON.parse(event.data));
        } catch {
          appendIndexLog(connectionId, {
            id: `malformed-${Date.now()}`,
            step: 'stream',
            status: 'warning',
            message: 'Received malformed index event',
            occurred_at: new Date().toISOString(),
          });
        }
      });
      await pulseApi.triggerRepoIndex(connectionId);
      toast.success(`${connection.repo_full_name} index completed`);
      load();
    } catch (error) {
      appendIndexLog(connectionId, {
        id: `error-${Date.now()}`,
        step: 'complete',
        status: 'failed',
        message: error.message || 'Failed to index repository',
        occurred_at: new Date().toISOString(),
      });
      toast.error(error.message || 'Failed to index repository');
    } finally {
      source?.close();
      setIndexingRepo('');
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

  return (
    <div className="flex min-h-full flex-col gap-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-normal">Aziron Pulse</h1>
          <p className="text-sm text-muted-foreground">
            Engineering AI operations for PR review, RCA, and fix sessions.
            {lastUpdated ? (
              <span className="ml-1">· Updated {relativeTime(lastUpdated.toISOString())}</span>
            ) : null}
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setIncidentSheetOpen(true)}>
            <Plus className="h-4 w-4" />
            New Incident
          </Button>
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCcw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="outline" onClick={() => setRepoSheetOpen(true)}>
            <Settings className="h-4 w-4" />
            Manage Repos
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {metrics.map((metric) => (
          <Metric key={metric.label} {...metric} />
        ))}
      </div>

      <section className="rounded-lg border bg-background">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h2 className="text-base font-semibold">Connected Repositories</h2>
            <p className="text-xs text-muted-foreground">
              Repositories selected for PR review, RCA, and fix sessions
            </p>
          </div>
          <div className="text-xs text-muted-foreground">
            {readyRepos}/{connections.length} indexed
          </div>
        </div>
        <div className="divide-y">
          {connections.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              No repositories linked to Pulse yet. Use “Manage Repos” to connect one.
            </div>
          ) : (
            connections.slice(0, 6).map((connection) => {
              const repoStatus = repoStatusByName.get(connection.repo_full_name?.toLowerCase());
              const logs = indexLogs[connection.id] || [];
              const terminalOpen = Boolean(openIndexLogs[connection.id]);
              const indexing = indexingRepo === connection.id;
              return (
                <div key={connection.id} className="p-4">
                  <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <GitBranch className="h-4 w-4 text-muted-foreground" />
                        <div className="truncate text-sm font-medium">
                          {connection.repo_full_name}
                        </div>
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {connection.default_branch || 'main'} · review{' '}
                        {connection.review_enabled ? 'on' : 'off'} · fix{' '}
                        {connection.fix_enabled ? 'on' : 'off'}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <StatusPill value={repoStatus?.status || 'not indexed'} />
                      <span>files {repoStatus?.file_count || 0}</span>
                      <span>symbols {repoStatus?.symbol_count || 0}</span>
                      <span>links {repoStatus?.link_count || 0}</span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={indexing || repoStatus?.status === 'running'}
                        onClick={() => triggerIndex(connection)}
                      >
                        <RefreshCcw className={`h-4 w-4 ${indexing ? 'animate-spin' : ''}`} />
                        {indexing ? 'Indexing' : 'Index'}
                      </Button>
                    </div>
                  </div>

                  {logs.length > 0 ? (
                    <div className="mt-3 overflow-hidden rounded-md border bg-slate-950 text-slate-100">
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs font-medium"
                        onClick={() =>
                          setOpenIndexLogs((current) => ({
                            ...current,
                            [connection.id]: !terminalOpen,
                          }))
                        }
                      >
                        <span className="flex items-center gap-2">
                          <Terminal className="h-3.5 w-3.5 text-emerald-300" />
                          Index terminal
                          {indexing ? (
                            <span className="text-emerald-300">live</span>
                          ) : (
                            <span className="text-slate-400">{logs.length} events</span>
                          )}
                        </span>
                        {terminalOpen ? (
                          <ChevronDown className="h-4 w-4 text-slate-400" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-slate-400" />
                        )}
                      </button>
                      {terminalOpen ? (
                        <div className="max-h-72 overflow-auto border-t border-slate-800 px-3 py-2 font-mono text-xs leading-5">
                          {logs.map((event) => {
                            const metadata = visibleIndexMetadata(event.metadata);
                            const status =
                              event.status === 'failed'
                                ? 'text-red-300'
                                : event.status === 'success'
                                  ? 'text-emerald-300'
                                  : event.status === 'warning'
                                    ? 'text-amber-300'
                                    : 'text-slate-300';
                            return (
                              <div key={event.id || `${event.step}-${event.occurred_at}`}>
                                <span className="text-slate-500">
                                  {event.occurred_at
                                    ? new Date(event.occurred_at).toLocaleTimeString()
                                    : '--:--:--'}{' '}
                                </span>
                                <span className="text-sky-300">[{event.step || 'index'}]</span>{' '}
                                <span className={status}>{event.status || 'info'}</span>{' '}
                                <span>{event.message}</span>
                                {metadata ? (
                                  <span className="text-slate-500">
                                    {' '}
                                    {JSON.stringify(metadata)}
                                  </span>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
        {connections.length > 6 ? (
          <div className="border-t px-4 py-3 text-xs text-muted-foreground">
            Showing 6 of {connections.length} repositories.
          </div>
        ) : null}
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(360px,0.65fr)]">
        <section className="rounded-lg border bg-background">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div>
              <h2 className="text-base font-semibold">Pulse Inbox</h2>
              <p className="text-xs text-muted-foreground">
                GitHub PRs, issues, and manual incidents
              </p>
            </div>
            <Badge variant="secondary">{inbox.length}</Badge>
          </div>
          <div className="divide-y">
            {sortedInbox.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                Inbox is clear — new GitHub PRs, issues, and incidents land here.
              </div>
            ) : (
              sortedInbox.map((item) => (
                <InboxItemRow
                  key={item.id}
                  item={item}
                  startingItem={startingItem}
                  onStart={startFromInbox}
                />
              ))
            )}
          </div>
        </section>

        <div className="flex flex-col gap-4">
          <section id="pending-approvals" className="scroll-mt-4 rounded-lg border bg-background">
            <div className="border-b px-4 py-3">
              <h2 className="text-base font-semibold">Pending Approvals</h2>
            </div>
            <div className="divide-y">
              {approvals.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">
                  Nothing waiting on you right now 🎉
                </div>
              ) : (
                approvals.map((approval) => (
                  <ApprovalRow key={approval.id} approval={approval} onDecide={decideApproval} />
                ))
              )}
            </div>
          </section>

          <section className="rounded-lg border bg-background">
            <div className="border-b px-4 py-3">
              <h2 className="text-base font-semibold">Recent Sessions</h2>
            </div>
            <div className="divide-y">
              {sessions.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">
                  No sessions yet — start one from an inbox item.
                </div>
              ) : (
                sessions
                  .slice(0, 8)
                  .map((session) => <SessionRow key={session.id} session={session} />)
              )}
            </div>
          </section>
        </div>
      </div>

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

      <Sheet
        open={Boolean(drilldown)}
        onOpenChange={(open) => {
          if (!open) setDrilldown(null);
        }}
      >
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              {drilldownConfig?.title}
              {!drilldownLoading ? <Badge variant="secondary">{drilldownRows.length}</Badge> : null}
            </SheetTitle>
            <SheetDescription>{drilldownConfig?.description}</SheetDescription>
          </SheetHeader>
          <div className="mt-4">
            {drilldownLoading ? (
              <div className="space-y-3">
                {[0, 1, 2, 3, 4].map((row) => (
                  <Skeleton key={row} className="h-16 w-full" />
                ))}
              </div>
            ) : drilldownRows.length === 0 ? (
              <div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
                {drilldownConfig?.empty || 'No items in this view right now.'}
              </div>
            ) : (
              <div className="divide-y rounded-lg border">
                {drilldownConfig?.kind === 'inbox' &&
                  drilldownRows.map((item) => (
                    <InboxItemRow
                      key={item.id}
                      item={item}
                      startingItem={startingItem}
                      onStart={startFromInbox}
                    />
                  ))}
                {drilldownConfig?.kind === 'approval' &&
                  drilldownRows.map((approval) => (
                    <ApprovalRow key={approval.id} approval={approval} onDecide={decideApproval} />
                  ))}
                {drilldownConfig?.kind === 'session' &&
                  drilldownRows.map((session) => <SessionRow key={session.id} session={session} />)}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
