import { formatDistanceToNow } from 'date-fns';

// Shared Pulse formatting + filtering helpers (pure, no JSX) used by the dashboard,
// filter bar, repo board, and drilldowns.

export const statusTone = {
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  running: 'bg-blue-50 text-blue-700 border-blue-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  new: 'bg-slate-100 text-slate-700 border-slate-200',
  queued: 'bg-blue-50 text-blue-700 border-blue-200',
};

export const severityTone = {
  P0: 'bg-red-100 text-red-700 border-red-200',
  P1: 'bg-orange-100 text-orange-700 border-orange-200',
  P2: 'bg-amber-100 text-amber-700 border-amber-200',
  P3: 'bg-slate-100 text-slate-700 border-slate-200',
  Unprioritized: 'border-transparent text-muted-foreground',
};

export const SEVERITY_RANK = { P0: 0, P1: 1, P2: 2, P3: 3, Unprioritized: 4 };

export const ITEM_TYPE_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'pull_request', label: 'PRs' },
  { value: 'issue', label: 'Issues' },
  { value: 'incident', label: 'Incidents' },
];

export const STATUS_OPTIONS = ['new', 'queued', 'completed', 'failed'];
export const SEVERITY_OPTIONS = ['P0', 'P1', 'P2', 'P3', 'Unprioritized'];

// Inbox items carry no severity field, so derive one from GitHub labels. Falls back to
// "Unprioritized" when nothing matches (honest, not misleading).
export function deriveSeverity(item) {
  const labels = (item?.labels || []).map((label) => String(label).toLowerCase());
  const has = (...keys) => labels.some((label) => keys.some((key) => label.includes(key)));
  if (has('p0', 'critical', 'sev1', 'outage'))
    return { key: 'P0', label: 'P0', tone: severityTone.P0 };
  if (has('p1', 'high', 'urgent')) return { key: 'P1', label: 'P1', tone: severityTone.P1 };
  if (has('p2', 'bug', 'medium')) return { key: 'P2', label: 'P2', tone: severityTone.P2 };
  if (has('p3', 'low', 'chore')) return { key: 'P3', label: 'P3', tone: severityTone.P3 };
  return { key: 'Unprioritized', label: 'Unprioritized', tone: severityTone.Unprioritized };
}

export const relativeTime = (value) => {
  if (!value) return '';
  try {
    return formatDistanceToNow(new Date(value), { addSuffix: true });
  } catch {
    return '';
  }
};

// Severity-then-recency ordering for inbox items.
export const sortInbox = (items) =>
  [...items].sort((a, b) => {
    const rankA = SEVERITY_RANK[deriveSeverity(a).key] ?? 4;
    const rankB = SEVERITY_RANK[deriveSeverity(b).key] ?? 4;
    if (rankA !== rankB) return rankA - rankB;
    const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
    return timeB - timeA;
  });

// GitHub serves an avatar for any username at github.com/<login>.png. Returns null for
// values that aren't a plausible single handle (e.g. "Mruthula, Dominic").
export function githubAvatarUrl(login) {
  const clean = String(login || '')
    .trim()
    .replace(/^@/, '');
  if (!clean || /[\s,]/.test(clean)) return null;
  return `https://github.com/${encodeURIComponent(clean)}.png?size=64`;
}

export function initials(name) {
  const parts = String(name || '')
    .trim()
    .split(/[\s_/-]+/)
    .filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}

export const inboxOwner = (item) => item?.assignee || item?.author || '';

export const verdictTone = {
  approve: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  comment: 'bg-blue-50 text-blue-700 border-blue-200',
  request_changes: 'bg-amber-50 text-amber-700 border-amber-200',
};

export function approvalFindings(approval) {
  const comments = approval?.proposed_payload?.findings?.comments;
  return Array.isArray(comments) ? comments : [];
}

export function approvalSummaryText(approval) {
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

// Client-side filtering over the loaded inbox. filters = { type, repos:Set, statuses:Set,
// severities:Set, q }.
export function filterInbox(items, filters = {}) {
  const q = (filters.q || '').toLowerCase().trim();
  return (items || []).filter((item) => {
    if (filters.type && filters.type !== 'all' && item.item_type !== filters.type) return false;
    if (filters.repos?.size && !filters.repos.has(item.repo_full_name || 'Other')) return false;
    if (filters.statuses?.size && !filters.statuses.has(item.status || 'new')) return false;
    if (filters.severities?.size && !filters.severities.has(deriveSeverity(item).key)) return false;
    if (q) {
      const hay =
        `${item.title || ''} ${item.repo_full_name || ''} ${inboxOwner(item)}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// Group filtered items into repo lanes, ordered by linked-connection order first, then by
// size. Lanes with no items are dropped.
export function groupByRepo(items, connections = []) {
  const byRepo = new Map();
  (items || []).forEach((item) => {
    const repo = item.repo_full_name || 'Other';
    if (!byRepo.has(repo)) byRepo.set(repo, []);
    byRepo.get(repo).push(item);
  });
  const connOrder = new Map((connections || []).map((c, i) => [c.repo_full_name, i]));
  return [...byRepo.entries()]
    .map(([repo, laneItems]) => ({ repo, items: sortInbox(laneItems) }))
    .sort((a, b) => {
      const ai = connOrder.has(a.repo) ? connOrder.get(a.repo) : 1e6;
      const bi = connOrder.has(b.repo) ? connOrder.get(b.repo) : 1e6;
      if (ai !== bi) return ai - bi;
      return b.items.length - a.items.length;
    });
}
