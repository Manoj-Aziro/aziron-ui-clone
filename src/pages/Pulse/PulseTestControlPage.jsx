import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';

import { pulseApi } from '@/services/pulseApiService';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  Code2,
  Database,
  FileDiff,
  Filter,
  GitBranch,
  GitFork,
  GitMerge,
  History,
  Layers,
  LineChart,
  Network,
  PackageCheck,
  Play,
  Scale,
  Search,
  ShieldCheck,
  Sigma,
  Target,
  TestTube2,
  Workflow,
  Wrench,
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
import { cn } from '@/lib/utils';

// Defensive client-side cap on test badges rendered per symbol in the Coverage lens. The backend now
// caps the tests array per symbol, but a single symbol can still cover dozens; render a bounded set and
// summarize the rest via test_count so the panel never tries to mount thousands of DOM nodes.
const UI_MAX_TEST_BADGES = 25;

const CHAIN = [
  ['Impact Analyst', 'changed files -> symbols', 'claude-haiku-4-5', 'done'],
  ['Risk Oracle', 'P(fail) per candidate', 'gpt-5.4', 'done'],
  ['Selector / Runner', 'cut-line + cache + scope', 'gpt-5-mini', 'done'],
  ['Flake Judge', 'rerun + classify', 'claude-sonnet-4-6', 'done'],
  ['Auditor', 'coverage + report signature', 'gpt-5.4', 'done'],
];

