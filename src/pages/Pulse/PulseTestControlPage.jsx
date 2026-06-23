import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';

import { pulseApi } from '@/services/pulseApiService';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Box,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  ChevronsUpDown,
  Code2,
  Database,
  FileDiff,
  Filter,
  FolderX,
  Gauge,
  Gavel,
  GitBranch,
  GitFork,
  GitMerge,
  History,
  Info,
  Layers,
  LayoutDashboard,
  LineChart,
  MousePointerClick,
  Network,
  PackageCheck,
  Percent,
  Play,
  RotateCcw,
  Scale,
  ScanSearch,
  Search,
  ServerOff,
  ShieldCheck,
  Sigma,
  Target,
  TestTube2,
  TrendingDown,
  Workflow,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  BlastRadiusGraph,
  ChangeGraphKpiStrip,
  ImpactFlow,
  denoiseEdges,
} from '@/components/pulse/ChangeGraphViews';
import {
  ChangedFilesFocus,
  CoverageDistribution,
  CoverageFileTable,
  CoverageRiskBanner,
  CoverageSymbolMap,
  normalizeAreas,
} from '@/components/pulse/CoverageViews';
import { relativeTime } from '@/lib/pulse/format';
import { cn } from '@/lib/utils';

const PAGE_META = {
  signalchain: {
    title: 'SignalChain',
    subtitle: 'Impact -> Risk -> Selector -> Flake -> Auditor, with loopback re-execution',
    icon: GitFork,
  },
  selection: {
    title: 'Selection',
    subtitle: 'Review what changed, which tests Pulse picked, and what QA should check next',
    icon: Filter,
  },
  'change-graph': {
    title: 'Change graph',
    subtitle: 'PR -> changed symbols -> dependent modules -> candidate suites',
    icon: Network,
  },
  coverage: {
    title: 'Coverage',
    subtitle: 'Retained coverage, changed-line coverage, mutation lift, and Sonar attestation',
    icon: Target,
  },
  flake: {
    title: 'Flake docket',
    subtitle: 'Per-repo flaky test state, quarantine decisions, and fix PR queue',
    icon: Scale,
  },
  'risk-model': {
    title: 'Risk model',
    subtitle: 'Per-repo P(fail) features, calibration, drift, and retrain history',
    icon: BrainCircuit,
  },
  'code-intelligence': {
    title: 'Code intelligence',
    subtitle: 'Symbol graph, multi-repo dependencies, changed symbols, and impacted tests',
    icon: Database,
  },
  'shadow-replay': {
    title: 'Shadow replay',
    subtitle: '100 merge replay: Pulse selected set vs full-suite outcome',
    icon: History,
  },
};

function pageKeyFromPath(pathname) {
  if (pathname.includes('/flow')) return 'signalchain';
  if (pathname.includes('/signalchain')) return 'signalchain';
  if (pathname.includes('/selection')) return 'selection';
  if (pathname.includes('/change-graph')) return 'change-graph';
  if (pathname.includes('/coverage')) return 'coverage';
  if (pathname.includes('/flake')) return 'flake';
  if (pathname.includes('/risk-model')) return 'risk-model';
  if (pathname.includes('/code-intel')) return 'code-intelligence';
  if (pathname.includes('/code-intelligence')) return 'code-intelligence';
  if (pathname.includes('/shadow-replay')) return 'shadow-replay';
  return 'signalchain';
}

// useRunLens fetches a run-scoped lens slice when ?run=<id> is present. When no run is selected and
// the caller opts in (estateKey), it instead fetches the estate-wide rollup for that lens — pages
// that don't opt in fall back to the static v2.6 model. `estate` is true when the returned data is
// the estate rollup (vs a per-run slice), so callers can branch on the shape.
function useRunLens(lensKey, estateKey) {
  const [params] = useSearchParams();
  const run = params.get('run');
  const [data, setData] = useState(null);
  const [estate, setEstate] = useState(false);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let cancelled = false;
    if (!run) {
      if (!estateKey) {
        setData(null);
        setEstate(false);
        return undefined;
      }
      setLoading(true);
      pulseApi
        .testControlLens(estateKey)
        .then((d) => !cancelled && (setData(d), setEstate(true)))
        .catch(() => !cancelled && (setData(null), setEstate(false)))
        .finally(() => !cancelled && setLoading(false));
      return () => {
        cancelled = true;
      };
    }
    setLoading(true);
    setEstate(false);
    pulseApi
      .runLens(run, lensKey)
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setData(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [run, lensKey, estateKey]);
  return { data, loading, run, estate };
}

// useRunSubtitle derives a TRUTHFUL header subtitle for the selection/signalchain lenses when a run
// is selected via ?run=<id>. The page header would otherwise render a static PAGE_META.subtitle that
// embeds fabricated run numbers (PR/selected/loopbacks) which contradict the live run. We reuse the
// same lens slice the body renders, so the header can never drift from the body. Returns null until a
// run-scoped slice is available; callers fall back to the static (generic) subtitle in that case.
function useRunSubtitle(lensKey) {
  const [params] = useSearchParams();
  const run = params.get('run');
  const [data, setData] = useState(null);
  useEffect(() => {
    let cancelled = false;
    setData(null);
    if (!run || (lensKey !== 'selection' && lensKey !== 'signalchain')) {
      return undefined;
    }
    pulseApi
      .runLens(run, lensKey)
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setData(null));
    return () => {
      cancelled = true;
    };
  }, [run, lensKey]);

  if (!run || !data) return null;
  // An estate rollup (no run-scoped slice) won't carry pr_number; bail to the static subtitle then.
  if (data.pr_number == null && data.selected == null) return null;

  const pr = data.pr_number != null ? `PR ${data.pr_number}` : null;
  if (lensKey === 'selection') {
    const total = data.total_unit ?? 0;
    const changed = data.changed_files ?? 0;
    return [pr, `${changed} files changed`, `${data.selected ?? 0} of ${total} unit tests selected`]
      .filter(Boolean)
      .join(' · ');
  }
  // signalchain
  const candidates = data.candidates ?? 0;
  const loopbacks = Array.isArray(data.loopbacks) ? data.loopbacks.length : 0;
  return [
    pr,
    `${data.selected ?? 0} of ${candidates} ranked`,
    loopbacks === 1 ? '1 loopback fired' : `${loopbacks} loopbacks fired`,
  ]
    .filter(Boolean)
    .join(' · ');
}

function LiveBadge({ run }) {
  if (!run) return null;
  return (
    <Badge variant="default" className="bg-emerald-600">
      live · run {String(run).slice(0, 8)}
    </Badge>
  );
}

function DisabledButton({ children, title = 'Pending backend integration' }) {
  return (
    <Button variant="outline" disabled title={title} className="cursor-not-allowed opacity-45">
      {children}
    </Button>
  );
}

function Kpi({ icon: Icon, label, value, detail, tone }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </span>
        {label}
      </div>
      <div className={cn('mt-2 text-2xl font-bold tracking-tight', tone)}>{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{detail}</div>
    </div>
  );
}

function Panel({ icon: Icon, title, children, action, className }) {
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

function ProgressBar({ value, tone = 'bg-primary' }) {
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-muted">
      <span className={cn('block h-full rounded-full', tone)} style={{ width: `${value}%` }} />
    </span>
  );
}

// LensSkeleton is the first-paint placeholder shown while useRunLens is fetching (estate or per-run)
// and no data has arrived yet. It deliberately renders only neutral pulse rows — NEVER fabricated
// numbers — so an invented mock can't flash before the real estate/run slice resolves.
function LensSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="h-3 w-24 animate-pulse rounded bg-muted" />
            <div className="mt-3 h-6 w-16 animate-pulse rounded bg-muted" />
            <div className="mt-2 h-3 w-20 animate-pulse rounded bg-muted/70" />
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="border-b px-4 py-3">
          <div className="h-4 w-40 animate-pulse rounded bg-muted" />
        </div>
        <div className="divide-y">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <div className="h-3 flex-1 animate-pulse rounded bg-muted" />
              <div className="h-3 w-16 animate-pulse rounded bg-muted/70" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// LensEmpty is the honest empty state for a lens opened from the menu when the estate genuinely holds
// no runs yet. It states the truth and links to the runs list / new-run flow instead of inventing
// numbers. `icon`, `title`, and `hint` let each lens phrase its own empty copy.
function LensEmpty({ icon: Icon = TestTube2, title = 'No runs yet', hint }) {
  return (
    <Panel icon={Icon} title={title}>
      <div className="flex flex-col items-center gap-3 p-10 text-center">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-muted text-muted-foreground">
          <Icon className="h-6 w-6" />
        </span>
        <div className="text-sm text-muted-foreground">
          {hint || 'No runs yet — start a run or pick a recent run to populate this lens.'}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button asChild size="sm">
            <Link to="/pulse/runs/new">
              <Play className="h-4 w-4" />
              Start a run
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to="/pulse/runs">Pick a recent run</Link>
          </Button>
        </div>
      </div>
    </Panel>
  );
}

const VERDICT_TONE = {
  pass: 'text-emerald-600',
  fail_real: 'text-amber-600',
  fail_flake_quarantined: 'text-blue-600',
};

// VERDICT_META is the single source of truth for how every estate verdict renders: the canonical
// display order, the stacked-health-bar fill, a left-accent border for run rows, a soft pill tint,
// and a short human label. Driven off the verdicts the estate endpoint actually emits
// (pass / fail_real / flake / selection_only / blocked_infra) with an `unknown` fallback so an
// unexpected value can never crash a row or leave a colorless gap. Health = pass / (pass + fail_real),
// i.e. the share of decisive runs that passed — flake/selection_only/blocked_infra are non-decisive
// and excluded from the denominator so infra noise doesn't depress the headline pass-rate.
const VERDICT_META = {
  pass: {
    label: 'Passed',
    bar: 'bg-emerald-500',
    accent: 'border-l-emerald-500',
    pill: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
    dot: 'bg-emerald-500',
  },
  fail_real: {
    label: 'Real failures',
    bar: 'bg-rose-500',
    accent: 'border-l-rose-500',
    pill: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200',
    dot: 'bg-rose-500',
  },
  flake: {
    label: 'Flake',
    bar: 'bg-amber-400',
    accent: 'border-l-amber-400',
    pill: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200',
    dot: 'bg-amber-400',
  },
  selection_only: {
    label: 'Selection only',
    bar: 'bg-slate-400',
    accent: 'border-l-slate-400',
    pill: 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200',
    dot: 'bg-slate-400',
  },
  blocked_infra: {
    label: 'Blocked (infra)',
    bar: 'bg-zinc-400',
    accent: 'border-l-zinc-400',
    pill: 'bg-zinc-100 text-zinc-600 ring-1 ring-inset ring-zinc-300',
    dot: 'bg-zinc-400',
  },
  unknown: {
    label: 'Unknown',
    bar: 'bg-slate-300',
    accent: 'border-l-slate-300',
    pill: 'bg-slate-100 text-slate-500 ring-1 ring-inset ring-slate-200',
    dot: 'bg-slate-300',
  },
};

const VERDICT_ORDER = ['pass', 'fail_real', 'flake', 'selection_only', 'blocked_infra', 'unknown'];

const verdictMeta = (v) => VERDICT_META[v] || VERDICT_META.unknown;

// countVerdicts tallies a run list into an ordered {verdict, count, meta} list plus a decisive
// pass-rate. Decisive = pass + fail_real (the runs that actually rendered a test verdict); the rate
// is pass / decisive so a wall of blocked_infra runs can't masquerade as a healthy estate. Guards an
// absent / non-array `runs`.
function countVerdicts(runs) {
  const list = Array.isArray(runs) ? runs : [];
  const counts = list.reduce((acc, r) => {
    const v = r && r.verdict ? r.verdict : 'unknown';
    acc[v] = (acc[v] || 0) + 1;
    return acc;
  }, {});
  const ordered = VERDICT_ORDER.filter((v) => counts[v]).map((v) => ({
    verdict: v,
    count: counts[v],
    meta: verdictMeta(v),
  }));
  // Any verdict the backend invents outside VERDICT_ORDER still gets shown (as unknown-styled) rather
  // than silently dropped from the totals.
  Object.keys(counts)
    .filter((v) => !VERDICT_ORDER.includes(v))
    .forEach((v) => ordered.push({ verdict: v, count: counts[v], meta: verdictMeta(v) }));
  const total = list.length;
  const pass = counts.pass || 0;
  const failReal = counts.fail_real || 0;
  const decisive = pass + failReal;
  const passRate = decisive ? Math.round((pass / decisive) * 100) : null;
  return { ordered, total, pass, failReal, decisive, passRate };
}

