import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  DownloadCloud,
  ExternalLink,
  GitBranch,
  Github,
  Link2,
  Loader2,
  Package,
  Plus,
  RefreshCcw,
  Search,
  Terminal,
  Unlink2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/input';
import { fetchAppConnections, fetchGitHubRepositories } from '@/lib/appConnections';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { pulseApi, pulseIndexEventsUrl } from '@/services/pulseApiService';

// BranchSelect renders the connection's base/default branch as an inline dropdown that
// auto-saves on change. Branch names are fetched lazily on first open so the repo list
// does not fan out a GitHub call per row up front. The current branch is always present
// as an option so the trigger shows it before (and if) the branch list loads.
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

export default function PulseRepoManager({ onChanged }) {
  const [connections, setConnections] = useState([]);
  const [repoIntelligence, setRepoIntelligence] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [packageDependencies, setPackageDependencies] = useState([]);
  const [githubAccounts, setGithubAccounts] = useState([]);
  const [githubRepos, setGithubRepos] = useState([]);
  const [githubError, setGithubError] = useState('');
  const [pulseError, setPulseError] = useState('');
  const [repoQuery, setRepoQuery] = useState('');
  const [importingRepo, setImportingRepo] = useState('');
  const [indexingRepo, setIndexingRepo] = useState('');
  const [indexLogs, setIndexLogs] = useState({});
  const [openIndexLogs, setOpenIndexLogs] = useState({});
  const [unlinkingRepo, setUnlinkingRepo] = useState('');
  const [unlinkTarget, setUnlinkTarget] = useState(null);
  const [syncingRepo, setSyncingRepo] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('linked');
  const autoIndexSourcesRef = useRef(new Map());

  const appendIndexLog = (connectionId, event) => {
    setIndexLogs((current) => {
      const existing = current[connectionId] || [];
      const next = [...existing, event].slice(-200);
      return { ...current, [connectionId]: next };
    });
  };

  const load = async () => {
    setLoading(true);
    setGithubError('');
    setPulseError('');
    try {
      const pulsePromise = Promise.all([
        pulseApi.gitConnections(),
        pulseApi.repoIntelligence(),
        pulseApi.repoSuggestions({ status: 'pending', limit: 25 }),
        pulseApi.packageDependencies({ limit: 100 }),
      ]).catch((error) => {
        setPulseError(error.message || 'Failed to load Pulse repositories');
        return [
          { connections: [] },
          { repositories: [] },
          { suggestions: [] },
          { dependencies: [] },
        ];
      });
      const accountsPromise = fetchAppConnections().catch((error) => {
        setGithubError(error.message || 'Failed to load GitHub accounts');
        return [];
      });
      const [[response, intelligenceRes, suggestionsRes, dependenciesRes], accounts] =
        await Promise.all([pulsePromise, accountsPromise]);
      const githubOnly = accounts.filter(
        (connection) => connection.provider === 'github' && connection.status === 'active'
      );
      setConnections(response?.connections || []);
      setRepoIntelligence(intelligenceRes?.repositories || []);
      setSuggestions(suggestionsRes?.suggestions || []);
      setPackageDependencies(dependenciesRes?.dependencies || []);
      setGithubAccounts(githubOnly);

      if (githubOnly.length === 0) {
        setGithubRepos([]);
        return;
      }
      try {
        // Load repos from ALL active GitHub connections (backend requires connection_id)
        const results = await Promise.all(
          githubOnly.map((c) => fetchGitHubRepositories(c.id).catch(() => []))
        );
        setGithubRepos(results.flat());
      } catch (error) {
        setGithubRepos([]);
        setGithubError(error.message || 'Failed to load repositories from GitHub');
      }
    } catch (error) {
      toast.error(error.message || 'Failed to load repositories');
    } finally {
      setLoading(false);
    }
  };

  const followAutomaticIndex = async (connection) => {
    const connectionId = connection?.id;
    if (!connectionId) return;

    autoIndexSourcesRef.current.get(connectionId)?.close();
    autoIndexSourcesRef.current.delete(connectionId);
    setOpenIndexLogs((current) => ({ ...current, [connectionId]: true }));
    setIndexLogs((current) => ({
      ...current,
      [connectionId]: [
        {
          id: `auto-${Date.now()}`,
          step: 'queue',
          status: 'running',
          message: 'Automatic index queued after repository link',
          occurred_at: new Date().toISOString(),
        },
      ],
    }));

    try {
      const streamURL = await pulseIndexEventsUrl(connectionId, { history: false });
      const source = new window.EventSource(streamURL);
      autoIndexSourcesRef.current.set(connectionId, source);

      let closed = false;
      const closeStream = () => {
        if (closed) return;
        closed = true;
        window.clearTimeout(timeoutId);
        source.close();
        autoIndexSourcesRef.current.delete(connectionId);
        window.setTimeout(load, 700);
      };

      const timeoutId = window.setTimeout(() => {
        appendIndexLog(connectionId, {
          id: `auto-timeout-${Date.now()}`,
          step: 'stream',
          status: 'warning',
          message: 'Index is still queued or running; refresh to check durable job status',
          occurred_at: new Date().toISOString(),
        });
        closeStream();
      }, 180000);

      source.addEventListener('index_log', (event) => {
        try {
          const parsed = JSON.parse(event.data);
          appendIndexLog(connectionId, parsed);
          if (parsed.step === 'complete' && ['success', 'failed'].includes(parsed.status)) {
            closeStream();
          }
        } catch {
          appendIndexLog(connectionId, {
            id: `malformed-auto-${Date.now()}`,
            step: 'stream',
            status: 'warning',
            message: 'Received malformed index event',
            occurred_at: new Date().toISOString(),
          });
        }
      });
      source.onerror = () => {
        appendIndexLog(connectionId, {
          id: `auto-stream-error-${Date.now()}`,
          step: 'stream',
          status: 'warning',
          message: 'Index event stream disconnected; refresh to check durable job status',
          occurred_at: new Date().toISOString(),
        });
        closeStream();
      };
    } catch (error) {
      appendIndexLog(connectionId, {
        id: `auto-error-${Date.now()}`,
        step: 'stream',
        status: 'warning',
        message: error.message || 'Unable to watch automatic index progress',
        occurred_at: new Date().toISOString(),
      });
      window.setTimeout(load, 700);
    }
  };

  const importRepository = async (repo) => {
    setImportingRepo(repo.full_name);
    try {
      const connection = await pulseApi.createGitConnectionFromAppConnection({
        app_connection_id: repo.app_connection_id,
        repo_full_name: repo.full_name,
        repo_url: repo.clone_url,
        default_branch: repo.default_branch || 'main',
        review_enabled: true,
        fix_enabled: false,
      });
      toast.success(`${repo.full_name} added to Pulse`);
      void followAutomaticIndex(connection);
      load();
      onChanged?.();
    } catch (error) {
      toast.error(error.message || 'Failed to add repository');
    } finally {
      setImportingRepo('');
    }
  };

  useEffect(() => {
    const autoIndexSources = autoIndexSourcesRef.current;
    load();
    return () => {
      autoIndexSources.forEach((source) => source.close());
      autoIndexSources.clear();
    };
  }, []);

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
      toast.success('Repository index queued');
      load();
      onChanged?.();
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

  // Pull this repo's already-open PRs/issues into the inbox via the GitHub API.
  // Idempotent on the backend (same dedupe_key as the webhook path).
  // Reflect an auto-saved base-branch change in the local list (BranchSelect already
  // persisted it server-side) so the row updates without a full reload.
  const updateConnectionBranch = (connectionId, branch) => {
    setConnections((prev) =>
      prev.map((c) => (c.id === connectionId ? { ...c, default_branch: branch } : c))
    );
  };

  const syncRepo = async (connection) => {
    if (!connection?.id || syncingRepo) return;
    setSyncingRepo(connection.id);
    try {
      const res = await pulseApi.backfillInbox(connection.id);
      toast.success(
        `${connection.repo_full_name}: ${res?.inserted || 0} new, ${res?.updated || 0} refreshed ` +
          `(${res?.pull_requests || 0} PRs, ${res?.issues || 0} issues)`
      );
      onChanged?.();
    } catch (error) {
      toast.error(error.message || 'Failed to sync inbox');
    } finally {
      setSyncingRepo('');
    }
  };

  const confirmUnlinkRepository = async () => {
    if (!unlinkTarget) return;
    const target = unlinkTarget;
    setUnlinkingRepo(target.id);
    try {
      autoIndexSourcesRef.current.get(target.id)?.close();
      autoIndexSourcesRef.current.delete(target.id);
      await pulseApi.unlinkGitConnection(target.id);
      toast.success(`${target.repo_full_name} unlinked from Pulse`);
      setUnlinkTarget(null);
      load();
      onChanged?.();
    } catch (error) {
      toast.error(error.message || 'Failed to unlink repository');
    } finally {
      setUnlinkingRepo('');
    }
  };

  const decideSuggestion = async (suggestion, decision) => {
    try {
      if (decision === 'approve') {
        await pulseApi.approveRepoSuggestion(suggestion.id);
      } else {
        await pulseApi.rejectRepoSuggestion(suggestion.id);
      }
      toast.success(decision === 'approve' ? 'Repo link approved' : 'Suggestion rejected');
      load();
      onChanged?.();
    } catch (error) {
      toast.error(error.message || 'Failed to update suggestion');
    }
  };

  const intelligenceByRepo = new Map(
    repoIntelligence.map((item) => [item.repo_full_name?.toLowerCase(), item])
  );
  const connectionByRepo = new Map(
    connections.map((connection) => [connection.repo_full_name?.toLowerCase(), connection])
  );
  const connectedRepoNames = new Set(
    connections.map((connection) => connection.repo_full_name?.toLowerCase())
  );
  const filteredGithubRepos = githubRepos
    .filter((repo) => {
      const query = repoQuery.trim().toLowerCase();
      if (!query) return true;
      return (
        repo.full_name?.toLowerCase().includes(query) ||
        repo.language?.toLowerCase().includes(query)
      );
    })
    .slice(0, 50);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
          <Github className="h-4 w-4 shrink-0" />
          {githubAccounts.length === 0 ? (
            <span>{loading ? 'Loading GitHub account…' : 'No GitHub account connected.'}</span>
          ) : (
            <span className="flex flex-wrap items-center gap-1.5">
              <span>Connected as</span>
              {githubAccounts.map((account) => (
                <span
                  key={account.id}
                  className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-2 py-0.5 text-xs font-medium text-foreground"
                  title={account.metadata?.login || account.provider_user_id || 'GitHub'}
                >
                  {account.status === 'active' ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  ) : null}
                  {account.account_email}
                </span>
              ))}
            </span>
          )}
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCcw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {pulseError ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {pulseError}
        </div>
      ) : null}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="linked">
            Linked
            <Badge variant="secondary" className="ml-1.5">
              {connections.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="add">
            Add repos
            <Badge variant="secondary" className="ml-1.5">
              {githubRepos.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="signals">
            Signals
            {suggestions.length ? (
              <Badge variant="secondary" className="ml-1.5">
                {suggestions.length}
              </Badge>
            ) : null}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Add repos tab — browse & link GitHub repositories */}
      {tab === 'add' ? (
        <div>
          <section className="rounded-lg border bg-background">
            <div className="border-b p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-muted-foreground" />
                  <h2 className="text-base font-semibold">GitHub Repositories</h2>
                </div>
                <Badge variant="outline">{githubRepos.length} available</Badge>
              </div>
              <div className="relative mt-3">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-9"
                  value={repoQuery}
                  onChange={(event) => setRepoQuery(event.target.value)}
                  placeholder="Search repositories"
                  disabled={githubAccounts.length === 0}
                />
              </div>
            </div>

            {githubError ? (
              <div className="p-4">
                <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                  Unable to load repositories from the connected GitHub account. {githubError}
                </div>
              </div>
            ) : (
              <div className="max-h-[560px] divide-y overflow-auto">
                {filteredGithubRepos.length === 0 ? (
                  <div className="p-6 text-sm text-muted-foreground">
                    {loading
                      ? 'Loading GitHub repositories...'
                      : githubAccounts.length === 0
                        ? 'Connect a GitHub account to browse repositories.'
                        : 'No GitHub repositories found.'}
                  </div>
                ) : (
                  filteredGithubRepos.map((repo) => {
                    const repoKey = repo.full_name?.toLowerCase();
                    const connected = connectedRepoNames.has(repoKey);
                    const connection = connectionByRepo.get(repoKey);
                    const importing = importingRepo === repo.full_name;
                    const unlinking = connection && unlinkingRepo === connection.id;
                    return (
                      <div key={`${repo.app_connection_id}-${repo.full_name}`} className="p-4">
                        <div className="flex items-start gap-3">
                          <GitBranch className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <div className="truncate text-sm font-medium">{repo.full_name}</div>
                              {repo.html_url ? (
                                <a
                                  href={repo.html_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="shrink-0 text-muted-foreground hover:text-foreground"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              ) : null}
                            </div>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {repo.default_branch || 'main'} ·{' '}
                              {repo.private ? 'private' : 'public'}
                              {repo.language ? ` · ${repo.language}` : ''} · {repo.account_email}
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant={connected ? 'outline' : 'default'}
                            disabled={importing || unlinking || (connected && !connection)}
                            className={
                              connected ? 'text-destructive hover:text-destructive' : undefined
                            }
                            onClick={() =>
                              connected && connection
                                ? setUnlinkTarget(connection)
                                : importRepository(repo)
                            }
                          >
                            {importing || unlinking ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : connected ? (
                              <Unlink2 className="h-4 w-4" />
                            ) : (
                              <Plus className="h-4 w-4" />
                            )}
                            {connected ? 'Unlink' : 'Add'}
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* Linked tab — repositories connected to Pulse */}
      {tab === 'linked' ? (
        <section className="overflow-hidden rounded-lg border bg-background">
          <div className="max-h-[62vh] divide-y overflow-auto">
            {connections.length === 0 ? (
              <div className="p-10 text-center text-sm text-muted-foreground">
                No repositories linked yet — open{' '}
                <span className="font-medium text-foreground">Add repos</span> to connect one.
              </div>
            ) : (
              connections.map((connection) => {
                const logs = indexLogs[connection.id] || [];
                const terminalOpen = Boolean(openIndexLogs[connection.id]);
                const indexing = indexingRepo === connection.id;
                return (
                  <div key={connection.id} className="p-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <GitBranch className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span className="truncate text-sm font-medium">
                            {connection.repo_full_name}
                          </span>
                          <a
                            href={`https://github.com/${connection.repo_full_name}`}
                            target="_blank"
                            rel="noreferrer"
                            className="shrink-0 text-muted-foreground hover:text-foreground"
                            title="Open on GitHub"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                        {(() => {
                          const intel = intelligenceByRepo.get(
                            connection.repo_full_name?.toLowerCase()
                          );
                          const status = indexing ? 'indexing' : intel?.status || 'pending';
                          const dot =
                            status === 'ready'
                              ? 'bg-emerald-500'
                              : status === 'indexing'
                                ? 'bg-blue-500 animate-pulse'
                                : status === 'failed'
                                  ? 'bg-red-500'
                                  : 'bg-muted-foreground/40';
                          const stats = [
                            ['files', intel?.file_count || 0],
                            ['symbols', intel?.symbol_count || 0],
                            ['links', intel?.link_count || 0],
                            ['pkgs', intel?.package_dependency_count || 0],
                          ];
                          return (
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                                <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
                                {status}
                              </span>
                              {stats.map(([label, value]) => (
                                <span key={label}>
                                  <span className="font-medium text-foreground">{value}</span>{' '}
                                  {label}
                                </span>
                              ))}
                              <span className="text-muted-foreground/40">·</span>
                              <BranchSelect
                                connection={connection}
                                onChange={updateConnectionBranch}
                              />
                              <span
                                className={
                                  connection.review_enabled
                                    ? 'rounded px-1.5 py-0.5 text-emerald-600 dark:text-emerald-400'
                                    : 'rounded bg-muted px-1.5 py-0.5'
                                }
                              >
                                review {connection.review_enabled ? 'on' : 'off'}
                              </span>
                              <span
                                className={
                                  connection.fix_enabled
                                    ? 'rounded px-1.5 py-0.5 text-emerald-600 dark:text-emerald-400'
                                    : 'rounded bg-muted px-1.5 py-0.5'
                                }
                              >
                                fix {connection.fix_enabled ? 'on' : 'off'}
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          disabled={syncingRepo === connection.id}
                          onClick={() => syncRepo(connection)}
                          title="Sync — pull this repo's open PRs & issues into the inbox"
                        >
                          {syncingRepo === connection.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <DownloadCloud className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          disabled={indexing}
                          onClick={() => triggerIndex(connection)}
                          title="Index — rebuild the native code index"
                        >
                          {indexing ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <RefreshCcw className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          disabled={unlinkingRepo === connection.id || indexing}
                          onClick={() => setUnlinkTarget(connection)}
                          title="Unlink from Pulse"
                        >
                          {unlinkingRepo === connection.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Unlink2 className="h-4 w-4" />
                          )}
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
        </section>
      ) : null}

      {/* Signals tab — repo-link suggestions + dependency review signals */}
      {tab === 'signals' ? (
        <>
          <section className="rounded-lg border bg-background">
            <div className="flex items-center gap-2 border-b px-4 py-3">
              <Link2 className="h-4 w-4 text-muted-foreground" />
              <div>
                <h2 className="text-base font-semibold">Suggested Internal Repo Links</h2>
                <p className="text-xs text-muted-foreground">
                  First-party repositories discovered from manifests and awaiting approval.
                </p>
              </div>
            </div>
            <div className="divide-y">
              {suggestions.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">
                  No internal repo-link suggestions pending approval.
                </div>
              ) : (
                suggestions.map((suggestion) => (
                  <div
                    key={suggestion.id}
                    className="flex flex-col gap-3 p-4 md:flex-row md:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {suggestion.source_repo_full_name} -&gt;{' '}
                        {suggestion.target_repo_full_name || suggestion.discovered_ref}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {suggestion.manifest_path} · confidence {suggestion.confidence}
                      </div>
                    </div>
                    <Button size="sm" onClick={() => decideSuggestion(suggestion, 'approve')}>
                      <CheckCircle2 className="h-4 w-4" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => decideSuggestion(suggestion, 'reject')}
                    >
                      <XCircle className="h-4 w-4" />
                      Reject
                    </Button>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-lg border bg-background">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-muted-foreground" />
                <div>
                  <h2 className="text-base font-semibold">External Dependencies</h2>
                  <p className="text-xs text-muted-foreground">
                    Package metadata used as review signals, not multi-repo approval targets.
                  </p>
                </div>
              </div>
              <Badge variant="secondary">{packageDependencies.length}</Badge>
            </div>
            <div className="max-h-[48vh] divide-y overflow-auto">
              {packageDependencies.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">
                  Index a repository to extract manifest dependencies.
                </div>
              ) : (
                packageDependencies.slice(0, 50).map((dependency) => (
                  <div
                    key={`${dependency.repo_snapshot_id}-${dependency.manifest_path}-${dependency.ecosystem}-${dependency.package_name}-${dependency.scope}`}
                    className="flex flex-col gap-2 p-4 md:flex-row md:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{dependency.package_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {dependency.manifest_path} · {dependency.ecosystem} · {dependency.scope}
                        {dependency.version_spec ? ` · ${dependency.version_spec}` : ''}
                      </div>
                    </div>
                    <Badge variant="outline">risk signal</Badge>
                  </div>
                ))
              )}
            </div>
          </section>
        </>
      ) : null}

      <ConfirmDialog
        open={Boolean(unlinkTarget)}
        onClose={() => setUnlinkTarget(null)}
        onConfirm={confirmUnlinkRepository}
        title="Unlink repository?"
        confirmText="Unlink"
        loading={Boolean(unlinkTarget && unlinkingRepo === unlinkTarget.id)}
        icon={Unlink2}
      >
        {unlinkTarget ? (
          <span>
            Remove{' '}
            <span className="font-medium text-foreground">{unlinkTarget.repo_full_name}</span> from
            Pulse repositories. The GitHub account connection remains active.
          </span>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