const PAGE_META = {
  signalchain: {
    title: 'SignalChain',
    subtitle: 'Impact -> Risk -> Selector -> Flake -> Auditor, with loopback re-execution',
    icon: GitFork,
  },
  selection: {
    title: 'Selection',
    subtitle: 'Changed files -> impacted suites -> cut-line selection across the unit estate',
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

const VERDICT_TONE = {
  pass: 'text-emerald-600',
  fail_real: 'text-amber-600',
  fail_flake_quarantined: 'text-blue-600',
};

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
// change-graph / coverage / signalchain). The per-run lens needs a single run; with none selected it
// shows the recent-run rollup the estate endpoint returns (verdict totals + the run list), each row
// linking back into this same lens scoped to that run. A lens-specific summary strip (see
// estateSummaryChips) surfaces the per-lens estate aggregate above the run list.
function RunsEstate({ data, lens, title, icon: Icon }) {
  const runs = data.runs || [];
  const totals = data.totals || {};
  const summaryChips = estateSummaryChips(lens, data.summary);
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Badge variant="default" className="bg-violet-600">
          estate · {totals.runs ?? runs.length} runs
        </Badge>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Icon} label="Runs" value={String(totals.runs ?? runs.length)} detail="recent" />
        <Kpi
          icon={CheckCircle2}
          label="Passed"
          value={String(totals.pass ?? 0)}
          detail="clean"
          tone="text-emerald-600"
        />
        <Kpi
          icon={AlertTriangle}
          label="Real failures"
          value={String(totals.fail_real ?? 0)}
          detail="fail_real"
          tone="text-amber-600"
        />
        <Kpi
          icon={Scale}
          label="Flake-quarantined"
          value={String(totals.flake ?? 0)}
          detail="recovered"
          tone="text-blue-600"
        />
      </div>
      {summaryChips.length > 0 ? (
        <Panel icon={Icon} title={`${title} — estate aggregate`}>
          <div className="flex flex-wrap gap-2 p-4">
            {summaryChips.map((c) => (
              <div
                key={c.label}
                className="flex items-baseline gap-1.5 rounded-lg border bg-muted/30 px-3 py-1.5 text-sm"
              >
                <span className="text-xs text-muted-foreground">{c.label}</span>
                <span className="font-semibold tabular-nums">{c.value}</span>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}
      <Panel
        icon={Icon}
        title={`${title} — estate`}
        action={<Badge variant="secondary">{runs.length} runs</Badge>}
      >
        {runs.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No runs yet — start a run to populate the {title.toLowerCase()} lens, or open a run to
            see its slice.
          </div>
        ) : (
          <div className="divide-y">
            {runs.map((r) => (
              <Link
                key={r.run_id}
                to={`/pulse/${lens}?run=${r.run_id}`}
                className="grid items-center gap-2 px-4 py-2.5 text-sm hover:bg-muted/40 md:grid-cols-[minmax(0,1fr)_5rem_8rem_7rem]"
              >
                <span className="truncate font-mono text-xs">
                  {r.repo}
                  {r.pr_number ? (
                    <span className="text-muted-foreground"> · PR #{r.pr_number}</span>
                  ) : null}
                </span>
                <span className="text-xs text-muted-foreground">{r.status}</span>
                <Badge
                  variant="outline"
                  className={cn(
                    'w-fit text-[10px]',
                    VERDICT_TONE[r.verdict] || 'text-muted-foreground'
                  )}
                >
                  {r.verdict || 'unknown'}
                </Badge>
                <span className="text-xs text-muted-foreground">{r.selection_mode}</span>
              </Link>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

function SignalChainPage() {
  const { data, run, estate } = useRunLens('signalchain', 'signalchain');
  const [expanded, setExpanded] = useState('');
  if (estate && data)
    return <RunsEstate data={data} lens="signalchain" title="SignalChain" icon={GitFork} />;
  const live = !!data;
  const tiers = live
    ? (data.tiers || []).map((t) => ({
        stage: t.stage,
        role: t.role,
        // token/model accounting is not persisted yet — never fabricate it; show 'n/a' until wired.
        model: t.model || 'n/a',
        status: t.status,
        evidence: t.evidence,
        summary: t.summary,
        stageKey: t.stage_key,
        durationMs: t.duration_ms,
        metadata: t.metadata,
        lens: t.lens,
      }))
    : CHAIN.map(([stage, role, model, status]) => ({
        stage,
        role,
        model,
        status,
        evidence: '',
        lens: '',
      }));
  const loopbacks = live ? data.loopbacks || [] : [];
  const signalMemory = live ? data.signal_memory || '' : '';
  const doneCount = tiers.filter((t) => t.status === 'completed').length;
  const kpis = live
    ? [
        [Workflow, 'Tiers', `${doneCount} / ${tiers.length}`, 'Impact through Auditor'],
        [
          GitFork,
          'Loopbacks',
          String(loopbacks.length),
          loopbacks.length ? 'real re-exec edges' : 'clean single pass',
        ],
        [
          Activity,
          'Selected',
          `${data.selected ?? 0} / ${data.candidates ?? 0}`,
          'candidates ranked',
        ],
        [BarChart3, 'Verdict', data.verdict || '—', `status ${data.status || ''}`],
        [ShieldCheck, 'Attested', data.attested ? 'yes' : 'pending', 'auditor sign-off'],
        // token spend is not persisted per stage yet — surface 'n/a', not a mock number.
        [Sigma, 'Token spend', 'n/a', 'per-stage accounting pending'],
      ]
    : [
        [Workflow, 'Tiers', '5 / 5', 'Impact through Auditor'],
        [GitFork, 'Loopbacks', '1', 'Flake -> Selector fired'],
        [Activity, 'Runtime', '4m 35s', '41 selected of 880'],
        [BarChart3, 'Token spend', '~206K', '$0.21 estimated'],
        [ShieldCheck, 'Attested', 'yes', 'signed report slot ready'],
      ];
  const statusIcon = (s) =>
    s === 'running' ? Activity : s === 'blocked' || s === 'failed' ? AlertTriangle : CheckCircle2;
  const statusTone = (s) =>
    s === 'completed'
      ? 'text-emerald-600'
      : s === 'running'
        ? 'text-amber-600'
        : s === 'blocked' || s === 'failed'
          ? 'text-red-600'
          : 'text-muted-foreground';

  return (
    <div className="space-y-4">
      {live ? (
        <div className="flex justify-end">
          <LiveBadge run={run} />
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {kpis.map(([Icon, label, value, detail]) => (
          <Kpi key={label} icon={Icon} label={label} value={value} detail={detail} />
        ))}
      </div>

      <Panel icon={Workflow} title="SignalChain flow">
        <div className="divide-y">
          {tiers.map((t) => {
            const open = expanded === t.stage;
            const Ico = statusIcon(t.status);
            const durLabel =
              live && typeof t.durationMs === 'number'
                ? `${(t.durationMs / 1000).toFixed(1)}s`
                : null;
            return (
              <div key={t.stage} className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => setExpanded(open ? '' : t.stage)}
                  className="flex w-full items-center gap-3 text-left"
                >
                  <Ico className={cn('h-5 w-5', statusTone(t.status))} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{t.stage}</span>
                    <span className="block text-xs text-muted-foreground">{t.role}</span>
                  </span>
                  {t.lens && live ? (
                    <Link
                      to={`/pulse/${t.lens}?run=${run}`}
                      className="shrink-0 text-xs text-primary hover:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      View in {t.lens} →
                    </Link>
                  ) : null}
                  {durLabel ? (
                    <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                      {durLabel}
                    </span>
                  ) : null}
                  <span className="font-mono text-xs text-muted-foreground">{t.model}</span>
                </button>
                {open ? (
                  <div className="mt-3 space-y-2 rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
                    <div className="whitespace-pre-wrap">
                      {t.evidence || t.summary || 'No stage evidence recorded yet.'}
                    </div>
                    {live && t.stageKey ? (
                      <div className="text-[11px] uppercase tracking-wide text-muted-foreground/70">
                        persisted stage: <span className="font-mono">{t.stageKey}</span> ·{' '}
                        {t.status}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </Panel>

      {live && loopbacks.length ? (
        <Panel icon={GitFork} title="Loopbacks — re-execution edges">
          <div className="divide-y">
            {loopbacks.map((l, i) => (
              <div
                key={`${l.from}-${l.to}-${i}`}
                className="flex items-center gap-3 px-4 py-3 text-sm"
              >
                <GitFork className="h-4 w-4 text-amber-500" />
                <span className="min-w-0 flex-1">
                  <span className="font-mono">
                    {l.from} → {l.to}
                  </span>
                  {l.detail ? (
                    <span className="block text-xs text-muted-foreground">{l.detail}</span>
                  ) : null}
                </span>
                <Badge variant="secondary" className="text-xs">
                  {l.kind} ×{l.count}
                </Badge>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {live && signalMemory ? (
        <Panel icon={ShieldCheck} title="Signal memory — attested run narrative">
          <pre className="max-h-[28rem] overflow-auto whitespace-pre-wrap px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            {signalMemory}
          </pre>
        </Panel>
      ) : null}
    </div>
  );
}

function SelectionPage() {
  const { data, run, estate } = useRunLens('selection', 'selection');
  const [budget, setBudget] = useState('balanced');
  if (estate && data)
    return <RunsEstate data={data} lens="selection" title="Selection" icon={Filter} />;
  const budgetData = { aggressive: ['6', 0.02], balanced: ['2', 0.08], safe: ['11', 0.15] };
  const live = !!data;

  const selected = live ? String(data.selected ?? 0) : budgetData[budget][0];
  const total = live ? (data.total_unit ?? 0) : 325;
  const changedFiles = live ? (data.changed_files ?? 0) : 7;
  const changed = live
    ? (data.changed || []).map((c) => [c.file, c.detail || c.status || ''])
    : [
        ['src/pages/interview/InterviewSettings.jsx', 'hits 2 suites'],
        ['src/utils/detailHelpers.jsx', 'import edge'],
        ['src/components/agent/ChatPanel.jsx', 'cached'],
        ['nginx/default.conf', 'config-only'],
      ];
  const cut = live
    ? (data.cut_value ?? data.cut_line?.[data.risk_budget] ?? data.cut_line?.balanced ?? 0.1)
    : budgetData[budget][1];
  // Live: project each decision's PREDICTED p_fail next to its ACTUAL executed outcome. State groups
  // the suites (run / cache / skip). A "cached above the cut-line" decision is worth annotating — the
  // selector trusted a cached result even though the model scored it as risky.
  const liveSuites = live
    ? (data.suites || []).map((s) => {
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
      })
    : [];
  const groupedSuites = live
    ? {
        run: liveSuites.filter((s) => s.group === 'run'),
        cache: liveSuites.filter((s) => s.group === 'cache'),
        skip: liveSuites.filter((s) => s.group === 'skip'),
      }
    : null;
  const staticSuites = [
    ['InterviewSettings.test.jsx', 'import edge detailHelpers.jsx', '0.88', 'run'],
    ['mergeStreamText.test.js', 'changed stream boundary', '0.61', 'run'],
    ['AgentChatPanel.test.jsx', 'below cut-line in balanced mode', '0.04', 'cache'],
  ];
  const fmtDuration = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`);
  const resultTone = (r) =>
    r === 'fail' ? 'text-amber-600' : r === 'pass' ? 'text-emerald-600' : 'text-muted-foreground';

  return (
    <div className="space-y-4">
      {live ? (
        <div className="flex justify-end">
          <LiveBadge run={run} />
        </div>
      ) : null}
      <div className={cn('grid gap-3 sm:grid-cols-2', live ? 'xl:grid-cols-5' : 'xl:grid-cols-4')}>
        <Kpi
          icon={Filter}
          label="Selected"
          value={`${selected} / ${total}`}
          detail={live ? 'tests selected' : 'unit files'}
        />
        <Kpi
          icon={FileDiff}
          label="Changed files"
          value={String(changedFiles)}
          detail={live ? `risk budget: ${data.risk_budget}` : '2 with test reach'}
        />
        <Kpi
          icon={Target}
          label="Cached"
          value={live ? String(data.cached ?? 0) : '91'}
          detail={live ? 'reused, not re-run' : 'would run ~28%'}
        />
        {live ? (
          <>
            <Kpi
              icon={data.failed > 0 ? AlertTriangle : CheckCircle2}
              label="Outcome"
              value={`${data.passed ?? 0} / ${data.executed ?? 0}`}
              detail={data.failed > 0 ? `${data.failed} failed` : 'all passed'}
              tone={data.failed > 0 ? 'text-amber-600' : 'text-emerald-600'}
            />
            <Kpi
              icon={Activity}
              label="Wall time"
              value={fmtDuration(data.total_duration_ms ?? 0)}
              detail="executed tests"
            />
          </>
        ) : (
          <Kpi icon={ShieldCheck} label="Coverage gate" value="satisfied" detail="+/-0.0%" />
        )}
      </div>

      {live ? (
        <Panel icon={LineChart} title="P(fail) distribution — cut-line at this run's risk budget">
          <SelectionPFailAxis suites={liveSuites} cut={cut} budget={data.risk_budget} />
        </Panel>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <Panel icon={FileDiff} title="Changed files">
          <div className="divide-y">
            {changed.map(([file, detail]) => (
              <div key={file} className="px-4 py-3">
                <div className="truncate font-mono text-sm">{file}</div>
                <div className="text-xs text-muted-foreground">{detail}</div>
              </div>
            ))}
          </div>
        </Panel>

        {live ? (
          <SelectionDecisionPanel
            groups={groupedSuites}
            cut={cut}
            run={run}
            resultTone={resultTone}
            fmtDuration={fmtDuration}
          />
        ) : (
          <Panel
            icon={TestTube2}
            title="Selected tests"
            action={
              <div className="inline-flex rounded-md border p-0.5 text-xs">
                {['aggressive', 'balanced', 'safe'].map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setBudget(item)}
                    className={cn(
                      'rounded px-2.5 py-1 font-semibold capitalize',
                      budget === item
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground'
                    )}
                  >
                    {item}
                  </button>
                ))}
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2">Suite</th>
                    <th className="px-4 py-2">Reason</th>
                    <th className="px-4 py-2 text-right">P(fail)</th>
                    <th className="px-4 py-2">State</th>
                  </tr>
                </thead>
                <tbody>
                  {staticSuites.map(([suite, reason, pFail, state]) => (
                    <tr key={suite} className="border-b last:border-0">
                      <td className="px-4 py-3 font-semibold">{suite}</td>
                      <td className="px-4 py-3 text-muted-foreground">{reason}</td>
                      <td className="px-4 py-3 text-right font-mono">{pFail}</td>
                      <td className="px-4 py-3">
                        <Badge variant={state === 'run' ? 'default' : 'secondary'}>{state}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t px-4 py-3 text-xs text-muted-foreground">
              Current cut-line: P(fail) &gt;= {Number(cut).toFixed(2)}. Skipped tests remain cached
              until artifact-backed selection history is connected.
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}

// SelectionPFailAxis draws every decision as a dot on a 0→1 P(fail) axis with the run's cut-line
// marked. Dots above the line should have run; a cached dot above the line is flagged (the selector
// trusted a cached result the model scored as risky).
function SelectionPFailAxis({ suites, cut, budget }) {
  const cutPct = Math.min(100, Math.max(0, Number(cut) * 100));
  const stateColor = (s) =>
    s.cachedAboveCut
      ? 'bg-amber-500 ring-2 ring-amber-300'
      : s.group === 'run'
        ? 'bg-emerald-600'
        : s.group === 'cache'
          ? 'bg-blue-500'
          : 'bg-slate-400';
  const flagged = suites.filter((s) => s.cachedAboveCut);
  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>P(fail) 0.0</span>
        <span>
          cut-line {Number(cut).toFixed(2)} · {budget}
        </span>
        <span>1.0</span>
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
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> run
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> cached
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> skipped
        </span>
        {flagged.length ? (
          <span className="flex items-center gap-1.5 text-amber-600">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> cached above cut-line
          </span>
        ) : null}
      </div>
      {flagged.length ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <div className="text-muted-foreground">
            {flagged.length} cached decision{flagged.length > 1 ? 's' : ''} scored at or above the
            cut-line — the selector reused a cached result the risk model flagged:{' '}
            <span className="font-mono">{flagged.map((s) => s.suite).join(', ')}</span>.
          </div>
        </div>
      ) : null}
    </div>
  );
}

// SelectionDecisionPanel renders the live selection grouped into Run / Cached / Skipped, each row
// showing the predicted P(fail) next to the ACTUAL executed result (tests / pass·fail / duration).
function SelectionDecisionPanel({ groups, cut, run, resultTone, fmtDuration }) {
  const sections = [
    ['Run', groups.run, 'default'],
    ['Cached', groups.cache, 'secondary'],
    ['Skipped', groups.skip, 'outline'],
  ];
  return (
    <Panel
      icon={TestTube2}
      title="Selection decisions — predicted vs actual"
      action={<LiveBadge run={run} />}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-2">Suite</th>
              <th className="px-4 py-2 text-right">P(fail)</th>
              <th className="px-4 py-2">Result</th>
              <th className="px-4 py-2 text-right">Tests</th>
              <th className="px-4 py-2 text-right">Duration</th>
              <th className="px-4 py-2">Cached</th>
            </tr>
          </thead>
          <tbody>
            {sections.map(([label, list, variant]) =>
              list && list.length ? (
                <Fragment key={label}>
                  <tr className="bg-muted/40">
                    <td
                      colSpan={6}
                      className="px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                    >
                      {label} · {list.length}
                    </td>
                  </tr>
                  {list.map((s, i) => (
                    <tr key={`${label}-${s.suite}-${i}`} className="border-b last:border-0">
                      <td className="px-4 py-3">
                        {s.file ? (
                          <Link
                            to={`/pulse/coverage?run=${run}`}
                            className="font-semibold text-primary hover:underline"
                            title={s.file}
                          >
                            {s.suite}
                          </Link>
                        ) : (
                          <span className="font-semibold">{s.suite}</span>
                        )}
                        <div className="truncate font-mono text-[11px] text-muted-foreground">
                          {s.file || s.reason}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        <span className={s.cachedAboveCut ? 'text-amber-600' : ''}>
                          {s.pFail.toFixed(2)}
                        </span>
                        {s.pFail >= cut ? (
                          <span className="ml-1 text-[10px] text-muted-foreground">≥cut</span>
                        ) : null}
                      </td>
                      <td className={cn('px-4 py-3 font-medium', resultTone(s.result))}>
                        {s.result || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {s.testsRun ? (
                          <span>
                            {s.passed}/{s.testsRun}
                            {s.failed ? (
                              <span className="text-amber-600"> ·{s.failed}✗</span>
                            ) : null}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {s.durationMs ? fmtDuration(s.durationMs) : '—'}
                      </td>
                      <td className="px-4 py-3">
                        {s.fromCache ? (
                          <Badge variant="secondary" className="text-[10px]">
                            cached
                          </Badge>
                        ) : (
                          <Badge variant={variant} className="text-[10px]">
                            {s.state}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </Fragment>
              ) : null
            )}
          </tbody>
        </table>
      </div>
      <div className="border-t px-4 py-3 text-xs text-muted-foreground">
        Cut-line: P(fail) &gt;= {Number(cut).toFixed(2)}. Predicted P(fail) shown next to the actual
        executed result for this run.
      </div>
    </Panel>
  );
}

// STATIC_CHANGE_GRAPH is the no-run demo payload. It mirrors the live `data` shape closely enough that
// the redesigned views render without a selected run (the page falls back to it when the estate hook
// returns nothing and no ?run= is set). Edges are a tiny illustrative set; the views de-noise them the
// same way as live data, so nothing crashes when arrays are short.
const STATIC_CHANGE_GRAPH = {
  repo: 'MsysTechnologiesllc/Aziron',
  changed_files: 7,
  changed_symbols: 14,
  exported: 5,
  candidate_suites: 41,
  index_status: 'ready',
  base_sha: 'main0000',
  head_sha: 'a3f91c2000',
  files: [
    { path: 'internal/billing/proration.go', changes: 142, status: 'modified' },
    { path: 'internal/enrollment/payload.go', changes: 88, status: 'modified' },
    { path: 'src/pages/InterviewSettings.jsx', changes: 51, status: 'modified' },
    { path: 'internal/appconnect/token.go', changes: 24, status: 'added' },
  ],
  edges: [
    { edge: 'proration.go → buildEnrollmentPayload', detail: 'calls', risk: 'high' },
    { edge: 'payload.go → buildEnrollmentPayload', detail: 'calls', risk: 'high' },
    { edge: 'payload.go → normalizePlan', detail: 'calls', risk: 'medium' },
    { edge: 'token.go → normalizePlan', detail: 'calls', risk: 'medium' },
    { edge: 'InterviewSettings.jsx → buildEnrollmentPayload', detail: 'calls', risk: 'medium' },
  ],
  served_routes: ['POST /api/v1/enrollment', 'GET /api/v1/billing/proration'],
  impacted_services: [
    {
      service_name: 'aziron-server',
      risk_level: 'medium',
      dependency_type: 'rest-http',
      endpoints_used: ['/api/v1/enrollment'],
    },
  ],
  cross_repo_impacts: [
    {
      consumer_repo: 'MsysTechnologiesllc/aziron-ui',
      linked: false,
      risk_level: 'high',
      calling_files: ['src/services/apiService.js'],
      via_routes: ['POST /api/v1/enrollment'],
      tests: [],
      tests_total: 4,
    },
  ],
  unlinked_dependencies: [
    {
      repo: 'aziron-ui',
      severity: 'high',
      reason: 'not_linked',
      detail: 'Reached via rest-http, but that repo is not linked/indexed.',
    },
  ],
};

// ChangeGraphPage redesigns the live change-graph lens around a Graph ⟷ Flow segmented toggle. Both
// views read the same real `data` slice and de-noise the 6181-row raw edge list client-side (see
// denoiseEdges) instead of dumping it. The estate (no-run) branch is preserved; the no-run-no-estate
// path falls back to STATIC_CHANGE_GRAPH so the views still render in the static v2.6 model.
function ChangeGraphPage() {
  const { data, run, estate } = useRunLens('change-graph', 'change-graph');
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
  const graphData = live ? data : STATIC_CHANGE_GRAPH;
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
          {live ? <LiveBadge run={run} /> : <Badge variant="outline">demo</Badge>}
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
  const { data, run, estate } = useRunLens('coverage', 'coverage');
  if (estate && data)
    return <RunsEstate data={data} lens="coverage" title="Coverage" icon={Target} />;
  const live = !!data;
  if (live) return <CoverageLive data={data} run={run} />;
  return <CoverageStatic />;
}

// CoverageLive projects the REAL coverage payload: a changed-files-scoped diff-coverage KPI, the
// honest measured/covered counts, per-file coverage bars (sorted desc), and the symbol → covering-test
// map. No mutation score, retained-delta, or gap-PR mock — those aren't computed for a run.
function CoverageLive({ data, run }) {
  const measured = data.changed_files_measured ?? 0;
  const sourceLabel =
    data.diff_coverage_source === 'changed_line_pct'
      ? 'changed lines'
      : data.diff_coverage_source === 'lines_pct'
        ? 'whole-file (changed set)'
        : 'no coverage rows';
  const areas = (data.areas || [])
    .map((a) => ({
      area: a.area,
      linesPct: Number(a.lines_pct || 0),
      changedLinePct: Number(a.changed_line_pct || 0),
      branchPct: Number(a.branch_pct || 0),
      framework: a.framework || '',
      changed: !!a.changed,
    }))
    .sort((x, y) => y.linesPct - x.linesPct);
  const symbols = data.symbols || [];
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end gap-2">
        {data.empty ? <Badge variant="secondary">populates after pod execution</Badge> : null}
        <LiveBadge run={run} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={Target}
          label="Diff coverage"
          value={measured ? `${data.diff_coverage}%` : 'n/a'}
          detail={measured ? sourceLabel : 'no changed-file rows'}
          tone="text-emerald-600"
        />
        <Kpi
          icon={FileDiff}
          label="Changed files measured"
          value={`${measured} / ${data.changed_files ?? 0}`}
          detail={`${data.changed_files_covered ?? 0} with coverage`}
        />
        <Kpi
          icon={CheckCircle2}
          label="Files covered"
          value={String(data.files_covered ?? 0)}
          detail="lines_pct > 0"
          tone="text-emerald-600"
        />
        <Kpi
          icon={Database}
          label="Coverage rows"
          value={String(data.coverage_rows ?? 0)}
          detail="measured this run"
        />
      </div>

      <Panel
        icon={BarChart3}
        title="Per-file coverage"
        action={<Badge variant="secondary">{areas.length} files</Badge>}
      >
        {areas.length ? (
          <div className="space-y-3 p-4">
            {areas.map((a) => (
              <div
                key={a.area}
                className="grid gap-2 sm:grid-cols-[minmax(0,18rem)_1fr_4rem] sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-mono text-sm font-semibold" title={a.area}>
                      {a.area}
                    </span>
                    {a.changed ? (
                      <Badge variant="outline" className="shrink-0 text-[10px] text-amber-600">
                        changed
                      </Badge>
                    ) : null}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {a.framework || 'coverage'}
                    {a.changedLinePct > 0 ? ` · changed lines ${a.changedLinePct.toFixed(1)}%` : ''}
                    {a.branchPct > 0 ? ` · branch ${a.branchPct.toFixed(1)}%` : ''}
                  </div>
                </div>
                <ProgressBar
                  value={a.linesPct}
                  tone={
                    a.linesPct >= 80
                      ? 'bg-emerald-600'
                      : a.linesPct >= 50
                        ? 'bg-amber-600'
                        : 'bg-red-500'
                  }
                />
                <div className="text-right font-mono text-sm font-semibold">
                  {a.linesPct.toFixed(1)}%
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No coverage rows for this run yet.
          </div>
        )}
      </Panel>

      <Panel
        icon={Sigma}
        title="Symbol → test coverage"
        action={
          <Badge variant="secondary">
            {data.symbols_truncated && data.symbols_total
              ? `top ${symbols.length} of ${data.symbols_total} symbols`
              : `${symbols.length} symbols`}
          </Badge>
        }
      >
        {symbols.length ? (
          <div className="divide-y">
            {symbols.map((s) => {
              // The backend caps tests per symbol (test_count stays the true total); also defensively
              // cap what we render so an oversized payload can never freeze the browser with thousands
              // of badges per symbol.
              const allTests = s.tests || [];
              const shownTests = allTests.slice(0, UI_MAX_TEST_BADGES);
              const hiddenCount = Math.max(
                0,
                (s.test_count ?? allTests.length) - shownTests.length
              );
              return (
                <div key={s.symbol_ref} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-sm font-semibold" title={s.symbol_ref}>
                      {s.symbol_ref}
                    </span>
                    <Badge variant="outline" className="shrink-0 text-xs">
                      {s.test_count} test{s.test_count === 1 ? '' : 's'}
                    </Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {shownTests.map((t, i) => (
                      <Badge
                        key={`${s.symbol_ref}-${t.test_id}-${i}`}
                        variant="secondary"
                        className="font-mono text-[11px]"
                        title={`${t.coverage_type || 'coverage'} · confidence ${t.confidence ?? ''}`}
                      >
                        {t.test_file || t.test_id}
                      </Badge>
                    ))}
                    {hiddenCount > 0 ? (
                      <Badge variant="outline" className="text-[11px] text-muted-foreground">
                        +{hiddenCount.toLocaleString()} more
                      </Badge>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No symbol → test links projected by this run yet.
          </div>
        )}
      </Panel>
    </div>
  );
}

// CoverageStatic is the no-run / estate fallback — the only place hardcoded illustrative numbers live.
function CoverageStatic() {
  const grid = Array.from({ length: 90 }, (_, index) => {
    if (index % 17 === 0 || index % 23 === 0) return 'bg-red-500';
    if (index % 13 === 0) return 'bg-slate-300';
    return 'bg-emerald-600';
  });
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={Target}
          label="Diff coverage"
          value="94%"
          detail="changed lines"
          tone="text-emerald-600"
        />
        <Kpi icon={ShieldCheck} label="Retained" value="+/-0.0%" detail="vs full run" />
        <Kpi icon={TestTube2} label="Mutation score" value="81%" detail="62 -> 81 lift" />
        <Kpi icon={Wrench} label="Gap PRs" value="86" detail="merged in 30d" />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel icon={BarChart3} title="Unit coverage lift by area">
          <div className="space-y-4 p-4">
            {[
              ['internal/appconnect', 89, '64 -> 89%'],
              ['internal/llmcost', 92, '40 -> 92%'],
              ['internal/agent', 83, '71 -> 83%'],
              ['aziron-ui utils', 74, '58 -> 74%'],
            ].map(([area, value, detail]) => (
              <div key={area} className="grid gap-2 sm:grid-cols-[11rem_1fr_5rem] sm:items-center">
                <div>
                  <div className="font-mono text-sm font-semibold">{area}</div>
                  <div className="text-xs text-muted-foreground">{detail}</div>
                </div>
                <ProgressBar value={value} tone="bg-emerald-600" />
                <div className="text-right font-mono text-sm font-semibold text-emerald-600">
                  {value}%
                </div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel icon={LineChart} title="Changed-line coverage - 30 merge windows">
          <div className="flex h-56 items-end gap-1 p-4">
            {Array.from({ length: 30 }, (_, index) => {
              const h = 42 + index * 1.5 + (index % 5) * 4;
              return (
                <span
                  key={index}
                  className={cn(
                    'flex-1 rounded-t',
                    index < 9 ? 'bg-red-400' : index < 18 ? 'bg-amber-600' : 'bg-emerald-600'
                  )}
                  style={{ height: `${h}%` }}
                />
              );
            })}
          </div>
        </Panel>
      </div>
      <Panel icon={TestTube2} title="Mutation testing - do the unit tests catch bugs?">
        <div className="grid gap-4 p-4 lg:grid-cols-[8rem_minmax(0,1fr)]">
          <div className="grid place-items-center rounded-xl border bg-muted/20 text-3xl font-bold">
            81%
          </div>
          <div className="grid gap-1" style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))' }}>
            {grid.map((color, index) => (
              <span key={index} className={cn('h-6 rounded-sm', color)} />
            ))}
          </div>
        </div>
      </Panel>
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
  const { data, run, estate } = useRunLens('flake', 'flake');
  if (estate && data) return <FlakeEstate data={data} />;
  const live = !!data;
  if (live) return <FlakeLive data={data} run={run} />;
  return <FlakeStatic />;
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

// FlakeStatic is the no-run / estate fallback — hardcoded illustrative docket only.
function FlakeStatic() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Scale} label="Quarantined" value="5" detail="2 fix PRs open" />
        <Kpi
          icon={AlertTriangle}
          label="Docket"
          value="23"
          detail="invisible to gate"
          tone="text-amber-600"
        />
        <Kpi
          icon={CheckCircle2}
          label="Clean days"
          value="142"
          detail="0 escaped defects"
          tone="text-emerald-600"
        />
        <Kpi icon={Wrench} label="Auto-fix ready" value="2" detail="warm-pool candidates" />
      </div>
      <Panel
        icon={Scale}
        title="Flake docket - aziron-ui"
        action={
          <DisabledButton title="Quarantine writes need Flake Judge persistence.">
            Toggle quarantine
          </DisabledButton>
        }
      >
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
              {[
                [
                  'BillingProrationE2E',
                  'passes retry-2, order-dependent',
                  '0.97',
                  'quarantined',
                  'ai/flake-be-2210',
                ],
                [
                  'mergeStreamText timeout',
                  'timer drift in jsdom',
                  '0.82',
                  'fixing',
                  'ai/flake-mergestream-timer',
                ],
                [
                  'insuranceGmiService',
                  'standing red after endpoint removal',
                  '0.12',
                  'standing red',
                  'ai/flake-gmi-service',
                ],
              ].map(([test, signal, score, state, fix]) => (
                <tr key={test} className="border-b last:border-0">
                  <td className="px-4 py-3 font-semibold">{test}</td>
                  <td className="px-4 py-3 text-muted-foreground">{signal}</td>
                  <td className="px-4 py-3 text-right font-mono">{score}</td>
                  <td className="px-4 py-3">
                    <Badge variant="secondary">{state}</Badge>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-primary">{fix}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
  const { data, run, estate } = useRunLens('risk', 'risk-model');
  if (estate && data) return <RiskEstate data={data} />;
  const live = !!data;
  if (live) return <RiskLive data={data} run={run} />;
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
  const { data, run, estate } = useRunLens('code-intel', 'code-intelligence');
  if (estate && data) return <CodeIntelEstate data={data} />;
  const live = !!data;
  return (
    <div className="space-y-4">
      {live ? (
        <div className="flex justify-end">
          <LiveBadge run={run} />
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={Database}
          label="Index status"
          value={live ? data.index_status || 'unknown' : '5 / 16'}
          detail={live ? data.repo : '11 queued'}
        />
        <Kpi
          icon={Code2}
          label="Symbols"
          value={live ? String(data.symbols ?? 0) : '18,420'}
          detail={live ? 'changed-file scope' : 'TS + Go'}
        />
        <Kpi
          icon={Network}
          label="Dependency edges"
          value={live ? String(data.edges ?? 0) : '1,204'}
          detail={live ? 'this change' : 'cross-repo + imports'}
        />
        <Kpi
          icon={PackageCheck}
          label="Snapshot"
          value={live ? String(data.snapshot_sha || '').slice(0, 8) || '—' : '1 / SHA'}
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
      {live &&
      (data.cross_repo_impacts?.length ||
        data.served_routes?.length ||
        data.unlinked_dependencies?.length) ? (
        <CrossRepoBlastRadius data={data} />
      ) : null}
      {/* Repo dependency map is hardcoded illustrative data — show it only in the no-run /
          no-estate fallback. The estate view (CodeIntelEstate) renders the real cross-repo
          topology from /test-control/code-intelligence, and per-run live mode shows the real
          CrossRepoBlastRadius above. Rendering this under a live badge would assert stale
          fleet facts (e.g. roles/modes) that contradict /fleet. */}
      {!live ? (
        <Panel
          icon={Layers}
          title="Repo dependency map"
          action={<Badge variant="secondary">sample</Badge>}
        >
          <div className="divide-y">
            {[
              ['aziron-ui', 'TS - Vite', '3,014 tests', 'enforcing candidate'],
              ['Aziron server', 'Go', '~311 packages', 'enforcing'],
              ['aziron-pulse', 'Go', '430 tests', 'advisory'],
              ['aziron-mcp', 'Go', '312 tests', 'shadow'],
              ['aziron-canvas', 'Go', 'warming', 'indexing'],
            ].map(([repo, lang, suite, mode]) => (
              <div key={repo} className="grid gap-2 px-4 py-3 text-sm md:grid-cols-4">
                <div className="font-mono font-semibold">{repo}</div>
                <div className="text-muted-foreground">{lang}</div>
                <div className="text-muted-foreground">{suite}</div>
                <Badge variant="secondary" className="w-fit">
                  {mode}
                </Badge>
              </div>
            ))}
          </div>
        </Panel>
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
  const { data, run, estate } = useRunLens('shadow', 'shadow-replay');
  if (estate && data) return <ShadowEstate data={data} />;
  const live = !!data;
  if (live) return <ShadowLive data={data} run={run} />;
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
          The shadow record accrues as runs execute — no replay records yet. Recall and escape counts
          need merge-window outcomes, which shadow mode does not gate, so they stay n/a. Select a run
          to see its real selection vs. full-suite outcome.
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
            Aziron / <span className="text-primary">Pulse</span> / Test Control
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
      <div className="rounded-lg border border-dashed bg-card px-3 py-2 text-xs text-muted-foreground">
        This page is implemented as the v2.6 Test Control UI model. Controls that mutate runtime,
        quarantine, rollout, export, or replay state remain disabled until live run artifacts and
        governance persistence are wired.
      </div>
      {content}
    </div>
  );
}
