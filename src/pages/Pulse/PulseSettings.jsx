import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Archive,
  Bell,
  BookLock,
  Bug,
  Cable,
  Check,
  CheckCircle2,
  CircleDashed,
  Cpu,
  Database,
  FlaskConical,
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
  Workflow,
  Wrench,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { startGitHubConnection } from '@/lib/appConnections';
import { pulseApi } from '@/services/pulseApiService';
import { usePulseRepos } from '@/components/pulse/usePulseRepos';
import PulseRepositoriesPanel from '@/components/pulse/PulseRepositoriesPanel';

const TABS = [
  { id: 'connections', label: 'Connections', icon: Plug },
  { id: 'repositories', label: 'Repositories', icon: GitBranch },
  { id: 'projects', label: 'Projects', icon: FolderGit2 },
  { id: 'risk', label: 'Risk budget', icon: SlidersHorizontal },
  { id: 'rollout', label: 'Rollout mode', icon: ToggleRight },
  { id: 'runtime', label: 'Runtime', icon: ServerCog },
  { id: 'pipeline', label: 'Pipeline', icon: Workflow },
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

// Fallback project model — shown only when the live fleet API is unavailable, and explicitly
// labelled as a sample so its illustrative suite counts are never presented as live fact. When the
// fleet API responds, ProjectsPanel renders the real per-repo index posture instead (see below).
const PROJECTS = [
  {
    name: 'aziron-ui',
    lang: 'TS - Vite',
    ci: 'Aziron/PR_Pipelines/aziron-ui',
    suite: '3,014 tests - 325 files',
    mode: 'enforce-candidate',
    key: 'enforce',
  },
  {
    name: 'Aziron (server)',
    lang: 'Go',
    ci: 'Aziron/PR_Pipelines/server',
    suite: '~311 _test.go pkgs',
    mode: 'enforce',
    key: 'enforce',
  },
  {
    name: 'aziron-pulse',
    lang: 'Go',
    ci: 'Aziron/PR_Pipelines/pulse',
    suite: '430 tests',
    mode: 'advisory',
    key: 'advisory',
  },
  {
    name: 'aziron-mcp',
    lang: 'Go',
    ci: 'Aziron/PR_Pipelines/mcp',
    suite: '312 tests',
    mode: 'shadow',
    key: 'shadow',
  },
  {
    name: 'aziron-canvas',
    lang: 'Go',
    ci: 'Aziron/PR_Pipelines/canvas',
    suite: 'warming',
    mode: 'warming',
    key: 'warming',
  },
];

const MODE_TONE = {
  enforce: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  'enforce-candidate': 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  advisory: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  shadow: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  warming: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
};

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
          <h2 className="text-base font-semibold">{title}</h2>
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
      <div className="mt-2 text-xl font-bold tracking-tight">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{detail}</div>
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
        ? `${githubAccount?.account_email || 'github'} · App Connect connected-app · no PAT · OAuth auto-refresh`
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
          <Button size="sm" onClick={connectGitHub} disabled={connecting}>
            {connecting ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Add connection
          </Button>
        }
      >
        <div className="border-b px-4 py-3 text-xs leading-relaxed text-muted-foreground">
          Credentials resolve through Aziron App Connect using the pulse-service M2M token. Pulse
          stores no raw secrets. GitHub is the source of truth; Jenkins and GitHub Actions are
          optional trigger and artifact bridges. Selected tests execute on Pulse-leased k8s runtime.
        </div>
        <div className="divide-y">
          {rows.map((connection) => {
            const Icon = connection.icon;
            return (
              <div key={connection.name} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="grid h-10 w-10 place-items-center rounded-lg bg-muted text-muted-foreground">
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{connection.name}</span>
                    <ToneBadge tone={connection.tone}>{connection.status}</ToneBadge>
                    {connection.live ? (
                      <Badge variant="outline" className="text-[10px]">
                        live
                      </Badge>
                    ) : null}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">{connection.detail}</div>
                  <div className="mt-1 font-mono text-[11px] text-muted-foreground/75">
                    {connection.meta}
                  </div>
                </div>
                {connection.name === 'GitHub' ? (
                  connection.action === 'manage' ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate('/pulse/settings/repositories')}
                    >
                      Manage repos
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={connectGitHub}
                      disabled={connecting}
                    >
                      Connect
                    </Button>
                  )
                ) : (
                  <DisabledAction title="Connection management for this provider needs its App Connect settings API.">
                    {connection.status === 'not configured' ? 'Connect' : 'Manage'}
                  </DisabledAction>
                )}
              </div>
            );
          })}
        </div>
      </PanelCard>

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

  const fallbackRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PROJECTS.filter(
      (project) =>
        !q || `${project.name} ${project.lang} ${project.ci}`.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="space-y-4">
      <PanelCard
        icon={FolderGit2}
        title="Projects"
        action={
          <div className="flex items-center gap-2">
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
              title="Project onboarding is pending the Pulse project configuration API."
            >
              <Plus className="h-4 w-4" />
              Add project
            </DisabledAction>
          </div>
        }
      >
        {live ? (
          <>
            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3 text-xs text-muted-foreground">
              <Layers className="h-4 w-4" />
              <span>
                Live index posture from the Pulse fleet — files, symbols, and cross-repo role read
                straight from each repo&apos;s AST snapshot.
              </span>
              <Badge variant="secondary" className="ml-auto text-[10px]">
                {fleet.repos_indexed} indexed · {fleet.repos_total} linked
              </Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-muted-foreground">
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
                          <div className="font-mono font-semibold">{shortRepo(repo.repo)}</div>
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
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{repo.files}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {repo.symbols}
                        </td>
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
              {liveRepos.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  No repositories match this filter.
                </div>
              ) : null}
            </div>
            <div className="border-t px-4 py-3 text-xs text-muted-foreground">
              {fleet.repos_indexed} of {fleet.repos_total} linked repositories indexed
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3 text-xs text-muted-foreground">
              <FlaskConical className="h-4 w-4 text-amber-600" />
              <span>
                {loadingFleet
                  ? 'Loading live fleet index posture…'
                  : 'Live fleet unavailable — showing an illustrative sample model. Suite counts are not live.'}
              </span>
              {!loadingFleet ? (
                <span
                  title="Illustrative model — not yet wired to live fleet telemetry"
                  className="ml-auto inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300"
                >
                  <FlaskConical className="h-3 w-3" />
                  Sample model
                </span>
              ) : null}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                    <th className="px-4 py-2">Project</th>
                    <th className="px-4 py-2">Lang</th>
                    <th className="px-4 py-2">CI job</th>
                    <th className="px-4 py-2">Suite</th>
                    <th className="px-4 py-2">Mode</th>
                    <th className="px-4 py-2 text-right" />
                  </tr>
                </thead>
                <tbody>
                  {fallbackRows.map((project) => (
                    <tr key={project.name} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="px-4 py-3 font-mono font-semibold">{project.name}</td>
                      <td className="px-4 py-3 text-muted-foreground">{project.lang}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {project.ci}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{project.suite}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-xs font-semibold',
                            MODE_TONE[project.mode] || MODE_TONE[project.key]
                          )}
                        >
                          {project.mode}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <DisabledAction title="Per-project configuration is read-only until the project settings API lands.">
                          Configure
                        </DisabledAction>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t px-4 py-3 text-xs text-muted-foreground">
              Sample model — connect the fleet API to see live per-repo index posture.
            </div>
          </>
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
        <div className="flex justify-end gap-2 border-t px-4 py-3">
          <DisabledAction title="No draft project form is active in the integrated UI yet.">
            Cancel
          </DisabledAction>
          <DisabledAction
            variant="default"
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

  return (
    <div className="space-y-4">
      <PanelCard
        icon={SlidersHorizontal}
        title="Risk budget"
        action={<ToneBadge tone="slate">reference policy</ToneBadge>}
      >
        <div className="border-b px-4 py-3 text-xs text-muted-foreground">
          Pulse selects tests above the cut-line until the budget is spent, then stitches coverage
          so the Sonar new-code coverage gate remains satisfied. The per-branch profile below is an
          illustrative reference, not live policy &mdash; only the merge-gate cut-line slider is persisted.
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                <th className="px-4 py-2">Branch class</th>
                <th className="px-4 py-2">Cut-line</th>
                <th className="px-4 py-2">Time budget</th>
                <th className="px-4 py-2">Max select</th>
                <th className="px-4 py-2">Coverage stitch</th>
                <th className="px-4 py-2 text-right">Median select</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['merge-gate', '0.08', '90s', '~3% of suite', 'on', '2 files'],
                ['main', '0.04', '240s', '~8% of suite', 'on', '9 files'],
                ['release', '0.00', 'full', '100%', 'n/a', '325 files'],
              ].map(([branch, pFail, budget, max, stitch, median]) => (
                <tr key={branch} className="border-b last:border-0">
                  <td className="px-4 py-3 font-mono font-semibold">{branch}</td>
                  <td className="px-4 py-3 font-mono">{pFail}</td>
                  <td className="px-4 py-3 font-mono text-muted-foreground">{budget}</td>
                  <td className="px-4 py-3 text-muted-foreground">{max}</td>
                  <td className="px-4 py-3">{stitch}</td>
                  <td className="px-4 py-3 text-right font-mono text-muted-foreground">{median}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>

      <PanelCard icon={Gauge} title="merge-gate cut-line">
        <div className="space-y-4 p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">P(fail) threshold</span>
            <span className="font-mono font-semibold">{(cut / 100).toFixed(2)}</span>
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
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span>{selected}% selected</span>
            <span>{tia}% file-TIA reach</span>
            <span>{skipped}% skipped</span>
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
  const MODE_NOTES = {
    shadow: 'shadow - observes only, no selection posted',
    advisory: 'advisory - selection posted, full suite still runs',
    enforce: 'enforce - Pulse selection is the build source of truth',
  };
  const rows = Object.keys(modes).map((repo) => [repo, MODE_NOTES[modes[repo]] || MODE_NOTES.shadow]);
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
        <div className="border-b px-4 py-3 text-xs text-muted-foreground">
          shadow observes, advisory posts selection while full suite still runs, and enforce makes
          Pulse selection the build source of truth.
        </div>
        <div className="divide-y">
          {rows.map(([repo, note]) => (
            <div key={repo} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="font-mono text-sm font-semibold">{repo}</div>
                <div className="text-xs text-muted-foreground">{note}</div>
              </div>
              <div className="inline-flex rounded-lg border bg-muted/30 p-1">
                {['shadow', 'advisory', 'enforce'].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setMode(repo, mode)}
                    title={`Set ${repo} rollout mode to ${mode}`}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-semibold transition',
                      modes[repo] === mode
                        ? mode === 'enforce'
                          ? 'bg-emerald-500/15 text-emerald-700'
                          : mode === 'advisory'
                            ? 'bg-blue-500/15 text-blue-700'
                            : 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground/60 hover:text-foreground'
                    )}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </PanelCard>

      <PanelCard
        icon={CheckCircle2}
        title="enforce promotion checklist"
        action={<ToneBadge tone="slate">reference rubric</ToneBadge>}
      >
        <div className="border-b px-4 py-3 text-xs text-muted-foreground">
          The criteria a repo should clear before flipping to enforce. Live per-repo readiness is
          not wired yet, so these render as a static rubric rather than checked-off state.
        </div>
        <div className="divide-y">
          {checklist.map(([title, detail]) => (
            <div key={title} className="flex items-start gap-3 px-4 py-3">
              <CircleDashed className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div>
                <div className="text-sm font-semibold">{title}</div>
                <div className="text-xs text-muted-foreground">{detail}</div>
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
  const runnersLive =
    typeof fleet?.runners_live === 'number' ? fleet.runners_live : runners.length;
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
  const fmtDur = (s) =>
    s == null ? null : s % 60 === 0 && s >= 60 ? `${s / 60}m` : `${s}s`;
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
        <div className="border-b px-4 py-3 text-xs leading-relaxed text-muted-foreground">
          Pulse owns the test run: it leases a pod from the warm pool, checks out the ref, runs the
          selected suites, captures artifacts, and signs the report. Jenkins and GitHub Actions can
          trigger or forward artifacts, but they are not the execution source of truth.
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
          <DataTile
            icon={Flame}
            label="Warm pool"
            value={
              loadingFleet
                ? '—'
                : fleetLive
                  ? `${slotsFree} free slot${slotsFree === 1 ? '' : 's'}`
                  : 'unavailable'
            }
            detail={
              loadingFleet
                ? 'reading live fleet…'
                : fleetLive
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
              loadingFleet
                ? '—'
                : fleetLive
                  ? `${runnersLive} runner${runnersLive === 1 ? '' : 's'}`
                  : 'unavailable'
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
        </div>
      </PanelCard>

      <PanelCard
        icon={PackageCheck}
        title="Artifact capture"
        action={<ToneBadge tone="slate">reference policy</ToneBadge>}
      >
        <div className="grid sm:grid-cols-2 xl:grid-cols-3">
          {[
            ['JUnit XML', 'per-suite results - 30d retention'],
            ['Coverage', 'LCOV + Cobertura - stitched'],
            ['Playwright traces', 'on retry only - 7d retention'],
            ['Screenshots', 'on failure - 7d retention'],
            ['Raw logs', 'per-stage - streamed live'],
            ['Signed report', 'Auditor attestation - immutable'],
          ].map(([name, detail]) => (
            <div key={name} className="border-b border-r p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold">{name}</span>
                <ToneBadge tone="slate">policy</ToneBadge>
              </div>
              <div className="mt-1 text-xs text-muted-foreground">{detail}</div>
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
        <div className="divide-y">
          {(bridges.length
            ? bridges
            : [
                { key: 'github', name: 'GitHub', status: loadingFleet ? 'checking…' : 'unknown', configured: false, detail: 'fleet API unreachable' },
              ]
          ).map((b) => {
            const Icon = b.key === 'jenkins' ? Server : Github;
            return (
              <div key={b.key || b.name} className="flex items-center gap-3 px-4 py-3">
                <Icon className="h-5 w-5 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{b.name}</div>
                  <div className="text-xs text-muted-foreground">{b.detail}</div>
                </div>
                <ToneBadge tone={b.configured ? 'emerald' : 'slate'}>
                  {b.status || (b.configured ? 'connected' : 'not configured')}
                </ToneBadge>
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
const SIGNALCHAIN_MODEL_OPTIONS = [
  'claude-sonnet-4-6',
  'claude-haiku-4-5',
  'claude-opus-4-8',
  'gpt-5.4',
  'gpt-5-mini',
  'gpt-5.4-nano',
];

function PipelinePanel({ settings, onPatch }) {
  const stageModels = settings?.signalchain_models || {};
  const setModel = (stageKey, model) =>
    onPatch?.('signalchain_models', { ...stageModels, [stageKey]: model });
  return (
    <div className="space-y-4">
      <PanelCard
        icon={Workflow}
        title="SignalChain"
        action={<span className="text-xs text-muted-foreground">5-agent selection pipeline</span>}
      >
        <div className="border-b px-4 py-3 text-xs text-muted-foreground">
          Runs through warm-pool/FusionX runners. Model per stage is configurable and saved to your
          tenant settings.
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                <th className="px-4 py-2">#</th>
                <th className="px-4 py-2">Stage</th>
                <th className="px-4 py-2">Role</th>
                <th className="px-4 py-2">Model</th>
                <th className="px-4 py-2 text-right" />
              </tr>
            </thead>
            <tbody>
              {SIGNALCHAIN_STAGES.map(([key, number, stage, role]) => {
                const current = stageModels[key] || SIGNALCHAIN_DEFAULT_MODEL;
                const options = SIGNALCHAIN_MODEL_OPTIONS.includes(current)
                  ? SIGNALCHAIN_MODEL_OPTIONS
                  : [current, ...SIGNALCHAIN_MODEL_OPTIONS];
                return (
                  <tr key={key} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                        {number}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold">{stage}</td>
                    <td className="px-4 py-3 text-muted-foreground">{role}</td>
                    <td className="px-4 py-3">
                      <select
                        value={current}
                        onChange={(event) => setModel(key, event.target.value)}
                        className="rounded-md border bg-background px-2 py-1 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-primary/40"
                        aria-label={`${stage} model`}
                      >
                        {options.map((model) => (
                          <option key={model} value={model}>
                            {model}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="text-xs text-muted-foreground">
                        {stageModels[key] ? 'custom' : 'default'}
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
        <div className="divide-y">
          {[
            [
              Webhook,
              'Jenkins -> Pulse',
              'POST /api/v1/pulse/webhooks/jenkins - Generic Webhook Trigger',
              'receiving',
            ],
            [Github, 'GitHub checks', 'selection summary posted as a PR check', 'shadow'],
          ].map(([Icon, title, detail, status]) => (
            <div key={title} className="flex items-center gap-3 px-4 py-3">
              <Icon className="h-5 w-5 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{title}</div>
                <div className="text-xs text-muted-foreground">{detail}</div>
              </div>
              <ToneBadge tone={status === 'receiving' ? 'emerald' : 'amber'}>{status}</ToneBadge>
              <DisabledAction title="Webhook bridge configuration needs backend settings persistence.">
                Configure
              </DisabledAction>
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
        <div className="divide-y">
          {notifications.map(([event, channel, enabled]) => (
            <div key={event} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <div className="font-semibold">{event}</div>
                <div className="font-mono text-xs text-muted-foreground">{channel}</div>
              </div>
              <Switch
                checked={enabled}
                title={`Toggle "${event}" notification`}
                onCheckedChange={(checked) => setNotification(event, checked)}
              />
            </div>
          ))}
        </div>
      </PanelCard>
    </div>
  );
}

function GovernancePanel() {
  const [openAudit, setOpenAudit] = useState(null);
  const audit = [
    [
      '#173 selection attested',
      '0 selected - coverage stitched - gate satisfied',
      'Auditor - gpt-5.4',
      'Diff touched nginx/default.conf only. Run signed by Auditor.',
    ],
    [
      '#158 real regression blocked',
      'InterviewSettings.test.jsx via detailHelpers.jsx import edge',
      'Selector - gpt-5-mini',
      'Deterministic change-induced failure reached through the impact graph.',
    ],
    [
      'aziron-ui mode unchanged: shadow',
      'enforce gated on standing failures + mis-collected specs',
      'Dominic',
      'Promotion held pending cleanup and e2e collection fix.',
    ],
    [
      'merge-gate cut-line set to 0.08',
      'risk budget 90s - max ~3%',
      'Dominic',
      'Median selection dropped to roughly 2 files.',
    ],
  ];

  return (
    <div className="space-y-4">
      <PanelCard
        icon={ShieldCheck}
        title="Governance &amp; attestation"
        action={<ToneBadge tone="slate">reference sample</ToneBadge>}
      >
        <div className="px-4 py-3 text-xs text-muted-foreground">
          The metrics, audit log, attestation, and policy grid below are an illustrative reference,
          not live governance state &mdash; the governance audit and attestation APIs are not yet
          wired. Values shown are sample data, not the current ledger.
        </div>
      </PanelCard>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <DataTile
          icon={ShieldCheck}
          label="Days clean"
          value="142"
          detail="no escaped defect"
          tone="text-emerald-600"
        />
        <DataTile
          icon={Lock}
          label="Escaped to prod"
          value="0"
          detail="last 100 merges"
          tone="text-emerald-600"
        />
        <DataTile icon={Target} label="Faulty-change recall" value="99.9%" detail="shadow replay" />
        <DataTile
          icon={CheckCircle2}
          label="Coverage retained"
          value="+/-0.0%"
          detail="gate satisfied"
        />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <PanelCard
          icon={Archive}
          title="Audit log"
          action={
            <DisabledAction variant="ghost" title="Audit export needs the governance audit API.">
              Export
            </DisabledAction>
          }
        >
          <div className="divide-y">
            {audit.map(([title, summary, actor, detail], index) => (
              <div key={title} className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => setOpenAudit(openAudit === index ? null : index)}
                  className="flex w-full items-start gap-3 text-left"
                >
                  <CircleDashed
                    className={cn(
                      'mt-1 h-4 w-4 text-muted-foreground',
                      openAudit === index && 'text-primary'
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{title}</span>
                    <span className="block text-xs text-muted-foreground">{summary}</span>
                    <span className="mt-1 block font-mono text-[11px] text-muted-foreground">
                      {actor}
                    </span>
                  </span>
                </button>
                {openAudit === index ? (
                  <div className="ml-7 mt-2 rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
                    {detail}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </PanelCard>

        <div className="space-y-4">
          <PanelCard icon={CheckCircle2} title="Retained-coverage attestation">
            <div className="space-y-3 p-4 text-sm">
              {[
                ['Sonar new-code coverage', 'satisfied'],
                ['Coverage delta vs full run', '+/-0.0%'],
                ['Attested by', 'Auditor - gpt-5.4'],
                ['Last attestation', '#173 - 2026-06-15 09:41'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="font-mono font-semibold">{value}</span>
                </div>
              ))}
            </div>
          </PanelCard>
          <PanelCard icon={Bug} title="Escaped-defect ledger">
            <div className="flex items-center gap-3 p-4">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <div>
                <div className="font-semibold">No escaped defects on record</div>
                <div className="text-xs text-muted-foreground">
                  142 days - 100-merge shadow replay window
                </div>
              </div>
            </div>
          </PanelCard>
        </div>
      </div>
      <PanelCard icon={BookLock} title="Policy">
        <div className="grid sm:grid-cols-2 xl:grid-cols-3">
          {[
            [SlidersHorizontal, 'Selection auto-applies', 'enforce mode only'],
            [ShieldCheck, 'Flake auto-quarantine', 'Flake Judge >= 0.7'],
            [Wrench, 'Flake auto-fix', 'FusionX warm-pool'],
            [GitMerge, 'Contract pull-in', 'cross-repo import edges'],
            [Archive, 'Audit retention', '365 days'],
            [Target, 'Coverage gate', 'never lowered by selection'],
          ].map(([Icon, label, value]) => (
            <div key={label} className="border-b border-r p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                <Icon className="h-4 w-4" />
                {label}
              </div>
              <div className="mt-2 font-semibold">{value}</div>
            </div>
          ))}
        </div>
      </PanelCard>
    </div>
  );
}

function TeamPanel() {
  return (
    <div className="space-y-4">
      <PanelCard
        icon={KeyRound}
        title="Service principal"
        action={<ToneBadge tone="emerald">active</ToneBadge>}
      >
        <div className="grid gap-4 p-4 md:grid-cols-2">
          <div className="space-y-3 text-sm">
            {[
              ['Principal', 'pulse-service (IsService)'],
              ['Org binding', 'MsysTechnologies'],
              ['Proxy slug -> route', 'aziron-pulse -> /pulse'],
              ['Token scope', 'org - run-only'],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-mono text-xs">{value}</span>
              </div>
            ))}
          </div>
          <div className="space-y-3 text-sm">
            {[
              ['Last rotated', '2026-06-12'],
              ['Resolved creds', 'Jenkins - GitHub - Jira'],
              ['Runner claim', 'pulse-fleet-ut'],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-mono text-xs">{value}</span>
              </div>
            ))}
            <DisabledAction title="Service-principal rotation needs secure credential workflow integration.">
              <RefreshCw className="h-4 w-4" />
              Rotate token
            </DisabledAction>
          </div>
        </div>
      </PanelCard>

      <PanelCard
        icon={Users}
        title="Team & access"
        action={
          <DisabledAction title="Team invitation management is not connected to the access API yet.">
            <UserPlus className="h-4 w-4" />
            Invite
          </DisabledAction>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                <th className="px-4 py-2">Member</th>
                <th className="px-4 py-2">Email</th>
                <th className="px-4 py-2">Role</th>
                <th className="px-4 py-2 text-right">Last active</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Dominic', 'aziron@aziro.com', 'Owner', 'now'],
                ['pulse-service', 'M2M - IsService', 'Service', '2026-06-15 09:41'],
                ['CI bot', 'ci@aziro.com', 'Reader', '2026-06-15 09:38'],
              ].map(([name, email, role, last]) => (
                <tr key={name} className="border-b last:border-0">
                  <td className="px-4 py-3 font-semibold">{name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{email}</td>
                  <td className="px-4 py-3">{role}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground">
                    {last}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>
    </div>
  );
}

function CurrentPanel({ active, settings, onPatch }) {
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
          <div className="mb-2 text-sm text-muted-foreground">
            Aziron / <span className="text-primary">Pulse</span> / Settings
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground">
            org/MsysTechnologies - 5 projects - 3 connected - 1 pending - M2M service principal
            pulse-service
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={loadSettings} disabled={loading || saving}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Re-sync
          </Button>
          <Button variant="default" onClick={save} disabled={!dirty || saving}>
            <Save className="h-4 w-4" />
            {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-dashed bg-card px-3 py-2 text-xs text-muted-foreground">
        Risk-budget, rollout, and notification preferences persist on save. Project onboarding,
        governance, and credential rotation remain read-only until their APIs are wired.
      </div>

      <div className="grid gap-5 xl:grid-cols-[240px_minmax(0,1fr)]">
        <nav className="h-fit rounded-xl border bg-card p-2 shadow-sm xl:sticky xl:top-6">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = active === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(`/pulse/settings/${tab.id}`)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition',
                  selected
                    ? 'bg-muted font-semibold text-foreground'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                )}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
        <div className="min-w-0">
          <CurrentPanel active={active} settings={settings} onPatch={patch} />
        </div>
      </div>
    </div>
  );
}
