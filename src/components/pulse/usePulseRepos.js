import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import {
  fetchAppConnections,
  fetchGitHubAppRepositories,
  fetchGitHubRepositories,
  getGitHubAppConfigs,
} from '@/lib/appConnections';
import { pulseApi, pulseIndexEventsUrl } from '@/services/pulseApiService';

import { GERRIT_EMAIL_STORAGE_KEY } from './gerritConstants';

const REPOS_QUERY_BASE_KEY = ['pulse', 'repos-picker'];
const reposQueryKey = (gerritEmail) => [...REPOS_QUERY_BASE_KEY, gerritEmail || ''];

// A repo's canonical identity across sources: GitHub App installs, personal OAuth connections, and
// Gerrit can all surface the same repo, and callers (the picker, the availability count) must treat
// those as one repo, not several.
export const repoIdentity = (repo) =>
  String(repo?.full_name || repo?.repo_full_name || '')
    .trim()
    .toLowerCase();

const repoSourceLabel = (repo) => {
  if (repo.source === 'github_app') {
    return repo.github_app_name ? `GitHub App · ${repo.github_app_name}` : 'GitHub App';
  }

  return repo.github_account_email || repo.github_account_name || 'OAuth account';
};

const repoSourceKey = (repo) =>
  [
    repo.source || 'repo',
    repo.github_app_id,
    repo.app_connection_id,
    repo.github_account_email,
    repoSourceLabel(repo),
  ]
    .filter(Boolean)
    .join(':');

const appendRepoSource = (sources, repo) => {
  const key = repoSourceKey(repo);
  if (sources.some((source) => source.key === key)) {
    return sources;
  }

  return [
    ...sources,
    {
      key,
      label: repoSourceLabel(repo),
      source: repo.source || 'repo',
    },
  ];
};

// Collapses githubRepos (the OAuth + GitHub App + Gerrit concatenation loadPickerData produces) down
// to one entry per unique repo identity, preferring the GitHub App copy (it carries the app_id
// linking needs) and recording every source it's reachable through. This is the single place that
// defines "how many distinct repos are available" — both the repo picker's cards and any summary
// count elsewhere must consume this, not re-derive their own dedupe.
export const groupAvailableRepos = (repos = []) => {
  const grouped = new Map();

  for (const repo of repos) {
    const key = repoIdentity(repo);
    if (!key) continue;

    const existing = grouped.get(key);
    const sourceOptions = appendRepoSource(existing?.sourceOptions || [], repo);

    if (!existing) {
      grouped.set(key, { ...repo, sourceOptions });
      continue;
    }

    if (repo.source === 'github_app' && existing.source !== 'github_app') {
      grouped.set(key, { ...repo, sourceOptions });
    } else {
      existing.sourceOptions = sourceOptions;
    }
  }

  return Array.from(grouped.values());
};

const EMPTY_PICKER_DATA = {
  connections: [],
  repoIntelligence: [],
  suggestions: [],
  packageDependencies: [],
  githubAccounts: [],
  githubRepos: [],
  githubConnectionRequired: false,
  gerritStatus: { accountRequired: false, runAsUnavailable: false },
  gerritConfigured: false,
  pulseError: '',
  githubError: '',
};