// VerdictBar is the at-a-glance estate-health read: one horizontal stacked bar sized by verdict count,
// an inline legend with counts, and the decisive pass-rate. Replaces a row of disconnected chips with
// a single proportional surface you can scan in under a second. Renders nothing destructive when the
// run list is empty (callers gate on that). `dense` trims the chrome for the per-repo mini-cards.
function VerdictBar({ stats, dense = false }) {
  const { ordered, total, passRate } = stats;
  if (!total) return null;
  return (
    <div className={dense ? 'space-y-1.5' : 'space-y-3'}>
      <span
        className={cn(
          'flex w-full overflow-hidden rounded-full bg-muted',
          dense ? 'h-1.5' : 'h-2.5'
        )}
        role="img"
        aria-label={`Verdict mix across ${total} runs${passRate != null ? `, ${passRate}% pass rate` : ''}`}
      >
        {ordered.map((seg) => (
          <span
            key={seg.verdict}
            className={cn('h-full first:rounded-l-full last:rounded-r-full', seg.meta.bar)}
            style={{ width: `${(seg.count / total) * 100}%` }}
            title={`${seg.meta.label} · ${seg.count}`}
          />
        ))}
      </span>
      {dense ? null : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {ordered.map((seg) => (
            <span
              key={seg.verdict}
              className="flex items-center gap-1.5 text-xs text-muted-foreground"
            >
              <span className={cn('h-2 w-2 rounded-full', seg.meta.dot)} />
              <span className="font-medium text-foreground">{seg.meta.label}</span>
              <span className="font-mono tabular-nums">{seg.count}</span>
            </span>
          ))}
          {passRate != null ? (
            <span className="ml-auto text-xs text-muted-foreground">
              <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                {passRate}%
              </span>{' '}
              pass rate
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}

// RepoHealthCard answers "which repo is the problem" — per-repo run count, a dense verdict bar, and
// the decisive pass-rate. Derived from the run rows (repo + verdict) only; no fabricated metrics.
function RepoHealthCard({ repo, runs }) {
  const stats = countVerdicts(runs);
  const short = repo.includes('/') ? repo.split('/').slice(-1)[0] : repo;
  const owner = repo.includes('/') ? repo.split('/').slice(0, -1).join('/') : null;
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <GitBranch className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate font-mono text-sm font-semibold" title={repo}>
              {short}
            </span>
          </div>
          {owner ? (
            <div className="truncate pl-5 font-mono text-[11px] text-muted-foreground">{owner}</div>
          ) : null}
        </div>
        <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
          {stats.total} run{stats.total === 1 ? '' : 's'}
        </span>
      </div>
      <div className="mt-3">
        <VerdictBar stats={stats} dense />
      </div>
      <div className="mt-2.5 flex items-baseline justify-between">
        <span className="text-xs text-muted-foreground">
          {stats.pass} pass · {stats.failReal} fail
        </span>
        {stats.passRate != null ? (
          <span className="font-mono text-sm font-semibold tabular-nums">{stats.passRate}%</span>
        ) : (
          <span className="text-xs text-muted-foreground">no decisive runs</span>
        )}
      </div>
    </div>
  );
}

// EstateRunRow is the curated "pick a run" surface — a verdict-accented, hover-lifting card that links
// the whole row into the lens scoped to that run. Repo + PR# in mono, relative time, a tinted verdict
// pill, a selection-mode chip, a chevron affordance. Every field guarded; the row never breaks on a
// missing verdict / PR / timestamp.
function EstateRunRow({ run, lens }) {
  const verdict = run.verdict || 'unknown';
  const meta = verdictMeta(verdict);
  const repoShort = run.repo
    ? run.repo.includes('/')
      ? run.repo.split('/').slice(-1)[0]
      : run.repo
    : 'unknown repo';
  const when = relativeTime(run.created_at);
  return (
    <Link
      to={`/pulse/${lens}?run=${run.run_id}`}
      className={cn(
        'group flex items-center gap-3 border-l-2 px-4 py-2.5 transition-all',
        'hover:-translate-y-px hover:bg-muted/40 hover:shadow-sm',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        meta.accent
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-mono text-sm font-semibold" title={run.repo}>
            {repoShort}
          </span>
          {run.pr_number ? (
            <span className="shrink-0 font-mono text-xs text-muted-foreground">
              #{run.pr_number}
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {when || run.status || 'recent'}
        </span>
      </span>
      <span
        className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold', meta.pill)}
      >
        {meta.label}
      </span>
      {run.selection_mode ? (
        <span className="hidden shrink-0 rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground sm:inline">
          {run.selection_mode}
        </span>
      ) : null}
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
    </Link>
  );
}

// EstateEmpty is the honest onboarding card shown when the estate genuinely holds no runs. No
// fabricated numbers — just the truth and the two real next actions.
function EstateEmpty({ icon: Icon = TestTube2, title, lens }) {
  return (
    <div className="rounded-xl border bg-card shadow-sm">
      <div className="flex flex-col items-center gap-4 px-6 py-14 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          <Icon className="h-7 w-7" />
        </span>
        <div className="space-y-1">
          <div className="text-base font-semibold">No runs yet</div>
          <p className="max-w-sm text-sm text-muted-foreground">
            {title} has no measured runs yet. Start a run or open a recent one to populate the
            estate view and drill into a single run.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button asChild size="sm">
            <Link to="/pulse/runs/new">
              <Play className="h-4 w-4" />
              Start a run
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to={lens ? `/pulse/${lens}` : '/pulse/runs'}>Browse runs</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

// EstateDashboard is the shared, premium "no run selected" surface for every run-oriented lens. It
// composes: a header (eyebrow + lens title + the no-run explainer + a live meta badge), a KPI row the
// caller supplies (so Coverage keeps its coverage-specific tiles), the verdict-health bar, per-repo
// health cards, and the curated recent-run feed that doubles as the "pick a run" surface. The whole
// thing is a pure render of props — no hooks — so it's safe to call from any lens's estate branch.
function EstateDashboard({ lens, title, icon: Icon, runs, kpis, feedCap = 12 }) {
  const safeRuns = Array.isArray(runs) ? runs : [];
  const stats = countVerdicts(safeRuns);

  // Per-repo grouping, ordered by run count desc so the busiest repo leads.
  const byRepo = safeRuns.reduce((acc, r) => {
    const key = r && r.repo ? r.repo : 'unknown';
    (acc[key] = acc[key] || []).push(r);
    return acc;
  }, {});
  const repos = Object.entries(byRepo).sort((a, b) => b[1].length - a[1].length);

  // Newest-first feed, capped. Sorting by created_at desc is defensive — the endpoint already returns
  // newest-first, but a missing timestamp shouldn't reorder unpredictably.
  const feed = [...safeRuns]
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .slice(0, feedCap);
  const latest = feed.length ? relativeTime(feed[0].created_at) : '';
  const overflow = Math.max(0, safeRuns.length - feed.length);
  const repoCount = repos.length;

  if (safeRuns.length === 0) {
    return (
      <div className="space-y-5">
        <EstateHeader lens={lens} title={title} stats={stats} latest={latest} repoCount={0} />
        <EstateEmpty icon={Icon} title={title} lens={lens} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <EstateHeader lens={lens} title={title} stats={stats} latest={latest} repoCount={repoCount} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{kpis}</div>

      <Panel icon={BarChart3} title="Estate health">
        <div className="p-4">
          {stats.decisive ? (
            <VerdictBar stats={stats} />
          ) : (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Activity className="h-4 w-4" />
              No decisive verdicts in the recent window — runs are selection-only or infra-blocked.
            </div>
          )}
        </div>
      </Panel>

      {repos.length > 1 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {repos.map(([repo, repoRuns]) => (
            <RepoHealthCard key={repo} repo={repo} runs={repoRuns} />
          ))}
        </div>
      ) : repos.length === 1 ? (
        <RepoHealthCard repo={repos[0][0]} runs={repos[0][1]} />
      ) : null}

      <Panel
        icon={Icon}
        title="Recent runs"
        action={
          <Link
            to="/pulse/runs"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            View all in Runs
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        }
      >
        <div className="flex flex-col">
          {feed.map((r) => (
            <EstateRunRow key={r.run_id} run={r} lens={lens} />
          ))}
        </div>
        {overflow > 0 ? (
          <Link
            to="/pulse/runs"
            className="flex items-center justify-center gap-1.5 border-t px-4 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
          >
            {overflow} more run{overflow === 1 ? '' : 's'} in the full estate
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        ) : null}
      </Panel>
    </div>
  );
}

// EstateHeader is the context band that opens the estate view. The page shell already renders the
// lens <h1> + breadcrumb, so this deliberately does NOT repeat a competing title — it sits as a
// distinct surface carrying the "Estate overview" eyebrow, the explicit "no run selected" explainer
// (how to drill in), and a live meta badge summarizing the window (run count · repo count · freshness).
// A primary left accent ties it to the lens. Pure render of the precomputed stats.
function EstateHeader({ lens, title, stats, latest, repoCount = 0 }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-l-[3px] border-l-primary bg-card px-4 py-3 shadow-sm">
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
          Estate overview
        </div>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">No run selected</span> — showing the whole{' '}
          {title.toLowerCase()} estate. Pick a run to drill into its {lens.replace(/-/g, ' ')}.
        </p>
      </div>
      <Badge
        variant="outline"
        className="shrink-0 gap-1.5 self-start border-border bg-muted/40 font-mono text-[11px] font-medium text-muted-foreground"
      >
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-violet-500" />
        {stats.total} run{stats.total === 1 ? '' : 's'}
        {repoCount ? ` · ${repoCount} repo${repoCount === 1 ? '' : 's'}` : ''}
        {latest ? ` · last ${latest}` : ''}
      </Badge>
    </header>
  );
}

// estateSummaryChips returns the lens-specific estate aggregate as a list of {label, value} chips,
// derived from the per-lens `summary` block the estate endpoint now returns. Each lens surfaces its
// own intelligence (selection economics / impact-graph totals / SignalChain attestation / diff-
// coverage trend) rather than the generic run rollup. Returns [] when the summary is absent (older
// backend) so the view degrades gracefully to the shared run list.
function estateSummaryChips(lens, summary) {
  if (!summary || typeof summary !== 'object') return [];
  switch (lens) {
    case 'selection':
      return [
        { label: 'Candidates', value: String(summary.candidates ?? 0) },
        { label: 'Selected', value: String(summary.selected ?? 0) },
        { label: 'Cached', value: String(summary.cached ?? 0) },
        { label: 'Skipped', value: String(summary.skipped ?? 0) },
        { label: 'Avoided', value: `${summary.cache_hit_rate_pct ?? 0}%` },
      ];
    case 'change-graph':
      return [
        { label: 'Changed files', value: String(summary.changed_files ?? 0) },
        { label: 'Symbols', value: String(summary.changed_symbols ?? 0) },
        { label: 'Edges', value: String(summary.edges ?? 0) },
        { label: 'Cross-repo edges', value: String(summary.cross_repo_edges ?? 0) },
        {
          label: 'Index ready',
          value: `${summary.index_ready_runs ?? 0}/${(summary.index_ready_runs ?? 0) + (summary.index_missing_runs ?? 0)}`,
        },
      ];
    case 'signalchain':
      return [
        { label: 'Finalized', value: String(summary.finalized_runs ?? 0) },
        { label: 'Attested', value: String(summary.attested_runs ?? 0) },
        { label: 'Attestation', value: `${summary.attestation_rate_pct ?? 0}%` },
      ];
    case 'coverage':
      return [
        { label: 'Runs measured', value: String(summary.runs_measured ?? 0) },
        { label: 'Files measured', value: String(summary.files_measured ?? 0) },
        { label: 'Files covered', value: String(summary.files_covered ?? 0) },
        { label: 'Avg lines', value: `${summary.avg_lines_pct ?? 0}%` },
      ];
    default:
      return [];
  }
}

// RunsEstate is the shared estate (no run selected) view for the run-oriented lenses (selection /
// change-graph / signalchain). The per-run lens needs a single run; with none selected it renders the
// premium EstateDashboard off the recent-run rollup the estate endpoint returns (verdict totals + the
// run list), each run row linking back into this same lens scoped to that run. The lens-specific
// estate aggregate (see estateSummaryChips) is appended below the dashboard via EstateAggregate.
function RunsEstate({ data, lens, title, icon: Icon }) {
  const runs = data.runs || [];
  const totals = data.totals || {};
  // The generic run-oriented lenses share one KPI vocabulary off the estate `totals` rollup
  // (runs / passed / real failures / flake-quarantined). The per-lens aggregate is surfaced
  // separately by EstateAggregate so this 4-up KPI grid stays consistent across every lens.
  const kpis = (
    <>
      <Kpi
        icon={Icon}
        label="Runs"
        value={String(totals.runs ?? runs.length)}
        detail="in recent window"
      />
      <Kpi
        icon={CheckCircle2}
        label="Passed"
        value={String(totals.pass ?? 0)}
        detail="clean verdicts"
        tone="text-emerald-600"
      />
      <Kpi
        icon={AlertTriangle}
        label="Real failures"
        value={String(totals.fail_real ?? 0)}
        detail="fail_real"
        tone="text-rose-600"
      />
      <Kpi
        icon={Scale}
        label="Flake-quarantined"
        value={String(totals.flake ?? 0)}
        detail="recovered"
        tone="text-amber-600"
      />
    </>
  );
  return (
    <>
      <EstateDashboard lens={lens} title={title} icon={Icon} runs={runs} kpis={kpis} />
      <EstateAggregate lens={lens} title={title} icon={Icon} summary={data.summary} />
    </>
  );
}

// EstateAggregate renders the lens-specific estate aggregate (selection economics / impact-graph
// totals / SignalChain attestation / coverage trend) as a compact stat strip below the shared
// dashboard. Returns null when the backend hasn't sent a summary block, so older payloads degrade
// gracefully. Wrapped in spacing so it tucks under EstateDashboard's last section.
function EstateAggregate({ lens, title, icon: Icon, summary }) {
  const chips = estateSummaryChips(lens, summary);
  if (!chips.length) return null;
  return (
    <div className="mt-5">
      <Panel icon={Icon} title={`${title} — estate aggregate`}>
        <div className="grid grid-cols-2 divide-x divide-y border-t sm:grid-cols-3 lg:grid-cols-5 lg:divide-y-0">
          {chips.map((c) => (
            <div key={c.label} className="px-4 py-3">
              <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {c.label}
              </div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums">{c.value}</div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

// SIGNALCHAIN_TIERS is the per-tier PRESENTATION layer (accent color, glyph, tier-class badge) — the
// visual vocabulary the prototype's spine uses. It is keyed by the backend tier `key`, so it only ever
// decorates real tiers the lens returns; it never invents a tier or a metric. All numeric/status fields
// (model, tokens, cost, steps, duration, evidence) come from the lens payload, not from here.
const SIGNALCHAIN_TIERS = {
  impact: { color: '#6E8BFF', Icon: ScanSearch, badge: 'lite' },
  risk: { color: '#FBBF24', Icon: BrainCircuit, badge: 'frontier' },
  selector: { color: '#4DA3FF', Icon: Play, badge: 'runner' },
  flake: { color: '#35D6A0', Icon: Scale, badge: 'judge' },
  auditor: { color: '#A78BFA', Icon: Gavel, badge: 'frontier' },
};
const SIGNAL_TIER_FALLBACK = { color: '#94A3B8', Icon: Workflow, badge: 'tier' };
const signalTier = (key) => SIGNALCHAIN_TIERS[key] || SIGNAL_TIER_FALLBACK;

// LENS_LABEL maps the per-tier lens slug the backend returns to its human label for the "View in <lens>"
// deep link. Unknown slugs fall back to the slug itself, so a new lens never renders a broken label.
const LENS_LABEL = {
  coverage: 'Coverage',
  'risk-model': 'Risk model',
  selection: 'Selection',
  flake: 'Flake docket',
  'shadow-replay': 'Shadow replay',
  'change-graph': 'Change graph',
  'code-intelligence': 'Code intelligence',
};
const lensLabel = (slug) => LENS_LABEL[slug] || slug;

// fmtTokens renders a token count compactly (14200 → "14.2K"); fmtUSD prices to cents. Both guard
// non-numbers so a missing field renders "0"/"$0.00" rather than NaN.
const fmtTokens = (n) => {
  const v = Number(n) || 0;
  if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
  return String(v);
};
const fmtUSD = (n) => `$${(Number(n) || 0).toFixed(2)}`;

// SignalStatusPill renders a tier/run status as a tinted pill (matches the prototype's status badges).
function SignalStatusPill({ status }) {
  const map = {
    completed: ['bg-emerald-500/15 text-emerald-600', CheckCircle2, 'Completed'],
    running: ['bg-primary/15 text-primary', Activity, 'Running'],
    skipped: ['bg-muted text-muted-foreground', AlertTriangle, 'Skipped'],
    blocked: ['bg-red-500/15 text-red-600', AlertTriangle, 'Blocked'],
    failed: ['bg-red-500/15 text-red-600', AlertTriangle, 'Failed'],
  };
  const [cls, Ico, label] = map[status] || map.skipped;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
        cls
      )}
    >
      <Ico className="h-3 w-3" />
      {label}
    </span>
  );
}

// SignalTierTokens is the per-tier spend footer: real provider tokens + priced cost from the lens. For
// the deterministic Selector (no LLM tokens) and any skipped/legacy tier it renders the honest step
// count alone — never a fabricated token figure.
function SignalTierTokens({ tier }) {
  const hasTokens = tier.tokens_in != null || tier.tokens_out != null;
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
      <Gauge className="h-3 w-3" />
      {hasTokens ? (
        <>
          {fmtTokens(tier.tokens_in)} in · {fmtTokens(tier.tokens_out)} out
          {tier.cost_usd != null ? ` · ${fmtUSD(tier.cost_usd)}` : ''}
        </>
      ) : (
        <>no LLM tokens</>
      )}
    </span>
  );
}

// SignalTierCard is one node on the spine: colored node glyph + gradient connector, an expandable
// header (name/role/tier-badge/model/status/steps·duration/lens deep-link), the collapsed one-liner,
// and the expanded body (evidence, per-tier spend, handoff to the next tier). Every value is from the
// lens; presentation (color/glyph/badge) is the only thing this layer adds.
function SignalTierCard({ tier, index, total, open, onToggle, run, nextTier }) {
  const pres = signalTier(tier.key);
  const Ico = pres.Icon;
  const durLabel =
    typeof tier.durationMs === 'number' ? `${(tier.durationMs / 1000).toFixed(1)}s` : null;
  const steps = tier.steps != null ? tier.steps : tier.requests;
  const stepLabel =
    tier.deterministic && steps != null
      ? `${steps} suite${steps === 1 ? '' : 's'}`
      : steps != null
        ? `${steps} call${steps === 1 ? '' : 's'}`
        : null;
  return (
    <div id={`signal-tier-${tier.key}`} className="relative mb-4 pl-10">
      {/* spine connector + node */}
      <span
        className="absolute left-[1.18rem] top-9 w-px"
        style={{
          height: index < total - 1 ? 'calc(100% + 1rem)' : 0,
          background: `${pres.color}40`,
        }}
        aria-hidden
      />
      <span
        className="absolute left-2 top-1.5 grid h-8 w-8 place-items-center rounded-[0.625rem] border-[1.5px]"
        style={{ borderColor: `${pres.color}55`, background: `${pres.color}1f`, color: pres.color }}
      >
        <Ico className="h-4 w-4" />
      </span>
      <div
        className={cn(
          'rounded-xl border bg-card shadow-sm',
          tier.status === 'running' && 'ring-1 ring-primary/40'
        )}
        style={{ borderLeft: `3px solid ${pres.color}` }}
      >
        <button
          type="button"
          onClick={onToggle}
          className="flex w-full flex-wrap items-center gap-2.5 px-4 py-3 text-left"
        >
          <span className="text-[14px] font-bold tracking-tight" style={{ color: pres.color }}>
            {tier.stage}
          </span>
          <span className="hidden h-3 w-px bg-border sm:block" />
          <span className="hidden text-[11.5px] text-muted-foreground sm:block">{tier.role}</span>
          <span
            className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium"
            style={{ background: `${pres.color}1f`, color: pres.color }}
          >
            {pres.badge}
          </span>
          {tier.model ? (
            <span className="font-mono text-[11px] text-muted-foreground">{tier.model}</span>
          ) : null}
          <SignalStatusPill status={tier.status} />
          <span className="ml-auto inline-flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
            {stepLabel ? <span>{stepLabel}</span> : null}
            {durLabel ? <span>· {durLabel}</span> : null}
          </span>
          {tier.lens && run ? (
            <Link
              to={`/pulse/${tier.lens}?run=${run}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-medium hover:bg-accent"
              style={{ borderColor: `${pres.color}55`, color: pres.color }}
            >
              View in {lensLabel(tier.lens)}
              <ArrowRight className="h-3 w-3" />
            </Link>
          ) : null}
          <ChevronRight
            className={cn(
              'h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform',
              open && 'rotate-90'
            )}
          />
        </button>
        {!open ? (
          <div className="px-4 pb-3 text-[12px] text-muted-foreground">
            {tier.summary || tier.evidence || 'No stage evidence recorded yet.'}
          </div>
        ) : (
          <div className="border-t px-4 py-3.5">
            <div className="whitespace-pre-wrap rounded-lg border bg-muted/30 px-3 py-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
              {tier.evidence || tier.summary || 'No stage evidence recorded yet.'}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 border-t pt-3">
              <span className="text-[10.5px] font-medium uppercase tracking-wide text-muted-foreground">
                per-tier spend
              </span>
              <SignalTierTokens tier={tier} />
            </div>
            {tier.stageKey ? (
              <div className="mt-2 text-[11px] uppercase tracking-wide text-muted-foreground/70">
                persisted stage: <span className="font-mono">{tier.stageKey}</span> · {tier.status}
              </div>
            ) : null}
            {nextTier ? (
              <div className="mt-3 flex items-center gap-2 rounded-md border border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 to-transparent px-3 py-2 text-[12px]">
                <ArrowRight className="h-4 w-4 text-emerald-600" />
                <span className="text-foreground">
                  Hands off to <span className="font-semibold">{nextTier.stage}</span>
                </span>
                <span className="ml-auto inline-flex items-center gap-1 font-mono text-[10.5px] text-muted-foreground">
                  ## {tier.key}
                  <ArrowRight className="h-3 w-3" />
                  {nextTier.key}
                </span>
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-2 rounded-md border border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 to-transparent px-3 py-2 text-[12px]">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="text-foreground">
                  Chain complete — verdict written to the run ledger
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// SignalMiniMap is the right-rail navigator: one row per tier (glyph + model + status), each jumping to
// (and opening) that tier on the spine, plus any real loopback edges. Pure render of the lens tiers.
function SignalMiniMap({ tiers, loopbacks, onJump }) {
  return (
    <div className="p-2">
      {tiers.map((t, i) => {
        const pres = signalTier(t.key);
        const Ico = pres.Icon;
        return (
          <Fragment key={t.key}>
            <button
              type="button"
              onClick={() => onJump(t.key)}
              className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors hover:bg-muted/50"
            >
              <span
                className="grid h-6 w-6 shrink-0 place-items-center rounded-md border"
                style={{
                  borderColor: `${pres.color}55`,
                  background: `${pres.color}1f`,
                  color: pres.color,
                }}
              >
                <Ico className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[12.5px] font-medium">{t.stage}</span>
                <span className="block font-mono text-[10px] text-muted-foreground">
                  {t.model || (t.deterministic ? 'deterministic' : 'skipped')}
                </span>
              </span>
              <span
                className={cn(
                  'ml-auto font-mono text-[10px] font-semibold',
                  t.status === 'completed'
                    ? 'text-emerald-600'
                    : t.status === 'running'
                      ? 'text-primary'
                      : 'text-muted-foreground'
                )}
              >
                {t.status}
              </span>
            </button>
            {i < tiers.length - 1 ? (
              <div
                className={cn(
                  'ml-[1.4rem] h-3 w-px',
                  t.status === 'completed' ? 'bg-emerald-500/50' : 'bg-border'
                )}
              />
            ) : null}
          </Fragment>
        );
      })}
      {loopbacks.length ? (
        <div className="mt-1 space-y-1 border-t pt-2">
          {loopbacks.map((l, i) => (
            <div
              key={`${l.from}-${l.to}-${i}`}
              className="ml-1 flex items-center gap-1.5 font-mono text-[10px] text-amber-600"
            >
              <RotateCcw className="h-3 w-3" />
              {l.from} → {l.to} · {l.kind} ×{l.count}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// SignalTokenMeter is the flow-total Tokens & cost rail card, fed by the lens `usage` rollup (real
// captured provider tokens, priced via the canonical llmcost endpoint). When no tier reported usage
// (`priced=false` and zero tokens — a legacy run or an all-skipped chain) it states that honestly
// instead of rendering a fabricated bar.
function SignalTokenMeter({ usage, tiers }) {
  const input = Number(usage?.input_tokens) || 0;
  const output = Number(usage?.output_tokens) || 0;
  const total = input + output;
  const priced = !!usage?.priced;
  if (total === 0) {
    return (
      <div className="p-4 text-[12px] text-muted-foreground">
        Per-tier token accounting isn’t recorded for this run yet — it populates once the
        SignalChain LLM tiers (Impact / Risk / Flake / Auditor) dispatch with usage reporting.
      </div>
    );
  }
  const inPct = total ? (input / total) * 100 : 0;
  const spendTiers = tiers.filter((t) => t.tokens_in != null || t.tokens_out != null);
  return (
    <div className="space-y-2.5 p-4">
      <div className="flex items-baseline justify-between text-[12px]">
        <span className="text-muted-foreground">Input</span>
        <span className="font-mono font-semibold tabular-nums">{input.toLocaleString()}</span>
      </div>
      <div className="flex items-baseline justify-between text-[12px]">
        <span className="text-muted-foreground">Output</span>
        <span className="font-mono font-semibold tabular-nums">{output.toLocaleString()}</span>
      </div>
      <div className="flex h-2 overflow-hidden rounded-full bg-muted">
        <span className="block h-full bg-primary" style={{ width: `${inPct}%` }} />
        <span className="block h-full bg-violet-500" style={{ width: `${100 - inPct}%` }} />
      </div>
      <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-primary" />
          input
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-violet-500" />
          output
        </span>
        <span className="ml-auto font-mono">~{fmtTokens(total)} total</span>
      </div>
      {spendTiers.length ? (
        <div className="mt-1 space-y-1.5 border-t pt-3">
          {spendTiers.map((t) => {
            const pres = signalTier(t.key);
            return (
              <div key={t.key} className="flex items-center gap-2 text-[12px]">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: pres.color }}
                />
                <span className="truncate font-medium">{t.stage}</span>
                {t.model ? (
                  <span className="truncate font-mono text-[10.5px] text-muted-foreground">
                    {t.model}
                  </span>
                ) : null}
                <span className="ml-auto w-14 text-right font-mono font-semibold tabular-nums">
                  {t.cost_usd != null
                    ? fmtUSD(t.cost_usd)
                    : `${fmtTokens((t.tokens_in || 0) + (t.tokens_out || 0))}t`}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
      <div className="mt-1 flex items-center justify-between border-t pt-3">
        <span className="text-[11px] text-muted-foreground">
          {priced ? 'est. spend · canonical pricing' : 'tokens recorded · pricing unavailable'}
        </span>
        <span className="font-mono text-[16px] font-bold">
          {priced ? fmtUSD(usage.cost_usd) : '—'}
        </span>
      </div>
    </div>
  );
}

function SignalChainPage() {
  const { data, loading, run, estate } = useRunLens('signalchain', 'signalchain');
  const [openTiers, setOpenTiers] = useState(null);
  if (estate && data)
    return <RunsEstate data={data} lens="signalchain" title="SignalChain" icon={GitFork} />;
  const live = !!data;
  // No run selected and the estate rollup hasn't resolved — show a skeleton while loading, then an
  // honest empty card. Never render a static SignalChain scaffold with fabricated KPIs (loopbacks /
  // runtime / token spend) as if it were a real run.
  if (!live) {
    if (loading) return <LensSkeleton rows={5} />;
    return (
      <LensEmpty
        icon={GitFork}
        title="SignalChain — no runs yet"
        hint="No SignalChain runs yet. Start a run or open a recent run to see the real Impact → Risk → Selector → Flake → Auditor flow."
      />
    );
  }
  const tiers = (data.tiers || []).map((t) => ({
    key: t.key,
    stage: t.stage,
    role: t.role,
    // model is execution evidence: empty for a deterministic tier or an LLM tier that was skipped
    // fail-open. The card renders no badge for empty — never a fabricated 'n/a'.
    model: t.model || '',
    status: t.status,
    evidence: t.evidence,
    summary: t.summary,
    stageKey: t.stage_key,
    durationMs: t.duration_ms,
    lens: t.lens,
    deterministic: !!t.deterministic,
    // Real, backed per-tier accounting (null when the tier reported none).
    tokens_in: t.tokens_in,
    tokens_out: t.tokens_out,
    requests: t.requests,
    steps: t.steps,
    cost_usd: t.cost_usd,
  }));
  const loopbacks = data.loopbacks || [];
  const signalMemory = data.signal_memory || '';
  const usage = data.usage || {};
  const doneCount = tiers.filter((t) => t.status === 'completed').length;

  // Open-tier set: default to every tier that actually ran (completed/running/skipped — i.e. not
  // pending), so the spine opens with its evidence visible like the prototype. `null` means "use the
  // default"; once the user toggles we track an explicit Set.
  const defaultOpen = new Set(tiers.filter((t) => t.status !== 'pending').map((t) => t.key));
  const openSet = openTiers ?? defaultOpen;
  const toggleTier = (k) => {
    const next = new Set(openSet);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    setOpenTiers(next);
  };
  const allOpen = tiers.length > 0 && tiers.every((t) => openSet.has(t.key));
  const toggleAll = () => setOpenTiers(allOpen ? new Set() : new Set(tiers.map((t) => t.key)));
  const jumpTier = (k) => {
    const next = new Set(openSet);
    next.add(k);
    setOpenTiers(next);
    const el = typeof document !== 'undefined' && document.getElementById(`signal-tier-${k}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const flowSpend = usage.priced
    ? fmtUSD(usage.cost_usd)
    : usage.total_tokens
      ? `${fmtTokens(usage.total_tokens)} tok`
      : 'n/a';
  const kpis = [
    [Workflow, 'Tiers', `${doneCount} / ${tiers.length}`, 'Impact through Auditor'],
    [Activity, 'Selected', `${data.selected ?? 0} / ${data.candidates ?? 0}`, 'candidates ranked'],
    [BarChart3, 'Verdict', data.verdict || '—', `status ${data.status || ''}`],
    [ShieldCheck, 'Attested', data.attested ? 'yes' : 'pending', 'auditor sign-off'],
    [
      Sigma,
      'Flow spend',
      flowSpend,
      usage.requests
        ? `${usage.requests} LLM call${usage.requests === 1 ? '' : 's'}`
        : 'per-tier accounting',
    ],
  ];

  const verdictTone =
    data.verdict === 'pass'
      ? 'bg-emerald-500/15 text-emerald-600'
      : data.verdict === 'fail_real'
        ? 'bg-red-500/15 text-red-600'
        : 'bg-amber-500/15 text-amber-600';

  return (
    <div className="space-y-4">
      {/* status pill row + live badge */}
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
            verdictTone
          )}
        >
          <CheckCircle2 className="h-3 w-3" />
          {data.status === 'completed' ? 'Complete' : data.status || 'running'} ·{' '}
          {(data.verdict || '—').toUpperCase()}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
          <GitFork className="h-3 w-3" />
          {tiers.length}-tier multi-agent flow
        </span>
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
            loopbacks.length ? 'bg-amber-500/15 text-amber-600' : 'bg-muted text-muted-foreground'
          )}
        >
          <RotateCcw className="h-3 w-3" />
          {loopbacks.length
            ? `${loopbacks.length} loopback${loopbacks.length === 1 ? '' : 's'} fired`
            : 'linear · 0 loopbacks'}
        </span>
        <div className="ml-auto">
          <LiveBadge run={run} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {kpis.map(([Icon, label, value, detail]) => (
          <Kpi key={label} icon={Icon} label={label} value={value} detail={detail} />
        ))}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        {/* ============ FLOW SPINE ============ */}
        <Panel
          className="lg:col-span-2"
          icon={Workflow}
          title="SignalChain flow"
          action={
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-600">
                <CheckCircle2 className="h-3 w-3" />
                {doneCount} / {tiers.length} tiers
              </span>
              <button
                type="button"
                onClick={toggleAll}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronsUpDown className="h-3.5 w-3.5" />
                {allOpen ? 'Collapse all' : 'Expand all'}
              </button>
            </div>
          }
        >
          <div className="p-4">
            {tiers.map((t, i) => (
              <Fragment key={t.key}>
                <SignalTierCard
                  tier={t}
                  index={i}
                  total={tiers.length}
                  open={openSet.has(t.key)}
                  onToggle={() => toggleTier(t.key)}
                  run={run}
                  nextTier={tiers[i + 1]}
                />
                {loopbacks
                  .filter((l) => l.from === t.key)
                  .map((l, li) => (
                    <div
                      key={`lb-${t.key}-${li}`}
                      className="mb-4 ml-10 flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-600"
                    >
                      <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                      <span>{l.detail || `${l.from} → ${l.to}`}</span>
                      <span className="ml-auto rounded-full bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold">
                        {l.kind} ×{l.count}
                      </span>
                    </div>
                  ))}
              </Fragment>
            ))}
          </div>
          <div className="border-t px-4 py-2.5 text-[11px] text-muted-foreground">
            Each tier appends to the shared{' '}
            <span className="font-mono">.signal/flow-memory.md</span> and hands off to the next —
            Impact → Risk → Selector → Flake → Auditor. Bounded loopbacks let the chain
            self-correct;{' '}
            {loopbacks.length
              ? 'this run fired at least one.'
              : 'this run was a clean linear pass.'}
          </div>
        </Panel>

        {/* ============ RIGHT RAIL ============ */}
        <aside className="space-y-4">
          <Panel icon={GitMerge} title="SignalChain">
            <SignalMiniMap tiers={tiers} loopbacks={loopbacks} onJump={jumpTier} />
            <div className="flex items-center justify-between border-t px-4 py-3">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {tiers.length} tiers · {doneCount} done
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {usage.total_tokens
                    ? `~${fmtTokens(usage.total_tokens)} tokens`
                    : 'no token data'}
                  {loopbacks.length ? ` · ${loopbacks.length} loopback` : ''}
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono text-[20px] font-bold leading-none">
                  {usage.priced ? fmtUSD(usage.cost_usd) : '—'}
                </div>
                <div className="mt-0.5 text-[10px] text-muted-foreground">flow spend</div>
              </div>
            </div>
          </Panel>

          <Panel
            icon={Gauge}
            title="Tokens & cost"
            action={<span className="text-[11px] text-muted-foreground">flow total</span>}
          >
            <SignalTokenMeter usage={usage} tiers={tiers} />
          </Panel>

          {signalMemory ? (
            <Panel
              icon={ShieldCheck}
              title="Signal memory"
              action={
                <span className="font-mono text-[11px] text-muted-foreground">
                  .signal/flow-memory.md
                </span>
              }
            >
              <div className="p-4">
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg border bg-background px-3 py-2.5 font-mono text-[11px] leading-relaxed text-muted-foreground">
                  {signalMemory}
                </pre>
              </div>
            </Panel>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function SelectionPage() {
  const { data, loading, run, estate } = useRunLens('selection', 'selection');
  if (estate && data)
    return <RunsEstate data={data} lens="selection" title="Selection" icon={Filter} />;
  const live = !!data;
  // No run selected and the estate rollup hasn't resolved — skeleton while loading, then an honest
  // empty card. Never render fabricated changed-files / suites / cut-line as if a real run picked them.
  if (!live) {
    if (loading) return <LensSkeleton rows={4} />;
    return (
      <LensEmpty
        icon={Filter}
        title="Selection — no runs yet"
        hint="No selection runs yet. Start a run or open a recent run to see the real changed files, candidate suites, and cut-line decisions."
      />
    );
  }

  const total = data.total_unit ?? 0;
  const changedFiles = data.changed_files ?? 0;
  const changed = (data.changed || []).map((c) => [c.file, c.detail || c.status || '']);
  const cut = data.cut_value ?? data.cut_line?.[data.risk_budget] ?? data.cut_line?.balanced ?? 0.1;
  // How the backend derived `cut`: 'risk_oracle' (persisted applied cut) / 'empirical' (p_fail boundary)
  // are evidenced; 'budget_default' means no applied cut was recorded — render it as a default, not a fact.
  const cutSource =
    data.cut_value_source || (data.cut_value != null ? 'risk_oracle' : 'budget_default');
  // Project each decision's PREDICTED p_fail next to its ACTUAL executed outcome. State groups the
  // suites (run / cache / skip). A "cached above the cut-line" decision is worth annotating — the
  // selector trusted a cached result even though the model scored it as risky.
  const liveSuites = (data.suites || []).map((s) => {
    const pf = Number(s.p_fail || 0);
    const group =
      s.state === 'run' || s.state === 'widen' ? 'run' : s.state === 'cache' ? 'cache' : 'skip';
    return {
      suite: s.suite,
      file: s.file_path || '',
      reason: s.reason || '',
      pFail: pf,
      state: s.state,
      group,
      result: s.result || '',
      testsRun: s.tests_run || 0,
      passed: s.passed || 0,
      failed: s.failed || 0,
      durationMs: s.duration_ms || 0,
      fromCache: !!s.from_cache,
      cachedAboveCut: s.from_cache && pf >= cut,
    };
  });
  const groupedSuites = {
    run: liveSuites.filter((s) => s.group === 'run'),
    cache: liveSuites.filter((s) => s.group === 'cache'),
    skip: liveSuites.filter((s) => s.group === 'skip'),
  };
  const fmtDuration = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`);
  const selectedCount = data.selected ?? groupedSuites.run.length;
  const cachedCount = data.cached ?? groupedSuites.cache.length;
  const executed = data.executed ?? 0;
  const passed = data.passed ?? 0;
  const failed = data.failed ?? 0;
  const outcome = selectionOutcome({
    selectedCount,
    executed,
    passed,
    failed,
  });

  return (
    <div className="space-y-4">
      <SelectionQaSummary
        data={data}
        run={run}
        changed={changed}
        groups={groupedSuites}
        selectedCount={selectedCount}
        cachedCount={cachedCount}
        total={total}
        executed={executed}
        failed={failed}
        fmtDuration={fmtDuration}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi
          icon={Filter}
          label="Needs QA"
          value={String(selectedCount)}
          detail={total ? `of ${total} candidate tests` : 'tests Pulse picked'}
        />
        <Kpi
          icon={FileDiff}
          label="Files changed"
          value={String(changedFiles)}
          detail={`PR ${data.pr_number ?? 'run'} impact`}
        />
        <Kpi
          icon={Target}
          label="Already checked"
          value={String(cachedCount)}
          detail="covered by cache"
        />
        <Kpi
          icon={failed > 0 ? AlertTriangle : executed > 0 ? CheckCircle2 : Info}
          label="Run result"
          value={outcome.value}
          detail={outcome.detail}
          tone={outcome.tone}
        />
        <Kpi
          icon={Activity}
          label="Time spent"
          value={executed ? fmtDuration(data.total_duration_ms ?? 0) : 'Not started'}
          detail={executed ? `${executed} tests executed` : 'waiting for runner output'}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(24rem,0.9fr)]">
        <ChangedFilesPanel changed={changed} fallbackCount={changedFiles} />
        <Panel icon={LineChart} title="Why these tests were picked">
          <SelectionPFailAxis
            suites={liveSuites}
            cut={cut}
            budget={data.risk_budget}
            cutSource={cutSource}
          />
        </Panel>
      </div>

      <SelectionDecisionPanel
        groups={groupedSuites}
        cut={cut}
        run={run}
        fmtDuration={fmtDuration}
      />
    </div>
  );
}

function selectionOutcome({ selectedCount, executed, passed, failed }) {
  if (failed > 0) {
    return {
      value: `${failed} failed`,
      detail: `${passed}/${executed || selectedCount} passed`,
      tone: 'text-amber-600',
    };
  }
  if (executed > 0) {
    return {
      value: 'Passed',
      detail: `${passed}/${executed} tests passed`,
      tone: 'text-emerald-600',
    };
  }
  if (selectedCount > 0) {
    return {
      value: 'Not run',
      detail: 'selected tests are waiting',
      tone: 'text-muted-foreground',
    };
  }
  return {
    value: 'No run needed',
    detail: 'no risky tests selected',
    tone: 'text-emerald-600',
  };
}

function selectionQaAction({ selectedCount, executed, failed }) {
  if (failed > 0) {
    return {
      icon: AlertTriangle,
      title: 'Review failed tests first',
      detail: 'A selected test failed. QA should inspect the failure before approving this PR.',
      tone: 'text-amber-600',
      bg: 'bg-amber-500/10',
    };
  }
  if (executed > 0) {
    return {
      icon: CheckCircle2,
      title: 'Selected tests passed',
      detail: 'The tests Pulse asked for have reported a passing result.',
      tone: 'text-emerald-600',
      bg: 'bg-emerald-500/10',
    };
  }
  if (selectedCount > 0) {
    return {
      icon: Play,
      title: 'Ready for QA run',
      detail: `Run or wait for the ${selectedCount} selected test${selectedCount === 1 ? '' : 's'} before approval.`,
      tone: 'text-primary',
      bg: 'bg-primary/10',
    };
  }
  return {
    icon: ShieldCheck,
    title: 'No QA run needed',
    detail: 'Pulse did not find a test that needs to run for this change.',
    tone: 'text-emerald-600',
    bg: 'bg-emerald-500/10',
  };
}

function SelectionQaSummary({
  data,
  run,
  changed,
  groups,
  selectedCount,
  cachedCount,
  total,
  executed,
  failed,
  fmtDuration,
}) {
  const skippedCount = groups.skip.length;
  const action = selectionQaAction({ selectedCount, executed, failed });
  const ActionIcon = action.icon;
  const changedCount = changed.length || data.changed_files || 0;
  const selectedPct = total ? Math.min(100, (selectedCount / total) * 100) : 0;
  const cachedPct = total ? Math.min(100, (cachedCount / total) * 100) : 0;
  const skippedPct = Math.max(0, 100 - selectedPct - cachedPct);
  const preview = changed.slice(0, 3);

  return (
    <Panel icon={ShieldCheck} title="QA summary" action={<LiveBadge run={run} />}>
      <div className="grid divide-y lg:grid-cols-3 lg:divide-x lg:divide-y-0">
        <div className="p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            What changed
          </div>
          <div className="mt-2 text-2xl font-bold tracking-tight">
            {changedCount} file{changedCount === 1 ? '' : 's'}
          </div>
          <div className="mt-2 space-y-1.5">
            {preview.length ? (
              preview.map(([file, detail]) => {
                const parts = splitFilePath(file);
                return (
                  <div key={file} className="min-w-0">
                    <div className="truncate text-sm font-semibold" title={file}>
                      {parts.name}
                    </div>
                    <div className="truncate font-mono text-[11px] text-muted-foreground">
                      {parts.folder}
                      {detail ? ` · ${detail}` : ''}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="text-sm text-muted-foreground">
                Changed-file details were not recorded for this run.
              </div>
            )}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Pulse picked
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight">{selectedCount}</span>
            <span className="text-sm text-muted-foreground">tests for QA</span>
          </div>
          <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-muted">
            <span className="bg-primary" style={{ width: `${selectedPct}%` }} />
            <span className="bg-blue-500" style={{ width: `${cachedPct}%` }} />
            <span className="bg-slate-300" style={{ width: `${skippedPct}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>{cachedCount} already checked</span>
            <span>{skippedCount} not needed</span>
            {total ? <span>{total} candidates</span> : null}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            QA action
          </div>
          <div className="mt-3 flex items-start gap-3">
            <span
              className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-lg', action.bg)}
            >
              <ActionIcon className={cn('h-5 w-5', action.tone)} />
            </span>
            <div className="min-w-0">
              <div className={cn('font-semibold', action.tone)}>{action.title}</div>
              <div className="mt-1 text-sm text-muted-foreground">{action.detail}</div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button asChild size="sm" variant="outline">
                  <Link to={`/pulse/runs/${run}`}>Run detail</Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link to={`/pulse/change-graph?run=${run}`}>Change map</Link>
                </Button>
              </div>
              {executed ? (
                <div className="mt-2 text-xs text-muted-foreground">
                  Runtime reported {fmtDuration(data.total_duration_ms ?? 0)}.
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </Panel>
  );
}

function splitFilePath(file = '') {
  const parts = String(file).split('/').filter(Boolean);
  const name = parts.pop() || file || 'Unknown file';
  return {
    name,
    folder: parts.length ? parts.join('/') : 'repository root',
  };
}

function ChangedFilesPanel({ changed, fallbackCount }) {
  return (
    <Panel icon={FileDiff} title="Changed in this PR">
      {changed.length ? (
        <div className="divide-y">
          {changed.map(([file, detail]) => {
            const parts = splitFilePath(file);
            return (
              <div key={file} className="flex items-start gap-3 px-4 py-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <FileDiff className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold" title={file}>
                    {parts.name}
                  </div>
                  <div className="truncate font-mono text-[11px] text-muted-foreground">
                    {parts.folder}
                  </div>
                </div>
                {detail ? (
                  <Badge variant="secondary" className="shrink-0 capitalize">
                    {detail}
                  </Badge>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-6 text-sm text-muted-foreground">
          {fallbackCount
            ? `${fallbackCount} file${fallbackCount === 1 ? '' : 's'} changed, but file-level detail was not recorded.`
            : 'No changed-file detail recorded for this run.'}
        </div>
      )}
    </Panel>
  );
}

// SelectionPFailAxis draws every decision as a dot on a 0→1 P(fail) axis with the run's cut-line
// marked. Dots above the line should have run; a cached dot above the line is flagged (the selector
// trusted a cached result the model scored as risky).
function SelectionPFailAxis({ suites, cut, budget, cutSource }) {
  const cutPct = Math.min(100, Math.max(0, Number(cut) * 100));
  // Only assert a precise cut-line when the backend evidenced it (Risk Oracle metadata or the empirical
  // p_fail boundary). When no applied cut was recorded, label it as a budget default rather than implying
  // the selector enforced exactly this number.
  const cutLabel =
    cutSource === 'budget_default'
      ? `default review line ${Number(cut).toFixed(2)} · ${budget || 'budget'}`
      : `review line ${Number(cut).toFixed(2)} · ${budget || 'budget'}`;
  const stateColor = (s) =>
    s.cachedAboveCut
      ? 'bg-amber-500 ring-2 ring-amber-300'
      : s.group === 'run'
        ? 'bg-emerald-600'
        : s.group === 'cache'
          ? 'bg-blue-500'
          : 'bg-slate-400';
  const flagged = suites.filter((s) => s.cachedAboveCut);
  if (!suites.length) {
    return (
      <div className="p-4 text-sm text-muted-foreground">
        No test decision details were recorded for this run.
      </div>
    );
  }
  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Low failure risk</span>
        <span>{cutLabel}</span>
        <span>High failure risk</span>
      </div>
      <div className="relative h-14 rounded-lg border bg-muted/20">
        <span
          className="absolute top-0 bottom-0 w-px bg-foreground/40"
          style={{ left: `${cutPct}%` }}
        />
        <span
          className="absolute -top-0.5 -translate-x-1/2 text-[10px] text-muted-foreground"
          style={{ left: `${cutPct}%` }}
        >
          ▼
        </span>
        {suites.map((s, i) => (
          <span
            key={`${s.suite}-${i}`}
            title={`${s.suite} · P(fail) ${s.pFail.toFixed(2)} · ${s.state}${s.cachedAboveCut ? ' · cached above cut-line' : ''}`}
            className={cn('absolute h-3 w-3 -translate-x-1/2 rounded-full', stateColor(s))}
            style={{
              left: `${Math.min(100, Math.max(0, s.pFail * 100))}%`,
              top: `${18 + (i % 3) * 10}%`,
            }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> will run
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> already checked
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> not needed
        </span>
        {flagged.length ? (
          <span className="flex items-center gap-1.5 text-amber-600">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> checked but high risk
          </span>
        ) : null}
      </div>
      {flagged.length ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <div className="text-muted-foreground">
            {flagged.length} already checked test{flagged.length > 1 ? 's' : ''} still scored at or
            above the review line:{' '}
            <span className="font-mono">{flagged.map((s) => s.suite).join(', ')}</span>.
          </div>
        </div>
      ) : null}
    </div>
  );
}

// SelectionDecisionPanel renders the live selection as a QA worklist. The model score remains visible
// as supporting evidence, but the primary grouping is what QA should do with each test.
function SelectionDecisionPanel({ groups, cut, run, fmtDuration }) {
  const sections = [
    {
      key: 'run',
      title: 'Needs QA run',
      detail: 'Run these selected tests, or wait for the runner to report them.',
      list: groups.run,
      icon: Play,
      badge: 'Will run',
      badgeVariant: 'default',
    },
    {
      key: 'cache',
      title: 'Already checked',
      detail: 'Pulse reused a valid cached result instead of spending time again.',
      list: groups.cache,
      icon: PackageCheck,
      badge: 'Cached',
      badgeVariant: 'secondary',
    },
    {
      key: 'skip',
      title: 'Not needed for this PR',
      detail: 'Pulse did not find enough impact to ask QA to run these tests.',
      list: groups.skip,
      icon: ShieldCheck,
      badge: 'Not needed',
      badgeVariant: 'outline',
    },
  ];
  const totalRows = sections.reduce((sum, section) => sum + section.list.length, 0);
  return (
    <Panel
      icon={TestTube2}
      title="QA test worklist"
      action={
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>{groups.run.length} to run</span>
          <span>{groups.cache.length} cached</span>
          <span>{groups.skip.length} skipped</span>
        </div>
      }
    >
      <div className="divide-y">
        {sections.map((section) => {
          if (!section.list.length) return null;
          const SectionIcon = section.icon;
          return (
            <section key={section.key}>
              <div className="flex flex-wrap items-center gap-3 bg-muted/35 px-4 py-3">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-background text-muted-foreground">
                  <SectionIcon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{section.title}</h3>
                    <Badge variant={section.badgeVariant}>{section.list.length}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{section.detail}</p>
                </div>
              </div>
              <div className="divide-y">
                {section.list.map((s, i) => {
                  const risk = decisionRisk(s.pFail, cut);
                  const result = decisionResult(s);
                  return (
                    <div
                      key={`${section.key}-${s.suite}-${i}`}
                      className="grid gap-3 px-4 py-3 text-sm lg:grid-cols-[minmax(0,1fr)_8.5rem_8.5rem_8rem_7rem] lg:items-center"
                    >
                      <div className="min-w-0">
                        {s.file ? (
                          <Link
                            to={`/pulse/coverage?run=${run}`}
                            className="block truncate font-semibold text-primary hover:underline"
                            title={s.suite}
                          >
                            {s.suite}
                          </Link>
                        ) : (
                          <div className="truncate font-semibold" title={s.suite}>
                            {s.suite}
                          </div>
                        )}
                        <div className="truncate font-mono text-[11px] text-muted-foreground">
                          {s.file || s.reason || 'No file path recorded'}
                        </div>
                        {s.reason && s.file ? (
                          <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                            Why: {s.reason}
                          </div>
                        ) : null}
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Failure risk
                        </div>
                        <div className={cn('mt-0.5 font-semibold', risk.tone)}>
                          {risk.label}{' '}
                          <span className="font-mono text-xs tabular-nums">
                            {s.pFail.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Result
                        </div>
                        <div className={cn('mt-0.5 font-semibold', result.tone)}>
                          {result.label}
                        </div>
                        {result.detail ? (
                          <div className="text-xs text-muted-foreground">{result.detail}</div>
                        ) : null}
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Tests
                        </div>
                        <div className="mt-0.5 font-mono font-semibold tabular-nums">
                          {s.testsRun ? `${s.passed}/${s.testsRun}` : '-'}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {s.durationMs ? fmtDuration(s.durationMs) : 'no runtime yet'}
                        </div>
                      </div>

                      <div className="lg:text-right">
                        <Badge variant={section.badgeVariant} className="text-[11px]">
                          {section.badge}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
        {!totalRows ? (
          <div className="p-6 text-sm text-muted-foreground">
            No test decisions were recorded for this run.
          </div>
        ) : null}
      </div>
      <div className="border-t px-4 py-3 text-xs text-muted-foreground">
        Failure risk is the model score used by Pulse. Scores at or above {Number(cut).toFixed(2)}{' '}
        are treated as needing QA attention for this run.
      </div>
    </Panel>
  );
}

function decisionRisk(score, cut) {
  if (score >= cut) return { label: 'High', tone: 'text-amber-600' };
  if (score >= Math.max(0.2, cut * 0.65)) return { label: 'Medium', tone: 'text-blue-600' };
  return { label: 'Low', tone: 'text-emerald-600' };
}

function decisionResult(s) {
  if (s.result === 'fail') {
    return {
      label: 'Failed',
      detail: s.failed ? `${s.failed} failed` : '',
      tone: 'text-amber-600',
    };
  }
  if (s.result === 'pass') {
    return {
      label: 'Passed',
      detail: s.testsRun ? `${s.passed}/${s.testsRun}` : '',
      tone: 'text-emerald-600',
    };
  }
  if (s.fromCache || s.group === 'cache') {
    return {
      label: 'Already checked',
      detail: 'cached result',
      tone: 'text-blue-600',
    };
  }
  if (s.group === 'skip') {
    return {
      label: 'Not needed',
      detail: 'outside this PR impact',
      tone: 'text-muted-foreground',
    };
  }
  return {
    label: 'Not run yet',
    detail: 'waiting for runner',
    tone: 'text-muted-foreground',
  };
}

// ChangeGraphPage redesigns the live change-graph lens around a Graph ⟷ Flow segmented toggle. Both
// views read the same real `data` slice and de-noise the 6181-row raw edge list client-side (see
// denoiseEdges) instead of dumping it. The estate (no-run) branch renders the real run rollup; the
// no-run-no-estate path shows a loading skeleton then an honest empty card — never a fabricated graph.
function ChangeGraphPage() {
  const { data, loading, run, estate } = useRunLens('change-graph', 'change-graph');
  const [view, setView] = useState('graph');
  // Also pull the run's SELECTION slice so the views show the REAL selected/cached suites + outcomes
  // (run/cache · p(fail) · pass/fail), not a call-graph proxy. Fetched here (before any early return)
  // to respect the rules of hooks.
  const [selection, setSelection] = useState(null);
  useEffect(() => {
    if (!run) {
      setSelection(null);
      return undefined;
    }
    let cancelled = false;
    pulseApi
      .runLens(run, 'selection')
      .then((d) => {
        if (!cancelled) setSelection(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [run]);
  if (estate && data)
    return <RunsEstate data={data} lens="change-graph" title="Change graph" icon={Network} />;
  const live = !!data;
  // No run selected and the estate rollup hasn't resolved — skeleton while loading, then an honest
  // empty card. Never render the STATIC_CHANGE_GRAPH demo payload (billing/proration mock) as if it
  // were a real change graph.
  if (!live) {
    if (loading) return <LensSkeleton rows={5} />;
    return (
      <LensEmpty
        icon={Network}
        title="Change graph — no runs yet"
        hint="No change graphs yet. Start a run or open a recent run to see its real changed symbols, dependent modules, and candidate suites."
      />
    );
  }
  const graphData = data;
  const denoised = denoiseEdges(graphData.edges);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-lg border bg-card p-0.5 shadow-sm">
          <button
            type="button"
            onClick={() => setView('graph')}
            aria-pressed={view === 'graph'}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-semibold transition',
              view === 'graph'
                ? 'bg-primary text-white shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Network className="h-4 w-4" /> Graph
          </button>
          <button
            type="button"
            onClick={() => setView('flow')}
            aria-pressed={view === 'flow'}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-semibold transition',
              view === 'flow'
                ? 'bg-primary text-white shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Workflow className="h-4 w-4" /> Flow
          </button>
        </div>
        <div className="flex items-center gap-2">
          {graphData.base_sha && graphData.head_sha ? (
            <span className="hidden items-center gap-1 font-mono text-xs text-muted-foreground sm:flex">
              {String(graphData.base_sha).slice(0, 7)}
              <span className="text-slate-400">→</span>
              <span className="text-slate-600">{String(graphData.head_sha).slice(0, 7)}</span>
            </span>
          ) : null}
          <LiveBadge run={run} />
        </div>
      </div>

      <ChangeGraphKpiStrip data={graphData} denoised={denoised} />

      {view === 'graph' ? (
        <BlastRadiusGraph data={graphData} denoised={denoised} selection={selection} />
      ) : (
        <ImpactFlow data={graphData} denoised={denoised} selection={selection} />
      )}
    </div>
  );
}

function CoveragePage() {
  const { data, loading, run, estate } = useRunLens('coverage', 'coverage');
  if (estate && data) return <CoverageEstate data={data} />;
  const live = !!data;
  if (live) return <CoverageLive data={data} run={run} />;
  // No run selected and the estate hasn't resolved yet — show a skeleton, never the old mock. Once
  // the estate fetch settles, either CoverageEstate (data) or the honest empty card renders.
  if (loading) return <LensSkeleton rows={6} />;
  return (
    <LensEmpty
      icon={Target}
      title="Coverage — no runs yet"
      hint="No coverage measured yet. Start a run or open a recent run to see real diff-coverage, per-file lines covered, and the symbol → test map."
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Coverage estate (Option B — "Coverage-centric estate")
// A dedicated, coverage-first no-run dashboard for the Coverage lens ONLY. Unlike the shared
// EstateDashboard (verdict-health led), this leads with the estate's line-coverage gauge and the
// uncovered-file deficit, then a per-repo coverage face-off and a "pick a run" feed that drills into
// each run's per-file coverage. Every number is derived from the real /test-control/coverage payload
// (summary + totals + the run rows) — nothing is hardcoded, so the view stays truthful as data moves.
// ─────────────────────────────────────────────────────────────────────────────

// COVERAGE_VERDICT_META mirrors VERDICT_META but in raw color tokens so the coverage face-off and the
// run-picker pills can paint inline consistently with the rest of the estate. `decisive` flags the two
// verdicts that count toward the pass-rate denominator (pass + fail_real).
const COVERAGE_VERDICT_META = {
  pass: {
    label: 'pass',
    text: 'text-emerald-700',
    bg: 'bg-emerald-50',
    ring: 'ring-emerald-200',
    icon: CheckCircle2,
    decisive: true,
  },
  fail_real: {
    label: 'fail',
    text: 'text-rose-700',
    bg: 'bg-rose-50',
    ring: 'ring-rose-200',
    icon: AlertTriangle,
    decisive: true,
  },
  blocked_infra: {
    label: 'blocked',
    text: 'text-zinc-600',
    bg: 'bg-zinc-100',
    ring: 'ring-zinc-300',
    icon: ServerOff,
    decisive: false,
  },
  selection_only: {
    label: 'dry-run',
    text: 'text-amber-700',
    bg: 'bg-amber-50',
    ring: 'ring-amber-200',
    icon: TestTube2,
    decisive: false,
  },
  unknown: {
    label: 'unknown',
    text: 'text-slate-600',
    bg: 'bg-slate-100',
    ring: 'ring-slate-200',
    icon: Activity,
    decisive: false,
  },
};
const coverageVerdictMeta = (v) => COVERAGE_VERDICT_META[v] || COVERAGE_VERDICT_META.unknown;

const repoShortName = (repo) =>
  repo ? (repo.includes('/') ? repo.split('/').slice(-1)[0] : repo) : 'unknown';

// coverageTone maps a coverage % to the estate's canonical rose<50 / amber<80 / emerald>=80 ramp.
// Returns raw hex (for inline SVG fills) + the matching tailwind text/bg/ring classes so the trend
// sparkline and the per-run picker chip stay color-consistent with the gauge and per-file bars.
const COVERAGE_TONE = {
  low: { hex: '#f43f5e', text: 'text-rose-700', bg: 'bg-rose-50', ring: 'ring-rose-200' },
  mid: { hex: '#f59e0b', text: 'text-amber-700', bg: 'bg-amber-50', ring: 'ring-amber-200' },
  high: { hex: '#10b981', text: 'text-emerald-700', bg: 'bg-emerald-50', ring: 'ring-emerald-200' },
};
const coverageTone = (pct) => {
  const n = Number(pct);
  if (!Number.isFinite(n)) return COVERAGE_TONE.low;
  return n >= 80 ? COVERAGE_TONE.high : n >= 50 ? COVERAGE_TONE.mid : COVERAGE_TONE.low;
};

// CoverageDiffChip is the small right-aligned diff-coverage badge for a "pick a run" row. It renders
// ONLY when the run carries a real numeric diff_coverage (toned by threshold); a row with no
// changed-file coverage signal gets a muted "— no diff cov" instead — never a fabricated 0%.
function CoverageDiffChip({ value }) {
  const has = value != null && Number.isFinite(Number(value));
  if (!has) {
    return (
      <span
        className="shrink-0 font-mono text-[11px] text-muted-foreground/70"
        title="No changed-file coverage signal for this run"
      >
        — no diff cov
      </span>
    );
  }
  const pct = Math.round(Number(value) * 10) / 10;
  const tone = coverageTone(pct);
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ring-1 ring-inset',
        tone.bg,
        tone.text,
        tone.ring
      )}
      title={`Diff coverage on this run's changed files: ${pct}%`}
    >
      <Percent className="h-3 w-3" />
      {pct}%
    </span>
  );
}

// CoverageTrendSparkline renders the diff-coverage-over-runs trend as a compact inline-SVG bar chart
// (no chart dep). The backend's `coverage_trend` is newest→oldest and ONLY contains runs that produced
// a real diff-coverage signal, so we reverse it to chronological for the x-axis and never invent a 0.
// Each bar = that run's diff_coverage, toned rose<50 / amber<80 / emerald>=80, with a per-bar title of
// repo · PR · % (mapped from runs[] when available). Returns null when the trend is missing/empty so
// the estate degrades silently — no "no data" chrome is fabricated.
function CoverageTrendSparkline({ trend, runs }) {
  const points = useMemo(() => {
    const list = Array.isArray(trend) ? trend : [];
    // Map run_id -> run row so each bar can label its repo/PR cheaply.
    const byId = new Map();
    (Array.isArray(runs) ? runs : []).forEach((r) => {
      if (r && r.run_id) byId.set(r.run_id, r);
    });
    return list
      .filter((e) => e && e.diff_coverage != null && Number.isFinite(Number(e.diff_coverage)))
      .map((e) => {
        const pct = Math.round(Number(e.diff_coverage) * 10) / 10;
        const row = byId.get(e.run_id);
        return {
          runId: e.run_id,
          pct: Math.min(100, Math.max(0, pct)),
          createdAt: e.created_at,
          repo: row ? repoShortName(row.repo) : null,
          pr: row && row.pr_number ? row.pr_number : null,
        };
      })
      .reverse(); // newest→oldest -> chronological (oldest→newest) for the x-axis
  }, [trend, runs]);

  if (points.length === 0) {
    return (
      <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
        <Info className="h-3.5 w-3.5 shrink-0" />
        No diff-coverage signal yet — runs measured no changed-file coverage.
      </p>
    );
  }

  const latest = points[points.length - 1];
  const latestTone = coverageTone(latest.pct);

  // Geometry: fixed-height SVG, bars laid out across a 0..1 normalized width then scaled by viewBox.
  const W = 600;
  const H = 96;
  const padX = 4;
  const innerW = W - padX * 2;
  const n = points.length;
  const slot = innerW / n;
  const barW = Math.max(2, Math.min(22, slot * 0.6));
  const yFor = (pct) => H - (pct / 100) * H;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className={cn('font-mono text-2xl font-extrabold tabular-nums', latestTone.text)}>
              {latest.pct}%
            </span>
            <span className="text-xs text-muted-foreground">latest diff coverage</span>
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">
            {latest.repo ? (
              <>
                <span className="font-mono">{latest.repo}</span>
                {latest.pr ? <span className="font-mono"> #{latest.pr}</span> : null} ·{' '}
              </>
            ) : null}
            {relativeTime(latest.createdAt) || 'recent'}
          </div>
        </div>
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          {n} run{n === 1 ? '' : 's'} with signal
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={H}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Diff coverage over the last ${n} runs that measured changed-file coverage; latest ${latest.pct} percent`}
      >
        {/* 50% / 80% threshold guides */}
        {[50, 80].map((g) => (
          <line
            key={g}
            x1={0}
            x2={W}
            y1={yFor(g)}
            y2={yFor(g)}
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="3 4"
            className="text-muted-foreground/25"
          />
        ))}
        {points.map((p, i) => {
          const x = padX + i * slot + (slot - barW) / 2;
          const y = yFor(p.pct);
          const tone = coverageTone(p.pct);
          const label = [p.repo ? `${p.repo}${p.pr ? ` #${p.pr}` : ''}` : null, `${p.pct}%`]
            .filter(Boolean)
            .join(' · ');
          return (
            <g key={`${p.runId}-${i}`}>
              <rect
                x={x}
                y={y}
                width={barW}
                height={Math.max(1, H - y)}
                rx={Math.min(2, barW / 2)}
                fill={tone.hex}
              >
                <title>{label}</title>
              </rect>
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> &ge;80%
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> 50–79%
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> &lt;50%
        </span>
        <span className="ml-auto">oldest → newest · changed-file coverage per run</span>
      </div>
    </div>
  );
}

// repoCoverageStats reduces a repo's run rows into the counts the face-off bar needs: pass / fail /
// blocked / dry-run, the decisive total, and the decisive pass-rate. Excludes non-decisive verdicts
// (blocked / dry-run) from the rate denominator so infra noise can't deflate a repo's headline.
function repoCoverageStats(runs) {
  const list = Array.isArray(runs) ? runs : [];
  const c = { pass: 0, fail_real: 0, blocked_infra: 0, selection_only: 0, other: 0 };
  list.forEach((r) => {
    const v = r && r.verdict ? r.verdict : 'unknown';
    if (c[v] != null) c[v] += 1;
    else c.other += 1;
  });
  const decisive = c.pass + c.fail_real;
  const passRate = decisive ? Math.round((c.pass / decisive) * 1000) / 10 : null;
  return { ...c, total: list.length, decisive, passRate };
}

// CoverageGauge is the hero donut for estate-wide average line coverage. Inline SVG arc (no chart
// dep). `pct` clamps to 0–100 and drives both the sweep and the centered label; tone follows the same
// thresholds the per-file bars use (>=80 emerald / >=50 amber / else rose) so the color reads as
// "how bad is this" at a glance. Returns 'n/a' centered when coverage was never measured.
function CoverageGauge({ pct }) {
  const has = pct != null && Number.isFinite(Number(pct));
  const value = has ? Math.min(100, Math.max(0, Number(pct))) : 0;
  const r = 82;
  const C = 2 * Math.PI * r; // circumference
  const offset = C * (1 - value / 100);
  const stroke = value >= 80 ? '#10b981' : value >= 50 ? '#f59e0b' : '#f43f5e';
  return (
    <div className="relative shrink-0" style={{ width: 184, height: 184 }}>
      <svg
        viewBox="0 0 200 200"
        width="184"
        height="184"
        role="img"
        aria-label={has ? `Average line coverage ${value} percent` : 'No coverage measured'}
      >
        <circle cx="100" cy="100" r={r} fill="none" className="stroke-muted" strokeWidth="18" />
        {has ? (
          <circle
            cx="100"
            cy="100"
            r={r}
            fill="none"
            stroke={stroke}
            strokeWidth="18"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={offset}
            transform="rotate(-90 100 100)"
            style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(.22,1,.36,1)' }}
          />
        ) : null}
        <text
          x="100"
          y="94"
          textAnchor="middle"
          className="fill-foreground"
          fontSize="42"
          fontWeight="800"
        >
          {has ? value : 'n/a'}
          {has ? (
            <tspan fontSize="22" fontWeight="700" className="fill-muted-foreground">
              %
            </tspan>
          ) : null}
        </text>
        <text
          x="100"
          y="120"
          textAnchor="middle"
          className="fill-muted-foreground"
          fontSize="11"
          fontWeight="600"
          letterSpacing="0.06em"
        >
          AVG LINES COVERED
        </text>
      </svg>
    </div>
  );
}

// CoverageStatPlate is the compact derived-metric tile used in the hero's right column (uncovered
// files / pass-rate / real failures / no-verdict). Distinct from the shared <Kpi> so it can carry a
// tinted icon chip + a tone-colored figure without disturbing the other lenses' KPI grid.
function CoverageStatPlate({ icon: Icon, label, value, detail, iconBg, iconText, valueTone }) {
  return (
    <div className="flex flex-col justify-between rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <span className={cn('grid h-7 w-7 place-items-center rounded-lg', iconBg)}>
          <Icon className={cn('h-4 w-4', iconText)} />
        </span>
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
      </div>
      <div>
        <div className={cn('mt-3 font-mono text-[26px] font-extrabold leading-none', valueTone)}>
          {value}
        </div>
        <div className="mt-1.5 text-xs text-muted-foreground">{detail}</div>
      </div>
    </div>
  );
}

// CoverageFaceOffRow paints one repo's verdict mix as a single proportional bar (pass / fail /
// non-decisive) with the decisive pass-rate alongside. Segments are sized off real counts; the
// non-decisive tail (blocked + dry-run) collapses into one neutral segment so the bar reads cleanly.
function CoverageFaceOffRow({ repo, runs }) {
  const s = repoCoverageStats(runs);
  const short = repoShortName(repo);
  const isUi = short.toLowerCase().includes('ui');
  const RepoIcon = isUi ? LayoutDashboard : Box;
  const nonDecisive = s.blocked_infra + s.selection_only + s.other;
  const total = s.total || 1;
  const seg = (n) => `${(n / total) * 100}%`;
  const rateTone =
    s.passRate == null
      ? 'text-muted-foreground'
      : s.passRate >= 50
        ? 'text-amber-600'
        : 'text-rose-600';
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <RepoIcon className={cn('h-3.5 w-3.5', isUi ? 'text-indigo-500' : 'text-primary')} />
          <span className="font-mono text-[13px] font-bold">{short}</span>
          <span className="text-[11px] text-muted-foreground">
            {isUi ? 'React · vitest' : 'Go'}
          </span>
        </div>
        <span className={cn('font-mono text-xs font-bold tabular-nums', rateTone)}>
          {s.passRate == null ? 'no decisive runs' : `${s.passRate}% pass`}
        </span>
      </div>
      <div
        className="flex h-6 overflow-hidden rounded-md bg-muted"
        role="img"
        aria-label={`${short}: ${s.pass} pass, ${s.fail_real} fail, ${nonDecisive} non-decisive of ${s.total} runs`}
      >
        {s.pass > 0 ? (
          <span
            className="flex h-full items-center justify-center bg-emerald-500"
            style={{ width: seg(s.pass) }}
            title={`${s.pass} pass`}
          >
            <span className="text-[10px] font-bold text-white">{s.pass} pass</span>
          </span>
        ) : null}
        {s.fail_real > 0 ? (
          <span
            className="flex h-full items-center justify-center bg-rose-500"
            style={{ width: seg(s.fail_real) }}
            title={`${s.fail_real} fail`}
          >
            <span className="text-[10px] font-bold text-white">{s.fail_real} fail</span>
          </span>
        ) : null}
        {nonDecisive > 0 ? (
          <span
            className="flex h-full items-center justify-center bg-zinc-400"
            style={{ width: seg(nonDecisive) }}
            title={`${nonDecisive} non-decisive`}
          >
            <span className="text-[10px] font-bold text-white">{nonDecisive}</span>
          </span>
        ) : null}
      </div>
      <div className="mt-1 text-[11px] text-muted-foreground">
        {s.decisive} decisive
        {s.blocked_infra ? ` · ${s.blocked_infra} infra-blocked` : ''}
        {s.selection_only ? ` · ${s.selection_only} dry-run` : ''}
      </div>
    </div>
  );
}

// CoverageRunPickerRow is one clickable "pick a run to open its coverage" row. The whole row links to
// the per-run coverage lens (/pulse/coverage?run=<id>); repo · PR in mono, a tinted verdict pill, the
// selection mode, and relativeTime. Every field guarded — a missing verdict / PR / timestamp never
// breaks the row.
function CoverageRunPickerRow({ run }) {
  const verdict = run.verdict || 'unknown';
  const meta = coverageVerdictMeta(verdict);
  const VIcon = meta.icon;
  const short = repoShortName(run.repo);
  const isUi = short.toLowerCase().includes('ui');
  const RepoIcon = isUi ? LayoutDashboard : Box;
  const when = relativeTime(run.created_at);
  const mode = run.selection_mode === 'dry_run' ? 'dry run' : run.selection_mode || '—';
  const shortId = run.run_id ? String(run.run_id).slice(0, 8) : '';
  return (
    <Link
      to={`/pulse/coverage?run=${run.run_id}`}
      className={cn(
        'group grid grid-cols-12 items-center gap-3 border-b px-5 py-2.5 transition-colors last:border-0',
        'hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
      )}
    >
      <div className="col-span-5 flex min-w-0 items-center gap-2 sm:col-span-4">
        <RepoIcon
          className={cn('h-3.5 w-3.5 shrink-0', isUi ? 'text-indigo-500' : 'text-primary')}
        />
        <span className="min-w-0 truncate">
          <span className="font-mono text-[12.5px] font-bold">{short}</span>
          {run.pr_number ? (
            <span className="ml-1 font-mono text-xs text-muted-foreground">#{run.pr_number}</span>
          ) : null}
        </span>
      </div>
      <div className="col-span-4 sm:col-span-3">
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
            meta.bg,
            meta.text,
            meta.ring
          )}
        >
          <VIcon className="h-3 w-3" />
          {meta.label}
        </span>
      </div>
      <div className="col-span-2 hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
        {mode}
      </div>
      <div className="col-span-3 flex items-center justify-end gap-2.5">
        <CoverageDiffChip value={run.diff_coverage} />
        {shortId ? (
          <span className="hidden font-mono text-[11px] text-muted-foreground lg:inline">
            {shortId}
          </span>
        ) : null}
        <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
          {when || 'recent'}
        </span>
        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/40 transition-all group-hover:translate-x-0.5 group-hover:text-primary" />
      </div>
    </Link>
  );
}

// CoverageEstate is the REAL no-run coverage rollup (Option B), fed by /test-control/coverage. Leads
// with the estate line-coverage gauge + uncovered-file deficit, then a per-repo coverage face-off and
// a verdict-mix bar, a diff-coverage-over-runs trend (from `coverage_trend`), then a "pick a run to
// open its coverage" feed (newest first, capped). The estate run rows now MAY carry a per-run
// `diff_coverage` (changed-file scoped); rows that genuinely measured no changed-file coverage carry
// none and render a muted marker rather than a fabricated 0%. Falls back to the honest EstateEmpty
// when the estate genuinely holds no runs.
function CoverageEstate({ data }) {
  const runs = Array.isArray(data.runs) ? data.runs : [];
  const totals = data.totals || {};
  const summary = data.summary || {};
  // coverage_trend: newest→oldest, ONLY runs that produced a real diff-coverage signal. Guarded to an
  // array so a missing/older backend payload degrades to the no-signal note inside the sparkline.
  const coverageTrend = Array.isArray(data.coverage_trend) ? data.coverage_trend : [];

  const runsMeasured = summary.runs_measured ?? 0;
  const avgLines = summary.avg_lines_pct;
  const filesMeasured = summary.files_measured ?? 0;
  const filesCovered = summary.files_covered ?? 0;
  const totalRuns = totals.runs ?? runs.length;

  // Derived deficits / rates — all from real fields, computed (never hardcoded) so they track the data.
  const uncoveredFiles = Math.max(0, filesMeasured - filesCovered);
  const uncoveredPct = filesMeasured
    ? Math.round((uncoveredFiles / filesMeasured) * 1000) / 10
    : null;
  const coveredPct = filesMeasured ? Math.round((filesCovered / filesMeasured) * 1000) / 10 : null;
  const measuredRunPct = totalRuns ? Math.round((runsMeasured / totalRuns) * 1000) / 10 : null;

  const passCount = totals.pass ?? 0;
  const failCount = totals.fail_real ?? 0;
  const decisive = passCount + failCount;
  const passRate = decisive ? Math.round((passCount / decisive) * 1000) / 10 : null;

  // "No verdict" = runs the picker can't decide on (blocked infra + dry-run selection). Derived from
  // the run rows so it's exact even though `totals` only carries pass/fail/flake.
  const blockedCount = runs.filter((r) => r && r.verdict === 'blocked_infra').length;
  const dryRunCount = runs.filter((r) => r && r.verdict === 'selection_only').length;
  const noVerdict = blockedCount + dryRunCount;

  // Per-repo grouping for the coverage face-off, busiest repo first.
  const byRepo = runs.reduce((acc, r) => {
    const key = r && r.repo ? r.repo : 'unknown';
    (acc[key] = acc[key] || []).push(r);
    return acc;
  }, {});
  const repos = Object.entries(byRepo).sort((a, b) => b[1].length - a[1].length);

  // Estate-wide verdict mix (proportional bar) reusing the shared verdict tally.
  const verdictStats = countVerdicts(runs);

  // Newest-first run feed, capped. The endpoint already returns newest-first; sort defensively so a
  // missing timestamp can't reorder unpredictably.
  const FEED_CAP = 14;
  const feed = [...runs]
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .slice(0, FEED_CAP);
  const overflow = Math.max(0, runs.length - feed.length);

  if (runs.length === 0) {
    return (
      <div className="space-y-5">
        <EstateHeader
          lens="coverage"
          title="Coverage"
          stats={verdictStats}
          latest=""
          repoCount={0}
        />
        <EstateEmpty icon={Target} title="Coverage" lens="coverage" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <EstateHeader
        lens="coverage"
        title="Coverage"
        stats={verdictStats}
        latest={feed.length ? relativeTime(feed[0].created_at) : ''}
        repoCount={repos.length}
      />

      {/* Zone 1 — coverage hero: gauge + derived deficit plates */}
      <section className="grid grid-cols-12 items-stretch gap-4">
        <div className="col-span-12 overflow-hidden rounded-xl border bg-card shadow-sm lg:col-span-5">
          <div className="flex items-center justify-between px-5 pb-1 pt-4">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Estate coverage
            </div>
            {avgLines != null ? (
              <Badge
                variant="outline"
                className={cn(
                  'gap-1 text-[11px]',
                  avgLines < 50
                    ? 'text-rose-600'
                    : avgLines < 80
                      ? 'text-amber-600'
                      : 'text-emerald-600'
                )}
              >
                <TrendingDown className="h-3 w-3" />
                {avgLines < 50 ? 'critically low' : avgLines < 80 ? 'below target' : 'healthy'}
              </Badge>
            ) : null}
          </div>
          <div className="flex items-center gap-5 px-5 pb-5 pt-1">
            <CoverageGauge pct={avgLines} />
            <div className="min-w-0">
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                Averaged across the{' '}
                <b className="text-foreground">
                  {runsMeasured} run{runsMeasured === 1 ? '' : 's'}
                </b>{' '}
                that actually measured coverage.
                {totalRuns > runsMeasured ? (
                  <>
                    {' '}
                    The remaining{' '}
                    <b className="text-foreground">
                      {totalRuns - runsMeasured} of {totalRuns}
                    </b>{' '}
                    produced no coverage signal.
                  </>
                ) : null}
              </p>
              <div className="mt-3.5 space-y-2.5">
                <div>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-muted-foreground">Files covered</span>
                    <span className="font-mono font-bold tabular-nums">
                      {filesCovered.toLocaleString()} / {filesMeasured.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-1">
                    <ProgressBar value={coveredPct ?? 0} tone="bg-rose-500" />
                  </div>
                  {coveredPct != null ? (
                    <div className="mt-1 text-[11px] text-muted-foreground">
                      Only <b className="text-rose-600">{coveredPct}%</b> of the estate&apos;s
                      source files are touched by any covered test.
                    </div>
                  ) : null}
                </div>
                <div>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-muted-foreground">Runs with coverage</span>
                    <span className="font-mono font-bold tabular-nums">
                      {runsMeasured} / {totalRuns}
                    </span>
                  </div>
                  <div className="mt-1">
                    <ProgressBar value={measuredRunPct ?? 0} tone="bg-primary" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="col-span-12 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7 lg:grid-cols-2">
          <CoverageStatPlate
            icon={FolderX}
            label="Uncovered files"
            value={uncoveredFiles.toLocaleString()}
            detail={
              uncoveredPct != null
                ? `measured but 0% covered — ${uncoveredPct}% of the estate`
                : 'no files measured yet'
            }
            iconBg="bg-rose-50"
            iconText="text-rose-600"
            valueTone="text-rose-600"
          />
          <CoverageStatPlate
            icon={Percent}
            label="Pass rate"
            value={passRate != null ? `${passRate}%` : 'n/a'}
            detail={
              decisive
                ? `${passCount} pass · ${failCount} fail of ${decisive} decisive runs`
                : 'no decisive runs'
            }
            iconBg="bg-amber-50"
            iconText="text-amber-600"
            valueTone="text-amber-600"
          />
          <CoverageStatPlate
            icon={AlertTriangle}
            label="Real failures"
            value={String(failCount)}
            detail={`fail_real across ${totalRuns} run${totalRuns === 1 ? '' : 's'}`}
            iconBg="bg-rose-50"
            iconText="text-rose-600"
            valueTone="text-rose-600"
          />
          <CoverageStatPlate
            icon={ServerOff}
            label="No verdict"
            value={String(noVerdict)}
            detail={
              noVerdict
                ? `${blockedCount} infra-blocked · ${dryRunCount} dry-run selection`
                : 'every run reached a verdict'
            }
            iconBg="bg-muted"
            iconText="text-muted-foreground"
            valueTone="text-foreground"
          />
        </div>
      </section>

      {/* Zone 2 — per-repo coverage face-off + estate verdict mix */}
      <section className="grid grid-cols-12 items-start gap-4">
        <Panel
          icon={GitBranch}
          title="Coverage face-off · by repository"
          className="col-span-12 lg:col-span-7"
        >
          <div className="space-y-4 p-5">
            {repos.map(([repo, repoRuns]) => (
              <CoverageFaceOffRow key={repo} repo={repo} runs={repoRuns} />
            ))}
            <div className="grid grid-cols-2 gap-3 border-t pt-3.5 text-xs">
              <span className="flex items-center gap-2 text-muted-foreground">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                Passing
              </span>
              <span className="flex items-center gap-2 text-muted-foreground">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
                Real failure
              </span>
              <span className="flex items-center gap-2 text-muted-foreground">
                <span className="h-2.5 w-2.5 rounded-sm bg-zinc-400" />
                Infra-blocked · dry-run
              </span>
              <span className="flex items-center gap-2 text-muted-foreground">
                <span className="h-2.5 w-2.5 rounded-sm border bg-muted" />
                Not measured
              </span>
            </div>
          </div>
        </Panel>

        <Panel icon={BarChart3} title="Estate verdict mix" className="col-span-12 lg:col-span-5">
          <div className="p-5">
            {verdictStats.total ? (
              <VerdictBar stats={verdictStats} />
            ) : (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Activity className="h-4 w-4" />
                No verdicts in the recent window.
              </div>
            )}
            <div className="mt-4 grid grid-cols-3 gap-3">
              <div className="rounded-lg border bg-muted/40 p-3 text-center">
                <div className="font-mono text-xl font-extrabold text-emerald-600 tabular-nums">
                  {runsMeasured}
                </div>
                <div className="text-[11px] text-muted-foreground">measured coverage</div>
              </div>
              <div className="rounded-lg border bg-muted/40 p-3 text-center">
                <div className="font-mono text-xl font-extrabold tabular-nums">{totalRuns}</div>
                <div className="text-[11px] text-muted-foreground">runs in window</div>
              </div>
              <div className="rounded-lg border bg-muted/40 p-3 text-center">
                <div className="font-mono text-xl font-extrabold text-primary tabular-nums">
                  {repos.length}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  repositor{repos.length === 1 ? 'y' : 'ies'}
                </div>
              </div>
            </div>
          </div>
        </Panel>
      </section>

      {/* Zone 2.5 — diff-coverage trend across runs that produced a changed-file signal */}
      <Panel
        icon={LineChart}
        title="Diff coverage over runs"
        action={
          <span className="text-[11px] text-muted-foreground">
            changed-file coverage · runs with signal only
          </span>
        }
      >
        <div className="p-5">
          <CoverageTrendSparkline trend={coverageTrend} runs={runs} />
        </div>
      </Panel>

      {/* Zone 3 — pick a run to open its coverage */}
      <Panel
        icon={MousePointerClick}
        title="Pick a run to open its coverage"
        action={
          <Link
            to="/pulse/runs"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            View all in Runs
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        }
      >
        <div className="border-b bg-muted/40 px-5 py-2 text-[11px] font-semibold text-muted-foreground">
          {runs.length} run{runs.length === 1 ? '' : 's'} · select one to drill into per-file &amp;
          per-symbol coverage
        </div>
        <div className="flex flex-col">
          {feed.map((r) => (
            <CoverageRunPickerRow key={r.run_id} run={r} />
          ))}
        </div>
        {overflow > 0 ? (
          <Link
            to="/pulse/runs"
            className="flex items-center justify-center gap-1.5 border-t px-4 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
          >
            {overflow} more run{overflow === 1 ? '' : 's'} in the full estate
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        ) : null}
      </Panel>

      {summary.note ? (
        <p className="flex items-start gap-1.5 px-1 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {summary.note}
        </p>
      ) : null}
    </div>
  );
}

// CoverageLive is the with-run Coverage view — Option A "Diff-first / risk-led". It leads with the
// diff-coverage RISK (CoverageRiskBanner), pulls the changed files into focus (ChangedFilesFocus) next
// to the whole-repo distribution (CoverageDistribution), then offers the full estate as a BOUNDED,
// searchable/sortable/filterable per-file table (CoverageFileTable) and a collapsed symbol → test map
// (CoverageSymbolMap). This replaces the old endless-scroll flat list + symbol×test badge dump — no
// page-level infinite scroll; every long list bounds its own height. All views are projected from the
// real lens payload; `distribution`/`changed_areas` are computed client-side when the backend (plan B2)
// hasn't shipped them. The view exposes a "show changed only" pivot from the banner into the table.
function CoverageLive({ data, run }) {
  const areas = useMemo(() => normalizeAreas(data.areas), [data.areas]);
  const changedAreas = useMemo(() => areas.filter((a) => a.changed), [areas]);
  // The "show changed only" action from the changed-files panel drives the table filter to 'changed'.
  const [fileFilter, setFileFilter] = useState('all');

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end gap-2">
        <LiveBadge run={run} />
      </div>

      <CoverageRiskBanner data={data} changedAreas={changedAreas} />

      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 lg:col-span-7">
          <ChangedFilesFocus
            data={data}
            changedAreas={changedAreas}
            onShowChangedOnly={() => setFileFilter('changed')}
          />
        </div>
        <div className="col-span-12 lg:col-span-5">
          <CoverageDistribution
            rows={areas}
            coverageRows={data.coverage_rows}
            distribution={data.distribution}
          />
        </div>
      </div>

      <CoverageFileTable rows={areas} filter={fileFilter} onFilterChange={setFileFilter} />

      <CoverageSymbolMap data={data} />
    </div>
  );
}

function FlakeEstate({ data }) {
  const docket = data.docket || [];
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Badge variant="default" className="bg-violet-600">
          estate · {data.repos} repos
        </Badge>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi
          icon={Scale}
          label="Flake-quarantined"
          value={String(data.flake_count ?? 0)}
          detail="across repos"
          tone="text-blue-600"
        />
        <Kpi
          icon={AlertTriangle}
          label="Real failures"
          value={String(data.real_count ?? 0)}
          detail="labeled REAL"
          tone="text-amber-600"
        />
        <Kpi
          icon={GitBranch}
          label="Repos"
          value={String(data.repos ?? 0)}
          detail="with a docket"
        />
      </div>
      <Panel
        icon={Scale}
        title="Flake docket — estate"
        action={<Badge variant="secondary">{docket.length} labels</Badge>}
      >
        {docket.length === 0 ? (
          <div className="p-6 text-sm text-muted-foreground">
            No flake/real labels recorded yet — they accrue as runs execute.
          </div>
        ) : (
          <div className="divide-y">
            {docket.map((d, i) => (
              <div
                key={`${d.repo}-${d.test_id}-${i}`}
                className="grid items-center gap-2 px-4 py-2.5 text-sm md:grid-cols-[8rem_minmax(0,1fr)_5rem_5rem]"
              >
                <span className="truncate font-mono text-xs text-muted-foreground">
                  {d.repo?.split('/').pop()}
                </span>
                <span className="truncate font-mono text-xs">{d.test_id}</span>
                <Badge
                  variant="outline"
                  className={cn(
                    'w-fit text-[10px]',
                    d.verdict === 'FLAKE' ? 'text-blue-600' : 'text-amber-600'
                  )}
                >
                  {d.verdict}
                </Badge>
                <span className="text-xs text-muted-foreground tabular-nums">{d.confidence}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

function FlakePage() {
  const { data, loading, run, estate } = useRunLens('flake', 'flake');
  if (estate && data) return <FlakeEstate data={data} />;
  const live = !!data;
  if (live) return <FlakeLive data={data} run={run} />;
  if (loading) return <LensSkeleton rows={4} />;
  return (
    <LensEmpty
      icon={Scale}
      title="Flake docket — no runs yet"
      hint="No flake/real labels recorded yet — they accrue as runs execute. Start a run or open a recent run to see its docket."
    />
  );
}

// FlakeLive renders the REAL docket. When the Flake Judge classified every test as a real pass the
// docket is empty — say so honestly instead of inventing flaky rows.
function FlakeLive({ data, run }) {
  const docket = data.docket || [];
  const empty = data.empty || docket.length === 0;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end gap-2">
        {empty ? <Badge variant="secondary">no flakes recorded yet</Badge> : null}
        <LiveBadge run={run} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Kpi
          icon={Scale}
          label="Quarantined"
          value={String(data.quarantined ?? 0)}
          detail="this run"
        />
        <Kpi
          icon={AlertTriangle}
          label="Docket"
          value={String(docket.length)}
          detail="flake labels"
          tone={docket.length ? 'text-amber-600' : 'text-emerald-600'}
        />
        <Kpi
          icon={CheckCircle2}
          label="Real passes"
          value={empty ? 'all' : `${docket.length} flagged`}
          detail={empty ? 'no flake escapes' : 'see docket'}
          tone="text-emerald-600"
        />
      </div>
      <Panel
        icon={Scale}
        title="Flake docket"
        action={
          <DisabledButton title="Quarantine writes need Flake Judge persistence.">
            Toggle quarantine
          </DisabledButton>
        }
      >
        {empty ? (
          <div className="flex items-center gap-3 p-8 text-sm text-muted-foreground">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            <span>
              No flakes — the Flake Judge classified every test as a real pass this run. Nothing
              quarantined.
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Test</th>
                  <th className="px-4 py-2">Signal</th>
                  <th className="px-4 py-2 text-right">Flake score</th>
                  <th className="px-4 py-2">State</th>
                  <th className="px-4 py-2">Fix</th>
                </tr>
              </thead>
              <tbody>
                {docket.map((d, i) => (
                  <tr key={`${d.test}-${i}`} className="border-b last:border-0">
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{d.test}</td>
                    <td className="px-4 py-3 text-muted-foreground">{d.signal || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono">
                      {d.flake_score != null ? Number(d.flake_score).toFixed(2) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="secondary">{d.state || 'labeled'}</Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-primary">{d.fix || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function RiskEstate({ data }) {
  const models = data.models || [];
  const calibrated = models.filter((m) => m.status === 'calibrated').length;
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Badge variant="default" className="bg-violet-600">
          estate · {data.repos} repos
        </Badge>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi
          icon={BrainCircuit}
          label="Calibrated models"
          value={`${calibrated} / ${models.length}`}
          detail="per-repo Risk Oracle"
        />
        <Kpi
          icon={Scale}
          label="Cold repos"
          value={String(models.length - calibrated)}
          detail="oracle runs per-PR"
          tone="text-amber-600"
        />
        <Kpi icon={Sigma} label="Repos" value={String(data.repos ?? 0)} detail="with recent runs" />
      </div>
      <Panel
        icon={BrainCircuit}
        title="Risk models — estate"
        action={<Badge variant="secondary">{models.length} repos</Badge>}
      >
        <div className="divide-y">
          {models.map((m) => (
            <div
              key={m.repo}
              className="grid items-center gap-2 px-4 py-3 text-sm md:grid-cols-[minmax(0,1fr)_8rem_5rem]"
            >
              <span className="truncate font-mono font-semibold">{m.repo}</span>
              <Badge
                variant="outline"
                className={cn(
                  'w-fit',
                  m.status === 'calibrated' ? 'text-emerald-600' : 'text-muted-foreground'
                )}
              >
                {m.status}
              </Badge>
              <span className="text-xs text-muted-foreground tabular-nums">v{m.version}</span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function RiskModelPage() {
  const { data, loading, run, estate } = useRunLens('risk', 'risk-model');
  if (estate && data) return <RiskEstate data={data} />;
  const live = !!data;
  if (live) return <RiskLive data={data} run={run} />;
  if (loading) return <LensSkeleton rows={4} />;
  // RiskStatic is the honest cold-start fallback (n/a metrics) — not fabricated — kept as the
  // genuine no-model state once the estate fetch settles with nothing.
  return <RiskStatic />;
}

// RiskLive projects the REAL risk payload. A trained model carries features/calibration/metrics — only
// then do we render AUC, feature-contribution and calibration. Until a model exists (empty_model), the
// run scored candidates with the per-PR Risk Oracle: show that cold-start state with the real per-suite
// P(fail), never a fabricated AUC/feature chart.
function RiskLive({ data, run }) {
  const metrics = data.metrics || {};
  const features = data.features || null;
  const calibration = data.calibration || null;
  const hasModel =
    !data.empty_model && (features || calibration || Object.keys(metrics).length > 0);
  const scored = (data.scored || [])
    .map((s) => ({ suite: s.suite, pFail: Number(s.p_fail || 0), state: s.state }))
    .sort((a, b) => b.pFail - a.pFail);
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <LiveBadge run={run} />
      </div>

      {hasModel ? (
        <RiskTrained data={data} metrics={metrics} features={features} calibration={calibration} />
      ) : (
        <RiskColdStart data={data} scored={scored} />
      )}
    </div>
  );
}

// RiskColdStart: no trained model yet. Surface the Oracle's per-suite P(fail) for THIS run and the
// honest note — no AUC, no feature contributions, no calibration buckets.
function RiskColdStart({ data, scored }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Kpi
          icon={BrainCircuit}
          label="Model"
          value="cold start"
          detail="per-run Risk Oracle"
          tone="text-amber-600"
        />
        <Kpi
          icon={Sigma}
          label="Scored"
          value={String(data.candidates_scored ?? 0)}
          detail={`budget ${data.risk_budget || 'balanced'}`}
        />
        <Kpi icon={Database} label="Labels" value="0" detail="trains after labeled runs" />
      </div>
      <Panel icon={BrainCircuit} title="Risk model — cold start">
        <div className="flex items-start gap-3 border-b p-4 text-sm text-muted-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <span>
            {data.note ||
              'Risk model trains after enough labeled runs; live scoring uses the Risk Oracle per run.'}
          </span>
        </div>
        {scored.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Suite</th>
                  <th className="px-4 py-2 text-right">Oracle P(fail)</th>
                  <th className="px-4 py-2">Decision</th>
                </tr>
              </thead>
              <tbody>
                {scored.map((s, i) => (
                  <tr key={`${s.suite}-${i}`} className="border-b last:border-0">
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{s.suite}</td>
                    <td className="px-4 py-3 text-right font-mono">{s.pFail.toFixed(2)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={s.state === 'run' ? 'default' : 'secondary'}>{s.state}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No candidates scored for this run.
          </div>
        )}
      </Panel>
    </>
  );
}

// RiskTrained: a real model exists — render its actual metrics, feature contributions and calibration.
function RiskTrained({ data, metrics, features, calibration }) {
  const featureRows = features
    ? Object.entries(features)
        .map(([k, v]) => [k, Number(v)])
        .sort((a, b) => b[1] - a[1])
    : [];
  const maxFeature = featureRows.reduce((m, [, v]) => Math.max(m, v), 0) || 1;
  const calRows = calibration
    ? Object.entries(calibration).map(([bucket, v]) => ({
        bucket,
        predicted: Number(v?.predicted ?? v?.[0] ?? 0),
        actual: Number(v?.actual ?? v?.[1] ?? 0),
      }))
    : [];
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Kpi
          icon={BrainCircuit}
          label="AUC"
          value={metrics.auc != null ? String(metrics.auc) : 'n/a'}
          detail="shadow"
        />
        <Kpi
          icon={Target}
          label="Recall"
          value={metrics.recall != null ? String(metrics.recall) : 'n/a'}
          detail="caught"
        />
        <Kpi
          icon={Sigma}
          label="Scored"
          value={String(data.candidates_scored ?? 0)}
          detail={`budget ${data.risk_budget || ''}`}
        />
        <Kpi
          icon={Activity}
          label="Drift"
          value={metrics.psi_drift != null ? String(metrics.psi_drift) : 'n/a'}
          detail="PSI"
        />
        <Kpi
          icon={Database}
          label="Labels"
          value={metrics.labels_count != null ? String(metrics.labels_count) : 'n/a'}
          detail="history"
        />
        <Kpi
          icon={History}
          label="Model"
          value={data.model_version != null ? `v${data.model_version}` : 'n/a'}
          detail="trained"
        />
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        {featureRows.length ? (
          <Panel icon={Sigma} title="Feature contribution">
            <div className="space-y-3 p-4">
              {featureRows.map(([feature, value]) => {
                const pct = Math.round((value / maxFeature) * 100);
                return (
                  <div
                    key={feature}
                    className="grid gap-2 sm:grid-cols-[14rem_1fr_4rem] sm:items-center"
                  >
                    <div className="text-sm font-semibold">{feature}</div>
                    <ProgressBar value={pct} />
                    <div className="text-right font-mono text-xs">{value.toFixed(2)}</div>
                  </div>
                );
              })}
            </div>
          </Panel>
        ) : null}
        {calRows.length ? (
          <Panel icon={LineChart} title="Calibration">
            <div className="space-y-3 p-4">
              {calRows.map((c) => (
                <div key={c.bucket} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span>{c.bucket}</span>
                    <span className="font-mono">
                      {c.predicted}% predicted / {c.actual}% actual
                    </span>
                  </div>
                  <ProgressBar value={c.actual} tone="bg-emerald-600" />
                </div>
              ))}
            </div>
          </Panel>
        ) : null}
      </div>
    </>
  );
}

// RiskStatic is the no-run / loading fallback. The estate view (RiskEstate) renders the REAL
// per-repo model state — currently every repo is cold/version 0 (untrained) — and the per-run view
// (RiskLive) renders a trained model's real metrics. Until a model trains there is no AUC, recall,
// drift, calibration, or learned feature weight, so this fallback shows an honest cold-start state
// rather than fabricated numbers. (Live Risk Oracle P(fail) scoring per run is shown in RiskLive.)
function RiskStatic() {
  const kpis = [
    [BrainCircuit, 'AUC', 'n/a', 'cold start'],
    [Target, 'Recall', 'n/a', 'not yet calibrated'],
    [Sigma, 'Features', 'n/a', 'cold start'],
    [Activity, 'Drift', 'n/a', 'cold start'],
    [Database, 'Labels', 'n/a', 'accruing'],
    [History, 'Retrain', 'n/a', 'cold start'],
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {kpis.map(([Icon, label, value, detail]) => (
          <Kpi key={label} icon={Icon} label={label} value={value} detail={detail} />
        ))}
      </div>
      <Panel icon={Sigma} title="Risk model">
        <div className="p-6 text-sm text-muted-foreground">
          The risk model is in <span className="font-semibold">cold start</span> — it calibrates
          after enough labeled runs accrue. AUC, recall, drift, calibration, and feature
          contributions appear once a model trains; until then selection ranks on the live Risk
          Oracle. Select a run to see its real P(fail) scoring.
        </div>
      </Panel>
    </div>
  );
}

function CodeIntelEstate({ data }) {
  const repos = data.repos || [];
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Badge variant="default" className="bg-violet-600">
          estate · {data.indexed_repos} repos
        </Badge>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={Database}
          label="Indexed repos"
          value={String(data.indexed_repos ?? 0)}
          detail="cross-repo graph"
        />
        <Kpi
          icon={GitFork}
          label="Routes served"
          value={String(data.served_routes_total ?? 0)}
          detail="route → handler index"
        />
        <Kpi
          icon={Network}
          label="Cross-service calls"
          value={String(data.cross_service_calls_total ?? 0)}
          detail="consumer graph"
        />
        <Kpi
          icon={Layers}
          label="Hubs"
          value={String(repos.filter((r) => r.role === 'hub').length)}
          detail="serve + consume"
        />
      </div>
      <Panel
        icon={GitFork}
        title="Cross-repo topology"
        action={<Badge variant="secondary">{repos.length} repos</Badge>}
      >
        <div className="divide-y">
          {repos.map((r) => (
            <div
              key={r.repo}
              className="grid items-center gap-2 px-4 py-3 text-sm md:grid-cols-[minmax(0,1fr)_6rem_7rem_7rem]"
            >
              <span className="truncate font-mono font-semibold">{r.repo}</span>
              <Badge
                variant="outline"
                className={cn(
                  'w-fit capitalize',
                  r.role === 'hub'
                    ? 'border-violet-500/40 text-violet-600 dark:text-violet-300'
                    : r.role === 'consumer'
                      ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                      : r.role === 'provider'
                        ? 'border-blue-500/40 text-blue-600 dark:text-blue-300'
                        : ''
                )}
              >
                {r.role}
              </Badge>
              <span className="text-xs text-muted-foreground tabular-nums">
                {r.contracts} routes
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {r.dependencies} calls
              </span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function CodeIntelPage() {
  const { data, loading, run, estate } = useRunLens('code-intel', 'code-intelligence');
  if (estate && data) return <CodeIntelEstate data={data} />;
  const live = !!data;
  // No run selected and the estate rollup hasn't resolved — skeleton while loading, then an honest
  // empty card. Never render fabricated index/symbol/edge counts or a sample repo dependency map; the
  // estate view (CodeIntelEstate) carries the real cross-repo topology.
  if (!live) {
    if (loading) return <LensSkeleton rows={5} />;
    return (
      <LensEmpty
        icon={Database}
        title="Code intelligence — no runs yet"
        hint="No indexed runs yet. Start a run or open a recent run to see its real symbol graph, dependency edges, and cross-repo impact."
      />
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <LiveBadge run={run} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={Database}
          label="Index status"
          value={data.index_status || 'unknown'}
          detail={data.repo}
        />
        <Kpi
          icon={Code2}
          label="Symbols"
          value={String(data.symbols ?? 0)}
          detail="changed-file scope"
        />
        <Kpi
          icon={Network}
          label="Dependency edges"
          value={String(data.edges ?? 0)}
          detail="this change"
        />
        <Kpi
          icon={PackageCheck}
          label="Snapshot"
          value={String(data.snapshot_sha || '').slice(0, 8) || '—'}
          detail="cached + reused"
        />
      </div>
      <Panel
        icon={Search}
        title="Symbol impact lookup"
        action={
          <DisabledButton title="Interactive symbol search needs code-intelligence API pagination.">
            Search symbols
          </DisabledButton>
        }
      >
        <div className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_16rem]">
          <Input
            disabled
            className="cursor-not-allowed opacity-50"
            placeholder="Search symbols..."
          />
          <Badge variant="secondary" className="justify-center">
            read-only model view
          </Badge>
        </div>
      </Panel>
      {data.cross_repo_impacts?.length ||
      data.served_routes?.length ||
      data.unlinked_dependencies?.length ? (
        <CrossRepoBlastRadius data={data} />
      ) : null}
    </div>
  );
}

// CrossRepoBlastRadius renders the reverse cross-repo impact (G2/G3): the routes this change serves,
// the consumer repos that call them (with their covering tests), and any unlinked-repo blind spots.
function CrossRepoBlastRadius({ data }) {
  const impacts = data.cross_repo_impacts || [];
  const routes = data.served_routes || [];
  const unlinked = data.unlinked_dependencies || [];
  return (
    <div className="space-y-3">
      {unlinked.length ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <div>
            <div className="font-semibold text-amber-600 dark:text-amber-400">
              {unlinked.length} dependent repo{unlinked.length > 1 ? 's' : ''} not linked — coverage
              may be under-selected
            </div>
            <ul className="mt-1 space-y-0.5 text-muted-foreground">
              {unlinked.map((u, i) => (
                <li key={i}>
                  <span className="font-mono">{u.repo}</span>
                  {u.detail ? ` — ${u.detail}` : ` (${u.reason})`}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
      <Panel
        icon={GitFork}
        title="Cross-repo blast radius"
        action={
          <Badge variant="secondary">
            {routes.length} route{routes.length === 1 ? '' : 's'} served · {impacts.length} consumer
            {impacts.length === 1 ? '' : 's'}
          </Badge>
        }
      >
        {routes.length ? (
          <div className="flex flex-wrap gap-1.5 border-b px-4 py-3">
            {routes.map((r) => (
              <Badge key={r} variant="outline" className="font-mono text-xs">
                {r}
              </Badge>
            ))}
          </div>
        ) : null}
        {impacts.length ? (
          <div className="divide-y">
            {impacts.map((c) => (
              <div key={c.consumer_repo} className="px-4 py-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold">{c.consumer_repo}</span>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={c.linked ? 'secondary' : 'destructive'} className="text-xs">
                      {c.linked ? 'linked' : 'not linked'}
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      {(c.tests || []).length} test{(c.tests || []).length === 1 ? '' : 's'}
                    </Badge>
                  </div>
                </div>
                {c.via_routes?.length ? (
                  <div className="mt-1 text-xs text-muted-foreground">
                    consumes <span className="font-mono">{c.via_routes.join(', ')}</span>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <div className="px-4 py-3 text-sm text-muted-foreground">
            No linked consumer repos call the routes this change serves.
          </div>
        )}
      </Panel>
    </div>
  );
}

function ShadowEstate({ data }) {
  const replay = data.replay || [];
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Badge variant="default" className="bg-violet-600">
          estate · {replay.length} runs
        </Badge>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={ShieldCheck}
          label="Builds blocked"
          value={String(data.blocked_builds ?? 0)}
          detail="shadow mode never blocks"
          tone="text-emerald-600"
        />
        <Kpi icon={CheckCircle2} label="Clean" value={String(data.clean ?? 0)} detail="passed" />
        <Kpi
          icon={AlertTriangle}
          label="Real caught"
          value={String(data.real_failures_caught ?? 0)}
          detail="fail_real"
          tone="text-amber-600"
        />
        <Kpi
          icon={Scale}
          label="Flake-quarantined"
          value={String(data.flake_quarantined ?? 0)}
          detail="recovered"
          tone="text-blue-600"
        />
      </div>
      <Panel
        icon={History}
        title="Shadow replay — recent verdicts"
        action={<Badge variant="secondary">{replay.length} runs</Badge>}
      >
        {replay.length === 0 ? (
          <div className="p-6 text-sm text-muted-foreground">
            No runs yet — the shadow record accrues as runs execute.
          </div>
        ) : (
          <div className="divide-y">
            {replay.slice(0, 30).map((r) => (
              <div
                key={r.run_id}
                className="grid items-center gap-2 px-4 py-2.5 text-sm md:grid-cols-[minmax(0,1fr)_8rem_6rem]"
              >
                <span className="truncate font-mono text-xs">{r.repo}</span>
                <Badge
                  variant="outline"
                  className={cn(
                    'w-fit text-[10px]',
                    r.verdict === 'pass'
                      ? 'text-emerald-600'
                      : r.verdict === 'fail_real'
                        ? 'text-amber-600'
                        : 'text-muted-foreground'
                  )}
                >
                  {r.verdict}
                </Badge>
                <span className="text-xs text-muted-foreground">{r.status}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

function ShadowReplayPage() {
  const { data, loading, run, estate } = useRunLens('shadow', 'shadow-replay');
  if (estate && data) return <ShadowEstate data={data} />;
  const live = !!data;
  if (live) return <ShadowLive data={data} run={run} />;
  if (loading) return <LensSkeleton rows={4} />;
  // ShadowStatic is the honest awaiting-runs fallback (n/a recall/escapes) — not fabricated — kept
  // as the genuine no-record state once the estate fetch settles with nothing.
  return <ShadowStatic />;
}

// ShadowLive renders the REAL per-run shadow slice. Shadow replay accrues ACROSS runs, so a single
// selected run carries only its own verdict and an empty (or short) replay log — show that honestly
// instead of the fabricated multi-build leaderboard. The verdict is the one real signal the per-run
// payload guarantees; the full historical replay lives on the estate (no-run) view.
function ShadowLive({ data, run }) {
  const replay = data.replay || [];
  const empty = data.empty || replay.length === 0;
  const verdict = data.verdict || 'pending';
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end gap-2">
        {empty ? <Badge variant="secondary">accrues across runs</Badge> : null}
        <LiveBadge run={run} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={ShieldCheck}
          label="Builds blocked"
          value="0"
          detail="shadow mode never blocks"
          tone="text-emerald-600"
        />
        <Kpi
          icon={Target}
          label="Shadow verdict"
          value={verdict}
          detail="this run"
          tone={VERDICT_TONE[verdict] || 'text-muted-foreground'}
        />
        <Kpi
          icon={History}
          label="Replay window"
          value={String(replay.length)}
          detail="contributing runs"
        />
        <Kpi
          icon={Filter}
          label="Record"
          value={empty ? 'pending' : `${replay.length} runs`}
          detail={empty ? 'contributes once executed' : 'accrued'}
        />
      </div>
      <Panel
        icon={GitMerge}
        title="Selection replay"
        action={<Badge variant="secondary">{replay.length} runs</Badge>}
      >
        {empty ? (
          <div className="flex items-center gap-3 p-8 text-sm text-muted-foreground">
            <History className="h-5 w-5" />
            <span>
              {data.note ||
                'Shadow replay accumulates across runs — this run contributes once it executes. Open the lens with no run selected to see the accrued estate-wide record.'}
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Run</th>
                  <th className="px-4 py-2">Repo</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2">Verdict</th>
                </tr>
              </thead>
              <tbody>
                {replay.slice(0, 30).map((r) => (
                  <tr key={r.run_id} className="border-b last:border-0">
                    <td className="px-4 py-3 font-mono text-xs font-semibold">
                      {String(r.run_id || '').slice(0, 8)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{r.repo || '—'}</td>
                    <td className="px-4 py-3 text-muted-foreground">{r.status || '—'}</td>
                    <td className="px-4 py-3">
                      <Badge
                        variant="outline"
                        className={cn(
                          'w-fit text-[10px]',
                          VERDICT_TONE[r.verdict] || 'text-muted-foreground'
                        )}
                      >
                        {r.verdict || '—'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

// ShadowStatic is the no-run / loading fallback. The estate view (ShadowEstate) renders the REAL
// shadow-replay rollup (builds-blocked / clean / real-failures-caught / flake-quarantined + the
// recent-verdict list) and the per-run view (ShadowLive) renders a single run's slice. This fallback
// must not fabricate a leaderboard: shadow mode has no merge-window outcome data, so faulty-change
// recall and "escapes" are not computable — they stay n/a — and the replay list is empty until runs
// accrue.
function ShadowStatic() {
  const kpis = [
    [History, 'Replay window', '—', 'awaiting runs'],
    [Target, 'Recall', 'n/a', 'risk model not yet calibrated'],
    [AlertTriangle, 'Escapes', 'n/a', 'no merge-window outcome data'],
    [Filter, 'Median select', '—', 'awaiting runs'],
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(([Icon, label, value, detail]) => (
          <Kpi key={label} icon={Icon} label={label} value={value} detail={detail} />
        ))}
      </div>
      <Panel icon={GitMerge} title="Selection replay">
        <div className="p-6 text-sm text-muted-foreground">
          The shadow record accrues as runs execute — no replay records yet. Recall and escape
          counts need merge-window outcomes, which shadow mode does not gate, so they stay n/a.
          Select a run to see its real selection vs. full-suite outcome.
        </div>
      </Panel>
    </div>
  );
}

export default function PulseTestControlPage() {
  const location = useLocation();
  const key = pageKeyFromPath(location.pathname);
  const meta = PAGE_META[key];
  const Icon = meta.icon;
  // For run-scoped views the static subtitle embeds fabricated run numbers; replace it with live
  // run figures when a ?run= slice is available, else keep the generic static subtitle.
  const liveSubtitle = useRunSubtitle(key);
  const subtitle = liveSubtitle || meta.subtitle;

  const content = useMemo(() => {
    switch (key) {
      case 'selection':
        return <SelectionPage />;
      case 'change-graph':
        return <ChangeGraphPage />;
      case 'coverage':
        return <CoveragePage />;
      case 'flake':
        return <FlakePage />;
      case 'risk-model':
        return <RiskModelPage />;
      case 'code-intelligence':
        return <CodeIntelPage />;
      case 'shadow-replay':
        return <ShadowReplayPage />;
      default:
        return <SignalChainPage />;
    }
  }, [key]);

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-2 text-sm text-muted-foreground">
            Aziron /{' '}
            <Link className="text-primary hover:underline" to="/pulse">
              Pulse
            </Link>{' '}
            / Test Control
          </div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Icon className="h-5 w-5 text-muted-foreground" />
            {meta.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild>
            <Link to="/pulse/runs/new">
              <Play className="h-4 w-4" />
              Start run
            </Link>
          </Button>
          <DisabledButton title="Export/replay actions need artifact-backed test-run evidence.">
            Export
          </DisabledButton>
        </div>
      </div>
      {content}
    </div>
  );
}
