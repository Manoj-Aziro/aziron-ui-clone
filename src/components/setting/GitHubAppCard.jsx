import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Lock,
  Plus,
  RefreshCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { FaGithub } from 'react-icons/fa';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  fetchGitHubAppRepositories,
  getGitHubAppConfigs,
  removeGitHubApp,
  startGitHubAppManifest,
  submitGitHubAppManifest,
} from '@/lib/appConnections';

const githubAppPropType = PropTypes.shape({
  app_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  app_name: PropTypes.string,
  app_slug: PropTypes.string,
  html_url: PropTypes.string,
  install_url: PropTypes.string,
  installed: PropTypes.bool,
});

const repositoryPropType = PropTypes.shape({
  default_branch: PropTypes.string,
  full_name: PropTypes.string.isRequired,
  html_url: PropTypes.string,
  private: PropTypes.bool,
});

const getCurrentLocationPath = () => `${globalThis.location.pathname}${globalThis.location.search}`;

const getRedirectCleanupPath = (params) => {
  const query = params.toString();
  return query ? `${globalThis.location.pathname}?${query}` : globalThis.location.pathname;
};

function handleGitHubAppRedirectResult() {
  const params = new URLSearchParams(globalThis.location.search);
  const result = params.get('githubApp');

  if (result === 'created') toast.success('GitHub App created and stored');
  else if (result === 'installed') toast.success('GitHub App installed');
  else if (result === 'error') toast.error('GitHub App creation failed');

  if (!result) return;

  params.delete('githubApp');
  globalThis.history.replaceState({}, '', getRedirectCleanupPath(params));
}

function GitHubAppList({ apps, loading, onRemoved }) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading GitHub Apps…
      </div>
    );
  }

  if (apps.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No GitHub Apps yet — click “Create GitHub App” to add one.
      </p>
    );
  }

  return apps.map((app) => <GitHubAppRow key={app.app_id} app={app} onRemoved={onRemoved} />);
}

GitHubAppList.propTypes = {
  apps: PropTypes.arrayOf(githubAppPropType).isRequired,
  loading: PropTypes.bool.isRequired,
  onRemoved: PropTypes.func.isRequired,
};

function GitHubAppStatusBadge({ installed }) {
  return installed ? (
    <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600">
      <CheckCircle2 className="h-3 w-3" /> Installed
    </Badge>
  ) : (
    <Badge variant="outline">Not installed</Badge>
  );
}

GitHubAppStatusBadge.propTypes = {
  installed: PropTypes.bool,
};

function GitHubAppActions({ app, busy, onRemove }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      {app.html_url ? (
        <Button asChild variant="outline" size="sm">
          <a href={app.html_url} target="_blank" rel="noreferrer">
            <ExternalLink className="h-4 w-4" /> View
          </a>
        </Button>
      ) : null}
      {app.install_url && !app.installed ? (
        <Button asChild variant="outline" size="sm">
          <a href={app.install_url} target="_blank" rel="noreferrer">
            Install
          </a>
        </Button>
      ) : null}
      <Button variant="outline" size="sm" disabled={busy} onClick={onRemove}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
        Remove
      </Button>
    </div>
  );
}

GitHubAppActions.propTypes = {
  app: githubAppPropType.isRequired,
  busy: PropTypes.bool.isRequired,
  onRemove: PropTypes.func.isRequired,
};

async function loadGitHubAppRepositories({
  appId,
  installed,
  setRepos,
  setReposLoading,
  setReposError,
}) {
  if (!installed) return;

  setReposLoading(true);
  setReposError('');
  try {
    // fetchGitHubAppRepositories returns { repositories, githubConnectionRequired };
    // the panel below renders the array, so unwrap it (an object here would throw on .map).
    const { repositories } = await fetchGitHubAppRepositories(appId);
    setRepos(repositories);
  } catch (err) {
    setRepos([]);
    setReposError(err?.response?.data?.error || err?.message || 'Could not list repositories');
  } finally {
    setReposLoading(false);
  }
}

async function removeGitHubAppConfig({ app, onRemoved, setBusy }) {
  setBusy(true);
  try {
    await removeGitHubApp(app.app_id);
    toast.success(`Removed ${app.app_name || app.app_slug}`);
    onRemoved();
  } catch (err) {
    toast.error(err?.response?.data?.error || err?.message || 'Could not remove GitHub App');
    setBusy(false);
  }
}

function GitHubAppRowTitle({ app }) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-foreground">{app.app_name || app.app_slug}</span>
        {app.app_id ? (
          <span className="text-xs text-muted-foreground">App ID {app.app_id}</span>
        ) : null}
        <GitHubAppStatusBadge installed={app.installed} />
      </div>
    </div>
  );
}

GitHubAppRowTitle.propTypes = {
  app: githubAppPropType.isRequired,
};

function RefreshIcon({ loading }) {
  return loading ? (
    <Loader2 className="h-3.5 w-3.5 animate-spin" />
  ) : (
    <RefreshCcw className="h-3.5 w-3.5" />
  );
}

RefreshIcon.propTypes = {
  loading: PropTypes.bool.isRequired,
};

function RepositoryCount({ repos }) {
  if (!Array.isArray(repos)) {
    return null;
  }

  return <span className="text-muted-foreground"> ({repos.length})</span>;
}

RepositoryCount.propTypes = {
  repos: PropTypes.arrayOf(repositoryPropType),
};

