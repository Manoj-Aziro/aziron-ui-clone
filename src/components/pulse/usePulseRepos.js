import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { fetchAccessibleRepositories, fetchAppConnections } from '@/lib/appConnections';
import { pulseApi, pulseIndexEventsUrl } from '@/services/pulseApiService';

// usePulseRepos is the single source of truth for Pulse repository management — linked git
// connections, the App Connect GitHub account(s), the browseable GitHub repos, per-repo index
// intelligence, and internal-link suggestions — plus the actions to link/unlink/index/sync a repo
// and decide a suggestion. It powers both the Settings → Connections summary and the Settings →
// Repositories panel (the repo-linking UI was moved here from the dashboard sheet).
export function usePulseRepos() {
  const [connections, setConnections] = useState([]);
  const [repoIntelligence, setRepoIntelligence] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [packageDependencies, setPackageDependencies] = useState([]);
  const [githubAccounts, setGithubAccounts] = useState([]);
  const [githubRepos, setGithubRepos] = useState([]);
  // True when the GitHub App repo picker came back empty because the (non-admin) user has not
  // connected a GitHub account, so we can't tell which repos they may see. Drives the connect prompt.
  const [githubConnectionRequired, setGithubConnectionRequired] = useState(false);
  const [githubError, setGithubError] = useState('');
  const [pulseError, setPulseError] = useState('');
  const [loading, setLoading] = useState(true);
  const [importingRepo, setImportingRepo] = useState('');
  const [indexingRepo, setIndexingRepo] = useState('');
  const [unlinkingRepo, setUnlinkingRepo] = useState('');
  const [syncingRepo, setSyncingRepo] = useState('');
  const [indexLog, setIndexLog] = useState({}); // connectionId -> latest index event
  const indexSourcesRef = useRef(new Map());

  const noteIndex = (connectionId, event) =>
    setIndexLog((current) => ({ ...current, [connectionId]: event }));

  const load = useCallback(async () => {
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
      const githubOnly = (accounts || []).filter(
        (c) => c.provider === 'github' && c.status === 'active'
      );
      setConnections(response?.connections || []);
      setRepoIntelligence(intelligenceRes?.repositories || []);
      setSuggestions(suggestionsRes?.suggestions || []);
      setPackageDependencies(dependenciesRes?.dependencies || []);
      setGithubAccounts(githubOnly);

      // The ONLY repo source is the GitHub App installation repos the admin selected, filtered
      // server-side to the ones this user can access. A user's other GitHub repos are never shown —
      // if a repo wasn't selected during app install, it isn't linkable here.
      const { repositories, githubConnectionRequired: required } =
        await fetchAccessibleRepositories().catch((error) => {
          setGithubError(error.message || 'Failed to load repositories from GitHub');
          return { repositories: [], githubConnectionRequired: false };
        });
      const accessibleRepos = (repositories || []).map((r) => ({
        ...r,
        source: 'github_app',
        github_app_id: r.github_app_id,
      }));
      setGithubRepos(accessibleRepos);
      setGithubConnectionRequired(required && accessibleRepos.length === 0);

      // Auto-sync: a user's accessible repos are linked automatically (their own per-user
      // connections) — no manual "add" needed. Only sync repos not already linked, so this is a
      // no-op on subsequent loads. Best-effort: failures here don't disrupt the page.
      const linkedNames = new Set(
        (response?.connections || []).map((c) => c.repo_full_name?.toLowerCase())
      );
      const toSync = accessibleRepos.filter(
        (r) => r.full_name && !linkedNames.has(r.full_name.toLowerCase())
      );
      if (toSync.length > 0) {
        try {
          await pulseApi.syncGitConnectionsFromGitHubApp(
            toSync.map((r) => ({
              github_app_id: r.github_app_id,
              repo_full_name: r.full_name,
              repo_url: r.clone_url,
              default_branch: r.default_branch || 'main',
            }))
          );
          const refreshed = await pulseApi.gitConnections().catch(() => null);
          if (refreshed?.connections) setConnections(refreshed.connections);
        } catch {
          /* auto-sync is best-effort; manual refresh still works */
        }
      }
    } catch (error) {
      toast.error(error.message || 'Failed to load repositories');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const sources = indexSourcesRef.current;
    load();
    return () => {
      sources.forEach((s) => s.close());
      sources.clear();
    };
  }, [load]);

  // followIndex streams index progress for a connection and reloads when it completes. Keeps only the
  // latest event per connection (the fresh design shows a single inline status, not a terminal log).
  const followIndex = useCallback(
    async (connectionId) => {
      indexSourcesRef.current.get(connectionId)?.close();
      try {
        const streamURL = await pulseIndexEventsUrl(connectionId, { history: false });
        const source = new window.EventSource(streamURL);
        indexSourcesRef.current.set(connectionId, source);
        let closed = false;
        const close = () => {
          if (closed) return;
          closed = true;
          window.clearTimeout(timer);
          source.close();
          indexSourcesRef.current.delete(connectionId);
          window.setTimeout(load, 600);
        };
        const timer = window.setTimeout(close, 180000);
        source.addEventListener('index_log', (event) => {
          try {
            const parsed = JSON.parse(event.data);
            noteIndex(connectionId, parsed);
            if (parsed.step === 'complete' && ['success', 'failed'].includes(parsed.status))
              close();
          } catch {
            /* ignore malformed frame */
          }
        });
        source.onerror = close;
      } catch {
        window.setTimeout(load, 600);
      }
    },
    [load]
  );

  const importRepository = useCallback(
    async (repo) => {
      setImportingRepo(repo.full_name);
      try {
        const payload = {
          repo_full_name: repo.full_name,
          repo_url: repo.clone_url,
          default_branch: repo.default_branch || 'main',
          review_enabled: true,
          fix_enabled: false,
        };
        // GitHub App repos link via the installation (no per-user token); OAuth repos carry an
        // app_connection_id. Both produce a git_connection that fetches PRs/issues + indexes.
        const connection =
          repo.source === 'github_app'
            ? await pulseApi.createGitConnectionFromGitHubApp({
                ...payload,
                github_app_id: repo.github_app_id,
              })
            : await pulseApi.createGitConnectionFromAppConnection({
                ...payload,
                app_connection_id: repo.app_connection_id,
              });
        toast.success(`${repo.full_name} added to Pulse`);
        if (connection?.id) {
          noteIndex(connection.id, {
            step: 'queue',
            status: 'running',
            message: 'Indexing queued',
          });
          void followIndex(connection.id);
        }
        load();
      } catch (error) {
        toast.error(error.message || 'Failed to add repository');
      } finally {
        setImportingRepo('');
      }
    },
    [followIndex, load]
  );

  const unlinkRepository = useCallback(
    async (connection) => {
      if (!connection?.id) return;
      setUnlinkingRepo(connection.id);
      try {
        indexSourcesRef.current.get(connection.id)?.close();
        indexSourcesRef.current.delete(connection.id);
        await pulseApi.unlinkGitConnection(connection.id);
        toast.success(`${connection.repo_full_name} unlinked from Pulse`);
        load();
      } catch (error) {
        toast.error(error.message || 'Failed to unlink repository');
      } finally {
        setUnlinkingRepo('');
      }
    },
    [load]
  );

  const triggerIndex = useCallback(
    async (connection) => {
      const id = connection.id;
      setIndexingRepo(id);
      noteIndex(id, { step: 'ui', status: 'running', message: 'Opening index stream' });
      try {
        await pulseApi.triggerRepoIndex(id);
        toast.success('Repository index queued');
        void followIndex(id);
      } catch (error) {
        noteIndex(id, {
          step: 'complete',
          status: 'failed',
          message: error.message || 'Index failed',
        });
        toast.error(error.message || 'Failed to index repository');
      } finally {
        setIndexingRepo('');
      }
    },
    [followIndex]
  );

  const syncRepo = useCallback(async (connection) => {
    if (!connection?.id) return;
    setSyncingRepo(connection.id);
    try {
      const res = await pulseApi.backfillInbox(connection.id);
      toast.success(
        `${connection.repo_full_name}: ${res?.inserted || 0} new, ${res?.updated || 0} refreshed`
      );
    } catch (error) {
      toast.error(error.message || 'Failed to sync inbox');
    } finally {
      setSyncingRepo('');
    }
  }, []);

  const decideSuggestion = useCallback(
    async (suggestion, decision) => {
      try {
        if (decision === 'approve') await pulseApi.approveRepoSuggestion(suggestion.id);
        else await pulseApi.rejectRepoSuggestion(suggestion.id);
        toast.success(decision === 'approve' ? 'Repo link approved' : 'Suggestion rejected');
        load();
      } catch (error) {
        toast.error(error.message || 'Failed to update suggestion');
      }
    },
    [load]
  );

  const updateConnectionBranch = useCallback((connectionId, branch) => {
    setConnections((prev) =>
      prev.map((c) => (c.id === connectionId ? { ...c, default_branch: branch } : c))
    );
  }, []);

  // Reflects a persisted per-repo capability toggle (review/rca/fix) back into local state after the
  // PATCH succeeds. patch is e.g. { fix_enabled: true }. Works for any connection (OAuth or GitHub App).
  const updateConnectionToggle = useCallback((connectionId, patch) => {
    setConnections((prev) => prev.map((c) => (c.id === connectionId ? { ...c, ...patch } : c)));
  }, []);

  const intelligenceByRepo = useMemo(
    () => new Map(repoIntelligence.map((item) => [item.repo_full_name?.toLowerCase(), item])),
    [repoIntelligence]
  );
  const connectionByRepo = useMemo(
    () => new Map(connections.map((c) => [c.repo_full_name?.toLowerCase(), c])),
    [connections]
  );

  const counts = useMemo(() => {
    const indexed = repoIntelligence.filter((r) => r.status === 'ready').length;
    return {
      linked: connections.length,
      available: githubRepos.length,
      indexed,
      pending: suggestions.length,
    };
  }, [connections.length, githubRepos.length, repoIntelligence, suggestions.length]);

  return {
    loading,
    connections,
    githubAccounts,
    githubRepos,
    githubConnectionRequired,
    repoIntelligence,
    suggestions,
    packageDependencies,
    errors: { pulse: pulseError, github: githubError },
    counts,
    intelligenceByRepo,
    connectionByRepo,
    indexLog,
    busy: {
      importing: importingRepo,
      unlinking: unlinkingRepo,
      indexing: indexingRepo,
      syncing: syncingRepo,
    },
    actions: {
      refresh: load,
      importRepository,
      unlinkRepository,
      triggerIndex,
      syncRepo,
      decideSuggestion,
      updateConnectionBranch,
      updateConnectionToggle,
    },
  };
}
