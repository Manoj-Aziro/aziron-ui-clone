import {
  AlertOctagon,
  Bug,
  GitPullRequest,
  GitPullRequestClosed,
  Inbox as InboxIcon,
  Play,
  ShieldCheck,
  Target,
  Unlink,
} from 'lucide-react';

import { pulseApi } from '@/services/pulseApiService';
import { relativeTime, sortInbox } from '@/lib/pulse/format';
import {
  SESSIONS_PAGE_SIZE,
  sessionsNextPageParam,
  sessionsPageQueryFn,
} from '@/lib/pulse/usePaginatedSessions';

export const EMPTY_LIST = [];
export const EMPTY_OBJECT = {};

export const LIVE_QUERY_OPTIONS = {
  staleTime: 30 * 1000,
  refetchInterval: 60 * 1000,
  refetchIntervalInBackground: false,
  refetchOnMount: false,
};

export const PULSE_QUERY_KEYS = {
  dashboard: ['pulse', 'dashboard'],
  inboxAll: ['pulse', 'inbox', 'all', 200],
  inboxScoped: (repos = []) => ['pulse', 'inbox', 'all', 200, repos],
  sessionsOverview: ['pulse', 'sessions', 'overview', 50],
  gitConnections: ['pulse', 'git-connections'],
  repoIntelligence: ['pulse', 'repo-intelligence'],
  autonomy: ['pulse', 'autonomy'],
  recentFlowRuns: ['pulse', 'flow-runs', 'recent', 20],
  testRuns: ['pulse', 'test-runs', 'overview', 100],
  testRunsList: (limit = 100) => ['pulse', 'test-runs', 'overview', limit],
  fleet: ['pulse', 'fleet'],
  testControlSettings: ['pulse', 'test-control-settings'],
  sessionsMetric: (metric) => ['pulse', 'sessions', 'metric', metric, SESSIONS_PAGE_SIZE],
  appConnections: ['pulse', 'app-connections'],
};

function sessionDrilldown({ metric, title, description, empty }) {
  return {
    title,
    description,
    kind: 'session',
    empty,
    queryKey: PULSE_QUERY_KEYS.sessionsMetric(metric),
    queryFn: sessionsPageQueryFn({ metric }, SESSIONS_PAGE_SIZE),
    getNextPageParam: sessionsNextPageParam(SESSIONS_PAGE_SIZE),
    selectRows: (data) => data?.pages?.flatMap((page) => page?.sessions || []) || [],
  };
}

export const DRILLDOWNS = {
  open_inbox: {
    title: 'Open Inbox',
    description: 'New and queued GitHub PRs, issues, and incidents.',
    kind: 'inbox',
    empty: 'Inbox is clear — new GitHub PRs, issues, and incidents land here.',
    // Shares its query key with usePulseDashboardQueries' inboxQuery so opening the drilldown
    // reuses that already-loaded (non-paginated) inbox payload instead of refetching.
    queryKey: PULSE_QUERY_KEYS.inboxAll,
    queryFn: () => pulseApi.inbox({ status: 'all', limit: 200 }),
    selectRows: (data) => sortInbox(data?.items || []),
  },
  failed_sessions: sessionDrilldown({
    metric: 'failed_sessions',
    title: 'Failed sessions',
    description: 'Pulse sessions that ended in failure — triage and re-run.',
    empty: 'No failed sessions — the estate is green.',
  }),
  pr_reviews: sessionDrilldown({
    metric: 'pr_reviews',
    title: 'PR Reviews',
    description: 'PR review sessions.',
    empty: 'No PR review sessions yet.',
  }),
  in_progress: sessionDrilldown({
    metric: 'in_progress',
    title: 'In Progress',
    description: 'Sessions currently pending or running.',
    empty: 'Nothing in progress right now.',
  }),
  rcas: sessionDrilldown({
    metric: 'rcas',
    title: 'RCAs',
    description: 'Root cause analysis sessions.',
    empty: 'No RCA sessions yet.',
  }),
};

export function formatNumber(value, fallback = 0) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value.toLocaleString() : fallback;
  }
  return value ?? fallback;
}

export function compactRepoLabel(value) {
  const label = String(value || '');
  const parts = label.split('/');
  return parts.at(-1) || label;
}

export function compactActivityTitle(value) {
  return String(value || 'Session').replace(
    /MsysTechnologiesllc\/([A-Za-z0-9._-]+)/g,
    (_, repo) => repo
  );
}

export function sortRepoGroups(groups) {
  return [...groups].sort((a, b) => {
    const itemDelta = Number(b.items.length > 0) - Number(a.items.length > 0);
    if (itemDelta) return itemDelta;
    const countDelta = b.items.length - a.items.length;
    if (countDelta) return countDelta;
    return String(a.repo || '').localeCompare(String(b.repo || ''));
  });
}

