import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Archive,
  Bell,
  Bug,
  Cable,
  Check,
  CheckCircle2,
  CircleDashed,
  Cpu,
  Database,
  Flame,
  FolderGit2,
  Gauge,
  GitBranch,
  GitCompare,
  GitFork,
  GitMerge,
  Github,
  KeyRound,
  Layers,
  Lock,
  PackageCheck,
  Plug,
  Plus,
  RefreshCw,
  Save,
  Search,
  Server,
  ServerCog,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  ToggleRight,
  UserPlus,
  Users,
  Webhook,
} from 'lucide-react';

import { FlowTileIcon } from '@/components/icons/flow-tile-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { startGitHubConnection } from '@/lib/appConnections';
import { pulseApi } from '@/services/pulseApiService';
import { usePulseRepos } from '@/components/pulse/usePulseRepos';
import PulseRepositoriesPanel from '@/components/pulse/PulseRepositoriesPanel';
import GitHubAppCard from '@/components/setting/GitHubAppCard';
import GerritConfigCard from '@/components/setting/GerritConfigCard';
import { isAdminUser, useAuthUser } from '@/hooks/use-auth';

const TABS = [
  { id: 'connections', label: 'Connections', icon: Plug },
  { id: 'repositories', label: 'Repositories', icon: GitBranch },
  { id: 'projects', label: 'Projects', icon: FolderGit2 },
  { id: 'risk', label: 'Risk budget', icon: SlidersHorizontal },
  { id: 'rollout', label: 'Rollout mode', icon: ToggleRight },
  { id: 'runtime', label: 'Runtime', icon: ServerCog },
  { id: 'pipeline', label: 'Pipeline', icon: FlowTileIcon },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'governance', label: 'Governance', icon: ShieldCheck },
  { id: 'team', label: 'Team & access', icon: KeyRound },
];

const CONNECTIONS = [
  {
    name: 'GitHub',
    icon: Github,
    status: 'connected',
    tone: 'emerald',
    detail: 'org/MsysTechnologies - 16 repos - checks + PR identity - diff base..head',
    meta: 'App Connect connected-app token - no PAT - OAuth auto-refresh',
  },
  {
    name: 'Jenkins',
    icon: Server,
    status: 'connected - read',
    tone: 'emerald',
    detail: 'Aziron/PR_Pipelines/aziron-ui - v2.541.2 - Generic Webhook Trigger',
    meta: 'wfapi/describe + artifact API - correlate by SHA',
  },
  {
    name: 'Jira',
    icon: GitMerge,
    status: 'connected',
    tone: 'emerald',
    detail: 'project SIG - flake quarantine + regression links',
    meta: 'App Connect service token',
  },
  {
    name: 'Bug tracker',
    icon: Bug,
    status: 'not configured',
    tone: 'amber',
    detail: 'Escaped-defect ledger sink',
    meta: 'optional',
  },
];

const STATUS_TONE = {
  emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  blue: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  slate: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
};

// Cross-repo role tones mirror the Fleet page so the live posture reads consistently.
const ROLE_TONE = {
  hub: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  provider: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  consumer: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  leaf: 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
};

const PULSE_TABLE_SCROLL = 'max-h-[min(56vh,34rem)] overflow-auto';
const PULSE_TABLE_HEAD =
  'sticky top-0 z-10 bg-muted/70 text-left text-xs uppercase text-muted-foreground shadow-[0_1px_0_hsl(var(--border)),0_8px_18px_-18px_hsl(var(--foreground))] backdrop-blur supports-[backdrop-filter]:bg-muted/80';
const CONNECTION_ROW_GRID =
  'md:grid md:grid-cols-[16rem_minmax(22rem,1fr)_8.5rem] md:items-stretch';

