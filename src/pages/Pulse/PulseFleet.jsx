import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  Code2,
  Download,
  Flame,
  FlaskConical,
  GitFork,
  History,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { pulseApi } from '@/services/pulseApiService';

const ROLE_TONE = {
  hub: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  provider: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  consumer: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  leaf: 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
};

const REPOS = [
  {
    name: 'aziron-ui',
    language: 'TS',
    runner: 'vitest + Playwright',
    suite: '3,014',
    suiteDetail: '325 files',
    avgSelected: '2-3%',
    flakeRate: '1.6%',
    recall: '99.9%',
    mode: 'enforcing',
    lastRun: '#173 - 6m ago',
  },
  {
    name: 'Aziron (server)',
    language: 'Go',
    runner: 'go test',
    suite: '~311',
    suiteDetail: '_test.go pkgs',
    avgSelected: '4%',
    flakeRate: '0.4%',
    recall: '99.7%',
    mode: 'enforcing',
    lastRun: 'b#2204 - 22m ago',
  },
  {
    name: 'aziron-pulse',
    language: 'Go',
    runner: 'go test',
    suite: '430',
    suiteDetail: 'tests',
    avgSelected: '6%',
    flakeRate: '0.9%',
    recall: 'advisory',
    mode: 'advisory',
    lastRun: 'b#881 - 1h ago',
  },
  {
    name: 'aziron-mcp',
    language: 'Go',
    runner: 'go test',
    suite: '312',
    suiteDetail: 'tests',
    avgSelected: '5%',
    flakeRate: '0.7%',
    recall: '-',
    mode: 'shadow',
    lastRun: 'b#214 - 3h ago',
  },
  {
    name: 'aziron-canvas',
    language: 'Go',
    runner: 'go test',
    suite: 'warming',
    suiteDetail: 'baseline indexing',
    avgSelected: '-',
    flakeRate: '-',
    recall: '-',
    mode: 'warming',
    lastRun: '-',
  },
];

const PENDING_REPOS = [
  ['aziron-keka', 'Go'],
  ['aziron-ta', 'Py'],
  ['aziron-docling-service', 'Py'],
  ['aziron-jupyter', 'Py'],
  ['aziron-cli', 'Go'],
  ['aziron-api-automation', 'TS'],
  ['aziron-api-catalog', 'TS'],
  ['aziron-canvas-studio', 'TS'],
  ['aziron-docs', 'MD'],
  ['aziron-visitor-mngt', 'TS'],
  ['aziron-mock', 'Go'],
];

const SUITES = [
  {
    path: 'src/__tests__/constants.test.js',
    type: 'standing',
    tests: 14,
    flake: '-',
    catchRate: 0,
    selected: 12,
    slowest: '0.4s',
    note: 'Standing red: frozen copy constant drifted from source.',
  },
  {
    path: 'src/services/insuranceGmiService.test.js',
    type: 'standing',
    tests: 31,
    flake: '-',
    catchRate: 0,
    selected: 34,
    slowest: '1.1s',
    note: 'Standing red: mocks a removed GMI endpoint.',
  },
  {
    path: 'src/components/__tests__/sidebar-left.test.jsx',
    type: 'standing',
    tests: 9,
    flake: '-',
    catchRate: 0,
    selected: 8,
    slowest: '0.7s',
    note: 'Standing red: nav label renamed, test still queries the old copy.',
  },
  {
    path: 'e2e/auth.spec.ts',
    type: 'mis_collected',
    tests: 0,
    flake: '-',
    catchRate: 0,
    selected: 0,
    slowest: '-',
    note: 'Playwright spec swept into the vitest glob.',
  },
  {
    path: 'e2e/agent-chat.spec.ts',
    type: 'mis_collected',
    tests: 0,
    flake: '-',
    catchRate: 0,
    selected: 0,
    slowest: '-',
    note: 'Playwright spec needs include/exclude cleanup before enforce.',
  },
  {
    path: 'src/pages/interview/__tests__/InterviewSettings.test.jsx',
    type: 'healthy',
    tests: 19,
    flake: '0.0%',
    catchRate: 1,
    selected: 46,
    slowest: '1.7s',
    note: 'High-signal suite: caught a change-induced regression in shadow replay.',
  },
  {
    path: 'src/__tests__/App.test.jsx',
    type: 'healthy',
    tests: 27,
    flake: '0.0%',
    catchRate: 0,
    selected: 58,
    slowest: '3.1s',
    note: 'Stable high-signal smoke suite.',
  },
  {
    path: 'src/utils/__tests__/mergeStreamText.test.js',
    type: 'healthy',
    tests: 12,
    flake: '0.0%',
    catchRate: 0,
    selected: 19,
    slowest: '0.3s',
    note: 'Stable pure-function suite.',
  },
];