export function formatRuntimeStatus(fleet) {
  if (!fleet) {
    return {
      value: 'k8s',
      detail: 'runtime status unavailable',
    };
  }

  const runnersLive =
    typeof fleet.runners_live === 'number' && Number.isFinite(fleet.runners_live)
      ? fleet.runners_live
      : (fleet.runners || []).length;
  const slotsFree = fleet.capacity?.slots_free;

  if (runnersLive > 0) {
    const slotText =
      typeof slotsFree === 'number' && Number.isFinite(slotsFree)
        ? ` · ${slotsFree} free slot${slotsFree === 1 ? '' : 's'}`
        : '';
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

export function normalizeActivityStatus(status) {
  const value = String(status || '').toLowerCase();
  if (['running', 'queued', 'pending', 'dispatched'].includes(value)) return 'running';
  if (value === 'failed' || value === 'cancelled') return 'cancelled';
  return 'completed';
}

export function activityTypeLabel(type) {
  return String(type || 'session').replace('_', '-');
}

export function buildRepoSummary({
  dashboard = EMPTY_OBJECT,
  repoIntelligence = EMPTY_LIST,
  connections = EMPTY_LIST,
}) {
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
}

export function buildTestRunStats({
  dashboard = EMPTY_OBJECT,
  testRuns = EMPTY_LIST,
  now = new Date(),
}) {
  const today = now.toDateString();
  const riskRecall = Number(dashboard.risk_recall);
  const hasValidRiskRecall = dashboard.risk_recall != null && Number.isFinite(riskRecall);
  const runsToday = testRuns.filter(
    (run) => run.created_at && new Date(run.created_at).toDateString() === today
  );

  return {
    runsToday: dashboard.test_runs_today ?? runsToday.length,
    attention:
      dashboard.standing_red ??
      testRuns.filter((run) => ['blocked', 'failed'].includes(run.status)).length,
    running: testRuns.filter((run) => ['queued', 'running'].includes(run.status)).length,
    flakeQuarantined:
      dashboard.flake_quarantined ??
      testRuns.filter((run) => run.verdict === 'fail_flake_quarantined').length,
    recall: hasValidRiskRecall ? `${Math.round(riskRecall * 100)}%` : 'n/a',
  };
}

export function buildFleetStats({
  dashboard = EMPTY_OBJECT,
  testRunStats,
  runtimeStatus,
  onOpenDrilldown,
}) {
  const activeSessions = Number(dashboard.active_sessions);
  const queuedRuns = Number(testRunStats.running);
  const safeQueuedRuns = Number.isFinite(queuedRuns) ? queuedRuns : 0;
  const runningSessions = Number.isFinite(activeSessions)
    ? Math.max(activeSessions - safeQueuedRuns, 0)
    : 0;

  return [
    {
      label: 'Runs today',
      value: testRunStats.runsToday,
      detail: `${formatNumber(safeQueuedRuns)} queued · ${formatNumber(runningSessions)} running`,
      icon: Play,
      bars: [30, 55, 40, 70, 45, 38],
      barTone: 'primary',
      note: `${formatNumber(dashboard.test_runs_7d_avg, 'n/a')} 7-day avg`,
      to: '/pulse/runs',
    },
    {
      label: 'Standing red',
      value: testRunStats.attention,
      icon: AlertOctagon,
      bars: [50, 35, 60, 20, 15, 4],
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
      bars: [25, 18, 30, 12, 8, 4],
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
      bars: [40, 65, 50, 80, 60, 72],
      barTone: 'primary',
      note: `${formatNumber(dashboard.completed_sessions)} completed · ${formatNumber(
        dashboard.failed_sessions
      )} failed · ${formatNumber(dashboard.fix_sessions)} fixes`,
      onClick: () => onOpenDrilldown('pr_reviews'),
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
  ];
}

export function createRepoStatusByName(repoIntelligence = EMPTY_LIST) {
  return new Map(repoIntelligence.map((repo) => [repo.repo_full_name?.toLowerCase(), repo]));
}

export function buildRepoOptions({ connections = EMPTY_LIST, inbox = EMPTY_LIST }) {
  const options = new Set();
  connections.forEach(
    (connection) => connection.repo_full_name && options.add(connection.repo_full_name)
  );
  inbox.forEach((item) => item.repo_full_name && options.add(item.repo_full_name));
  return [...options].sort();
}

export function mapRepoFilterOptions({ repoOptions = EMPTY_LIST, repoStatusByName }) {
  return repoOptions.map((repo) => {
    const status = repoStatusByName.get(repo.toLowerCase())?.status;
    return {
      value: repo,
      label: repo,
      meta: status && status !== 'ready' ? status : null,
    };
  });
}

export function buildSessionByItemId(sessions = EMPTY_LIST) {
  const map = new Map();

  for (const session of sessions) {
    if (!session.inbox_item_id) continue;
    const existing = map.get(session.inbox_item_id);
    if (!existing || (session.created_at || '') > (existing.created_at || '')) {
      map.set(session.inbox_item_id, session);
    }
  }

  return map;
}

export function buildActivityRows({ flowRuns = EMPTY_LIST, sessions = EMPTY_LIST }) {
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
}

export function buildActivityFilterChips(activityRows = EMPTY_LIST) {
  const counts = activityRows.reduce(
    (acc, row) => ({ ...acc, [row.bucket]: (acc[row.bucket] || 0) + 1 }),
    {}
  );

  return [
    { id: 'all', label: 'All', count: activityRows.length },
    { id: 'running', label: 'Running', count: counts.running || 0 },
    { id: 'completed', label: 'Done', count: counts.completed || 0 },
    { id: 'cancelled', label: 'Cancelled', count: counts.cancelled || 0 },
  ];
}

export function buildAttentionItems({
  connections = EMPTY_LIST,
  repoSummary,
  testRunStats,
  dashboard = EMPTY_OBJECT,
  isCalibrating = false,
  onCalibrate,
  onOpenDrilldown,
  firstReviewCandidate,
  onStartFromInbox,
  unassignedBacklog = 0,
  syncedCount = 0,
  runtimeStatus,
}) {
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
      onAction: onCalibrate,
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
      onAction: () => onOpenDrilldown('failed_sessions'),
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
      onAction: () => onStartFromInbox(firstReviewCandidate, 'pr_review'),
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
      onAction: () => onOpenDrilldown('open_inbox'),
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

  return attentionItems;
}
