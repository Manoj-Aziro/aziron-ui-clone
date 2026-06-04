import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  Code2,
  Database,
  GitBranch,
  GitPullRequest,
  Gauge,
  Link2,
  Play,
  Plus,
  RefreshCcw,
  Search,
  Settings,
  ShieldCheck,
  Terminal,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { pulseApi, pulseIndexEventsUrl } from '@/services/pulseApiService';

const statusTone = {
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  running: 'bg-blue-50 text-blue-700 border-blue-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  new: 'bg-slate-100 text-slate-700 border-slate-200',
  queued: 'bg-blue-50 text-blue-700 border-blue-200',
};

const initialIncidentForm = {
  title: '',
  body: '',
  repo_full_name: '',
  html_url: '',
};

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

function StatusPill({ value }) {
  return (
    <span
      className={`rounded-full border px-2 py-0.5 text-xs ${statusTone[value] || statusTone.new}`}
    >
      {value || 'new'}
    </span>
  );
}

function Metric({ label, value, icon: Icon }) {
  return (
    <div className="rounded-lg border bg-background p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{label}</span>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className="mt-2 text-2xl font-semibold">{value ?? 0}</div>
    </div>
  );
}

export default function PulseDashboard() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState({});
  const [connections, setConnections] = useState([]);
  const [repoIntelligence, setRepoIntelligence] = useState([]);
  const [inbox, setInbox] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [indexingRepo, setIndexingRepo] = useState('');
  const [indexLogs, setIndexLogs] = useState({});
  const [openIndexLogs, setOpenIndexLogs] = useState({});
  const [incidentForm, setIncidentForm] = useState(initialIncidentForm);

  const appendIndexLog = (connectionId, event) => {
    setIndexLogs((current) => {
      const existing = current[connectionId] || [];
      return { ...current, [connectionId]: [...existing, event].slice(-200) };
    });
  };

  const load = async () => {
    setLoading(true);
    try {
      const [dash, inboxRes, sessionsRes, approvalsRes, connectionsRes, repoIntelRes] =
        await Promise.all([
          pulseApi.dashboard(),
          pulseApi.inbox({ status: 'open', limit: 25 }),
          pulseApi.sessions({ limit: 25 }),
          pulseApi.approvals({ status: 'pending', limit: 10 }),
          pulseApi.gitConnections(),
          pulseApi.repoIntelligence(),
        ]);
      setDashboard(dash || {});
      setInbox(inboxRes?.items || []);
      setSessions(sessionsRes?.sessions || []);
      setApprovals(approvalsRes?.approvals || []);
      setConnections(connectionsRes?.connections || []);
      setRepoIntelligence(repoIntelRes?.repositories || []);
    } catch (error) {
      toast.error(error.message || 'Failed to load Pulse');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const metrics = useMemo(
    () => [
      { label: 'Open Inbox', value: dashboard.inbox_open, icon: Activity },
      { label: 'Active Sessions', value: dashboard.active_sessions, icon: Gauge },
      { label: 'PR Reviews', value: dashboard.pr_reviews, icon: GitPullRequest },
      { label: 'RCAs', value: dashboard.rcas_completed, icon: ShieldCheck },
      { label: 'Fix Sessions', value: dashboard.fix_sessions, icon: Wrench },
      { label: 'Approvals', value: dashboard.pending_approvals, icon: AlertTriangle },
    ],
    [dashboard]
  );

  const repoMetrics = useMemo(() => {
    const readyRepos = repoIntelligence.filter((repo) => repo.status === 'ready').length;
    const linkedRepos = repoIntelligence.reduce((total, repo) => total + (repo.link_count || 0), 0);
    const totalSymbols = repoIntelligence.reduce((sum, repo) => sum + (repo.symbol_count || 0), 0);

    return [
      { label: 'Repositories', value: connections.length, icon: GitBranch },
      { label: 'Indexed Repos', value: readyRepos, icon: Database },
      { label: 'Repo Links', value: linkedRepos, icon: Link2 },
      { label: 'Indexed Symbols', value: totalSymbols.toLocaleString(), icon: Code2 },
    ];
  }, [connections.length, repoIntelligence]);

  const repoStatusByName = useMemo(
    () => new Map(repoIntelligence.map((repo) => [repo.repo_full_name?.toLowerCase(), repo])),
    [repoIntelligence]
  );

  const startFromInbox = async (item, type) => {
    try {
      const payload = {
        inbox_item_id: item.id,
        ...(type === 'pr_review' ? { force: true } : {}),
      };
      const session =
        type === 'pr_review'
          ? await pulseApi.startPRReview(payload)
          : type === 'rca'
            ? await pulseApi.startRCA(payload)
            : await pulseApi.startFix({
                ...payload,
                git_connection_id: item.git_connection_id || undefined,
                issue_url: item.html_url,
                repo_url: item.repo_url,
                provision_pod: Boolean(item.git_connection_id),
              });
      toast.success('Pulse session created');
      navigate(`/pulse/sessions/${session.id}`);
    } catch (error) {
      toast.error(error.message || 'Failed to start session');
    }
  };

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
      toast.success(`${connection.repo_full_name} index completed`);
      load();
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

  const decideApproval = async (id, action) => {
    try {
      if (action === 'approve') {
        await pulseApi.approve(id);
      } else {
        await pulseApi.reject(id);
      }
      toast.success(action === 'approve' ? 'Approved' : 'Rejected');
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to update approval');
    }
  };

  const createIncident = async (event) => {
    event.preventDefault();
    try {
      await pulseApi.createInboxItem({
        ...incidentForm,
        item_type: 'incident',
        labels: ['manual'],
      });
      toast.success('Incident added');
      setIncidentForm(initialIncidentForm);
      load();
    } catch (error) {
      toast.error(error.message || 'Failed to add incident');
    }
  };

  const updateIncident = (field, value) =>
    setIncidentForm((current) => ({ ...current, [field]: value }));

  return (
    <div className="flex min-h-full flex-col gap-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-normal">Aziron Pulse</h1>
          <p className="text-sm text-muted-foreground">
            Engineering AI operations for PR review, RCA, and fix sessions.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCcw className="h-4 w-4" />
            Refresh
          </Button>
          <Button variant="outline" asChild>
            <Link to="/pulse/settings">
              <Settings className="h-4 w-4" />
              Repos
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {metrics.map((metric) => (
          <Metric key={metric.label} {...metric} />
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {repoMetrics.map((metric) => (
          <Metric key={metric.label} {...metric} />
        ))}
      </div>

      <section className="rounded-lg border bg-background">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h2 className="text-base font-semibold">Connected Repositories</h2>
            <p className="text-xs text-muted-foreground">
              Repositories selected for PR review, RCA, and fix sessions
            </p>
          </div>
          <Badge variant="secondary">{connections.length}</Badge>
        </div>
        <div className="divide-y">
          {connections.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              No repositories linked to Pulse yet.
            </div>
          ) : (
            connections.slice(0, 6).map((connection) => {
              const repoStatus = repoStatusByName.get(connection.repo_full_name?.toLowerCase());
              const logs = indexLogs[connection.id] || [];
              const terminalOpen = Boolean(openIndexLogs[connection.id]);
              const indexing = indexingRepo === connection.id;
              return (
                <div key={connection.id} className="p-4">
                  <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <GitBranch className="h-4 w-4 text-muted-foreground" />
                        <div className="truncate text-sm font-medium">
                          {connection.repo_full_name}
                        </div>
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {connection.default_branch || 'main'} · review{' '}
                        {connection.review_enabled ? 'on' : 'off'} · fix{' '}
                        {connection.fix_enabled ? 'on' : 'off'}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <StatusPill value={repoStatus?.status || 'not indexed'} />
                      <span>files {repoStatus?.file_count || 0}</span>
                      <span>symbols {repoStatus?.symbol_count || 0}</span>
                      <span>links {repoStatus?.link_count || 0}</span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={indexing || repoStatus?.status === 'running'}
                        onClick={() => triggerIndex(connection)}
                      >
                        <RefreshCcw className={`h-4 w-4 ${indexing ? 'animate-spin' : ''}`} />
                        {indexing ? 'Indexing' : 'Index'}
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
        {connections.length > 6 ? (
          <div className="border-t px-4 py-3 text-xs text-muted-foreground">
            Showing 6 of {connections.length} repositories.
          </div>
        ) : null}
      </section>

      {/* Code Intelligence section */}
      <section className="rounded-lg border bg-background">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <Code2 className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-base font-semibold">Code Intelligence</h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('/pulse/code-search')}
            className="flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-muted"
          >
            <Search className="h-3.5 w-3.5" />
            Search code
          </button>
        </div>
        {repoIntelligence.length === 0 ? (
          <div className="border-t px-4 py-6 text-center text-xs text-muted-foreground">
            Index a repository above to enable semantic code search and cross-service impact analysis.
          </div>
        ) : (
          <div className="divide-y border-t">
            {repoIntelligence.map((repo) => (
              <div key={repo.git_connection_id || repo.repo_full_name} className="flex items-center justify-between px-4 py-2.5">
                <span className="text-sm font-medium">{repo.repo_full_name}</span>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground">
                    {(repo.file_count || 0).toLocaleString()} files · {(repo.symbol_count || 0).toLocaleString()} symbols
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-xs ${
                      repo.status === 'ready'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    {repo.status || 'pending'}
                  </span>
                  {repo.status === 'ready' && (
                    <button
                      type="button"
                      onClick={() => navigate(`/pulse/code-search?repo_id=${repo.repo_index_id}`)}
                      className="flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium transition-colors hover:bg-muted"
                    >
                      <Search className="h-3 w-3" />
                      Search
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-lg border bg-background p-4">
        <div className="mb-3 flex items-center gap-2">
          <Plus className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-base font-semibold">Manual Incident</h2>
        </div>
        <form className="grid gap-3 xl:grid-cols-[1fr_1fr_1fr_auto]" onSubmit={createIncident}>
          <Input
            value={incidentForm.title}
            onChange={(event) => updateIncident('title', event.target.value)}
            placeholder="Incident title"
            required
          />
          <Input
            value={incidentForm.repo_full_name}
            onChange={(event) => updateIncident('repo_full_name', event.target.value)}
            placeholder="org/repo"
          />
          <Input
            value={incidentForm.html_url}
            onChange={(event) => updateIncident('html_url', event.target.value)}
            placeholder="Source URL"
          />
          <Button type="submit">
            <Plus className="h-4 w-4" />
            Add
          </Button>
          <Textarea
            className="xl:col-span-4"
            value={incidentForm.body}
            onChange={(event) => updateIncident('body', event.target.value)}
            placeholder="Impact, symptoms, logs, or customer signal"
            rows={3}
          />
        </form>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(360px,0.65fr)]">
        <section className="rounded-lg border bg-background">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div>
              <h2 className="text-base font-semibold">Pulse Inbox</h2>
              <p className="text-xs text-muted-foreground">
                GitHub PRs, issues, and manual incidents
              </p>
            </div>
            <Badge variant="secondary">{inbox.length}</Badge>
          </div>
          <div className="divide-y">
            {inbox.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No inbox items yet.
              </div>
            ) : (
              inbox.map((item) => (
                <div key={item.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill value={item.status} />
                      <span className="text-xs uppercase text-muted-foreground">
                        {item.item_type}
                      </span>
                      {item.repo_full_name && (
                        <span className="text-xs text-muted-foreground">{item.repo_full_name}</span>
                      )}
                    </div>
                    <div className="mt-1 truncate text-sm font-medium">{item.title}</div>
                    {item.html_url && (
                      <a
                        className="text-xs text-primary underline-offset-4 hover:underline"
                        href={item.html_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open source item
                      </a>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {item.item_type === 'pull_request' && (
                      <Button size="sm" onClick={() => startFromInbox(item, 'pr_review')}>
                        <GitPullRequest className="h-4 w-4" />
                        Review
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => startFromInbox(item, 'rca')}>
                      <ShieldCheck className="h-4 w-4" />
                      RCA
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => startFromInbox(item, 'fix')}>
                      <Wrench className="h-4 w-4" />
                      Fix
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <div className="flex flex-col gap-4">
          <section className="rounded-lg border bg-background">
            <div className="border-b px-4 py-3">
              <h2 className="text-base font-semibold">Pending Approvals</h2>
            </div>
            <div className="divide-y">
              {approvals.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">No approvals pending.</div>
              ) : (
                approvals.map((approval) => (
                  <div key={approval.id} className="space-y-3 p-4">
                    <div>
                      <div className="text-sm font-medium">{approval.title}</div>
                      <div className="text-xs text-muted-foreground">{approval.approval_type}</div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => decideApproval(approval.id, 'approve')}>
                        <CheckCircle2 className="h-4 w-4" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => decideApproval(approval.id, 'reject')}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-lg border bg-background">
            <div className="border-b px-4 py-3">
              <h2 className="text-base font-semibold">Recent Sessions</h2>
            </div>
            <div className="divide-y">
              {sessions.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">No sessions started.</div>
              ) : (
                sessions.slice(0, 8).map((session) => (
                  <Link
                    key={session.id}
                    to={`/pulse/sessions/${session.id}`}
                    className="flex items-center justify-between gap-3 p-4 hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{session.title}</div>
                      <div className="text-xs text-muted-foreground">{session.session_type}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill value={session.status} />
                      <Play className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </Link>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
