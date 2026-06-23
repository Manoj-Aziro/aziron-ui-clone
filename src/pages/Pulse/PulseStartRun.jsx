import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Cpu,
  Flame,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  Globe2,
  Info,
  Link2,
  Moon,
  Package,
  Play,
  RefreshCw,
  ShieldCheck,
  TestTube2,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { pulseApi } from '@/services/pulseApiService';

const SOURCES = [
  {
    key: 'pr',
    icon: GitPullRequest,
    label: 'Pull request',
    detail: 'merge-gate build',
    enabled: true,
  },
  {
    key: 'branch',
    icon: GitBranch,
    label: 'Branch',
    detail: 'latest commit',
    enabled: false,
    reason: 'Branch source is not supported by the test-run API yet.',
  },
  {
    key: 'commit',
    icon: GitCommitHorizontal,
    label: 'Commit SHA',
    detail: 'exact ref',
    enabled: false,
    reason: 'Commit source is not supported by the test-run API yet.',
  },
  {
    key: 'nightly',
    icon: Moon,
    label: 'Nightly replay',
    detail: 'full-suite baseline',
    enabled: false,
    reason: 'Nightly replay will be created by Fleet later.',
  },
  {
    key: 'flake_fix',
    icon: Wrench,
    label: 'Flake-fix',
    detail: 'single quarantined suite',
    enabled: false,
    reason: 'Flake-fix campaign creation is not wired to test-runs yet.',
  },
];

const SELECTION_MODES = [
  { key: 'pulse_selected', label: 'Pulse selection' },
  { key: 'full_suite', label: 'Full suite' },
];

const RISK_BUDGETS = [
  { key: 'aggressive', label: 'Aggressive', selected: '~6 / 325' },
  { key: 'balanced', label: 'Balanced', selected: '~2 / 325' },
  { key: 'safe', label: 'Safe', selected: '~11 / 325' },
];

const RUNTIME_POOLS = ['k8s-pr-pipelines', 'pulse-fleet-ut', 'pulse-fleet-e2e'];

function parsePRURL(value) {
  try {
    const url = new URL(value.trim());
    const parts = url.pathname.split('/').filter(Boolean);
    if (!url.hostname.includes('github.com') || parts.length < 4 || parts[2] !== 'pull') {
      return null;
    }
    const prNumber = Number(parts[3]);
    if (!Number.isFinite(prNumber) || prNumber <= 0) return null;
    return {
      repo: `${parts[0]}/${parts[1]}`,
      prNumber,
      normalized: `https://github.com/${parts[0]}/${parts[1]}/pull/${prNumber}`,
    };
  } catch {
    return null;
  }
}

function SourceCard({ source, active, onSelect }) {
  const Icon = source.icon;
  return (
    <button
      type="button"
      disabled={!source.enabled}
      title={source.enabled ? source.label : source.reason}
      onClick={() => source.enabled && onSelect(source.key)}
      className={cn(
        'flex min-h-[7rem] flex-col items-start gap-1 rounded-lg border p-3 text-left transition',
        active && 'border-primary bg-primary/5 ring-1 ring-primary',
        source.enabled
          ? 'hover:bg-accent/40'
          : 'cursor-not-allowed border-dashed bg-muted/20 opacity-45'
      )}
    >
      <span
        className={cn(
          'grid h-8 w-8 place-items-center rounded-md',
          active ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground'
        )}
      >
        <Icon className="h-4 w-4" />
      </span>
      <span className="text-sm font-semibold">{source.label}</span>
      <span className="text-xs text-muted-foreground">{source.detail}</span>
    </button>
  );
}

function ToggleChip({ active, children, onClick, disabled, title }) {
  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold transition',
        active
          ? 'border-primary bg-primary/10 text-primary'
          : 'text-muted-foreground hover:bg-accent/40',
        disabled && 'cursor-not-allowed opacity-45 hover:bg-transparent'
      )}
    >
      {active ? <Check className="h-3.5 w-3.5" /> : null}
      {children}
    </button>
  );
}