const MODE_TONE = {
  enforcing: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  advisory: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  shadow: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  warming: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
};

const SUITE_TONE = {
  standing: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  mis_collected: 'bg-red-500/15 text-red-700 dark:text-red-300',
  healthy: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
};

const MODE_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'enforcing', label: 'Enforcing' },
  { value: 'advisory', label: 'Advisory' },
  { value: 'shadow', label: 'Shadow' },
  { value: 'warming', label: 'Warming' },
];

const SUITE_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'standing', label: 'Standing-red' },
  { value: 'mis_collected', label: 'Mis-collected' },
  { value: 'healthy', label: 'Healthy' },
];

function KpiCard({ icon: Icon, label, value, detail, tone, sample }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </span>
        {label}
        {sample ? <SampleBadge className="ml-auto" /> : null}
      </div>
      <div className={cn('mt-2 text-3xl font-bold tracking-tight', tone)}>{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{detail}</div>
    </div>
  );
}

function ModeBadge({ mode }) {
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2 py-0.5 text-xs font-semibold capitalize',
        MODE_TONE[mode] || MODE_TONE.warming
      )}
    >
      {mode}
    </span>
  );
}

// SampleBadge marks a section whose numbers are an illustrative model rather than live fleet
// telemetry. It is rendered only when the fleet API is live, so these analytic panels are never
// presented as live fact alongside the real repos/runners data. Pulse has no recall, rollout-mode,
// per-language, or suite-health aggregation surfaced yet (see fleet handler) — until it does, these
// stay explicitly labelled.
function SampleBadge({ className }) {
  return (
    <span
      title="Illustrative model — not yet wired to live fleet telemetry"
      className={cn(
        'inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300',
        className
      )}
    >
      <FlaskConical className="h-3 w-3" />
      Sample model
    </span>
  );
}