function ToneBadge({ tone = 'slate', children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold',
        STATUS_TONE[tone] || STATUS_TONE.slate
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

function PanelCard({ icon: Icon, title, action, children, className }) {
  return (
    <section className={cn('overflow-hidden rounded-xl border bg-card shadow-sm', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex items-center gap-2">
          {Icon ? <Icon className="h-4 w-4 text-muted-foreground" /> : null}
          <h2 className="text-sm font-semibold">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function DataTile({ icon: Icon, label, value, detail, tone }) {
  return (
    <div className="rounded-lg border bg-background p-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        <Icon className={cn('h-4 w-4', tone)} />
        {label}
      </div>
      <div className="mt-2 text-lg font-semibold tracking-tight">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{detail}</div>
    </div>
  );
}

function DataTileSkeleton() {
  return (
    <div className="rounded-lg border bg-background p-3">
      <div className="flex items-center gap-2">
        <Skeleton className="h-4 w-4 rounded" />
        <Skeleton className="h-3 w-24" />
      </div>
      <Skeleton className="mt-3 h-5 w-28" />
      <Skeleton className="mt-2 h-3 w-36" />
    </div>
  );
}

function ConnectionRowSkeleton() {
  return (
    <div className={CONNECTION_ROW_GRID}>
      <div className="bg-muted/25 px-4 py-3 md:flex md:items-center md:bg-transparent md:pr-3">
        <div className="flex min-w-0 items-start gap-3">
          <Skeleton className="h-10 w-10 rounded-lg" />
          <div className="min-w-0 space-y-2">
            <Skeleton className="h-4 w-24" />
            <div className="flex gap-1.5">
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-5 w-10 rounded-md" />
            </div>
          </div>
        </div>
      </div>
      <div className="space-y-2 px-4 py-3 md:flex md:min-w-0 md:flex-col md:justify-center md:border-l md:pl-4">
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-2/3" />
      </div>
      <div className="flex justify-end bg-muted/15 px-4 py-2.5 md:items-center md:bg-transparent md:pl-3">
        <Skeleton className="h-8 w-24 rounded-md" />
      </div>
    </div>
  );
}

function ProjectRepoSkeleton() {
  return (
    <div>
      <div className="border-b bg-muted/25 px-4 py-3">
        <div className="flex min-w-0 items-start gap-3">
          <Skeleton className="h-9 w-9 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 px-4 py-3 md:hidden">
        <Skeleton className="h-12 rounded-md" />
        <Skeleton className="h-12 rounded-md" />
      </div>
    </div>
  );
}

function BridgeRowSkeleton() {
  return (
    <div>
      <div className="border-b bg-muted/25 px-4 py-3">
        <div className="flex min-w-0 items-start gap-3">
          <Skeleton className="h-9 w-9 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3 w-56 max-w-full" />
          </div>
        </div>
      </div>
      <div className="flex justify-end bg-muted/15 px-4 py-2.5">
        <Skeleton className="h-5 w-24 rounded-full" />
      </div>
    </div>
  );
}

function SettingsPanelSkeleton() {
  return (
    <div className="space-y-4">
      <PanelCard
        icon={CircleDashed}
        title="Loading settings"
        action={<Skeleton className="h-5 w-16 rounded-full" />}
      >
        <div className="border-b px-4 py-3">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="mt-2 h-3 w-2/3" />
        </div>
        <div className="divide-y">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index}>
              <div className="border-b bg-muted/25 px-4 py-3">
                <div className="flex items-start gap-3">
                  <Skeleton className="h-8 w-8 rounded-lg" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-3/4" />
                  </div>
                </div>
              </div>
              <div className="flex justify-end bg-muted/15 px-4 py-2.5">
                <Skeleton className="h-8 w-28 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      </PanelCard>
    </div>
  );
}

function DisabledAction({ children, variant = 'outline', size = 'sm', title, className }) {
  return (
    <Button
      variant={variant}
      size={size}
      disabled
      title={title || 'Pending backend integration'}
      className={cn('cursor-not-allowed opacity-45', className)}
    >
      {children}
    </Button>
  );
}

function ConnectionsPanel() {
  const navigate = useNavigate();
  const { githubAccounts, counts, loading } = usePulseRepos();
  const [connecting, setConnecting] = useState(false);
  const githubConnected = githubAccounts.length > 0;
  const githubAccount = githubAccounts[0];
  // GitHub App management is admin-only; non-admins never see the org-wide app panel.
  const isAdmin = isAdminUser(useAuthUser());

  const connectGitHub = async () => {
    setConnecting(true);
    try {
      const url = await startGitHubConnection({ returnPath: '/pulse/settings/repositories' });
      window.location.href = url;
    } catch {
      setConnecting(false);
    }
  };

  // GitHub is live (App Connect); the others are informational until their config APIs land.
  const rows = [
    {
      name: 'GitHub',
      icon: Github,
      live: true,
      status: loading ? 'checking…' : githubConnected ? 'connected' : 'not configured',
      tone: githubConnected ? 'emerald' : 'amber',
      detail: githubConnected
        ? `${counts.linked} repo${counts.linked === 1 ? '' : 's'} linked · ${counts.indexed} indexed · ${counts.available} available`
        : 'Connect a GitHub account via App Connect to link repositories',
      meta: githubConnected
        ? `${githubAccount?.account_email || 'github'} · App Connect OAuth · per-user repo access`
        : 'optional · org source of truth',
      action: githubConnected ? 'manage' : 'connect',
    },
    ...CONNECTIONS.filter((c) => c.name !== 'GitHub').map((c) => ({ ...c, live: false })),
  ];

  return (
    <div className="space-y-4">
      <PanelCard
        icon={Plug}
        title="Connections"
        action={
          // Admins connect repositories via the GitHub App (below), not the per-user OAuth flow.
          !isAdmin ? (
            <Button
              size="sm"
              onClick={connectGitHub}
              disabled={connecting}
              className="h-8 px-2.5 text-xs"
            >
              {connecting ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Add connection
            </Button>
          ) : null
        }
      >
        <div className="border-b px-4 py-3 text-xs leading-relaxed text-muted-foreground">
          Credentials resolve through Aziron App Connect using the pulse-service M2M token. Pulse
          stores no raw secrets. GitHub is the source of truth; Jenkins and GitHub Actions are
          optional trigger and artifact bridges. Selected tests execute on Pulse-leased k8s runtime.
        </div>
        <div className="divide-y">
          {loading ? (
            <>
              <ConnectionRowSkeleton />
              <ConnectionRowSkeleton />
            </>
          ) : (
            rows.map((connection) => {
              const Icon = connection.icon;
              const actionNode =
                connection.name === 'GitHub' ? (
                  connection.action === 'manage' ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate('/pulse/settings/repositories')}
                      className="h-7 px-2 text-[11px] md:text-[11px]"
                    >
                      Manage repos
                    </Button>
                  ) : !isAdmin ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={connectGitHub}
                      disabled={connecting}
                      className="h-7 px-2 text-[11px] md:text-[11px]"
                    >
                      Connect
                    </Button>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">via GitHub App</span>
                  )
                ) : (
                  <DisabledAction
                    title="Connection management for this provider needs its App Connect settings API."
                    className="h-7 px-2 text-[11px] md:text-[11px]"
                  >
                    {connection.status === 'not configured' ? 'Connect' : 'Manage'}
                  </DisabledAction>
                );

              return (
                <div
                  key={connection.name}
                  className={cn(CONNECTION_ROW_GRID, 'transition-colors md:hover:bg-muted/25')}
                >
                  <div className="bg-muted/25 px-4 py-3 md:flex md:items-center md:bg-transparent md:pr-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold leading-5">{connection.name}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <ToneBadge tone={connection.tone}>{connection.status}</ToneBadge>
                          {connection.live ? (
                            <Badge
                              variant="outline"
                              className="rounded-md bg-background text-[10px]"
                            >
                              live
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="px-4 py-3 md:flex md:min-w-0 md:flex-col md:justify-center md:border-l md:pl-4">
                    <div className="max-w-3xl space-y-1">
                      <div className="text-xs leading-relaxed text-muted-foreground">
                        {connection.detail}
                      </div>
                      <div className="text-[11px] leading-relaxed text-muted-foreground/75">
                        {connection.meta}
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end bg-muted/15 px-4 py-2.5 md:items-center md:bg-transparent md:pl-3 md:pr-4">
                    {actionNode}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </PanelCard>

      {/* GitHub App (org-wide, installation-token) management — admin-only. Self-contained:
          create/install/remove apps and list their repos. The per-user OAuth flow above is
          untouched and remains available to everyone. */}
      {isAdmin ? (
        <PanelCard
          icon={Github}
          title="GitHub App"
          action={
            <Badge variant="outline" className="gap-1 text-[10px]">
              installation token
            </Badge>
          }
        >
          <div className="border-b px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            Connect an organization-wide GitHub App for webhooks, PR reviews and installation-token
            automation — no per-user PAT or OAuth login required. This is independent of the
            per-user GitHub App Connect above; you can use either or both.
          </div>
          <div className="p-4">
            <GitHubAppCard />
          </div>
        </PanelCard>
      ) : null}

      {isAdmin ? (
        <PanelCard
          icon={Server}
          title="Gerrit"
          action={
            <Badge variant="outline" className="gap-1 text-[10px]">
              bot account
            </Badge>
          }
        >
          <div className="border-b px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            Connect a Gerrit server with a bot account for change reviews, webhooks and automation.
          </div>
          <div className="p-4">
            <GerritConfigCard />
          </div>
        </PanelCard>
      ) : null}

      <PanelCard
        icon={GitCompare}
        title="Code intelligence"
        action={
          <Badge variant="secondary" className="gap-1">
            shared with Pulse
          </Badge>
        }
      >
        <div className="border-b px-4 py-3 text-xs leading-relaxed text-muted-foreground">
          Symbol-level diff and impact analysis come from the aziron-pulse code-intelligence engine.
          One AST snapshot per repo and commit SHA is built once and reused by review, RCA, and test
          selection.
        </div>
        <div className="grid sm:grid-cols-2 xl:grid-cols-3">
          {[
            [Cpu, 'Engine', 'aziron-pulse - IndexRepository()'],
            [GitCompare, 'Impact API', 'GET /repos/{id}/code/impact?symbols='],
            [Database, 'Snapshot', '1 per repo/commit SHA - cached + reused'],
            [Target, 'Returns', 'ImpactedFiles - CallerSymbols - RiskLevel'],
            [KeyRound, 'Diff token', 'App Connect connected-app - M2M - no PAT'],
            [Check, 'Method', 'pure-Go AST / tree-sitter - delta indexed'],
          ].map(([Icon, label, value]) => (
            <div key={label} className="border-b border-r p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                <Icon className="h-4 w-4" />
                {label}
              </div>
              <div className="mt-2 text-sm font-semibold">{value}</div>
            </div>
          ))}
        </div>
      </PanelCard>
    </div>
  );
}

// Short repo name from a fully-qualified "org/repo" fleet identifier.
function shortRepo(name) {
  if (!name) return name;
  const idx = name.lastIndexOf('/');
  return idx >= 0 ? name.slice(idx + 1) : name;
}

function ProjectRepoCard({ repo }) {
  const cr = repo.cross_repo || {};
  const statusDot =
    repo.status === 'ready'
      ? 'bg-emerald-500'
      : repo.status === 'failed'
        ? 'bg-red-500'
        : 'bg-muted-foreground/40';

  return (
    <div>
      <div className="border-b bg-muted/25 px-4 py-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground">
            <FolderGit2 className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="break-words text-sm font-semibold leading-5">
              {shortRepo(repo.repo)}
            </div>
            <div className="mt-1 break-words text-xs text-muted-foreground">{repo.branch}</div>
          </div>
        </div>
      </div>
      <div className="space-y-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium">
            <span className={cn('h-1.5 w-1.5 rounded-full', statusDot)} />
            {repo.status}
          </span>
          {cr.role ? (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold',
                ROLE_TONE[cr.role] || ROLE_TONE.leaf
              )}
            >
              <GitFork className="h-3 w-3" />
              {cr.role}
            </span>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-md border bg-background px-2 py-1.5">
            <div className="text-sm font-semibold tabular-nums leading-none">{repo.files}</div>
            <div className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
              Files
            </div>
          </div>
          <div className="rounded-md border bg-background px-2 py-1.5">
            <div className="text-sm font-semibold tabular-nums leading-none">{repo.symbols}</div>
            <div className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
              Symbols
            </div>
          </div>
        </div>
      </div>
      <div className="flex justify-end bg-muted/15 px-4 py-2.5">
        <DisabledAction
          className="h-8 px-2.5 text-xs"
          title="Per-project rollout configuration is read-only until the project settings API lands."
        >
          Configure
        </DisabledAction>
      </div>
    </div>
  );
}

function ProjectsPanel() {
  const [query, setQuery] = useState('');
  const [fleet, setFleet] = useState(null);
  const [loadingFleet, setLoadingFleet] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingFleet(true);
      try {
        const res = await pulseApi.fleet();
        if (!cancelled) setFleet(res);
      } catch {
        if (!cancelled) setFleet(null);
      } finally {
        if (!cancelled) setLoadingFleet(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Live path: render the real per-repo index posture from the fleet API. Fall back to the labelled
  // sample model only when the API is unavailable, so projects never read as fabricated live config.
  const live = !!fleet;
  const liveRepos = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (fleet?.repos || []).filter(
      (r) =>
        !q || `${r.repo} ${r.branch || ''} ${r.cross_repo?.role || ''}`.toLowerCase().includes(q)
    );
  }, [fleet, query]);

  return (
    <div className="space-y-4">
      <PanelCard
        icon={FolderGit2}
        title="Projects"
        action={
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <div className="relative hidden sm:block">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filter projects"
                className="h-9 w-56 pl-8"
              />
            </div>
            <DisabledAction
              variant="default"
              className="h-8 w-full px-2.5 text-xs sm:w-auto"
              title="Project onboarding is pending the Pulse project configuration API."
            >
              <Plus className="h-4 w-4" />
              Add project
            </DisabledAction>
          </div>
        }
      >
        {loadingFleet ? (
          <>
            <div className="space-y-3 border-b px-4 py-3">
              <div className="flex items-start gap-2">
                <Skeleton className="mt-0.5 h-4 w-4 rounded" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
                <Skeleton className="h-5 w-28 rounded-md" />
              </div>
              <Skeleton className="h-9 w-full sm:hidden" />
            </div>
            <div className="divide-y">
              {Array.from({ length: 4 }).map((_, index) => (
                <ProjectRepoSkeleton key={index} />
              ))}
            </div>
            <div className="border-t px-4 py-3">
              <Skeleton className="h-3 w-48" />
            </div>
          </>
        ) : live ? (
          <>
            <div className="space-y-3 border-b px-4 py-3">
              <div className="flex flex-wrap items-start gap-2 text-xs text-muted-foreground">
                <Layers className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1">
                  Live index posture from the Pulse fleet. Files, symbols, and cross-repo role read
                  from each repo&apos;s AST snapshot.
                </span>
                <Badge variant="secondary" className="rounded-md text-[10px]">
                  {fleet.repos_indexed} indexed · {fleet.repos_total} linked
                </Badge>
              </div>
              <div className="relative sm:hidden">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter projects"
                  className="h-9 pl-8"
                />
              </div>
            </div>
            <div className="divide-y md:hidden">
              {liveRepos.map((repo, i) => (
                <ProjectRepoCard key={`${repo.repo}-${i}`} repo={repo} />
              ))}
            </div>
            <div className={cn('hidden md:block', PULSE_TABLE_SCROLL)}>
              <table className="w-full text-sm">
                <thead className={PULSE_TABLE_HEAD}>
                  <tr className="border-b">
                    <th className="px-4 py-2">Repository</th>
                    <th className="px-4 py-2">Index</th>
                    <th className="px-4 py-2 text-right">Files</th>
                    <th className="px-4 py-2 text-right">Symbols</th>
                    <th className="px-4 py-2">Cross-repo role</th>
                    <th className="px-4 py-2 text-right" />
                  </tr>
                </thead>
                <tbody>
                  {liveRepos.map((repo, i) => {
                    const cr = repo.cross_repo || {};
                    return (
                      <tr
                        key={`${repo.repo}-${i}`}
                        className="border-b last:border-0 hover:bg-muted/40"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold">{shortRepo(repo.repo)}</div>
                          <div className="text-xs text-muted-foreground">{repo.branch}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5 text-xs">
                            <span
                              className={cn(
                                'h-1.5 w-1.5 rounded-full',
                                repo.status === 'ready'
                                  ? 'bg-emerald-500'
                                  : repo.status === 'failed'
                                    ? 'bg-red-500'
                                    : 'bg-muted-foreground/40'
                              )}
                            />
                            {repo.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{repo.files}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{repo.symbols}</td>
                        <td className="px-4 py-3">
                          {cr.role ? (
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold',
                                ROLE_TONE[cr.role] || ROLE_TONE.leaf
                              )}
                            >
                              <GitFork className="h-3 w-3" />
                              {cr.role}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <DisabledAction title="Per-project rollout configuration is read-only until the project settings API lands.">
                            Configure
                          </DisabledAction>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {liveRepos.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No repositories match this filter.
              </div>
            ) : null}
            <div className="border-t px-4 py-3 text-xs text-muted-foreground">
              {fleet.repos_indexed} of {fleet.repos_total} linked repositories indexed
            </div>
          </>
        ) : (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium">Live fleet unavailable</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Per-repo index posture loads from the fleet API — no sample data is shown.
            </p>
          </div>
        )}
      </PanelCard>

      <PanelCard icon={Plus} title="Add project">
        <div className="grid gap-4 p-4 md:grid-cols-3">
          {[
            ['1 - Repository', 'aziron-keka', '11 repos not yet onboarded'],
            ['2 - CI job', 'Aziron/PR_Pipelines/...', 'Auto-discovered from Jenkins on save'],
            ['3 - Initial mode', 'shadow (observe only)', 'Recommended: start in shadow'],
          ].map(([label, value, help]) => (
            <label key={label} className="grid gap-1.5">
              <span className="text-xs font-semibold uppercase text-muted-foreground">{label}</span>
              <Input value={value} readOnly />
              <span className="text-xs text-muted-foreground">{help}</span>
            </label>
          ))}
        </div>
        <div className="flex flex-col justify-end gap-2 border-t bg-muted/15 px-4 py-3 sm:flex-row">
          <DisabledAction
            className="h-8 px-2.5 text-xs"
            title="No draft project form is active in the integrated UI yet."
          >
            Cancel
          </DisabledAction>
          <DisabledAction
            variant="default"
            className="h-8 px-2.5 text-xs"
            title="Project onboarding is pending the Pulse project configuration API."
          >
            <Check className="h-4 w-4" />
            Onboard project
          </DisabledAction>
        </div>
      </PanelCard>
    </div>
  );
}

function RiskPanel({ settings, onPatch }) {
  const cut = settings?.risk_budget?.cut_line ?? 8;
  const setCut = (v) => onPatch?.('risk_budget', { ...(settings?.risk_budget || {}), cut_line: v });
  const selected = Math.max(1, Math.round(8 - (cut / 100) * 14));
  const tia = Math.max(4, Math.round(28 - (cut / 100) * 40));
  const skipped = Math.max(0, 100 - selected - tia);
  const profiles = [
    ['merge-gate', '0.08', '90s', '~3% of suite', 'on', '2 files'],
    ['main', '0.04', '240s', '~8% of suite', 'on', '9 files'],
    ['release', '0.00', 'full', '100%', 'n/a', '325 files'],
  ];
  const budgetMix = [
    ['Selected', `${selected}%`, 'bg-primary'],
    ['File-TIA reach', `${tia}%`, 'bg-blue-500'],
    ['Skipped', `${skipped}%`, 'bg-muted-foreground/30'],
  ];

  return (
    <div className="space-y-4">
      <PanelCard
        icon={SlidersHorizontal}
        title="Risk budget"
        action={<ToneBadge tone="amber">WIP</ToneBadge>}
      >
        <div className="border-b px-4 py-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Pulse selects tests above the cut-line until the budget is spent, then stitches coverage
            so the Sonar new-code coverage gate remains satisfied.
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground/75">
            The per-branch profile is an illustrative reference. Only the merge-gate cut-line slider
            is persisted.
          </p>
        </div>
        <div className="divide-y pointer-events-none select-none opacity-60 md:hidden">
          {profiles.map(([branch, pFail, budget, max, stitch, median]) => (
            <div key={branch}>
              <div className="border-b bg-muted/25 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-semibold">{branch}</div>
                  <Badge variant="outline" className="rounded-md bg-background text-[10px]">
                    cut {pFail}
                  </Badge>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 px-4 py-3">
                {[
                  ['Time budget', budget],
                  ['Max select', max],
                  ['Coverage stitch', stitch],
                  ['Median select', median],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-md border bg-background px-2 py-1.5">
                    <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      {label}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-foreground">{value}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div
          className={cn(
            'pointer-events-none hidden select-none opacity-60 md:block',
            PULSE_TABLE_SCROLL
          )}
        >
          <table className="w-full text-sm">
            <thead className={PULSE_TABLE_HEAD}>
              <tr className="border-b">
                <th className="px-4 py-2">Branch class</th>
                <th className="px-4 py-2">Cut-line</th>
                <th className="px-4 py-2">Time budget</th>
                <th className="px-4 py-2">Max select</th>
                <th className="px-4 py-2">Coverage stitch</th>
                <th className="px-4 py-2 text-right">Median select</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map(([branch, pFail, budget, max, stitch, median]) => (
                <tr key={branch} className="border-b last:border-0">
                  <td className="px-4 py-3 font-semibold">{branch}</td>
                  <td className="px-4 py-3 tabular-nums">{pFail}</td>
                  <td className="px-4 py-3 text-muted-foreground">{budget}</td>
                  <td className="px-4 py-3 text-muted-foreground">{max}</td>
                  <td className="px-4 py-3">{stitch}</td>
                  <td className="px-4 py-3 text-right text-muted-foreground">{median}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>

      <PanelCard icon={Gauge} title="merge-gate cut-line">
        <div className="space-y-4 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-semibold">P(fail) threshold</div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                Higher thresholds select fewer tests before coverage stitch fills the gap.
              </div>
            </div>
            <span className="rounded-md border bg-background px-2 py-1 text-sm font-semibold tabular-nums">
              {(cut / 100).toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="50"
            value={cut}
            onChange={(event) => setCut(Number(event.target.value))}
            className="w-full accent-primary"
          />
          <div className="flex h-2 overflow-hidden rounded-full bg-muted">
            <span className="bg-primary" style={{ width: `${selected}%` }} />
            <span className="bg-blue-500" style={{ width: `${tia}%` }} />
            <span className="bg-muted-foreground/30" style={{ width: `${skipped}%` }} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {budgetMix.map(([label, value, color]) => (
              <div key={label} className="rounded-md border bg-background px-2 py-1.5">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                  <span className={cn('h-1.5 w-1.5 rounded-full', color)} />
                  {label}
                </div>
                <div className="mt-1 text-sm font-semibold tabular-nums">{value}</div>
              </div>
            ))}
          </div>
        </div>
      </PanelCard>
    </div>
  );
}

const ROLLOUT_DEFAULTS = {
  'aziron-ui': 'shadow',
  'Aziron (server)': 'enforce',
  'aziron-pulse': 'advisory',
  'aziron-mcp': 'shadow',
  'aziron-canvas': 'shadow',
};

function RolloutPanel({ settings, onPatch }) {
  const modes = { ...ROLLOUT_DEFAULTS, ...(settings?.rollout || {}) };
  const setMode = (repo, mode) =>
    onPatch?.('rollout', { ...(settings?.rollout || {}), [repo]: mode });
  const modeTone = {
    shadow: 'bg-card text-foreground shadow-sm',
    advisory: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
    enforce: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  };
  const MODE_NOTES = {
    shadow: 'shadow - observes only, no selection posted',
    advisory: 'advisory - selection posted, full suite still runs',
    enforce: 'enforce - Pulse selection is the build source of truth',
  };
  const rows = Object.keys(modes).map((repo) => [
    repo,
    MODE_NOTES[modes[repo]] || MODE_NOTES.shadow,
  ]);
  // Illustrative readiness rubric for the enforce gate; not wired to live telemetry yet.
  const checklist = [
    ['Standing-failure cleanup', 'no suites failing every run on the target branch'],
    ['e2e collection fix', 'Playwright specs collected by their own runner, not vitest'],
    ['Sonar gate passing on selected set', 'coverage stitch keeps new-code coverage satisfied'],
    ['Faulty-change recall target met', 'shadow replay agrees with the full suite'],
    ['Advisory soak complete', 'selection vs full-suite agreement tracked over the soak window'],
  ];

  return (
    <div className="space-y-4">
      <PanelCard
        icon={ToggleRight}
        title="Rollout mode"
        action={
          <span className="text-xs text-muted-foreground">shadow to advisory to enforce</span>
        }
      >
        <div className="border-b px-4 py-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Shadow observes, advisory posts selection while full suite still runs, and enforce makes
            Pulse selection the build source of truth.
          </p>
        </div>
        <div className="divide-y md:hidden">
          {rows.map(([repo, note]) => (
            <div key={repo}>
              <div className="border-b bg-muted/25 px-4 py-3">
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="break-words text-sm font-semibold leading-5">{repo}</div>
                    <div className="mt-1 text-xs leading-relaxed text-muted-foreground">{note}</div>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase',
                      modeTone[modes[repo]] || modeTone.shadow
                    )}
                  >
                    {modes[repo] || 'shadow'}
                  </span>
                </div>
              </div>
              <div className="bg-muted/15 px-4 py-2.5">
                <div className="grid grid-cols-3 rounded-lg border bg-background p-1">
                  {['shadow', 'advisory', 'enforce'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setMode(repo, mode)}
                      title={`Set ${repo} rollout mode to ${mode}`}
                      className={cn(
                        'rounded-md px-2 py-1.5 text-xs font-semibold transition',
                        modes[repo] === mode
                          ? modeTone[mode] || modeTone.shadow
                          : 'text-muted-foreground/60 hover:bg-muted hover:text-foreground'
                      )}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className={cn('hidden md:block', PULSE_TABLE_SCROLL)}>
          <table className="w-full text-sm">
            <thead className={PULSE_TABLE_HEAD}>
              <tr className="border-b">
                <th className="px-4 py-2">Repository</th>
                <th className="px-4 py-2">Current mode</th>
                <th className="px-4 py-2">Behavior</th>
                <th className="px-4 py-2 text-right">Set mode</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([repo, note]) => (
                <tr key={repo} className="border-b last:border-0 hover:bg-muted/40">
                  <td className="px-4 py-3 font-semibold">{repo}</td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase',
                        modeTone[modes[repo]] || modeTone.shadow
                      )}
                    >
                      {modes[repo] || 'shadow'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{note}</td>
                  <td className="px-4 py-3">
                    <div className="ml-auto grid w-72 grid-cols-3 rounded-lg border bg-background p-1">
                      {['shadow', 'advisory', 'enforce'].map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setMode(repo, mode)}
                          title={`Set ${repo} rollout mode to ${mode}`}
                          className={cn(
                            'rounded-md px-2 py-1.5 text-xs font-semibold transition',
                            modes[repo] === mode
                              ? modeTone[mode] || modeTone.shadow
                              : 'text-muted-foreground/60 hover:bg-muted hover:text-foreground'
                          )}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>

      <PanelCard
        icon={CheckCircle2}
        title="enforce promotion checklist"
        action={<ToneBadge tone="amber">WIP</ToneBadge>}
      >
        <div className="border-b px-4 py-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            The criteria a repo should clear before flipping to enforce. Live per-repo readiness is
            not wired yet, so these render as a static rubric rather than checked-off state.
          </p>
        </div>
        <div className="divide-y pointer-events-none select-none opacity-60 md:hidden">
          {checklist.map(([title, detail]) => (
            <div key={title}>
              <div className="bg-muted/25 px-4 py-3">
                <div className="flex items-start gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground">
                    <CircleDashed className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold leading-5">{title}</div>
                    <div className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {detail}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="pointer-events-none hidden select-none grid-cols-2 gap-px bg-border opacity-60 md:grid">
          {checklist.map(([title, detail]) => (
            <div key={title} className="bg-card p-4">
              <div className="flex items-start gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground">
                  <CircleDashed className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold leading-5">{title}</div>
                  <div className="mt-1 text-xs leading-relaxed text-muted-foreground">{detail}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </PanelCard>
    </div>
  );
}

function RuntimePanel() {
  const [fleet, setFleet] = useState(null);
  const [loadingFleet, setLoadingFleet] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingFleet(true);
      try {
        const res = await pulseApi.fleet();
        if (!cancelled) setFleet(res);
      } catch {
        if (!cancelled) setFleet(null);
      } finally {
        if (!cancelled) setLoadingFleet(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Live warm-pool posture + real lease config, all from the fleet API. `jobs` per runner is the
  // AUTHORITATIVE busy count (running sessions claimed by the runner), not the runner's self-reported
  // cache — so the ready/busy split reflects what is actually executing. Capacity + runtime config come
  // straight from the backend (RunnerPoolService env); nothing on this card is fabricated anymore.
  const runners = fleet?.runners || [];
  const cap = fleet?.capacity || {};
  const cfg = fleet?.runtime || {};
  const bridges = fleet?.bridges || [];
  const runnersLive = typeof fleet?.runners_live === 'number' ? fleet.runners_live : runners.length;
  const slotsTotal = cap.slots_total ?? runners.reduce((a, r) => a + (r.max_jobs || 0), 0);
  const slotsBusy = cap.slots_busy ?? runners.reduce((a, r) => a + (r.jobs || 0), 0);
  const slotsFree = cap.slots_free ?? Math.max(slotsTotal - slotsBusy, 0);
  const runnersReady =
    cap.runners_ready ?? runners.filter((r) => r.status === 'ready' && !r.jobs).length;
  const runnersBusy = cap.runners_busy ?? runners.filter((r) => (r.jobs || 0) > 0).length;
  const fleetLive = !!fleet && runnersLive > 0;
  // Slots-per-runner, only when uniform across the pool (so "N runners × M each = total" reads true);
  // null for a mixed pool, where we show the total without the misleading multiplier.
  const perRunnerSet = new Set(runners.map((r) => r.max_jobs || 0));
  const perRunner = perRunnerSet.size === 1 ? [...perRunnerSet][0] : null;
  // Render seconds as a compact duration; null when the backend didn't wire that knob.
  const fmtDur = (s) => (s == null ? null : s % 60 === 0 && s >= 60 ? `${s / 60}m` : `${s}s`);
  const leaseTtl = fmtDur(cfg.lease_ttl_s);
  const staleAfter = fmtDur(cfg.stale_after_s);
  const heartbeat = fmtDur(cfg.heartbeat_s);

  return (
    <div className="space-y-4">
      <PanelCard
        icon={ServerCog}
        title="k8s runtime"
        action={
          loadingFleet ? (
            <ToneBadge tone="slate">checking warm pool…</ToneBadge>
          ) : fleetLive ? (
            <ToneBadge tone="emerald">{runnersLive} runners live</ToneBadge>
          ) : (
            <ToneBadge tone="amber">warm pool unreachable</ToneBadge>
          )
        }
      >
        <div className="border-b px-4 py-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Pulse owns the test run: it leases a pod from the warm pool, checks out the ref, runs
            the selected suites, captures artifacts, and signs the report.
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground/75">
            Jenkins and GitHub Actions can trigger or forward artifacts, but they are not the
            execution source of truth.
          </p>
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
          {loadingFleet ? (
            Array.from({ length: 4 }).map((_, index) => <DataTileSkeleton key={index} />)
          ) : (
            <>
              <DataTile
                icon={Flame}
                label="Warm pool"
                value={
                  fleetLive ? `${slotsFree} free slot${slotsFree === 1 ? '' : 's'}` : 'unavailable'
                }
                detail={
                  fleetLive
                    ? `${slotsBusy} in use · ${slotsTotal} total slots`
                    : 'fleet API unreachable'
                }
              />
              <DataTile
                icon={RefreshCw}
                label="Lease recovery"
                value="on"
                detail={
                  staleAfter
                    ? `reclaim ${staleAfter} stale → down · lease ${leaseTtl || '—'}`
                    : 'orphan reclaim of stale runners + lease requeue'
                }
              />
              <DataTile
                icon={Cpu}
                label="Runners"
                value={
                  fleetLive ? `${runnersLive} runner${runnersLive === 1 ? '' : 's'}` : 'unavailable'
                }
                detail={
                  fleetLive
                    ? `${runnersReady} ready · ${runnersBusy} busy${perRunner ? ` · ${perRunner} slots each` : ''}`
                    : 'no live runners'
                }
              />
              <DataTile
                icon={PackageCheck}
                label="Heartbeat"
                value={heartbeat || '—'}
                detail={heartbeat ? 'runner report cadence' : 'cadence not reported'}
              />
            </>
          )}
        </div>
      </PanelCard>

      <PanelCard
        icon={PackageCheck}
        title="Artifact capture"
        action={<ToneBadge tone="amber">WIP</ToneBadge>}
      >
        <div className="grid pointer-events-none select-none opacity-60 sm:grid-cols-2 xl:grid-cols-3">
          {[
            ['JUnit XML', 'per-suite results - 30d retention'],
            ['Coverage', 'LCOV + Cobertura - stitched'],
            ['Playwright traces', 'on retry only - 7d retention'],
            ['Screenshots', 'on failure - 7d retention'],
            ['Raw logs', 'per-stage - streamed live'],
            ['Signed report', 'Auditor attestation - immutable'],
          ].map(([name, detail]) => (
            <div key={name} className="border-b p-4 sm:border-r">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold leading-5">{name}</div>
                  <div className="mt-1 text-xs leading-relaxed text-muted-foreground">{detail}</div>
                </div>
                <ToneBadge tone="slate">policy</ToneBadge>
              </div>
            </div>
          ))}
        </div>
      </PanelCard>

      <PanelCard
        icon={Cable}
        title="Execution bridges"
        action={
          <span className="text-xs text-muted-foreground">optional - Pulse still owns the run</span>
        }
      >
        <div className="divide-y md:hidden">
          {loadingFleet
            ? Array.from({ length: 2 }).map((_, index) => <BridgeRowSkeleton key={index} />)
            : (bridges.length
                ? bridges
                : [
                    {
                      key: 'github',
                      name: 'GitHub',
                      status: loadingFleet ? 'checking…' : 'unknown',
                      configured: false,
                      detail: 'fleet API unreachable',
                    },
                  ]
              ).map((b) => {
                const Icon = b.key === 'jenkins' ? Server : Github;
                return (
                  <div key={b.key || b.name}>
                    <div className="border-b bg-muted/25 px-4 py-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold leading-5">{b.name}</div>
                          <div className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {b.detail}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex justify-end bg-muted/15 px-4 py-2.5">
                      <ToneBadge tone={b.configured ? 'emerald' : 'slate'}>
                        {b.status || (b.configured ? 'connected' : 'not configured')}
                      </ToneBadge>
                    </div>
                  </div>
                );
              })}
        </div>
        <div className="hidden divide-y md:block">
          {loadingFleet
            ? Array.from({ length: 2 }).map((_, index) => (
                <div
                  key={index}
                  className="grid grid-cols-[minmax(16rem,0.65fr)_minmax(0,1fr)_10rem] items-center"
                >
                  <div className="flex items-center gap-3 px-4 py-3">
                    <Skeleton className="h-9 w-9 rounded-lg" />
                    <Skeleton className="h-4 w-28" />
                  </div>
                  <div className="border-l px-4 py-3">
                    <Skeleton className="h-3 w-full" />
                  </div>
                  <div className="flex justify-end px-4 py-3">
                    <Skeleton className="h-5 w-24 rounded-full" />
                  </div>
                </div>
              ))
            : (bridges.length
                ? bridges
                : [
                    {
                      key: 'github',
                      name: 'GitHub',
                      status: loadingFleet ? 'checking…' : 'unknown',
                      configured: false,
                      detail: 'fleet API unreachable',
                    },
                  ]
              ).map((b) => {
                const Icon = b.key === 'jenkins' ? Server : Github;
                return (
                  <div
                    key={b.key || b.name}
                    className="grid grid-cols-[minmax(16rem,0.65fr)_minmax(0,1fr)_10rem] items-center hover:bg-muted/40"
                  >
                    <div className="flex min-w-0 items-center gap-3 px-4 py-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="truncate text-sm font-semibold leading-5">{b.name}</div>
                    </div>
                    <div className="min-w-0 border-l px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                      {b.detail}
                    </div>
                    <div className="flex justify-end px-4 py-3">
                      <ToneBadge tone={b.configured ? 'emerald' : 'slate'}>
                        {b.status || (b.configured ? 'connected' : 'not configured')}
                      </ToneBadge>
                    </div>
                  </div>
                );
              })}
        </div>
      </PanelCard>
    </div>
  );
}

// SignalChain stages keyed to match the backend settings blob (settings.signalchain_models[key]).
const SIGNALCHAIN_STAGES = [
  ['impact_analyst', 1, 'Impact Analyst', 'symbol diff -> impacted modules'],
  ['risk_oracle', 2, 'Risk Oracle', 'predict P(fail) per candidate test'],
  ['selector', 3, 'Selector / Runner', 'cut-line + risk budget + cache'],
  ['flake_judge', 4, 'Flake Judge', 'classify failures and quarantine flakes'],
  ['auditor', 5, 'Auditor', 'attest retained coverage and sign run'],
];
// Curated picker options. The chain default (and backend fallback) is claude-sonnet-4-6.
const SIGNALCHAIN_DEFAULT_MODEL = 'claude-sonnet-4-6';
// Per-stage best-reasoning defaults — mirror of the backend stageDefaultModel map so the Pipeline
// page shows the same default the dispatcher will use when no tenant override is set. Reasoning-heavy
// stages default to Opus 4.8; the deterministic Selector keeps the lighter default (no LLM call).
const SIGNALCHAIN_STAGE_DEFAULTS = {
  impact_analyst: 'claude-opus-4-8',
  risk_oracle: 'claude-opus-4-8',
  selector: 'claude-sonnet-4-6',
  flake_judge: 'claude-opus-4-8',
  auditor: 'claude-opus-4-8',
};
const SIGNALCHAIN_MODEL_OPTIONS = [
  'claude-opus-4-8',
  'claude-sonnet-4-6',
  'claude-haiku-4-5',
  'gpt-5.5',
  'gpt-5.4',
  'gpt-5.4-nano',
];

function ModelSelect({ value, options, onValueChange, label, className }) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger
        className={cn('h-9 justify-between text-xs', className)}
        showChevron
        aria-label={label}
      >
        <SelectValue>{value}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((model) => (
          <SelectItem key={model} value={model}>
            <span className="text-xs">{model}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function SignalStageCard({
  stageKey,
  number,
  stage,
  role,
  current,
  options,
  custom,
  onModelChange,
}) {
  return (
    <div>
      <div className="border-b bg-muted/25 px-4 py-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
            {number}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold leading-5">{stage}</div>
            <div className="mt-1 text-xs leading-relaxed text-muted-foreground">{role}</div>
          </div>
          <Badge variant="outline" className="rounded-md bg-background text-[10px]">
            {custom ? 'custom' : 'default'}
          </Badge>
        </div>
      </div>
      <div className="space-y-1 px-4 py-3">
        <label className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Model
        </label>
        <ModelSelect
          value={current}
          options={options}
          onValueChange={(model) => onModelChange(stageKey, model)}
          label={`${stage} model`}
        />
      </div>
    </div>
  );
}

function PipelinePanel({ settings, onPatch }) {
  const stageModels = settings?.signalchain_models || {};
  const setModel = (stageKey, model) =>
    onPatch?.('signalchain_models', { ...stageModels, [stageKey]: model });
  const stages = SIGNALCHAIN_STAGES.map(([key, number, stage, role]) => {
    const current =
      stageModels[key] || SIGNALCHAIN_STAGE_DEFAULTS[key] || SIGNALCHAIN_DEFAULT_MODEL;
    const options = SIGNALCHAIN_MODEL_OPTIONS.includes(current)
      ? SIGNALCHAIN_MODEL_OPTIONS
      : [current, ...SIGNALCHAIN_MODEL_OPTIONS];
    return { key, number, stage, role, current, options, custom: Boolean(stageModels[key]) };
  });

  return (
    <div className="space-y-4">
      <PanelCard
        icon={FlowTileIcon}
        title="SignalChain"
        action={<span className="text-xs text-muted-foreground">5-agent selection pipeline</span>}
      >
        <div className="border-b px-4 py-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Runs through warm-pool/FusionX runners. Model per stage is configurable and saved to
            your tenant settings.
          </p>
        </div>
        <div className="divide-y md:hidden">
          {stages.map(({ key, number, stage, role, current, options, custom }) => (
            <SignalStageCard
              key={key}
              stageKey={key}
              number={number}
              stage={stage}
              role={role}
              current={current}
              options={options}
              custom={custom}
              onModelChange={setModel}
            />
          ))}
        </div>
        <div className={cn('hidden md:block', PULSE_TABLE_SCROLL)}>
          <table className="w-full text-sm">
            <thead className={PULSE_TABLE_HEAD}>
              <tr className="border-b">
                <th className="px-4 py-2">#</th>
                <th className="px-4 py-2">Stage</th>
                <th className="px-4 py-2">Role</th>
                <th className="px-4 py-2">Model</th>
                <th className="px-4 py-2 text-right" />
              </tr>
            </thead>
            <tbody>
              {stages.map(({ key, number, stage, role, current, options, custom }) => {
                return (
                  <tr key={key} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
                        {number}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold">{stage}</td>
                    <td className="px-4 py-3 text-muted-foreground">{role}</td>
                    <td className="px-4 py-3">
                      <ModelSelect
                        value={current}
                        options={options}
                        onValueChange={(model) => setModel(key, model)}
                        label={`${stage} model`}
                        className="w-56"
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="text-xs text-muted-foreground">
                        {custom ? 'custom' : 'default'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </PanelCard>

      <PanelCard icon={Target} title="Selection engine">
        <div className="grid sm:grid-cols-2 xl:grid-cols-3">
          {[
            [GitCompare, 'Selection signal', 'symbol diff + P(fail)'],
            [Database, 'Cache', 'content-addressed'],
            [Target, 'file-TIA baseline', '~28% of suite'],
            [SlidersHorizontal, 'Pulse selection', '~2-3% of suite'],
            [ShieldCheck, 'Coverage stitch', 'keeps Sonar gate satisfied'],
            [Cpu, 'Runner', 'warm-pool / FusionX'],
          ].map(([Icon, label, value]) => (
            <div key={label} className="border-b p-4 sm:border-r">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                <Icon className="h-4 w-4" />
                {label}
              </div>
              <div className="mt-2 text-sm font-semibold">{value}</div>
            </div>
          ))}
        </div>
      </PanelCard>
    </div>
  );
}

const NOTIFICATION_DEFAULTS = [
  ['Real regression blocked', 'Jira SIG - GitHub PR comment', true],
  ['Flake quarantined', 'Jira SIG', true],
  ['Quality gate red >= 3 builds', 'GitHub PR comment', true],
  ['Cross-repo contract pull-in', 'GitHub PR comment', true],
  ['Selection summary every build', 'shadow log only', false],
];

function NotificationsPanel({ settings, onPatch }) {
  const overrides = settings?.notifications || {};
  const notifications = NOTIFICATION_DEFAULTS.map(([event, channel, fallback]) => [
    event,
    channel,
    event in overrides ? Boolean(overrides[event]) : fallback,
  ]);
  const setNotification = (event, checked) =>
    onPatch?.('notifications', { ...overrides, [event]: checked });

  return (
    <div className="space-y-4">
      <PanelCard
        icon={Webhook}
        title="Webhooks"
        action={
          <span className="text-xs text-muted-foreground">inbound builds - outbound status</span>
        }
      >
        <div className="divide-y md:hidden">
          {[
            [
              Webhook,
              'Jenkins -> Pulse',
              'POST /api/v1/pulse/webhooks/jenkins - Generic Webhook Trigger',
              'receiving',
            ],
            [Github, 'GitHub checks', 'selection summary posted as a PR check', 'shadow'],
          ].map(([Icon, title, detail, status]) => (
            <div key={title}>
              <div className="border-b bg-muted/25 px-4 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold leading-5">{title}</div>
                    <div className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
                      {detail}
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/15 px-4 py-2.5">
                <ToneBadge tone={status === 'receiving' ? 'emerald' : 'amber'}>{status}</ToneBadge>
                <DisabledAction
                  className="h-8 px-2.5 text-xs"
                  title="Webhook bridge configuration needs backend settings persistence."
                >
                  Configure
                </DisabledAction>
              </div>
            </div>
          ))}
        </div>
        <div className="hidden divide-y md:block">
          {[
            [
              Webhook,
              'Jenkins -> Pulse',
              'POST /api/v1/pulse/webhooks/jenkins - Generic Webhook Trigger',
              'receiving',
            ],
            [Github, 'GitHub checks', 'selection summary posted as a PR check', 'shadow'],
          ].map(([Icon, title, detail, status]) => (
            <div
              key={title}
              className="grid grid-cols-[minmax(16rem,0.65fr)_minmax(0,1fr)_9rem_8rem] items-center hover:bg-muted/40"
            >
              <div className="flex min-w-0 items-center gap-3 px-4 py-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border bg-background text-muted-foreground">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="truncate text-sm font-semibold leading-5">{title}</div>
              </div>
              <div className="min-w-0 border-l px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                {detail}
              </div>
              <div className="px-4 py-3">
                <ToneBadge tone={status === 'receiving' ? 'emerald' : 'amber'}>{status}</ToneBadge>
              </div>
              <div className="flex justify-end px-4 py-3">
                <DisabledAction
                  className="h-8 px-2.5 text-xs"
                  title="Webhook bridge configuration needs backend settings persistence."
                >
                  Configure
                </DisabledAction>
              </div>
            </div>
          ))}
        </div>
      </PanelCard>

      <PanelCard
        icon={Bell}
        title="Notification routing"
        action={
          <span className="text-xs text-muted-foreground">
            {notifications.filter((item) => item[2]).length} of {notifications.length} enabled
          </span>
        }
      >
        <div className="divide-y md:hidden">
          {notifications.map(([event, channel, enabled]) => (
            <div key={event}>
              <div className="border-b bg-muted/25 px-4 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold leading-5">{event}</div>
                    <div className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
                      {channel}
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 bg-muted/15 px-4 py-2.5">
                <span className="text-xs text-muted-foreground">
                  {enabled ? 'Enabled' : 'Disabled'}
                </span>
                <Switch
                  checked={enabled}
                  title={`Toggle "${event}" notification`}
                  onCheckedChange={(checked) => setNotification(event, checked)}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="hidden divide-y md:block">
          {notifications.map(([event, channel, enabled]) => (
            <div
              key={event}
              className="grid grid-cols-[minmax(18rem,0.8fr)_minmax(0,1fr)_8rem_4rem] items-center hover:bg-muted/40"
            >
              <div className="flex min-w-0 items-center gap-3 px-4 py-3">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70" />
                <div className="truncate text-sm font-semibold leading-5">{event}</div>
              </div>
              <div className="min-w-0 border-l px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                {channel}
              </div>
              <div className="px-4 py-3 text-xs text-muted-foreground">
                {enabled ? 'Enabled' : 'Disabled'}
              </div>
              <div className="flex justify-end px-4 py-3">
                <Switch
                  checked={enabled}
                  title={`Toggle "${event}" notification`}
                  onCheckedChange={(checked) => setNotification(event, checked)}
                />
              </div>
            </div>
          ))}
        </div>
      </PanelCard>
    </div>
  );
}

function GovernancePanel() {
  // Governance/attestation APIs are not wired yet. Per product direction the feature is NOT hidden —
  // it renders its real shape DISABLED, badged WIP, with neutral "—" placeholders (never the old
  // fabricated metrics: Days-clean 142, 99.9% recall, sample audit log / attestation grid).
  const wip = <ToneBadge tone="amber">WIP</ToneBadge>;
  const governanceTiles = [
    [ShieldCheck, 'Days clean'],
    [Lock, 'Escaped to prod'],
    [Target, 'Faulty-change recall'],
    [CheckCircle2, 'Coverage retained'],
  ];
  const attestationRows = [
    'Sonar new-code coverage',
    'Coverage delta vs full run',
    'Attested by',
    'Last attestation',
  ];

  return (
    <div className="space-y-4">
      <PanelCard icon={ShieldCheck} title="Governance &amp; attestation" action={wip}>
        <div className="border-b px-4 py-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Work in progress. The governance-audit and attestation APIs are not wired yet, so these
            panels are disabled and show no sample metrics.
          </p>
        </div>
        <div className="grid gap-2 p-4 sm:grid-cols-3">
          {[
            ['State', 'Read-only placeholder'],
            ['Source', 'No live governance API'],
            ['Samples', 'Hidden'],
          ].map(([label, value]) => (
            <div key={label} className="rounded-md border bg-background px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {label}
              </div>
              <div className="mt-1 text-sm font-semibold">{value}</div>
            </div>
          ))}
        </div>
      </PanelCard>
      <div aria-disabled className="pointer-events-none select-none space-y-4 opacity-60">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {governanceTiles.map(([Icon, label]) => (
            <div key={label} className="rounded-lg border bg-background p-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                <Icon className="h-4 w-4" />
                {label}
              </div>
              <div className="mt-2 text-lg font-semibold tracking-tight">—</div>
              <div className="mt-1 text-xs text-muted-foreground">WIP</div>
            </div>
          ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <PanelCard icon={Archive} title="Audit log" action={wip}>
            <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
              <span className="grid h-10 w-10 place-items-center rounded-lg border bg-background text-muted-foreground">
                <Archive className="h-5 w-5" />
              </span>
              <div>
                <div className="text-sm font-semibold">No audit entries yet</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Audit entries appear here once the governance-audit API is wired.
                </div>
              </div>
            </div>
          </PanelCard>
          <PanelCard icon={CheckCircle2} title="Retained-coverage attestation" action={wip}>
            <div className="divide-y">
              {attestationRows.map((label) => (
                <div key={label} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-sm text-muted-foreground">{label}</span>
                  <span className="rounded-md border bg-background px-2 py-1 text-xs text-muted-foreground">
                    —
                  </span>
                </div>
              ))}
            </div>
          </PanelCard>
        </div>
      </div>
    </div>
  );
}
function TeamPanel() {
  const principalDetails = [
    ['Principal', 'pulse-service (IsService)'],
    ['Org binding', 'MsysTechnologies'],
    ['Proxy slug -> route', 'aziron-pulse -> /pulse'],
    ['Token scope', 'org - run-only'],
    ['Last rotated', '2026-06-12'],
    ['Resolved creds', 'Jenkins - GitHub - Jira'],
    ['Runner claim', 'pulse-fleet-ut'],
  ];
  const members = [
    ['Dominic', 'aziron@aziro.com', 'Owner', 'now'],
    ['pulse-service', 'M2M - IsService', 'Service', '2026-06-15 09:41'],
    ['CI bot', 'ci@aziro.com', 'Reader', '2026-06-15 09:38'],
  ];

  return (
    <div className="space-y-4">
      <PanelCard
        icon={KeyRound}
        title="Service principal"
        action={<ToneBadge tone="emerald">active</ToneBadge>}
      >
        <div className="border-b px-4 py-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Pulse uses a service principal for run-only automation. Rotation and credential
            resolution are read-only until the secure workflow API is wired.
          </p>
        </div>
        <div className="grid gap-2 p-4 sm:grid-cols-2 xl:grid-cols-3">
          {principalDetails.map(([label, value]) => (
            <div key={label} className="rounded-md border bg-background px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {label}
              </div>
              <div className="mt-1 break-words text-xs text-foreground">{value}</div>
            </div>
          ))}
        </div>
        <div className="flex justify-end bg-muted/15 px-4 py-2.5">
          <DisabledAction
            className="h-8 px-2.5 text-xs"
            title="Service-principal rotation needs secure credential workflow integration."
          >
            <RefreshCw className="h-4 w-4" />
            Rotate token
          </DisabledAction>
        </div>
      </PanelCard>

      <PanelCard
        icon={Users}
        title="Team & access"
        action={
          <DisabledAction
            className="h-8 px-2.5 text-xs"
            title="Team invitation management is not connected to the access API yet."
          >
            <UserPlus className="h-4 w-4" />
            Invite
          </DisabledAction>
        }
      >
        <div className="divide-y md:hidden">
          {members.map(([name, email, role, last]) => (
            <div key={name}>
              <div className="border-b bg-muted/25 px-4 py-3">
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="break-words text-sm font-semibold leading-5">{name}</div>
                    <div className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
                      {email}
                    </div>
                  </div>
                  <Badge variant="outline" className="rounded-md bg-background text-[10px]">
                    {role}
                  </Badge>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 bg-muted/15 px-4 py-2.5">
                <span className="text-xs text-muted-foreground">Last active</span>
                <span className="text-xs text-muted-foreground">{last}</span>
              </div>
            </div>
          ))}
        </div>
        <div className={cn('hidden md:block', PULSE_TABLE_SCROLL)}>
          <table className="w-full text-sm">
            <thead className={PULSE_TABLE_HEAD}>
              <tr className="border-b">
                <th className="px-4 py-2">Member</th>
                <th className="px-4 py-2">Email</th>
                <th className="px-4 py-2">Role</th>
                <th className="px-4 py-2 text-right">Last active</th>
              </tr>
            </thead>
            <tbody>
              {members.map(([name, email, role, last]) => (
                <tr key={name} className="border-b last:border-0">
                  <td className="px-4 py-3 font-semibold">{name}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{email}</td>
                  <td className="px-4 py-3">{role}</td>
                  <td className="px-4 py-3 text-right text-xs text-muted-foreground">{last}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>
    </div>
  );
}

function CurrentPanel({ active, settings, onPatch, loadingSettings }) {
  if (loadingSettings && ['risk', 'rollout', 'pipeline', 'notifications'].includes(active)) {
    return <SettingsPanelSkeleton />;
  }

  switch (active) {
    case 'projects':
      return <ProjectsPanel />;
    case 'risk':
      return <RiskPanel settings={settings} onPatch={onPatch} />;
    case 'rollout':
      return <RolloutPanel settings={settings} onPatch={onPatch} />;
    case 'repositories':
      return <PulseRepositoriesPanel />;
    case 'runtime':
      return <RuntimePanel />;
    case 'pipeline':
      return <PipelinePanel settings={settings} onPatch={onPatch} />;
    case 'notifications':
      return <NotificationsPanel settings={settings} onPatch={onPatch} />;
    case 'governance':
      return <GovernancePanel />;
    case 'team':
      return <TeamPanel />;
    default:
      return <ConnectionsPanel />;
  }
}

export default function PulseSettings() {
  const { section } = useParams();
  const navigate = useNavigate();
  const active = TABS.some((tab) => tab.id === section) ? section : 'connections';
  const tabRefs = useRef({});

  const [settings, setSettings] = useState({});
  const [savedSettings, setSavedSettings] = useState({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await pulseApi.testControlSettings();
      setSettings(res?.settings || {});
      setSavedSettings(res?.settings || {});
    } catch {
      // leave defaults; the panels fall back to their built-in values
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    loadSettings();
  }, []);

  useEffect(() => {
    const activeTab = tabRefs.current[active];
    activeTab?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'center',
    });
  }, [active]);

  const patch = (key, value) => setSettings((s) => ({ ...s, [key]: value }));
  const dirty = JSON.stringify(settings) !== JSON.stringify(savedSettings);

  const save = async () => {
    setSaving(true);
    try {
      const res = await pulseApi.saveTestControlSettings(settings);
      setSavedSettings(res?.settings || settings);
      toast.success('Settings saved');
    } catch (error) {
      toast.error(error.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col gap-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span className="text-foreground">MsysTechnologies</span>
            <span className="text-muted-foreground/60">·</span>
            <span>5 projects</span>
            <span className="text-muted-foreground/60">·</span>
            <span className="text-emerald-600">3 connected</span>
            <span className="text-muted-foreground/60">·</span>
            <span className="text-amber-600">1 pending</span>
            <span className="text-muted-foreground/60">·</span>
            <span>
              service principal <span className="text-foreground">pulse-service</span>
            </span>
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={loadSettings}
            disabled={loading || saving}
            className="h-8 px-2.5 text-xs"
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Re-sync
          </Button>
          <Button
            variant={dirty ? 'default' : 'outline'}
            size="sm"
            onClick={save}
            disabled={!dirty || saving}
            className="h-8 px-2.5 text-xs"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-dashed bg-card px-3 py-2 text-xs text-muted-foreground">
        Risk-budget, rollout, and notification preferences persist on save. Project onboarding,
        governance, and credential rotation remain read-only until their APIs are wired.
      </div>

      <div className="space-y-4">
        <nav
          aria-label="Pulse settings sections"
          className="overflow-x-auto rounded-lg border border-input bg-background p-1 shadow-sm [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="flex min-w-max items-center gap-1">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const selected = active === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(node) => {
                    if (node) tabRefs.current[tab.id] = node;
                  }}
                  type="button"
                  onClick={() => navigate(`/pulse/settings/${tab.id}`)}
                  className={cn(
                    'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors',
                    selected
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:bg-accent/70 hover:text-accent-foreground'
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="whitespace-nowrap">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
        <div className="min-w-0">
          <CurrentPanel
            active={active}
            settings={settings}
            onPatch={patch}
            loadingSettings={loading}
          />
        </div>
      </div>
    </div>
  );
}
