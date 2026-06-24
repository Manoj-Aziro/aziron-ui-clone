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
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
  standing:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200',
  mis_collected:
    'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200',
  healthy:
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-200',
};

const SUITE_LABEL = {
  standing: 'Standing red',
  mis_collected: 'Mis-collected',
  healthy: 'Healthy',
};

const SUITE_BAR_TONE = {
  standing: 'bg-amber-500',
  mis_collected: 'bg-rose-500',
  healthy: 'bg-emerald-500',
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

function parseAnimatedValue(value) {
  const text = String(value ?? '');
  const match = text.match(/^(-?\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!match) return null;

  const numericText = match[1];
  const target = Number.parseFloat(numericText.replace(/,/g, ''));
  if (!Number.isFinite(target)) return null;

  const decimals = numericText.includes('.') ? numericText.split('.')[1].length : 0;
  return {
    decimals,
    suffix: match[2] || '',
    target,
    useGrouping: numericText.includes(','),
  };
}

function formatAnimatedValue(parsed, current) {
  return `${current.toLocaleString(undefined, {
    maximumFractionDigits: parsed.decimals,
    minimumFractionDigits: parsed.decimals,
    useGrouping: parsed.useGrouping,
  })}${parsed.suffix}`;
}

function AnimatedKpiValue({ value, className }) {
  const parsed = useMemo(() => parseAnimatedValue(value), [value]);
  const [displayNumber, setDisplayNumber] = useState(0);

  useEffect(() => {
    if (!parsed) return undefined;

    let animationFrame;
    const startedAt = performance.now();
    const duration = 850;

    const tick = (now) => {
      const progress = Math.min((now - startedAt) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = parsed.target * eased;
      setDisplayNumber(current);

      if (progress < 1) animationFrame = requestAnimationFrame(tick);
    };

    animationFrame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrame);
  }, [parsed]);

  return (
    <div className={className}>
      {parsed ? formatAnimatedValue(parsed, displayNumber) : String(value ?? '')}
    </div>
  );
}

function KpiCard({ icon: Icon, label, value, detail, tone, sample }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-muted-foreground">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-4 w-4" />
          </span>
          <span className="truncate">{label}</span>
        </div>
      </div>
      <AnimatedKpiValue
        key={String(value ?? '')}
        className={cn('mt-2 text-2xl font-bold tracking-tight', tone)}
        value={value}
      />
      <div className="mt-1 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
        <span className="truncate">{detail}</span>
        {sample ? <SampleBadge /> : null}
      </div>
    </div>
  );
}

function KpiSkeleton() {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <Skeleton className="h-8 w-8" />
        <Skeleton className="h-3 w-24" />
      </div>
      <Skeleton className="mt-3 h-7 w-20" />
      <Skeleton className="mt-2 h-3 w-32" />
    </div>
  );
}

function TableSkeleton({ columns = 6, rows = 5 }) {
  return (
    <div className="p-4">
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, rowIndex) => (
          <div
            key={rowIndex}
            className="grid gap-3"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((__, columnIndex) => (
              <Skeleton
                key={columnIndex}
                className={cn('h-4', columnIndex === 0 ? 'w-full' : 'w-3/4 justify-self-end')}
              />
            ))}
          </div>
        ))}
      </div>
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
        'inline-flex shrink-0 items-center gap-1 rounded border border-amber-200/70 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium leading-none text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200',
        className
      )}
    >
      <FlaskConical className="h-3 w-3 text-amber-600 dark:text-amber-300" />
      sample
    </span>
  );
}

