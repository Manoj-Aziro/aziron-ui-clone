import { formatDistanceToNow } from 'date-fns';

// Shared Pulse formatting + filtering helpers (pure, no JSX) used by the dashboard,
// filter bar, repo board, and drilldowns.

// Tinted status/severity/verdict chips. Each carries a light palette plus a `dark:`
// variant (translucent tint) so Pulse reads correctly under the global light and dark
// themes — see the .pulse-root extras in index.css. Structural surfaces use semantic
// tokens (bg-card/border-border/...) which already adapt across every theme variant.
export const statusTone = {
  completed:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  running:
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
  pending:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  failed:
    'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
  new: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
  queued:
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
  cancelled:
    'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
};

export const severityTone = {
  P0: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
  P1: 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
  P2: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  P3: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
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
  approve:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  comment:
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
  request_changes:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
};

// Short uppercase labels for review verdicts, used on the compact verdict badges.
export const verdictLabel = {
  approve: 'APPROVE',
  comment: 'COMMENT',
  request_changes: 'CHANGES',
};

// PR-review findings carry a free-text severity (critical/error/warning/info/note), distinct
// from the inbox P0–P3 scale. Map it to a tinted chip tone; unknown values fall back to note.
export const findingSeverityTone = {
  critical:
    'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
  error:
    'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
  warning:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  info: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
  note: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
};

export const findingTone = (severity) =>
  findingSeverityTone[String(severity || '').toLowerCase()] || findingSeverityTone.note;

// Client-side filtering over the loaded inbox. filters = { type, repos:Set, statuses:Set,
// severities:Set, q }.
export function filterInbox(items, filters = {}) {
  const q = (filters.q || '').toLowerCase().trim();
  const repoFilters = filters.repos?.size
    ? new Set([...filters.repos].map((repo) => String(repo || '').toLowerCase()))
    : null;
  return (items || []).filter((item) => {
    if (filters.type && filters.type !== 'all' && item.item_type !== filters.type) return false;
    if (repoFilters && !repoFilters.has(String(item.repo_full_name || 'Other').toLowerCase()))
      return false;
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
// size. Linked repos are included even when they currently have no matching inbox items so
// the board stays anchored to the user's connected-repo set instead of disappearing quiet repos.
export function groupByRepo(items, connections = [], repoNames = []) {
  const byRepo = new Map();
  const ensureRepo = (repoName) => {
    const repo = repoName || 'Other';
    const key = repo.toLowerCase();
    if (!byRepo.has(key)) byRepo.set(key, { repo, items: [] });
    return byRepo.get(key);
  };
  (connections || []).forEach((connection) => {
    if (connection?.repo_full_name) ensureRepo(connection.repo_full_name);
  });
  (repoNames || []).forEach((repo) => {
    if (repo) ensureRepo(repo);
  });
  (items || []).forEach((item) => {
    const repo = item.repo_full_name || 'Other';
    ensureRepo(repo).items.push(item);
  });
  const connOrder = new Map(
    (connections || [])
      .filter((c) => c.repo_full_name)
      .map((c, i) => [c.repo_full_name.toLowerCase(), i])
  );
  return [...byRepo.values()]
    .map((lane) => ({ ...lane, items: sortInbox(lane.items) }))
    .sort((a, b) => {
      const aKey = a.repo.toLowerCase();
      const bKey = b.repo.toLowerCase();
      const ai = connOrder.has(aKey) ? connOrder.get(aKey) : 1e6;
      const bi = connOrder.has(bKey) ? connOrder.get(bKey) : 1e6;
      if (ai !== bi) return ai - bi;
      return b.items.length - a.items.length;
    });
}