// Fetches everything the repo-linking picker needs — linked git connections, the App Connect
// GitHub account(s), the browseable GitHub repos, per-repo index intelligence, internal-link
// suggestions, package dependencies, and Gerrit projects. Read-only: this is the queryFn for the
// single `repos-picker` query, so it must not perform link/sync mutations (React Query can rerun
// it on invalidation, remount, or refetch, which would replay those mutations). Auto-linking runs
// separately, see `runAutoSync` below. Individual fetch failures are captured as
// pulseError/githubError instead of thrown, so a partial outage still renders whatever loaded.
async function loadPickerData(gerritEmail) {
  let pulseError = '';
  let githubError = '';

  const pulsePromise = Promise.all([
    pulseApi.gitConnections(),
    pulseApi.repoIntelligence(),
    pulseApi.repoSuggestions({ status: 'pending', limit: 25 }),
    pulseApi.packageDependencies({ limit: 100 }),
  ]).catch((error) => {
    pulseError = error.message || 'Failed to load Pulse repositories';
    return [{ connections: [] }, { repositories: [] }, { suggestions: [] }, { dependencies: [] }];
  });

  const accountsPromise = fetchAppConnections().catch((error) => {
    githubError = error.message || 'Failed to load GitHub accounts';
    return [];
  });

  const [[connectionsRes, intelligenceRes, suggestionsRes, dependenciesRes], accounts] =
    await Promise.all([pulsePromise, accountsPromise]);

  const githubAccounts = (accounts || []).filter(
    (c) => c.provider === 'github' && c.status === 'active'
  );

  // GitHub repos come from two sources: per-user OAuth connections AND installed GitHub Apps
  // (many). GitHub App repos work without any OAuth account (installation-token based); each is
  // tagged with the app it belongs to so linking can pick the right installation.
  const appReposPromise = getGitHubAppConfigs()
    .then((appList) =>
      Promise.all(
        (appList || [])
          .filter((a) => a.installed)
          .map((a) =>
            fetchGitHubAppRepositories(a.app_id)
              .then(({ repositories }) =>
                (repositories || []).map((r) => ({
                  ...r,
                  source: 'github_app',
                  github_app_id: a.app_id,
                  github_app_name: a.app_name || a.app_slug,
                }))
              )
              .catch(() => [])
          )
      ).then((lists) => lists.flat())
    )
    .catch(() => []);

  let oauthRepos = [];
  if (githubAccounts.length > 0) {
    try {
      const results = await Promise.all(
        githubAccounts.map((c) =>
          fetchGitHubRepositories(c.id)
            .then((repos) =>
              (repos || []).map((r) => ({
                ...r,
                app_connection_id: r.app_connection_id || c.id,
                github_account_email: c.account_email,
                github_account_name: c.account_name || c.account_email,
              }))
            )
            .catch(() => [])
        )
      );
      oauthRepos = results.flat().map((r) => ({ ...r, source: 'oauth' }));
    } catch (error) {
      githubError = error.message || 'Failed to load repositories from GitHub';
    }
  }
  const appRepos = await appReposPromise;

  // Gerrit projects from the configured server are offered in the SAME picker (source='gerrit'),
  // exactly like the GitHub-App repos. Best-effort: a missing/unreachable Gerrit config just
  // yields no Gerrit rows and never blocks the GitHub picker.
  const gerritRes = await pulseApi.gerritProjects(gerritEmail).catch(() => ({ repositories: [] }));
  const gerritRepos = (gerritRes?.repositories || []).map((r) => ({ ...r, source: 'gerrit' }));
  const gerritStatus = {
    accountRequired: Boolean(gerritRes?.gerrit_account_required),
    runAsUnavailable: Boolean(gerritRes?.gerrit_runas_unavailable),
  };
  // Configured = the picker call succeeded and didn't ask us to connect a server first. A failed
  // call (catch → {repositories:[]}) leaves this false so we don't show a Gerrit card pointlessly.
  const gerritConfigured =
    Boolean(gerritRes) && gerritRes.gerrit_connection_required !== true && 'count' in gerritRes;

  // One picker list for every source: OAuth repos, GitHub App repos, and Gerrit projects.
  const githubRepos = [...oauthRepos, ...appRepos, ...gerritRepos];
  const githubConnectionRequired =
    githubAccounts.length === 0 && appRepos.length === 0 && gerritRepos.length === 0;

  const connections = connectionsRes?.connections || [];

  return {
    connections,
    repoIntelligence: intelligenceRes?.repositories || [],
    suggestions: suggestionsRes?.suggestions || [],
    packageDependencies: dependenciesRes?.dependencies || [],
    githubAccounts,
    githubRepos,
    githubConnectionRequired,
    gerritStatus,
    gerritConfigured,
    pulseError,
    githubError,
  };
}

