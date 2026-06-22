import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  GitBranch,
  Github,
  Layers,
  Link2,
  Loader2,
  Package,
  Plus,
  RefreshCcw,
  Search,
  Sparkles,
  Unlink2,
  XCircle,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { startGitHubConnection } from '@/lib/appConnections';
import { cn } from '@/lib/utils';
import { pulseApi } from '@/services/pulseApiService';
import { usePulseRepos } from '@/components/pulse/usePulseRepos';

const STATUS_STYLE = {
  ready: {
    dot: 'bg-emerald-500',
    label: 'indexed',
    text: 'text-emerald-600 dark:text-emerald-400',
  },
  indexing: {
    dot: 'bg-blue-500 animate-pulse',
    label: 'indexing',
    text: 'text-blue-600 dark:text-blue-400',
  },
  failed: { dot: 'bg-red-500', label: 'failed', text: 'text-red-600 dark:text-red-400' },
  pending: { dot: 'bg-muted-foreground/40', label: 'pending', text: 'text-muted-foreground' },
};

// BranchSelect renders a connection's base/default branch as an inline dropdown that auto-saves on
// change. Branch names are fetched lazily on first open (so the linked list does not fan out a GitHub
// call per row) and the current branch is always present so the trigger shows it before the list
// loads. onChange reflects the persisted value back into the hook's local state.
function BranchSelect({ connection, onChange }) {
  const [branches, setBranches] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const current = connection.default_branch || 'main';

  const loadBranches = async () => {
    if (branches || loading) return;
    setLoading(true);
    try {
      const res = await pulseApi.gitConnectionBranches(connection.id);
      setBranches(res?.branches || []);
    } catch (error) {
      toast.error(error.message || 'Failed to load branches');
      setBranches([]);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = async (branch) => {
    setQuery('');
    if (!branch || branch === current) return;
    setSaving(true);
    try {
      await pulseApi.updateGitConnection(connection.id, { default_branch: branch });
      onChange?.(connection.id, branch);
      toast.success(`Base branch set to ${branch}`);
    } catch (error) {
      toast.error(error.message || 'Failed to update base branch');
    } finally {
      setSaving(false);
    }
  };

  const options =
    branches && branches.length ? Array.from(new Set([current, ...branches])) : [current];
  const needle = query.trim().toLowerCase();
  const filtered = needle ? options.filter((b) => b.toLowerCase().includes(needle)) : options;

  return (
    <Select value={current} onValueChange={handleChange} disabled={saving}>
      <SelectTrigger
        onClick={loadBranches}
        title="Base branch — auto-saves on change"
        className="h-6 w-auto justify-start gap-1 rounded border-border/60 bg-transparent px-1.5 py-0 text-xs font-normal text-muted-foreground shadow-none hover:bg-muted hover:text-foreground"
      >
        <GitBranch className="h-3 w-3" />
        <span className="max-w-[160px] truncate">{saving ? 'Saving…' : current}</span>
        {loading ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <ChevronDown className="h-3 w-3 opacity-50" />
        )}
      </SelectTrigger>
      <SelectContent className="w-80 p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="sticky top-0 z-10 border-b bg-popover p-1.5">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              placeholder="Search branches…"
              className="h-7 w-full rounded border border-input bg-background pl-7 pr-2 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
        </div>
        {loading ? (
          <div className="px-3 py-2 text-xs text-muted-foreground">Loading branches…</div>
        ) : filtered.length ? (
          filtered.map((branch) => (
            <SelectItem key={branch} value={branch}>
              {branch}
            </SelectItem>
          ))
        ) : (
          <div className="px-3 py-2 text-xs text-muted-foreground">No branches match.</div>
        )}
      </SelectContent>
    </Select>
  );
}

function StatCluster({ counts }) {
  const items = [
    ['Linked', counts.linked],
    ['Indexed', counts.indexed],
    ['Available', counts.available],
    ['Signals', counts.pending],
  ];
  return (
    <div className="flex items-center divide-x rounded-lg border bg-card">
      {items.map(([label, value]) => (
        <div key={label} className="px-3 py-1.5 text-center">
          <div className="text-base font-bold tabular-nums leading-none">{value}</div>
          <div className="mt-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
            {label}
          </div>
        </div>
      ))}
    </div>
  );
}

function Segmented({ tab, setTab, counts }) {
  const tabs = [
    ['linked', 'Linked', counts.linked],
    ['add', 'Add repos', counts.available],
    ['signals', 'Signals', counts.pending],
  ];
  return (
    <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
      {tabs.map(([id, label, count]) => (
        <button
          key={id}
          type="button"
          onClick={() => setTab(id)}
          className={cn(
            'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition',
            tab === id
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {label}
          {count ? (
            <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums">{count}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

function LinkedRepoRow({ repo, intel, indexEvent, busy, actions }) {
  const status = busy.indexing === repo.id ? 'indexing' : intel?.status || 'pending';
  const style = STATUS_STYLE[status] || STATUS_STYLE.pending;
  const stats = [
    ['files', intel?.file_count || 0],
    ['symbols', intel?.symbol_count || 0],
    ['links', intel?.link_count || 0],
  ];
  const indexing = busy.indexing === repo.id;
  const unlinking = busy.unlinking === repo.id;
  const syncing = busy.syncing === repo.id;
  return (
    <div className="group flex flex-col gap-3 rounded-xl border bg-card p-4 transition hover:border-foreground/20 md:flex-row md:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="truncate font-medium">{repo.repo_full_name}</span>
          <a
            href={`https://github.com/${repo.repo_full_name}`}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 text-muted-foreground/60 hover:text-foreground"
            title="Open on GitHub"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className={cn('inline-flex items-center gap-1.5 font-medium', style.text)}>
            <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} />
            {indexing && indexEvent?.message ? indexEvent.message : style.label}
          </span>
          {stats.map(([label, value]) => (
            <span key={label} className="tabular-nums">
              <span className="font-medium text-foreground">{value}</span> {label}
            </span>
          ))}
          <BranchSelect connection={repo} onChange={actions.updateConnectionBranch} />
          <span className={repo.review_enabled ? style.text : ''}>
            review {repo.review_enabled ? 'on' : 'off'}
          </span>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={syncing}
          onClick={() => actions.syncRepo(repo)}
          title="Sync — pull open PRs & issues into the inbox"
        >
          {syncing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCcw className="h-4 w-4" />
          )}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={indexing}
          onClick={() => actions.triggerIndex(repo)}
          title="Re-index — rebuild the native code index (refreshes route contracts + coverage map)"
        >
          {indexing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-destructive hover:text-destructive"
          disabled={unlinking || indexing}
          onClick={() => actions.requestUnlink(repo)}
          title="Unlink from Pulse"
        >
          {unlinking ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Unlink2 className="h-4 w-4" />
          )}
        </Button>
      </div>
    </div>
  );
}

export default function PulseRepositoriesPanel() {
  const repos = usePulseRepos();
  const [tab, setTab] = useState('linked');
  const [query, setQuery] = useState('');
  const [unlinkTarget, setUnlinkTarget] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const { actions, busy, counts, githubAccounts, loading, errors } = repos;

  const connectGitHub = async () => {
    setConnecting(true);
    try {
      const url = await startGitHubConnection({ returnPath: '/pulse/settings/repositories' });
      window.location.href = url;
    } catch {
      setConnecting(false);
    }
  };

  const connectedNames = new Set(repos.connections.map((c) => c.repo_full_name?.toLowerCase()));
  const filteredRepos = repos.githubRepos
    .filter((repo) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return repo.full_name?.toLowerCase().includes(q) || repo.language?.toLowerCase().includes(q);
    })
    .slice(0, 50);

  return (
    <div className="space-y-4">
      {/* identity + counts header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-foreground text-background">
            <Github className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold">GitHub — App Connect</div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {githubAccounts.length === 0 ? (
                loading ? (
                  'Loading account…'
                ) : (
                  'No GitHub account connected'
                )
              ) : (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  Connected as
                  {githubAccounts.map((a) => (
                    <span
                      key={a.id}
                      className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2 py-0.5 font-medium text-foreground"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      {a.account_email}
                    </span>
                  ))}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <StatCluster counts={counts} />
          <Button variant="outline" size="sm" onClick={actions.refresh} disabled={loading}>
            <RefreshCcw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      {errors.pulse ? (
        <div className="rounded-lg border border-amber-300/50 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          {errors.pulse}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented tab={tab} setTab={setTab} counts={counts} />
        {githubAccounts.length === 0 ? (
          <Button size="sm" onClick={connectGitHub} disabled={connecting}>
            {connecting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Connect GitHub
          </Button>
        ) : null}
      </div>

      {/* Linked */}
      {tab === 'linked' ? (
        repos.connections.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="No repositories linked yet"
            body="Open Add repos to connect a repository for review, RCA, test selection, and the cross-repo blast radius."
            action={
              <Button size="sm" variant="outline" onClick={() => setTab('add')}>
                <Plus className="h-4 w-4" />
                Add repos
              </Button>
            }
          />
        ) : (
          <div className="space-y-2">
            {repos.connections.map((connection) => (
              <LinkedRepoRow
                key={connection.id}
                repo={connection}
                intel={repos.intelligenceByRepo.get(connection.repo_full_name?.toLowerCase())}
                indexEvent={repos.indexLog[connection.id]}
                busy={busy}
                actions={{ ...actions, requestUnlink: setUnlinkTarget }}
              />
            ))}
          </div>
        )
      ) : null}

      {/* Add repos */}
      {tab === 'add' ? (
        <section className="overflow-hidden rounded-xl border bg-card">
          <div className="border-b p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${repos.githubRepos.length} repositories…`}
                disabled={githubAccounts.length === 0}
              />
            </div>
          </div>
          <div className="max-h-[520px] divide-y overflow-auto">
            {filteredRepos.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                {loading
                  ? 'Loading GitHub repositories…'
                  : githubAccounts.length === 0
                    ? 'Connect a GitHub account to browse repositories.'
                    : 'No repositories match.'}
              </div>
            ) : (
              filteredRepos.map((repo) => {
                const connected = connectedNames.has(repo.full_name?.toLowerCase());
                const importing = busy.importing === repo.full_name;
                return (
                  <div
                    key={`${repo.source || repo.app_connection_id}-${repo.full_name}`}
                    className="flex items-center gap-3 px-4 py-3"
                  >
                    <GitBranch className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{repo.full_name}</span>
                        {repo.source === 'github_app' ? (
                          <Badge variant="outline" className="shrink-0 text-[10px]">
                            {repo.github_app_name
                              ? `GitHub App · ${repo.github_app_name}`
                              : 'GitHub App'}
                          </Badge>
                        ) : null}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {repo.default_branch || 'main'} · {repo.private ? 'private' : 'public'}
                        {repo.language ? ` · ${repo.language}` : ''}
                      </div>
                    </div>
                    {connected ? (
                      <Badge variant="secondary" className="gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                        Linked
                      </Badge>
                    ) : (
                      <Button
                        size="sm"
                        disabled={importing}
                        onClick={() => actions.importRepository(repo)}
                      >
                        {importing ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Plus className="h-4 w-4" />
                        )}
                        Add
                      </Button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      ) : null}

      {/* Signals */}
      {tab === 'signals' ? (
        <div className="space-y-4">
          <section className="overflow-hidden rounded-xl border bg-card">
            <div className="flex items-center gap-2 border-b px-4 py-3">
              <Sparkles className="h-4 w-4 text-muted-foreground" />
              <div>
                <h3 className="text-sm font-semibold">Suggested internal repo links</h3>
                <p className="text-xs text-muted-foreground">
                  First-party repos discovered from manifests — approve to extend the cross-repo
                  blast radius.
                </p>
              </div>
            </div>
            <div className="divide-y">
              {repos.suggestions.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">
                  No pending link suggestions.
                </div>
              ) : (
                repos.suggestions.map((s) => (
                  <div key={s.id} className="flex flex-col gap-2 p-4 md:flex-row md:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 truncate text-sm font-medium">
                        {s.source_repo_full_name}
                        <Link2 className="h-3.5 w-3.5 text-muted-foreground" />
                        {s.target_repo_full_name || s.discovered_ref}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {s.manifest_path} · confidence {s.confidence}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => actions.decideSuggestion(s, 'approve')}>
                        <CheckCircle2 className="h-4 w-4" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => actions.decideSuggestion(s, 'reject')}
                      >
                        <XCircle className="h-4 w-4" />
                        Reject
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border bg-card">
            <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold">External dependencies</h3>
              </div>
              <Badge variant="secondary">{repos.packageDependencies.length}</Badge>
            </div>
            <div className="max-h-[40vh] divide-y overflow-auto">
              {repos.packageDependencies.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">
                  Index a repository to extract manifest dependencies.
                </div>
              ) : (
                repos.packageDependencies.slice(0, 50).map((d) => (
                  <div
                    key={`${d.repo_snapshot_id}-${d.manifest_path}-${d.package_name}-${d.scope}`}
                    className="flex items-center gap-2 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{d.package_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {d.manifest_path} · {d.ecosystem} · {d.scope}
                        {d.version_spec ? ` · ${d.version_spec}` : ''}
                      </div>
                    </div>
                    <Badge variant="outline">risk signal</Badge>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(unlinkTarget)}
        onClose={() => setUnlinkTarget(null)}
        onConfirm={async () => {
          await actions.unlinkRepository(unlinkTarget);
          setUnlinkTarget(null);
        }}
        title="Unlink repository?"
        confirmText="Unlink"
        loading={Boolean(unlinkTarget && busy.unlinking === unlinkTarget.id)}
        icon={Unlink2}
      >
        {unlinkTarget ? (
          <span>
            Remove{' '}
            <span className="font-medium text-foreground">{unlinkTarget.repo_full_name}</span> from
            Pulse. The GitHub account connection stays active.
          </span>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

function EmptyState({ icon: Icon, title, body, action }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card/50 p-10 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-muted text-muted-foreground">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <div className="font-medium">{title}</div>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{body}</p>
      </div>
      {action}
    </div>
  );
}