function SegmentedFilter({ options, value, onChange }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-lg border bg-muted/30 p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={cn(
            'rounded-md px-2.5 py-1 text-xs font-semibold transition',
            value === option.value
              ? 'bg-card text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export default function PulseFleet() {
  const [repoFilter, setRepoFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('all');
  const [pendingOpen, setPendingOpen] = useState(false);
  const [suiteFilter, setSuiteFilter] = useState('all');
  const [suiteSearch, setSuiteSearch] = useState('');
  const [expandedSuite, setExpandedSuite] = useState(null);
  const [fleet, setFleet] = useState(null);
  const [loadingFleet, setLoadingFleet] = useState(true);

  const loadFleet = async () => {
    setLoadingFleet(true);
    try {
      setFleet(await pulseApi.fleet());
    } catch {
      setFleet(null);
    } finally {
      setLoadingFleet(false);
    }
  };
  useEffect(() => {
    loadFleet();
  }, []);

  const live = !!fleet;
  const liveRepos = useMemo(() => {
    const q = repoFilter.trim().toLowerCase();
    return (fleet?.repos || []).filter((r) => !q || r.repo.toLowerCase().includes(q));
  }, [fleet, repoFilter]);

  const filteredRepos = useMemo(() => {
    const q = repoFilter.trim().toLowerCase();
    return REPOS.filter((repo) => {
      if (modeFilter !== 'all' && repo.mode !== modeFilter) return false;
      if (!q) return true;
      return `${repo.name} ${repo.language} ${repo.runner}`.toLowerCase().includes(q);
    });
  }, [modeFilter, repoFilter]);

  const filteredSuites = useMemo(() => {
    const q = suiteSearch.trim().toLowerCase();
    return SUITES.filter((suite) => {
      if (suiteFilter !== 'all' && suite.type !== suiteFilter) return false;
      if (!q) return true;
      return `${suite.path} ${suite.note}`.toLowerCase().includes(q);
    });
  }, [suiteFilter, suiteSearch]);

  const exportCsv = () => {
    const rows = [
      ['repo', 'language', 'runner', 'suite', 'avg_selected', 'flake_rate', 'recall', 'mode'],
      ...filteredRepos.map((repo) => [
        repo.name,
        repo.language,
        repo.runner,
        repo.suite,
        repo.avgSelected,
        repo.flakeRate,
        repo.recall,
        repo.mode,
      ]),
    ];
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'pulse-fleet.csv';
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Fleet CSV exported');
  };

  return (
    <div className="flex min-h-full flex-col gap-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Fleet</h1>
          <p className="text-sm text-muted-foreground">
            {live
              ? `${fleet.repos_total} repos · ${fleet.repos_indexed} indexed · ${fleet.runners_live} warm-pool runner${fleet.runners_live === 1 ? '' : 's'} live`
              : '16 repos - Go + TS + Python - 5 onboarded - 2 enforcing - 1 advisory - 1 shadow - 1 warming'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={loadFleet} disabled={loadingFleet}>
            <RefreshCw className={cn('h-4 w-4', loadingFleet && 'animate-spin')} />
            Refresh
          </Button>
          <Button variant="outline" onClick={exportCsv}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          icon={Layers}
          label="Repos indexed"
          value={live ? String(fleet.repos_indexed) : '5'}
          detail={live ? `of ${fleet.repos_total} linked` : 'of 16 in estate'}
        />
        <KpiCard
          icon={Server}
          label="Warm-pool runners"
          value={live ? String(fleet.runners_live) : '—'}
          detail={live ? 'live + heartbeating' : 'k8s lease pool'}
          tone={live && fleet.runners_live > 0 ? 'text-emerald-600' : undefined}
        />
        <KpiCard
          icon={Target}
          label="Fleet recall"
          value="99.9%"
          detail="aziron-ui - faulty-change"
          tone="text-emerald-600"
          sample
        />
        <KpiCard
          icon={Flame}
          label="Standing-red suites"
          value="23"
          detail="aziron-ui - invisible to gate"
          tone="text-amber-600"
          sample
        />
      </div>

      {live && fleet.runners?.length ? (
        <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <div className="flex items-center gap-2 border-b px-4 py-3">
            <Server className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-base font-semibold">Warm-pool runners</h2>
            <Badge variant="secondary">{fleet.runners.length} live</Badge>
          </div>
          <div className="divide-y">
            {fleet.runners.map((rn) => (
              <div key={rn.pod} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <span className="flex items-center gap-2 font-mono font-semibold">
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      rn.status === 'ready' ? 'bg-emerald-500' : 'bg-amber-500'
                    )}
                  />
                  {rn.pod}
                </span>
                <Badge variant="secondary">{rn.status}</Badge>
                <span className="text-xs text-muted-foreground">
                  {rn.jobs}/{rn.max_jobs} jobs
                  {rn.version ? ` · ${rn.version}` : ''}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-base font-semibold">Repositories</h2>
            <Badge variant="secondary">
              {live
                ? `${fleet.repos_indexed} indexed · ${fleet.repos_total} linked`
                : '5 onboarded - 11 not yet'}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={repoFilter}
                onChange={(event) => setRepoFilter(event.target.value)}
                placeholder="Filter repos..."
                className="pl-8"
              />
            </div>
            <SegmentedFilter options={MODE_FILTERS} value={modeFilter} onChange={setModeFilter} />
          </div>
        </div>
        {live ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-semibold">Repo</th>
                  <th className="px-4 py-2 font-semibold">Index</th>
                  <th className="px-4 py-2 text-right font-semibold">Files</th>
                  <th className="px-4 py-2 text-right font-semibold">Symbols</th>
                  <th className="px-4 py-2 font-semibold">Cross-repo role</th>
                  <th className="px-4 py-2 text-right font-semibold">Routes served</th>
                  <th className="px-4 py-2 text-right font-semibold">Service calls</th>
                </tr>
              </thead>
              <tbody>
                {liveRepos.map((repo, i) => {
                  const cr = repo.cross_repo || {};
                  return (
                    <tr key={`${repo.repo}-${i}`} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="px-4 py-3">
                        <Link
                          to="/pulse/runs"
                          className="font-mono text-sm font-semibold underline-offset-4 hover:text-primary hover:underline"
                        >
                          {repo.repo}
                        </Link>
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
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {cr.contracts ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {cr.dependencies ?? 0}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {liveRepos.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                {loadingFleet ? 'Loading fleet…' : 'No repositories match this filter.'}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-semibold">Repo</th>
                  <th className="px-4 py-2 font-semibold">Lang</th>
                  <th className="px-4 py-2 text-right font-semibold">Suite</th>
                  <th className="px-4 py-2 text-right font-semibold">Avg selected</th>
                  <th className="px-4 py-2 text-right font-semibold">Flake rate</th>
                  <th className="px-4 py-2 text-right font-semibold">Recall</th>
                  <th className="px-4 py-2 font-semibold">Mode</th>
                  <th className="px-4 py-2 text-right font-semibold">Last run</th>
                </tr>
              </thead>
              <tbody>
                {filteredRepos.map((repo) => (
                  <tr key={repo.name} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <Link
                        to="/pulse/runs"
                        className="font-mono text-sm font-semibold underline-offset-4 hover:text-primary hover:underline"
                      >
                        {repo.name}
                      </Link>
                      <div className="text-xs text-muted-foreground">{repo.runner}</div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="secondary" className="font-mono">
                        {repo.language}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-mono font-semibold">{repo.suite}</div>
                      <div className="text-xs text-muted-foreground">{repo.suiteDetail}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-600">
                      {repo.avgSelected}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">{repo.flakeRate}</td>
                    <td className="px-4 py-3 text-right font-mono">{repo.recall}</td>
                    <td className="px-4 py-3">
                      <ModeBadge mode={repo.mode} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground">
                      {repo.lastRun}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredRepos.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No repositories match this filter.
              </div>
            ) : null}
          </div>
        )}
        <div className="border-t">
          <button
            type="button"
            onClick={() => setPendingOpen((value) => !value)}
            className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm hover:bg-muted/40"
          >
            <span className="flex items-center gap-2 text-muted-foreground">
              <ChevronRight className={cn('h-4 w-4 transition', pendingOpen && 'rotate-90')} />
              Not yet onboarded
              <Badge variant="secondary">11 repos</Badge>
            </span>
            <span className="text-xs text-muted-foreground">queued for baseline indexing</span>
          </button>
          {pendingOpen ? (
            <div className="grid border-t sm:grid-cols-2 xl:grid-cols-3">
              {PENDING_REPOS.map(([repo, language]) => (
                <div
                  key={repo}
                  className="flex items-center justify-between gap-3 border-b border-r px-4 py-3 last:border-b-0"
                >
                  <span className="truncate font-mono text-sm">{repo}</span>
                  <span className="flex items-center gap-2">
                    <Badge variant="secondary" className="font-mono">
                      {language}
                    </Badge>
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Loader2 className="h-3 w-3" />
                      queued
                    </span>
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <section className="rounded-xl border bg-card shadow-sm">
          <div className="flex items-center gap-2 border-b px-4 py-3">
            <Code2 className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-base font-semibold">Polyglot breakdown</h2>
            {live ? <SampleBadge className="ml-auto" /> : null}
          </div>
          <div className="space-y-4 p-4">
            <div className="flex h-2 overflow-hidden rounded-full bg-muted">
              <span className="bg-blue-500" style={{ width: '40%' }} />
              <span className="bg-emerald-500" style={{ width: '50%' }} />
              <span className="bg-amber-500" style={{ width: '10%' }} />
            </div>
            {[
              ['TypeScript', 'aziron-ui - 3,014 unit tests', '1 repo', 'bg-blue-500'],
              ['Go', 'server / pulse / mcp - go test', '3 repos', 'bg-emerald-500'],
              ['Python', 'warming - 0 onboarded', '0 repos', 'bg-amber-500'],
            ].map(([label, detail, count, dot]) => (
              <div key={label} className="flex items-center gap-2 text-sm">
                <span className={cn('h-2 w-2 rounded-sm', dot)} />
                <span className="w-24 font-medium">{label}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {detail}
                </span>
                <span className="font-mono text-xs text-muted-foreground">{count}</span>
              </div>
            ))}
            <div className="rounded-lg border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
              Selection runner is language-aware: vitest symbol graph for TS, go test -run for Go
              packages, and pytest -k for Python warming repos.
            </div>
          </div>
        </section>

        <section className="rounded-xl border bg-card shadow-sm xl:col-span-2">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-base font-semibold">Rollout maturity</h2>
              {live ? <SampleBadge /> : null}
            </div>
            <Link to="/pulse/settings/rollout" className="text-xs font-semibold text-primary">
              Configure
            </Link>
          </div>
          <div className="grid divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
            {[
              ['Enforcing', '2', 'aziron-ui - Aziron server', CheckCircle2, 'text-emerald-600'],
              ['Advisory', '1', 'aziron-pulse', Target, 'text-blue-600'],
              ['Shadow', '1', 'aziron-mcp', History, 'text-amber-600'],
              ['Warming', '1', 'aziron-canvas - indexing', Loader2, 'text-muted-foreground'],
            ].map(([label, value, detail, Icon, tone]) => (
              <button
                key={label}
                type="button"
                onClick={() => setModeFilter(label.toLowerCase())}
                className="p-4 text-left transition hover:bg-muted/40"
              >
                <div className="flex items-center justify-between gap-3">
                  <Icon className={cn('h-5 w-5', tone)} />
                  <span className="font-mono text-2xl font-bold">{value}</span>
                </div>
                <div className="mt-2 text-sm font-semibold">{label}</div>
                <div className="text-xs text-muted-foreground">{detail}</div>
              </button>
            ))}
          </div>
          <div className="border-t px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            Promotion gate: a repo advances only after at least 30 shadow merges with recall above
            99.5% and 0 escapes. aziron-ui is the enforcing candidate, pending the e2e
            mis-collection fix.
          </div>
        </section>
      </div>

      <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-base font-semibold">Suite health - aziron-ui</h2>
            <span className="text-xs text-muted-foreground">352 suites - 325 unit files</span>
            {live ? <SampleBadge /> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedFilter
              options={SUITE_FILTERS}
              value={suiteFilter}
              onChange={setSuiteFilter}
            />
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={suiteSearch}
                onChange={(event) => setSuiteSearch(event.target.value)}
                placeholder="Search suite path..."
                className="pl-8"
              />
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-2 font-semibold">Suite</th>
                <th className="px-4 py-2 text-right font-semibold">Tests</th>
                <th className="px-4 py-2 text-right font-semibold">Flake rate</th>
                <th className="px-4 py-2 text-right font-semibold">Defect-catch</th>
                <th className="px-4 py-2 text-right font-semibold">Selected</th>
                <th className="px-4 py-2 text-right font-semibold">Slowest</th>
                <th className="px-4 py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredSuites.map((suite) => {
                const open = expandedSuite === suite.path;
                return (
                  <Fragment key={suite.path}>
                    <tr
                      className="cursor-pointer border-b hover:bg-muted/40"
                      onClick={() => setExpandedSuite(open ? null : suite.path)}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <ChevronRight className={cn('h-4 w-4 transition', open && 'rotate-90')} />
                          <span className="font-mono text-sm">{suite.path}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{suite.tests || '-'}</td>
                      <td className="px-4 py-3 text-right font-mono">{suite.flake}</td>
                      <td className="px-4 py-3 text-right font-mono">{suite.catchRate}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="ml-auto flex w-28 items-center gap-2">
                          <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                            <span
                              className="block h-full rounded-full bg-primary"
                              style={{ width: `${suite.selected}%` }}
                            />
                          </span>
                          <span className="w-9 font-mono text-xs text-muted-foreground">
                            {suite.selected}%
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground">
                        {suite.slowest}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'inline-flex rounded-full px-2 py-0.5 text-xs font-semibold',
                            SUITE_TONE[suite.type]
                          )}
                        >
                          {suite.type.replace('_', '-')}
                        </span>
                      </td>
                    </tr>
                    {open ? (
                      <tr className="border-b bg-muted/20">
                        <td colSpan={7} className="px-4 py-3 text-xs text-muted-foreground">
                          {suite.note}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-xs text-muted-foreground">
          <span>
            Showing {filteredSuites.length} of {SUITES.length} indexed suites - 23 standing-red - 31
            mis-collected e2e
          </span>
          <span>Defect-catch is attributed from shadow replay; selected is Pulse pick-rate.</span>
        </div>
      </section>
    </div>
  );
}
