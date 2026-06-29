import { useCallback, useEffect, useState } from 'react';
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
import { isAdminUser, useAuthUser } from '@/hooks/use-auth';
import {
  fetchGitHubAppRepositories,
  getGitHubAppConfigs,
  removeGitHubApp,
  startGitHubAppManifest,
  submitGitHubAppManifest,
} from '@/lib/appConnections';

function handleGitHubAppRedirectResult() {
  const params = new URLSearchParams(window.location.search);
  const result = params.get('githubApp');

  if (result === 'created') toast.success('GitHub App created and stored');
  else if (result === 'installed') toast.success('GitHub App installed');
  else if (result === 'error') toast.error('GitHub App creation failed');

  if (!result) return;

  params.delete('githubApp');
  const next = `${window.location.pathname}${params.toString() ? `?${params}` : ''}`;
  window.history.replaceState({}, '', next);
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

// One installed-app row: shows status/actions + (when installed) its accessible repos.
function GitHubAppRow({ app, onRemoved }) {
  const [busy, setBusy] = useState(false);
  const [repos, setRepos] = useState(null);
  const [connectRequired, setConnectRequired] = useState(false);
  const [reposLoading, setReposLoading] = useState(false);
  const [reposError, setReposError] = useState('');

  const loadRepos = useCallback(async () => {
    if (!app.installed) return;
    setReposLoading(true);
    setReposError('');
    try {
      // The endpoint now returns the repos already filtered to the current user (admins see all)
      // plus a flag asking the user to connect GitHub when their access can't be determined.
      const { repositories, githubConnectionRequired } = await fetchGitHubAppRepositories(
        app.app_id
      );
      setRepos(repositories);
      setConnectRequired(githubConnectionRequired);
    } catch (err) {
      setRepos([]);
      setConnectRequired(false);
      setReposError(err?.response?.data?.error || err?.message || 'Could not list repositories');
    } finally {
      setReposLoading(false);
    }
  }, [app.app_id, app.installed]);

  useEffect(() => {
    loadRepos();
  }, [loadRepos]);

  const handleRemove = useCallback(async () => {
    setBusy(true);
    try {
      await removeGitHubApp(app.app_id);
      toast.success(`Removed ${app.app_name || app.app_slug}`);
      onRemoved();
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || 'Could not remove GitHub App');
      setBusy(false);
    }
  }, [app, onRemoved]);

  return (
    <div className="rounded-lg border border-border/70 bg-background p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-foreground">{app.app_name || app.app_slug}</span>
            {app.app_id ? (
              <span className="text-xs text-muted-foreground">App ID {app.app_id}</span>
            ) : null}
            {app.installed ? (
              <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600">
                <CheckCircle2 className="h-3 w-3" /> Installed
              </Badge>
            ) : (
              <Badge variant="outline">Not installed</Badge>
            )}
          </div>
        </div>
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
          <Button variant="outline" size="sm" disabled={busy} onClick={handleRemove}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            Remove
          </Button>
        </div>
      </div>

      {app.installed ? (
        <div className="mt-3 border-t border-border/60 pt-2">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-foreground">
              Accessible repositories
              {Array.isArray(repos) ? (
                <span className="text-muted-foreground"> ({repos.length})</span>
              ) : null}
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={reposLoading}
              onClick={loadRepos}
              className="h-7"
            >
              {reposLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCcw className="h-3.5 w-3.5" />
              )}
              Refresh
            </Button>
          </div>
          {reposError ? (
            <p className="text-xs text-destructive">{reposError}</p>
          ) : reposLoading && !repos ? (
            <p className="text-xs text-muted-foreground">Loading repositories…</p>
          ) : Array.isArray(repos) && repos.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {connectRequired
                ? 'Connect your GitHub account to see the repositories you have access to.'
                : 'No repositories yet — open “Install” and grant the app access to repositories.'}
            </p>
          ) : (
            <ul className="max-h-48 space-y-1 overflow-auto pr-1">
              {(repos || []).map((repo) => (
                <li
                  key={repo.full_name}
                  className="flex items-center justify-between rounded-md border border-border/50 px-3 py-1.5"
                >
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
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

// GitHub App (org-wide) management — supports MULTIPLE apps. Independent of the per-user OAuth App.
// Only administrators can manage GitHub Apps; regular users never see an admin-installed app here
// (they reach repositories they can access through the per-user repo picker in Pulse → Repositories).
export default function GitHubAppCard() {
  const user = useAuthUser();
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

  const handleCreate = useCallback(async () => {
    setBusy(true);
    try {
      const returnPath = `${window.location.pathname}${window.location.search}`;
      const params = await startGitHubAppManifest({ returnPath });
      submitGitHubAppManifest(params); // full-page navigation to github.com
    } catch (err) {
      toast.error(
        err?.response?.data?.error || err?.message || 'Could not start GitHub App creation'
      );
      setBusy(false);
    }
  }, []);

  // Hide GitHub App management entirely from non-admins (defense-in-depth; the backend also
  // restricts /github-app/config to admins + the app's installer).
  if (!isAdminUser(user)) return null;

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