function Segmented({ options, value, onChange }) {
  return (
    <div className="inline-flex flex-wrap rounded-md border p-0.5 text-xs">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          onClick={() => onChange(option.key)}
          className={cn(
            'rounded px-2.5 py-1 font-semibold transition',
            value === option.key
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function RuntimeTile({ icon: Icon, label, value, note }) {
  return (
    <div className="rounded-lg border bg-background p-3">
      <div className="flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className="mt-1 text-sm font-semibold">{value}</div>
      <div className="text-[11px] text-muted-foreground">{note}</div>
    </div>
  );
}

function PulseStartRunForm({ embedded = false, onCreated }) {
  const navigate = useNavigate();
  const [source, setSource] = useState('pr');
  const [prUrl, setPrUrl] = useState('');
  const [repoId, setRepoId] = useState('');
  const [connections, setConnections] = useState([]);
  const [scope, setScope] = useState({ unit: true, e2e: false });
  const [selectionMode, setSelectionMode] = useState('pulse_selected');
  const [riskBudget, setRiskBudget] = useState('balanced');
  const [includeQuarantined, setIncludeQuarantined] = useState(false);
  const [runtimePool, setRuntimePool] = useState('k8s-pr-pipelines');
  const [runnerCount, setRunnerCount] = useState(4);
  const [creating, setCreating] = useState(false);
  const [loadingConnections, setLoadingConnections] = useState(true);

  useEffect(() => {
    let alive = true;
    pulseApi
      .gitConnections()
      .then((data) => {
        if (alive) setConnections(data?.connections || []);
      })
      .catch((error) => toast.error(error.message || 'Failed to load connected repos'))
      .finally(() => alive && setLoadingConnections(false));
    return () => {
      alive = false;
    };
  }, []);

  const pr = useMemo(() => parsePRURL(prUrl), [prUrl]);
  const selectedConnection = connections.find((connection) => connection.id === repoId);
  const matchedConnection = pr
    ? connections.find((connection) =>
        String(connection.repo_full_name || '')
          .toLowerCase()
          .endsWith(pr.repo.toLowerCase())
      )
    : null;
  const effectiveConnection = selectedConnection || matchedConnection;
  const selectedBudget = RISK_BUDGETS.find((item) => item.key === riskBudget) || RISK_BUDGETS[1];
  const scopeText = [scope.unit && 'unit', scope.e2e && 'e2e'].filter(Boolean).join(' + ');
  const canCreate = source === 'pr' && Boolean(pr) && (scope.unit || scope.e2e) && !creating;

  const setScopeValue = (key) => {
    setScope((current) => {
      const next = { ...current, [key]: !current[key] };
      if (!next.unit && !next.e2e) next[key] = true;
      return next;
    });
  };

  const createRun = async (overrideMode) => {
    if (!canCreate) {
      toast.error('Enter a valid GitHub PR URL before starting a run');
      return;
    }
    setCreating(true);
    try {
      const bundle = await pulseApi.createTestRun({
        triggerSource: 'manual',
        source: {
          type: 'pr',
          repoId,
          prUrl: pr.normalized,
        },
        scope,
        selectionMode: overrideMode || selectionMode,
        riskBudget,
        includeQuarantined,
        runtime: {
          pool: runtimePool,
          runnerCount: Number(runnerCount) || 4,
        },
        metadata: {
          entryPoint: 'pulse_start_run_page',
          uiModel: 'test_control_v26',
          repoFullName: effectiveConnection?.repo_full_name || pr.repo,
        },
      });
      const runId = bundle?.run?.id || bundle?.id;
      toast.success(overrideMode === 'dry_run' ? 'Dry-run selection queued' : 'Test run queued');
      onCreated?.(runId);
      navigate(runId ? `/pulse/runs/${runId}` : '/pulse/runs');
    } catch (error) {
      toast.error(error.message || 'Failed to start test run');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className={cn('flex w-full flex-col gap-5', embedded ? 'p-0' : 'mx-auto max-w-[1100px] p-6')}
    >
      {!embedded ? (
        <>
          <Link
            to="/pulse/runs"
            className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Runs
          </Link>

          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Start a test run</h1>
            <p className="mt-1 max-w-4xl text-sm leading-relaxed text-muted-foreground">
              Pulse owns the run: pick the source and scope, Pulse selects affected tests, leases
              k8s runtime, executes, judges flakes, and publishes a signed report. Jenkins and
              GitHub Actions are optional bridges.
            </p>
          </div>
        </>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-4">
          <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="flex items-center gap-2 border-b px-4 py-3">
              <span className="grid h-6 w-6 place-items-center rounded-md bg-primary/10 text-[11px] font-bold text-primary">
                1
              </span>
              <h2 className="text-sm font-semibold">Trigger source</h2>
            </div>
            <div className="grid gap-2 p-4 sm:grid-cols-3 xl:grid-cols-5">
              {SOURCES.map((item) => (
                <SourceCard
                  key={item.key}
                  source={item}
                  active={source === item.key}
                  onSelect={setSource}
                />
              ))}
            </div>
            <div className="space-y-3 border-t px-4 py-3">
              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground">GitHub PR URL</span>
                <Input
                  value={prUrl}
                  onChange={(event) => setPrUrl(event.target.value)}
                  placeholder="https://github.com/org/repo/pull/123"
                />
              </label>
              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground">Connected repo</span>
                <select
                  value={repoId}
                  onChange={(event) => setRepoId(event.target.value)}
                  className="h-10 rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/40"
                >
                  <option value="">
                    {loadingConnections ? 'Loading connected repos...' : 'Auto-match from PR URL'}
                  </option>
                  {connections.map((connection) => (
                    <option key={connection.id} value={connection.id}>
                      {connection.repo_full_name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Link2 className="h-3.5 w-3.5" />
                <span>
                  {pr
                    ? `PR #${pr.prNumber} - ${effectiveConnection?.repo_full_name || pr.repo}`
                    : 'Pulse will match the PR URL to a connected GitHub repo.'}
                </span>
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="flex items-center gap-2 border-b px-4 py-3">
              <span className="grid h-6 w-6 place-items-center rounded-md bg-primary/10 text-[11px] font-bold text-primary">
                2
              </span>
              <h2 className="text-sm font-semibold">Test scope</h2>
              <span className="ml-auto text-xs text-muted-foreground">
                which suites are in play
              </span>
            </div>
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <ToggleChip active={scope.unit} onClick={() => setScopeValue('unit')}>
                  <TestTube2 className="h-3.5 w-3.5" />
                  Unit tests
                </ToggleChip>
                <ToggleChip active={scope.e2e} onClick={() => setScopeValue('e2e')}>
                  <Globe2 className="h-3.5 w-3.5" />
                  e2e tests
                </ToggleChip>
              </div>
              <div className="flex flex-wrap items-center gap-3 border-t pt-3">
                <span className="text-xs font-semibold text-muted-foreground">Selection</span>
                <Segmented
                  options={SELECTION_MODES}
                  value={selectionMode}
                  onChange={setSelectionMode}
                />
                <span className="text-xs font-semibold text-muted-foreground">Risk budget</span>
                <Segmented options={RISK_BUDGETS} value={riskBudget} onChange={setRiskBudget} />
              </div>
              <label className="flex items-center gap-2 border-t pt-3 text-sm">
                <input
                  type="checkbox"
                  checked={includeQuarantined}
                  onChange={(event) => setIncludeQuarantined(event.target.checked)}
                  className="h-4 w-4 rounded border"
                />
                <span className="text-muted-foreground">
                  Include quarantined flakes in this run
                </span>
              </label>
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="flex items-center gap-2 border-b px-4 py-3">
              <span className="grid h-6 w-6 place-items-center rounded-md bg-primary/10 text-[11px] font-bold text-primary">
                3
              </span>
              <h2 className="text-sm font-semibold">Runtime</h2>
              <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                k8s - PR_Pipelines pool
              </span>
            </div>
            <div className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground">Runner pool</span>
                <select
                  value={runtimePool}
                  onChange={(event) => setRuntimePool(event.target.value)}
                  className="h-10 rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/40"
                >
                  {RUNTIME_POOLS.map((pool) => (
                    <option key={pool} value={pool}>
                      {pool}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground">Runners</span>
                <Input
                  type="number"
                  min="1"
                  max="64"
                  value={runnerCount}
                  onChange={(event) => setRunnerCount(event.target.value)}
                />
              </label>
            </div>
            <div className="grid gap-3 border-t p-4 sm:grid-cols-3">
              <RuntimeTile icon={Flame} label="Pool" value="warm - 6 ready" note="lease in ~3s" />
              <RuntimeTile
                icon={Cpu}
                label="Runners"
                value={`${runnerCount || 4} parallel`}
                note="framework shards"
              />
              <RuntimeTile
                icon={Package}
                label="Artifacts"
                value="JUnit - cov - traces"
                note="captured + signed"
              />
            </div>
          </section>
        </div>

        <aside className={cn('lg:sticky lg:self-start', embedded ? 'lg:top-0' : 'lg:top-6')}>
          <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="border-b px-4 py-3">
              <h2 className="text-sm font-semibold">Run preview</h2>
            </div>
            <div className="space-y-2.5 px-4 py-4 text-sm">
              {[
                ['Source', pr ? `PR #${pr.prNumber}` : 'Waiting for PR URL'],
                ['Repo', effectiveConnection?.repo_full_name || pr?.repo || 'Auto-match'],
                ['Scope', scopeText || 'unit'],
                [
                  'Selection',
                  selectionMode === 'full_suite' ? 'full suite' : `Pulse selection - ${riskBudget}`,
                ],
                [
                  'Will run',
                  selectionMode === 'full_suite' ? 'full requested suite' : selectedBudget.selected,
                ],
                ['Quarantined', includeQuarantined ? 'included' : 'excluded'],
                ['Runtime', `${runtimePool} - ${runnerCount || 4} runners`],
                ['Rollout', 'shadow (observe only)'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="text-right font-semibold">{value}</span>
                </div>
              ))}
            </div>
            <div className="border-t px-4 py-2.5 text-xs leading-relaxed text-muted-foreground">
              {selectionMode === 'full_suite'
                ? 'Full-suite run: no cut-line. Coverage and flake verdicts re-baseline the risk model for this repo.'
                : `Pulse symbol impact plus predicted P(fail) at the ${riskBudget} budget selects ${selectedBudget.selected}; the rest reuse cache where possible.`}
            </div>
            <div className="space-y-2 border-t p-4">
              <Button className="w-full" disabled={!canCreate} onClick={() => createRun()}>
                {creating ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                Start run
              </Button>
              <Button
                className="w-full"
                variant="outline"
                disabled={!canCreate}
                onClick={() => createRun('dry_run')}
              >
                <ShieldCheck className="h-4 w-4" />
                Dry-run selection only
              </Button>
            </div>
          </section>

          <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
            <Info className="mb-1 h-3.5 w-3.5" />
            <div>
              <span className="font-semibold">
                {effectiveConnection?.repo_full_name || 'Selected repo'}
              </span>{' '}
              starts in <span className="font-mono">shadow</span> mode. This run observes and
              reports until Settings promotes the repo to enforce.
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function PulseStartRunDialog({ open, onOpenChange, onCreated }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[1180px] p-0 lg:w-[86%]" bodyClassName="flex flex-col">
        <DialogHeader className="shrink-0 border-b bg-background px-6 py-4 pr-12">
          <DialogTitle>Start a test run</DialogTitle>
          <DialogDescription>
            Pick the source and scope, then let Pulse select affected tests and lease runtime.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          <PulseStartRunForm embedded onCreated={onCreated} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function PulseStartRun() {
  return <PulseStartRunForm />;
}
