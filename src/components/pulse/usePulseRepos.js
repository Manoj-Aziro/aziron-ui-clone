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
  // The Gerrit email the user typed on the integrations page (their Gerrit sign-in identity, often
  // different from their Pulse/SSO email). Persisted so it survives reloads and the auto-sync keeps
  // surfacing their repos. A ref mirrors it so load() reads the latest value without being recreated.
  const [gerritEmail, setGerritEmailState] = useState(() => {
    try {
      return window.localStorage.getItem('pulse.gerritEmail') || '';
    } catch {
      return '';
    }
  });
  const gerritEmailRef = useRef(gerritEmail);
  // Reasons the Gerrit picker came back empty, surfaced from the server so the UI can prompt
  // correctly (no matching Gerrit account for the email vs. bot missing the Run As capability).
  const [gerritStatus, setGerritStatus] = useState({
    accountRequired: false,
    runAsUnavailable: false,
  });
  // True when an admin has configured an org-wide Gerrit server, so the per-user "enter your Gerrit
  // email" card is worth showing. The picker returns gerrit_connection_required when unconfigured.
  const [gerritConfigured, setGerritConfigured] = useState(false);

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

      // Gerrit projects from the configured server are offered in the SAME picker (source='gerrit'),
      // exactly like the GitHub-App repos. Best-effort: a missing/unreachable Gerrit config just
      // yields no Gerrit rows and never blocks the GitHub picker.
      const gerritEmailParam = gerritEmailRef.current;
      const gerritRes = await pulseApi
        .gerritProjects(gerritEmailParam)
        .catch(() => ({ repositories: [] }));
      const gerritRepos = (gerritRes?.repositories || []).map((r) => ({
        ...r,
        source: 'gerrit',
      }));
      setGerritStatus({
        accountRequired: Boolean(gerritRes?.gerrit_account_required),
        runAsUnavailable: Boolean(gerritRes?.gerrit_runas_unavailable),
      });
      // Configured = the picker call succeeded and didn't ask us to connect a server first. A failed
      // call (catch → {repositories:[]}) leaves this false so we don't show a Gerrit card pointlessly.
      const gerritConfiguredNow =
        Boolean(gerritRes) && gerritRes.gerrit_connection_required !== true && 'count' in gerritRes;
      setGerritConfigured(gerritConfiguredNow);

      setGithubRepos([...accessibleRepos, ...gerritRepos]);
      setGithubConnectionRequired(
        required && accessibleRepos.length === 0 && gerritRepos.length === 0
      );

      // Auto-sync: a user's accessible repos are linked automatically (their own per-user
      // connections) — no manual "add" needed. Only sync repos not already linked, so this is a
      // no-op on subsequent loads. Best-effort: failures here don't disrupt the page.
      const linkedNames = new Set(
        (response?.connections || []).map((c) => c.repo_full_name?.toLowerCase())
      );
      const toSync = accessibleRepos.filter(
        (r) => r.full_name && !linkedNames.has(r.full_name.toLowerCase())
      );
      // Gerrit: whenever a server is configured, run the sync — it both links the admin-enabled
      // projects the user can access AND prunes any gerrit connections that are no longer
      // enabled/accessible (server-side convergence). Run it even when nothing is linkable so stale
      // connections from a previous policy get cleaned up.
      const hasGerritWork = gerritConfiguredNow;
      if (toSync.length > 0 || hasGerritWork) {
        try {
          if (toSync.length > 0) {
            await pulseApi.syncGitConnectionsFromGitHubApp(
              toSync.map((r) => ({
                github_app_id: r.github_app_id,
                repo_full_name: r.full_name,
                repo_url: r.clone_url,
                default_branch: r.default_branch || 'main',
              }))
            );
          }
          if (hasGerritWork) {
            await pulseApi.syncGerritProjects(gerritEmailRef.current);
          }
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

  // applyGerritEmail records the Gerrit sign-in email the user typed, persists it, and reloads so the
  // picker fetches that identity's accessible projects (and auto-links them). Passing '' clears it.
  const applyGerritEmail = useCallback(
    (email) => {
      const trimmed = (email || '').trim();
      gerritEmailRef.current = trimmed;
      setGerritEmailState(trimmed);
      try {
        window.localStorage.setItem('pulse.gerritEmail', trimmed);
      } catch {
        /* ignore storage failures (private mode) */
      }
      return load();
    },
    [load]
  );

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
          repo_url: repo.clone_url || repo.repo_url,
          default_branch: repo.default_branch || 'main',
          review_enabled: true,
          fix_enabled: false,
        };
        // GitHub App repos link via the installation (no per-user token); OAuth repos carry an
        // app_connection_id; Gerrit projects link via the configured bot account. Each produces a
        // git_connection that fetches changes/PRs and surfaces them in the inbox.
        let connection;
        if (repo.source === 'gerrit') {
          connection = await pulseApi.createGitConnectionFromGerrit(payload);
        } else if (repo.source === 'github_app') {
          connection = await pulseApi.createGitConnectionFromGitHubApp({
            ...payload,
            github_app_id: repo.github_app_id,
          });
        } else {
          connection = await pulseApi.createGitConnectionFromAppConnection({
            ...payload,
            app_connection_id: repo.app_connection_id,
          });
        }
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
    gerritEmail,
    gerritStatus,
    gerritConfigured,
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
      applyGerritEmail,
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