function SegmentedFilter({ options, value, onChange }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-md border border-input bg-background p-1 shadow-sm">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={cn(
            'rounded-sm px-2.5 py-1 text-xs font-medium transition-colors',
            value === option.value
              ? 'bg-accent text-accent-foreground'
              : 'text-muted-foreground hover:bg-accent/70 hover:text-accent-foreground'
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
    const rows = live
      ? [
          [
            'repo',
            'branch',
            'status',
            'files',
            'symbols',
            'cross_repo_role',
            'routes_served',
            'service_calls',
          ],
          ...liveRepos.map((repo) => {
            const crossRepo = repo.cross_repo || {};
            return [
              repo.repo,
              repo.branch,
              repo.status,
              repo.files,
              repo.symbols,
              crossRepo.role,
              crossRepo.contracts,
              crossRepo.dependencies,
            ];
          }),
        ]
      : [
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
      .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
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
          <h1 className="text-xl font-semibold tracking-tight">Fleet</h1>
          {loadingFleet ? (
            <Skeleton className="mt-2 h-4 w-96 max-w-full" />
          ) : (
            <p className="text-sm text-muted-foreground">
              {live
                ? `${fleet.repos_total} repos · ${fleet.repos_indexed} indexed · ${fleet.runners_live} warm-pool runner${fleet.runners_live === 1 ? '' : 's'} live`
                : '16 repos - Go + TS + Python - 5 onboarded - 2 enforcing - 1 advisory - 1 shadow - 1 warming'}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={loadFleet}
            disabled={loadingFleet}
            className="h-8 px-2.5 text-xs md:text-xs"
          >
            <RefreshCw className={cn('h-4 w-4', loadingFleet && 'animate-spin')} />
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={exportCsv}
            disabled={loadingFleet}
            className="h-8 px-2.5 text-xs md:text-xs"
          >
            <Download className="h-4 w-4" />
            Export
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {loadingFleet ? (
          Array.from({ length: 4 }).map((_, index) => <KpiSkeleton key={index} />)
        ) : (
          <>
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
          </>
        )}
      </div>

      {loadingFleet ? (
        <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <div className="flex items-center gap-2 border-b px-4 py-3">
            <Skeleton className="h-4 w-4" />
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-5 w-14" />
          </div>
          <div className="divide-y">
            {Array.from({ length: 2 }).map((_, index) => (
              <div key={index} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-5 w-16" />
                <Skeleton className="h-3 w-28" />
              </div>
            ))}
          </div>
        </section>
      ) : live && fleet.runners?.length ? (
        <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <div className="flex items-center gap-2 border-b px-4 py-3">
            <Server className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Warm-pool runners</h2>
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
            <h2 className="text-sm font-semibold">Repositories</h2>
            {loadingFleet ? (
              <Skeleton className="h-5 w-32" />
            ) : (
              <Badge variant="secondary">
                {live
                  ? `${fleet.repos_indexed} indexed · ${fleet.repos_total} linked`
                  : '5 onboarded - 11 not yet'}
              </Badge>
            )}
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
        {loadingFleet ? (
          <TableSkeleton columns={7} rows={5} />
        ) : live ? (
          <>
            <div className="max-h-[min(56vh,34rem)] overflow-auto">
              <Table className="min-w-[900px]">
                <TableHeader className="sticky top-0 z-10 bg-muted/70 shadow-[0_1px_0_hsl(var(--border)),0_8px_18px_-18px_hsl(var(--foreground))] backdrop-blur supports-[backdrop-filter]:bg-muted/80">
                  <TableRow>
                    <TableHead className="text-left text-xs font-semibold">Repo</TableHead>
                    <TableHead className="text-left text-xs font-semibold">Index</TableHead>
                    <TableHead className="text-right text-xs font-semibold">Files</TableHead>
                    <TableHead className="text-right text-xs font-semibold">Symbols</TableHead>
                    <TableHead className="text-left text-xs font-semibold">
                      Cross-repo role
                    </TableHead>
                    <TableHead className="text-right text-xs font-semibold">
                      Routes served
                    </TableHead>
                    <TableHead className="text-right text-xs font-semibold">
                      Service calls
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {liveRepos.map((repo, i) => {
                    const cr = repo.cross_repo || {};
                    return (
                      <TableRow
                        key={`${repo.repo}-${i}`}
                        className="last:border-0 hover:bg-muted/40"
                      >
                        <TableCell className="text-left">
                          <Link
                            to="/pulse/runs"
                            className="font-mono text-sm font-semibold underline-offset-4 hover:text-primary hover:underline"
                          >
                            {repo.repo}
                          </Link>
                          <div className="text-xs text-muted-foreground">{repo.branch}</div>
                        </TableCell>
                        <TableCell className="text-left">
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
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {repo.files}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {repo.symbols}
                        </TableCell>
                        <TableCell className="text-left">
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
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {cr.contracts ?? 0}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {cr.dependencies ?? 0}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            {liveRepos.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No repositories match this filter.
              </div>
            ) : null}
          </>
        ) : (
          <>
            <div className="max-h-[min(56vh,34rem)] overflow-auto">
              <Table className="min-w-[920px]">
                <TableHeader className="sticky top-0 z-10 bg-muted/70 shadow-[0_1px_0_hsl(var(--border)),0_8px_18px_-18px_hsl(var(--foreground))] backdrop-blur supports-[backdrop-filter]:bg-muted/80">
                  <TableRow>
                    <TableHead className="text-left text-xs font-semibold">Repo</TableHead>
                    <TableHead className="text-left text-xs font-semibold">Lang</TableHead>
                    <TableHead className="text-right text-xs font-semibold">Suite</TableHead>
                    <TableHead className="text-right text-xs font-semibold">Avg selected</TableHead>
                    <TableHead className="text-right text-xs font-semibold">Flake rate</TableHead>
                    <TableHead className="text-right text-xs font-semibold">Recall</TableHead>
                    <TableHead className="text-left text-xs font-semibold">Mode</TableHead>
                    <TableHead className="text-right text-xs font-semibold">Last run</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRepos.map((repo) => (
                    <TableRow key={repo.name} className="last:border-0 hover:bg-muted/40">
                      <TableCell className="text-left">
                        <Link
                          to="/pulse/runs"
                          className="font-mono text-sm font-semibold underline-offset-4 hover:text-primary hover:underline"
                        >
                          {repo.name}
                        </Link>
                        <div className="text-xs text-muted-foreground">{repo.runner}</div>
                      </TableCell>
                      <TableCell className="text-left">
                        <Badge variant="secondary" className="font-mono">
                          {repo.language}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="font-mono font-semibold">{repo.suite}</div>
                        <div className="text-xs text-muted-foreground">{repo.suiteDetail}</div>
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold text-emerald-600">
                        {repo.avgSelected}
                      </TableCell>
                      <TableCell className="text-right font-mono">{repo.flakeRate}</TableCell>
                      <TableCell className="text-right font-mono">{repo.recall}</TableCell>
                      <TableCell className="text-left">
                        <ModeBadge mode={repo.mode} />
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground">
                        {repo.lastRun}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {filteredRepos.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No repositories match this filter.
              </div>
            ) : null}
          </>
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
            <h2 className="text-sm font-semibold">Polyglot breakdown</h2>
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
              <h2 className="text-sm font-semibold">Rollout maturity</h2>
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
                  <span className="font-mono text-xl font-bold">{value}</span>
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
            <h2 className="text-sm font-semibold">Suite health - aziron-ui</h2>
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
        <div className="max-h-[min(56vh,34rem)] overflow-auto bg-background/30">
          <Table className="min-w-[920px]">
            <TableHeader className="sticky top-0 z-10 bg-muted/70 shadow-[0_1px_0_hsl(var(--border)),0_8px_18px_-18px_hsl(var(--foreground))] backdrop-blur supports-[backdrop-filter]:bg-muted/80">
              <TableRow className="border-y border-border/80 text-left hover:bg-transparent">
                <TableHead className="h-auto border-r border-border/60 px-4 py-3 text-left text-xs font-semibold text-foreground">
                  <span className="block">Suite path</span>
                  <span className="mt-0.5 block text-[10px] font-medium text-muted-foreground">
                    Expand for reason
                  </span>
                </TableHead>
                <TableHead className="h-auto border-r border-border/60 px-4 py-3 text-right text-xs font-semibold text-foreground">
                  <span className="block">Tests</span>
                  <span className="mt-0.5 block text-[10px] font-medium text-muted-foreground">
                    Count
                  </span>
                </TableHead>
                <TableHead className="h-auto border-r border-border/60 px-4 py-3 text-right text-xs font-semibold text-foreground">
                  <span className="block">Flake rate</span>
                  <span className="mt-0.5 block text-[10px] font-medium text-muted-foreground">
                    30 day
                  </span>
                </TableHead>
                <TableHead className="h-auto border-r border-border/60 px-4 py-3 text-right text-xs font-semibold text-foreground">
                  <span className="block">Defect catch</span>
                  <span className="mt-0.5 block text-[10px] font-medium text-muted-foreground">
                    Replay
                  </span>
                </TableHead>
                <TableHead className="h-auto border-r border-border/60 px-4 py-3 text-right text-xs font-semibold text-foreground">
                  <span className="block">Pick rate</span>
                  <span className="mt-0.5 block text-[10px] font-medium text-muted-foreground">
                    Pulse selected
                  </span>
                </TableHead>
                <TableHead className="h-auto border-r border-border/60 px-4 py-3 text-right text-xs font-semibold text-foreground">
                  <span className="block">Slowest</span>
                  <span className="mt-0.5 block text-[10px] font-medium text-muted-foreground">
                    Runtime
                  </span>
                </TableHead>
                <TableHead className="h-auto px-4 py-3 text-left text-xs font-semibold text-foreground">
                  <span className="block">Status</span>
                  <span className="mt-0.5 block text-[10px] font-medium text-muted-foreground">
                    Health band
                  </span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-border/70 bg-card">
              {filteredSuites.map((suite) => {
                const open = expandedSuite === suite.path;
                return (
                  <Fragment key={suite.path}>
                    <TableRow
                      className={cn(
                        'cursor-pointer transition hover:bg-muted/35',
                        open && 'bg-muted/25'
                      )}
                      onClick={() => setExpandedSuite(open ? null : suite.path)}
                    >
                      <TableCell className="text-left">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border bg-background text-muted-foreground">
                            <ChevronRight
                              className={cn('h-3.5 w-3.5 transition', open && 'rotate-90')}
                            />
                          </span>
                          <span className="min-w-0 break-all font-mono text-sm font-medium leading-5">
                            {suite.path}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {suite.tests || '-'}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {suite.flake}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {suite.catchRate}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="ml-auto flex w-28 items-center gap-2">
                          <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted shadow-inner">
                            <span
                              className={cn(
                                'block h-full rounded-full',
                                SUITE_BAR_TONE[suite.type] || 'bg-primary'
                              )}
                              style={{ width: `${suite.selected}%` }}
                            />
                          </span>
                          <span className="w-9 font-mono text-xs text-muted-foreground">
                            {suite.selected}%
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground">
                        {suite.slowest}
                      </TableCell>
                      <TableCell className="text-left">
                        <span
                          className={cn(
                            'inline-flex whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium',
                            SUITE_TONE[suite.type]
                          )}
                        >
                          {SUITE_LABEL[suite.type] || suite.type.replace('_', '-')}
                        </span>
                      </TableCell>
                    </TableRow>
                    {open ? (
                      <TableRow className="bg-muted/20 hover:bg-muted/20">
                        <TableCell colSpan={7} className="text-left">
                          <div className="rounded-lg border bg-background px-3 py-2 text-xs leading-relaxed text-muted-foreground shadow-sm">
                            {suite.note}
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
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