function RepositoryRow({ repo }) {
  return (
    <li className="flex items-center justify-between rounded-md border border-border/50 px-3 py-1.5">
      <a
        href={repo.html_url}
        target="_blank"
        rel="noreferrer"
        className="truncate font-mono text-xs hover:underline"
      >
        {repo.full_name}
      </a>
      <span className="flex items-center gap-2 text-muted-foreground">
        {repo.private ? <Lock className="h-3 w-3" /> : null}
        <span className="text-xs">{repo.default_branch}</span>
      </span>
    </li>
  );
}

RepositoryRow.propTypes = {
  repo: repositoryPropType.isRequired,
};

function RepositoryListContent({ repos, reposError, reposLoading }) {
  if (reposError) {
    return <p className="text-xs text-destructive">{reposError}</p>;
  }

  if (reposLoading && !repos) {
    return <p className="text-xs text-muted-foreground">Loading repositories…</p>;
  }

  if (Array.isArray(repos) && repos.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No repositories yet — open “Install” and grant the app access to repositories.
      </p>
    );
  }

  return (
    <ul className="max-h-48 space-y-1 overflow-auto pr-1">
      {(repos || []).map((repo) => (
        <RepositoryRow key={repo.full_name} repo={repo} />
      ))}
    </ul>
  );
}

RepositoryListContent.propTypes = {
  repos: PropTypes.arrayOf(repositoryPropType),
  reposError: PropTypes.string.isRequired,
  reposLoading: PropTypes.bool.isRequired,
};

function GitHubAppRepositoriesPanel({ app, loadRepos, repos, reposError, reposLoading }) {
  if (!app.installed) {
    return null;
  }

  return (
    <div className="mt-3 border-t border-border/60 pt-2">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium text-foreground">
          Accessible repositories
          <RepositoryCount repos={repos} />
        </span>
        <Button
          variant="ghost"
          size="sm"
          disabled={reposLoading}
          onClick={loadRepos}
          className="h-7"
        >
          <RefreshIcon loading={reposLoading} />
          Refresh
        </Button>
      </div>
      <RepositoryListContent repos={repos} reposError={reposError} reposLoading={reposLoading} />
    </div>
  );
}

GitHubAppRepositoriesPanel.propTypes = {
  app: githubAppPropType.isRequired,
  loadRepos: PropTypes.func.isRequired,
  repos: PropTypes.arrayOf(repositoryPropType),
  reposError: PropTypes.string.isRequired,
  reposLoading: PropTypes.bool.isRequired,
};

// One installed-app row: shows status/actions + (when installed) its accessible repos.
function GitHubAppRow({ app, onRemoved }) {
  const [busy, setBusy] = useState(false);
  const [repos, setRepos] = useState(null);
  const [reposLoading, setReposLoading] = useState(false);
  const [reposError, setReposError] = useState('');

  const loadRepos = useCallback(async () => {
    await loadGitHubAppRepositories({
      appId: app.app_id,
      installed: app.installed,
      setRepos,
      setReposLoading,
      setReposError,
    });
  }, [app.app_id, app.installed]);

  useEffect(() => {
    loadRepos();
  }, [loadRepos]);

  const handleRemove = useCallback(async () => {
    await removeGitHubAppConfig({ app, onRemoved, setBusy });
  }, [app, onRemoved]);

  return (
    <div className="rounded-lg border border-border/70 bg-background p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <GitHubAppRowTitle app={app} />
        <GitHubAppActions app={app} busy={busy} onRemove={handleRemove} />
      </div>

      <GitHubAppRepositoriesPanel
        app={app}
        loadRepos={loadRepos}
        repos={repos}
        reposError={reposError}
        reposLoading={reposLoading}
      />
    </div>
  );
}

// GitHub App (org-wide) management — supports MULTIPLE apps. Independent of the per-user OAuth App.
GitHubAppRow.propTypes = {
  app: githubAppPropType.isRequired,
  onRemoved: PropTypes.func.isRequired,
};
export default function GitHubAppCard() {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setApps(await getGitHubAppConfigs());
    } catch {
      setApps([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Surface the result of the manifest/install redirect, then clean the URL.
    handleGitHubAppRedirectResult();
    load();
  }, [load]);

  useEffect(() => {
    // handleCreate's submitGitHubAppManifest does a full-page navigation to github.com while
    // busy=true. The browser freezes this page's JS state into bfcache rather than unmounting it,
    // so hitting Back restores that frozen snapshot — busy stuck true, spinner stuck spinning —
    // instead of remounting the component. `pageshow` with `persisted:true` is the signal a page
    // came back from bfcache; reset busy and refresh so the button and app list reflect reality.
    const handlePageShow = (event) => {
      if (!event.persisted) return;
      setBusy(false);
      load();
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [load]);

  const handleCreate = useCallback(async () => {
    setBusy(true);
    try {
      const returnPath = getCurrentLocationPath();
      const params = await startGitHubAppManifest({ returnPath });
      submitGitHubAppManifest(params); // full-page navigation to github.com
    } catch (err) {
      toast.error(
        err?.response?.data?.error || err?.message || 'Could not start GitHub App creation'
      );
      setBusy(false);
    }
  }, []);

  return (
    <div className="rounded-lg border border-border/70 bg-muted/30 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="rounded-md border border-border/70 bg-background p-2">
            <FaGithub className="h-5 w-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-medium text-foreground">GitHub Apps</span>
              <Badge variant="secondary" className="gap-1">
                <ShieldCheck className="h-3 w-3" /> Org-wide
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Create and install one or more organization-wide GitHub Apps (different orgs/repos)
              for webhooks, PR reviews and installation-token automation. Independent of per-user
              OAuth.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button size="sm" disabled={busy} onClick={handleCreate}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Create GitHub App
          </Button>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <GitHubAppList apps={apps} loading={loading} onRemoved={load} />
      </div>
    </div>
  );
}