// Auto-sync: a user's accessible GitHub App repos AND enabled Gerrit projects are linked
// automatically (their own per-user connections) — no manual "add" needed. Only sync repos not
// already linked, so this is a no-op once they're linked. Best-effort: failures don't disrupt the
// page. Gerrit sync also prunes connections no longer enabled/accessible (server-side
// convergence), so it's called whenever a server is configured even if nothing new is linkable.
// Deliberately kept out of loadPickerData/queryFn — see the caller in usePulseRepos for why.
async function runAutoSync({ appRepos, connections, gerritConfigured, gerritEmail }) {
  const linkedNames = new Set(connections.map((c) => c.repo_full_name?.toLowerCase()));
  const toSync = appRepos.filter((r) => r.full_name && !linkedNames.has(r.full_name.toLowerCase()));
  if (toSync.length === 0 && !gerritConfigured) return null;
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
    if (gerritConfigured) {
      await pulseApi.syncGerritProjects(gerritEmail);
    }
    const refreshed = await pulseApi.gitConnections().catch(() => null);
    return refreshed?.connections || null;
  } catch {
    return null;
  }
}

// usePulseRepos is the single source of truth for Pulse repository management — linked git
// connections, the App Connect GitHub account(s), the browseable GitHub repos, per-repo index
// intelligence, and internal-link suggestions — plus the actions to link/unlink/index/sync a repo
// and decide a suggestion. It powers the Settings → Repositories panel (the repo-linking UI was
// moved here from the dashboard sheet). Backed by a single TanStack Query (`repos-picker`, keyed by
// the active Gerrit email) so switching tabs/remounting reuses cached data instead of refetching.
export function usePulseRepos() {
  const queryClient = useQueryClient();
  const indexSourcesRef = useRef(new Map());
  const [indexLog, setIndexLog] = useState({});
  const [importingRepo, setImportingRepo] = useState('');
  const [indexingRepo, setIndexingRepo] = useState('');
  const [unlinkingRepo, setUnlinkingRepo] = useState('');
  const [bulkUnlinkingIds, setBulkUnlinkingIds] = useState([]);
  const [syncingRepo, setSyncingRepo] = useState('');
  // Explicit, user-facing reloads (unlink, decide-suggestion, manual refresh) surface as `loading`
  // so the full skeleton shows; the two background reloads (index-stream close, import fallback)
  // invalidate the cache without flipping this, so they refresh quietly like the old showLoading:false.
  const [refreshing, setRefreshing] = useState(false);
  // The Gerrit email the user typed on the integrations page (their Gerrit sign-in identity, often
  // different from their Pulse/SSO email). Persisted so it survives reloads and the auto-sync keeps
  // surfacing their repos.
  const [gerritEmail, setGerritEmailState] = useState(() => {
    try {
      return window.localStorage.getItem(GERRIT_EMAIL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const queryKey = reposQueryKey(gerritEmail);
  const pickerQuery = useQuery({
    queryKey,
    queryFn: () => loadPickerData(gerritEmail),
  });

  useEffect(() => {
    if (pickerQuery.isError) {
      toast.error(pickerQuery.error?.message || 'Failed to load repositories');
    }
  }, [pickerQuery.isError, pickerQuery.error]);

  // Runs auto-sync once per actual fetch of this query, not on every render/rerun of queryFn.
  // Guarded on dataUpdatedAt (rather than e.g. a boolean) so an explicit refresh/backgroundRefresh
  // — which produces a new dataUpdatedAt — is still allowed to sync again (Gerrit's prune needs
  // that), while our own setQueryData patch below (which preserves the prior dataUpdatedAt) does not
  // re-trigger this effect and double-fire the mutation.
  const autoSyncedAtRef = useRef(undefined);
  useEffect(() => {
    if (!pickerQuery.isSuccess) return;
    if (autoSyncedAtRef.current === pickerQuery.dataUpdatedAt) return;
    autoSyncedAtRef.current = pickerQuery.dataUpdatedAt;

    const snapshot = pickerQuery.data;
    const appRepos = snapshot.githubRepos.filter((r) => r.source === 'github_app');
    runAutoSync({
      appRepos,
      connections: snapshot.connections,
      gerritConfigured: snapshot.gerritConfigured,
      gerritEmail,
    }).then((connections) => {
      if (!connections) return;
      queryClient.setQueryData(
        queryKey,
        (current) => (current ? { ...current, connections } : current),
        { updatedAt: pickerQuery.dataUpdatedAt }
      );
    });
  }, [
    pickerQuery.isSuccess,
    pickerQuery.dataUpdatedAt,
    pickerQuery.data,
    gerritEmail,
    queryClient,
    queryKey,
  ]);

  const data = pickerQuery.data || EMPTY_PICKER_DATA;
  const loading = pickerQuery.isPending || refreshing;

  const noteIndex = (connectionId, event) =>
    setIndexLog((current) => ({ ...current, [connectionId]: event }));

  // Foreground reload: shows the full skeleton (matches the old load({showLoading: true})).
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await queryClient.refetchQueries({ queryKey, exact: true });
    } finally {
      setRefreshing(false);
    }
  }, [queryClient, queryKey]);

  // Background reload: refetches quietly, without flipping `loading` (old load({showLoading: false})).
  const backgroundRefresh = useCallback(
    () => queryClient.invalidateQueries({ queryKey, exact: true }),
    [queryClient, queryKey]
  );

  // applyGerritEmail records the Gerrit sign-in email the user typed, persists it, and switches the
  // query key so the picker fetches that identity's accessible projects (and auto-links them).
  // Passing '' clears it.
  const applyGerritEmail = useCallback(
    (email) => {
      const trimmed = (email || '').trim();
      setGerritEmailState(trimmed);
      try {
        window.localStorage.setItem(GERRIT_EMAIL_STORAGE_KEY, trimmed);
      } catch {
        /* ignore storage failures (private mode) */
      }
      return queryClient.fetchQuery({
        queryKey: reposQueryKey(trimmed),
        queryFn: () => loadPickerData(trimmed),
      });
    },
    [queryClient]
  );

  useEffect(() => {
    const sources = indexSourcesRef.current;
    return () => {
      sources.forEach((s) => s.close());
      sources.clear();
    };
  }, []);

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
          window.setTimeout(() => backgroundRefresh(), 600);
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
        window.setTimeout(() => backgroundRefresh(), 600);
      }
    },
    [backgroundRefresh]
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
        const createdConnection =
          connection?.connection || connection?.git_connection || connection;
        toast.success(`${repo.full_name} added to Pulse`);
        if (createdConnection?.id) {
          const normalizedConnection = {
            ...createdConnection,
            repo_full_name: createdConnection.repo_full_name || repo.full_name,
            default_branch: createdConnection.default_branch || repo.default_branch || 'main',
            review_enabled: createdConnection.review_enabled ?? true,
            fix_enabled: createdConnection.fix_enabled ?? false,
          };
          queryClient.setQueryData(queryKey, (current) => {
            const base = current || EMPTY_PICKER_DATA;
            if (base.connections.some((item) => item.id === normalizedConnection.id)) {
              return base;
            }
            return { ...base, connections: [normalizedConnection, ...base.connections] };
          });
          noteIndex(normalizedConnection.id, {
            step: 'queue',
            status: 'running',
            message: 'Indexing queued',
          });
          void followIndex(normalizedConnection.id);
        } else {
          void backgroundRefresh();
        }
      } catch (error) {
        toast.error(error.message || 'Failed to add repository');
      } finally {
        setImportingRepo('');
      }
    },
    [backgroundRefresh, followIndex, queryClient, queryKey]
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
        await refresh();
      } catch (error) {
        toast.error(error.message || 'Failed to unlink repository');
      } finally {
        setUnlinkingRepo('');
      }
    },
    [refresh]
  );

  const bulkUnlinkRepositories = useCallback(
    async (ids) => {
      if (!ids.length) return;
      setBulkUnlinkingIds(ids);
      try {
        for (const id of ids) {
          indexSourcesRef.current.get(id)?.close();
          indexSourcesRef.current.delete(id);
        }
        await pulseApi.bulkUnlinkGitConnections(ids);
        toast.success(
          `${ids.length} ${ids.length === 1 ? 'repository' : 'repositories'} unlinked from Pulse`
        );
        await refresh();
      } catch (error) {
        toast.error(error.message || 'Failed to unlink repositories');
      } finally {
        setBulkUnlinkingIds([]);
      }
    },
    [refresh]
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
        await refresh();
      } catch (error) {
        toast.error(error.message || 'Failed to update suggestion');
      }
    },
    [refresh]
  );

  const updateConnectionBranch = useCallback(
    (connectionId, branch) => {
      queryClient.setQueryData(queryKey, (current) => {
        const base = current || EMPTY_PICKER_DATA;
        return {
          ...base,
          connections: base.connections.map((c) =>
            c.id === connectionId ? { ...c, default_branch: branch } : c
          ),
        };
      });
    },
    [queryClient, queryKey]
  );

  // Reflects a persisted per-repo capability toggle (review/rca/fix) back into local state after the
  // PATCH succeeds. patch is e.g. { fix_enabled: true }. Works for any connection (OAuth or GitHub App).
  const updateConnectionToggle = useCallback(
    (connectionId, patch) => {
      queryClient.setQueryData(queryKey, (current) => {
        const base = current || EMPTY_PICKER_DATA;
        return {
          ...base,
          connections: base.connections.map((c) =>
            c.id === connectionId ? { ...c, ...patch } : c
          ),
        };
      });
    },
    [queryClient, queryKey]
  );

  const intelligenceByRepo = useMemo(
    () => new Map(data.repoIntelligence.map((item) => [item.repo_full_name?.toLowerCase(), item])),
    [data.repoIntelligence]
  );
  const connectionByRepo = useMemo(
    () => new Map(data.connections.map((c) => [c.repo_full_name?.toLowerCase(), c])),
    [data.connections]
  );

  // The same repo can be reachable through more than one source (a GitHub App install and a
  // personal OAuth connection both seeing "org/repo"), so both the picker's cards and the
  // available-repo count key off this one deduped list — never data.githubRepos.length directly.
  const availableRepos = useMemo(() => groupAvailableRepos(data.githubRepos), [data.githubRepos]);

  const counts = useMemo(() => {
    const indexed = data.repoIntelligence.filter((r) => r.status === 'ready').length;
    return {
      linked: data.connections.length,
      available: availableRepos.length,
      indexed,
      pending: data.suggestions.length,
    };
  }, [data.connections, availableRepos, data.repoIntelligence, data.suggestions]);

  return {
    loading,
    connections: data.connections,
    githubAccounts: data.githubAccounts,
    githubRepos: data.githubRepos,
    availableRepos,
    githubConnectionRequired: data.githubConnectionRequired,
    gerritEmail,
    gerritStatus: data.gerritStatus,
    gerritConfigured: data.gerritConfigured,
    repoIntelligence: data.repoIntelligence,
    suggestions: data.suggestions,
    packageDependencies: data.packageDependencies,
    errors: { pulse: data.pulseError, github: data.githubError },
    counts,
    intelligenceByRepo,
    connectionByRepo,
    indexLog,
    busy: {
      importing: importingRepo,
      unlinking: unlinkingRepo,
      bulkUnlinking: bulkUnlinkingIds,
      indexing: indexingRepo,
      syncing: syncingRepo,
    },
    actions: {
      refresh,
      applyGerritEmail,
      importRepository,
      unlinkRepository,
      bulkUnlinkRepositories,
      triggerIndex,
      syncRepo,
      decideSuggestion,
      updateConnectionBranch,
      updateConnectionToggle,
    },
  };
}
