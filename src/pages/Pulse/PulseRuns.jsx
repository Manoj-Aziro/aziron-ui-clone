import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BrainCircuit,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Coins,
  Filter,
  Flag,
  Gavel,
  GitCommitHorizontal,
  GitFork,
  Loader,
  Maximize2,
  Play,
  Radio,
  RefreshCw,
  Scale,
  ScanSearch,
  Search,
  SearchX,
  ShieldCheck,
  ShieldX,
  Target,
  Waves,
  Wrench,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { relativeTime } from '@/lib/pulse/format';
import { pulseApi } from '@/services/pulseApiService';

const CHAIN = [
  {
    key: 'impact',
    label: 'Impact Analyst',
    model: 'claude-haiku-4-5',
    icon: ScanSearch,
    color: '#6E8BFF',
  },
  {
    key: 'risk',
    label: 'Risk Oracle',
    model: 'gpt-5.4',
    icon: BrainCircuit,
    color: '#FBBF24',
  },
  {
    key: 'selector',
    label: 'Selector',
    model: 'gpt-5-mini',
    icon: Play,
    color: '#4DA3FF',
  },
  {
    key: 'flake',
    label: 'Flake Judge',
    model: 'claude-sonnet-4-6',
    icon: Scale,
    color: '#35D6A0',
  },
  {
    key: 'auditor',
    label: 'Auditor',
    model: 'gpt-5.4',
    icon: Gavel,
    color: '#A78BFA',
  },
];

const LENSES = [
  { key: 'signalchain', label: 'SignalChain flow', icon: GitFork, path: 'signalchain' },
  { key: 'selection', label: 'Selection', icon: Filter, path: 'selection' },
  { key: 'coverage', label: 'Coverage map', icon: Target, path: 'coverage' },
  { key: 'flake', label: 'Flake docket', icon: Scale, path: 'flake' },
  { key: 'risk-model', label: 'Risk model', icon: BrainCircuit, path: 'risk-model' },
];

const DESIGN_RUNS = [
  {
    key: 'design-998',
    display: '#998',
    number: 998,
    pr: 618,
    sha: '7c1d4af',
    title: 'refactor: extract notebook run-list hook',
    type: 'selection',
    state: 'running',
    stage: 'selector',
    selected: '1',
    total: 325,
    result: 'running',
    duration: '48s',
    started: 'now',
    detail: {
      impacted: '1 symbol - useRunList',
      ranked: '325 -> 1',
      spend: '$0.01',
      tokens: '~22K',
      note: 'Selector executing the single reachable suite; cache hit on the rest.',
    },
  },
  {
    key: 'design-997',
    display: '#997',
    number: 997,
    pr: 609,
    sha: 'b22e0c9',
    title: 'feat: vault rotation policy editor',
    type: 'selection',
    state: 'running',
    stage: 'risk',
    selected: '-',
    total: 325,
    result: 'running',
    duration: '1m 12s',
    started: '2m ago',
    detail: {
      impacted: '7 symbols - 1 contract change',
      ranked: '325 -> 19 scoring',
      spend: '$0.02',
      tokens: '~58K',
      note: 'Risk Oracle ranking suites against P(fail) and 14-day flake history; selection pending.',
    },
  },
  {
    key: 'design-996',
    display: '#996',
    number: 996,
    branch: 'ai/flake-mergestream-timer',
    sha: 'e90a7d1',
    title: 'flake-fix: mergeStreamText setTimeout assertion',
    type: 'flake-fix',
    state: 'running',
    stage: 'flake',
    selected: '1',
    total: 1,
    result: 'running',
    duration: '3m 06s',
    started: '4m ago',
    detail: {
      impacted: '1 suite - mergeStreamText.test.js',
      ranked: 'verifying fix',
      spend: '$0.03',
      tokens: '~71K',
      note: 'Re-running the candidate fix to confirm it holds across retry windows.',
    },
  },
  {
    key: 'design-995',
    display: '#995',
    number: 995,
    pr: 617,
    sha: '4f8b1c2',
    title: 'fix: nginx mime type mismatch',
    type: 'selection',
    state: 'done',
    stage: 'auditor',
    selected: '0',
    total: 325,
    result: 'pass',
    duration: '42s',
    started: '42m ago',
    detail: {
      impacted: '0 symbols - config-only',
      ranked: '325 -> 0',
      spend: '$0.01',
      tokens: '~9K',
      note: 'Diff is nginx config only, so no symbol overlap was found and no unit suites were selected.',
    },
  },
  {
    key: 'design-994',
    display: '#994',
    number: 994,
    pr: 532,
    sha: 'a3d9e77',
    title: 'update: insurance enrollment',
    type: 'selection',
    state: 'done',
    stage: 'auditor',
    selected: '2',
    total: 325,
    result: 'fail',
    verdict: 'real',
    duration: '1m 04s',
    started: '1h ago',
    flag: '1 change-induced failure - insurance/Configuration.test',
    detail: {
      impacted: '2 symbols - enrollment payload',
      ranked: '325 -> 2',
      spend: '$0.04',
      tokens: '~88K',
      note: 'Flake Judge classed insurance/Configuration.test.jsx as real and deterministic on rerun.',
    },
  },
  {
    key: 'design-993',
    display: '#993',
    number: 993,
    pr: 993,
    sha: 'a41f0c2',
    title: 'refactor(appconnect): token-cache',
    type: 'selection',
    state: 'done',
    stage: 'auditor',
    selected: '41',
    total: 880,
    result: 'flaky',
    verdict: 'flake',
    duration: '4m 35s',
    started: '1h ago',
    flag: '1 flake quarantined - BillingProrationE2E -> ai/flake-be-2210',
    detail: {
      impacted: '11 symbols - 1 contract change',
      ranked: '880 -> 41',
      spend: '$0.21',
      tokens: '~206K',
      note: 'One failure was classed as flaky and quarantined; auditor attested 11/11 symbols covered.',
    },
  },
  {
    key: 'design-992',
    display: '#992',
    number: 992,
    branch: 'ai/flake-gmi-service',
    sha: '1b6c0aa',
    title: 'flake-fix: insuranceGmiService standing red',
    type: 'flake-fix',
    state: 'done',
    stage: 'auditor',
    selected: '1',
    total: 1,
    result: 'pass',
    duration: '2m 51s',
    started: '2h ago',
    detail: {
      impacted: '1 suite - insuranceGmiService.test.js',
      ranked: 'fix verified',
      spend: '$0.05',
      tokens: '~96K',
      note: 'Standing red suite fix verified. Full backend flake auto-fix integration is still pending.',
    },
  },
  {
    key: 'design-991',
    display: '#991',
    number: 991,
    pr: 586,
    sha: '9f3c1ad',
    title: 'feat: agent chat + interview',
    type: 'selection',
    state: 'done',
    stage: 'auditor',
    selected: '236',
    total: 325,
    result: 'fail',
    verdict: 'real',
    duration: '3m 41s',
    started: '10h ago',
    flag: '1 change-induced failure caught - InterviewSettings.test.jsx',
    detail: {
      impacted: '38 symbols - large feature',
      ranked: '325 -> 236',
      spend: '$0.16',
      tokens: '~171K',
      note: 'Selected via import edge to InterviewSettings and blocked the merge gate.',
    },
  },
];

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'running', label: 'Running' },
  { key: 'selection', label: 'Selection' },
  { key: 'flake-fix', label: 'Flake-fix' },
  { key: 'attention', label: 'Needs attention' },
];

function stageIndex(stage) {
  const index = CHAIN.findIndex((item) => item.key === stage);
  return index >= 0 ? index : CHAIN.length - 1;
}

function normalizeResult(run) {
  if (run.status === 'queued' || run.status === 'running') return 'running';
  if (run.verdict === 'fail_real' || run.status === 'failed') return 'fail';
  if (run.verdict === 'fail_flake_quarantined') return 'flaky';
  if (run.status === 'blocked') return 'fail';
  if (run.status === 'cancelled') return 'cancelled';
  if (run.status === 'completed') return 'pass';
  return run.verdict === 'unknown' ? 'running' : 'pass';
}

function mapApiRun(run, index) {
  const summary = run.report_summary || {};
  const selected = summary.selected ?? summary.selected_count ?? null;
  // total_candidates is the honest denominator (total selection decisions). Fall back to
  // older summary keys; never invent a number when the backend has none.
  const total =
    summary.total_candidates ?? summary.total ?? summary.total_tests ?? summary.suite_total ?? null;
  // ranked = candidates the Risk Oracle actually scored. 0 is honest (oracle off / heuristic).
  const ranked = summary.ranked ?? null;
  const createdAt = run.created_at ? relativeTime(run.created_at) : '-';
  const selectionMode = String(run.selection_mode || '');
  const isFlakeFix = run.source_type === 'flake_fix' || selectionMode.includes('flake');
  const running = ['queued', 'running'].includes(run.status);
  const result = normalizeResult(run);
  const stage = running
    ? run.status === 'queued'
      ? 'impact'
      : 'selector'
    : result === 'flaky'
      ? 'flake'
      : 'auditor';

  return {
    key: run.id,
    liveId: run.id,
    display: summary.run_number ? `#${summary.run_number}` : `#${run.pr_number || index + 1}`,
    number: Number(summary.run_number || run.pr_number || index + 1),
    pr: run.pr_number,
    sha: run.head_sha ? String(run.head_sha).slice(0, 7) : '',
    title: run.pr_title || run.pr_url || run.repo_full_name || 'Pulse run',
    type: isFlakeFix ? 'flake-fix' : 'selection',
    state: running ? 'running' : 'done',
    stage,
    selected: selected == null ? '-' : String(selected),
    total,
    ranked,
    result,
    verdict:
      run.verdict === 'fail_real'
        ? 'real'
        : run.verdict === 'fail_flake_quarantined'
          ? 'flake'
          : undefined,
    duration: summary.duration || (run.completed_at ? relativeTime(run.completed_at) : '-'),
    started: createdAt,
    runtimePool: run.runtime_pool,
    flag: run.error_message || summary.reason || '',
    detail: {
      impacted: summary.impacted || `${run.repo_full_name || 'repo'} - PR ${run.pr_number || '-'}`,
      // Honest "candidates -> selected" from real summary keys; "heuristic" when the Risk
      // Oracle did not score (ranked === 0). No fabricated totals or "pending".
      ranked:
        total == null ? '-' : `${total} -> ${selected ?? '-'}${ranked === 0 ? ' (heuristic)' : ''}`,
      spend: summary.spend || '-',
      tokens: summary.tokens || '-',
      note:
        run.error_message ||
        summary.note ||
        'Pulse persisted this run and prepared the selection/runtime handoff. Artifact-backed lenses enable after runtime ingestion lands.',
    },
  };
}

function KpiCard({ icon: Icon, label, value, detail, tone }) {
  return (
    <div className="flex min-h-[9.5rem] flex-col rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </span>
        <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      </div>
      <div className={cn('mt-3 text-[30px] font-bold leading-none tracking-tight', tone)}>
        {value}
      </div>
      <div className="mt-2 text-xs text-muted-foreground">{detail}</div>
    </div>
  );
}

function TypeChip({ type }) {
  if (type === 'flake-fix') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
        <Wrench className="h-3 w-3" />
        flake-fix
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
      <Filter className="h-3 w-3" />
      selection
    </span>
  );
}

function ResultBadge({ result }) {
  const map = {
    fail: 'bg-red-500/15 text-red-700 dark:text-red-300',
    pass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    flaky: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    cancelled: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
    running: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold',
        map[result] || map.running
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full bg-current',
          result === 'running' && 'animate-pulse'
        )}
      />
      {result}
    </span>
  );
}

function SignalChainCell({ run }) {
  const currentIndex = stageIndex(run.stage);
  const running = run.state === 'running';
  const activeStage = CHAIN[currentIndex];
  const ActiveIcon = activeStage.icon;

  return (
    <div className="flex flex-col gap-1">
      {running ? (
        <span
          className="inline-flex w-max items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold"
          style={{
            color: activeStage.color,
            backgroundColor: `${activeStage.color}22`,
          }}
        >
          <ActiveIcon className="h-3 w-3" />
          {activeStage.label}
        </span>
      ) : (
        <span className="inline-flex w-max items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
          <Check className="h-3 w-3" />
          chain done
        </span>
      )}
      <div className="flex items-center gap-1">
        {CHAIN.map((stage, index) => {
          const active = running ? index <= currentIndex : true;
          return (
            <span
              key={stage.key}
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                running && index === currentIndex && 'animate-pulse'
              )}
              title={stage.label}
              style={{
                backgroundColor: active ? stage.color : 'hsl(var(--muted))',
                opacity: active ? 0.75 : 1,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

function SelectedCell({ run }) {
  if (run.type === 'flake-fix') {
    return (
      <>
        <span className="font-mono text-sm font-semibold">{run.selected}</span>
        <span className="text-xs text-muted-foreground"> suite</span>
      </>
    );
  }
  if (run.selected === '-') {
    return <span className="font-mono text-sm text-muted-foreground">-</span>;
  }
  const hasRanked = typeof run.ranked === 'number';
  return (
    <div className="flex flex-col gap-0.5">
      <div>
        <span
          className={cn(
            'font-mono text-sm font-semibold',
            String(run.selected) === '0' && 'text-emerald-700 dark:text-emerald-300'
          )}
        >
          {run.selected}
        </span>
        <span className="text-xs text-muted-foreground"> selected</span>
        {run.total != null ? (
          <span className="text-xs text-muted-foreground"> of {run.total}</span>
        ) : null}
      </div>
      {hasRanked ? (
        <span
          className="text-[11px] text-muted-foreground"
          title={
            run.ranked === 0
              ? 'Risk Oracle did not score these candidates (heuristic selection)'
              : 'Candidates scored by the Risk Oracle'
          }
        >
          {run.ranked === 0 ? 'heuristic selection' : `${run.ranked} ranked`}
        </span>
      ) : null}
    </div>
  );
}

function LensesCell({ run }) {
  return (
    <div className="flex items-center gap-1.5">
      {LENSES.map((lens) => {
        const Icon = lens.icon;
        const live = Boolean(run.liveId);
        const title = live
          ? `${lens.label} - ${run.display}`
          : `${lens.label} - preview row (no persisted run)`;
        if (live) {
          return (
            <Link
              key={lens.key}
              to={`/pulse/${lens.path}?run=${run.liveId}`}
              title={title}
              className="text-muted-foreground transition hover:text-primary"
            >
              <Icon className="h-4 w-4" />
            </Link>
          );
        }
        return (
          <button
            key={lens.key}
            type="button"
            disabled
            title={title}
            className="cursor-not-allowed text-muted-foreground/35"
          >
            <Icon className="h-4 w-4" />
          </button>
        );
      })}
    </div>
  );
}

function ChangeCell({ run }) {
  return (
    <div className="max-w-[330px]">
      <div className="truncate text-sm font-medium" title={run.title}>
        {run.title}
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
        {run.branch ? (
          <span className="font-mono text-emerald-700 dark:text-emerald-300">{run.branch}</span>
        ) : (
          <span className="font-mono">
            PR {run.pr || '-'} {run.sha ? `- ${run.sha}` : ''}
          </span>
        )}
      </div>
      {run.flag ? (
        <div
          className="mt-1 inline-flex max-w-full items-center gap-1 truncate rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[11px] text-amber-700 dark:text-amber-300"
          title={run.flag}
        >
          <Flag className="h-3 w-3 shrink-0" />
          <span className="truncate">{run.flag}</span>
        </div>
      ) : null}
    </div>
  );
}

function DetailPanel({ run }) {
  const verdict =
    run.verdict === 'real'
      ? {
          label: 'real failure - blocked',
          icon: ShieldX,
          className: 'bg-red-500/15 text-red-700 dark:text-red-300',
        }
      : run.verdict === 'flake'
        ? {
            label: 'flake - quarantined',
            icon: Waves,
            className: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
          }
        : {
            label: 'clean',
            icon: CheckCircle2,
            className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
          };
  const VerdictIcon = verdict.icon;
  const facts = [
    ['Impact', run.detail?.impacted || '-', ScanSearch],
    ['Ranked', run.detail?.ranked || '-', BrainCircuit],
    ['Spend', `${run.detail?.spend || '-'} - ${run.detail?.tokens || '-'}`, Coins],
  ];

  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold',
            verdict.className
          )}
        >
          <VerdictIcon className="h-3.5 w-3.5" />
          {verdict.label}
        </span>
        {run.liveId ? (
          <Button asChild variant="outline" size="sm" className="ml-auto">
            <Link to={`/pulse/runs/${run.liveId}`}>
              <Maximize2 className="h-3.5 w-3.5" />
              Open run detail
            </Link>
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="ml-auto cursor-not-allowed opacity-45"
            disabled
            title="This prototype sample is not backed by a persisted run."
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Open run detail
          </Button>
        )}
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        {facts.map(([label, value, Icon]) => (
          <div key={label} className="rounded-lg border bg-background px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              <Icon className="h-3.5 w-3.5" />
              {label}
            </div>
            <div className="mt-1 font-mono text-sm">{value}</div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{run.detail?.note}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {CHAIN.map((stage) => (
          <span
            key={stage.key}
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
            style={{ color: stage.color }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: stage.color }} />
            {stage.label}
            <span className="font-mono text-muted-foreground">{stage.model}</span>
          </span>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 border-t pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <span>Lenses</span>
        <LensesCell run={run} />
      </div>
    </div>
  );
}

export default function PulseRuns() {
  const [apiRuns, setApiRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [expanded, setExpanded] = useState(() => new Set(['design-998']));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await pulseApi.testRuns({ limit: 200 });
      setApiRuns(data?.runs || []);
    } catch (error) {
      toast.error(error.message || 'Failed to load Pulse runs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => (apiRuns.length ? apiRuns.map(mapApiRun) : DESIGN_RUNS), [apiRuns]);
  const usingDesignPreview = !apiRuns.length;

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((run) => {
      if (filter === 'running' && run.state !== 'running') return false;
      if (filter === 'selection' && run.type !== 'selection') return false;
      if (filter === 'flake-fix' && run.type !== 'flake-fix') return false;
      if (filter === 'attention' && run.verdict !== 'real' && !['fail'].includes(run.result)) {
        return false;
      }
      if (!q) return true;
      return `${run.display} ${run.pr || ''} ${run.branch || ''} ${run.sha || ''} ${run.title} ${
        run.flag || ''
      } ${run.detail?.note || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [filter, query, rows]);

  const counts = useMemo(
    () => ({
      all: rows.length,
      running: rows.filter((run) => run.state === 'running').length,
      selection: rows.filter((run) => run.type === 'selection').length,
      'flake-fix': rows.filter((run) => run.type === 'flake-fix').length,
      attention: rows.filter((run) => run.verdict === 'real' || run.result === 'fail').length,
    }),
    [rows]
  );

  const kpis = useMemo(() => {
    if (usingDesignPreview) {
      return [
        { label: 'Runs today', value: '18', detail: '14 selection - 4 flake-fix', icon: Radio },
        {
          label: 'Running now',
          value: '3',
          detail: '2 selector - 1 flake judge',
          icon: Loader,
          tone: 'text-blue-700 dark:text-blue-300',
        },
        {
          label: 'Median select',
          value: '2 / 325',
          detail: '~0.6% of unit suite',
          icon: Filter,
          tone: 'text-emerald-700 dark:text-emerald-300',
        },
        {
          label: 'Caught vs escaped',
          value: '1 / 0',
          detail: 'regression caught - 0 escapes',
          icon: ShieldCheck,
        },
      ];
    }
    const running = rows.filter((run) => run.state === 'running').length;
    const selectedValues = rows
      .map((run) => Number(run.selected))
      .filter((value) => Number.isFinite(value));
    const median = selectedValues.length
      ? selectedValues.sort((a, b) => a - b)[Math.floor(selectedValues.length / 2)]
      : 0;
    return [
      { label: 'Runs today', value: rows.length, detail: 'live Pulse test runs', icon: Radio },
      {
        label: 'Running now',
        value: running,
        detail: 'queued or executing',
        icon: Loader,
        tone: 'text-blue-700 dark:text-blue-300',
      },
      {
        label: 'Median select',
        value: `${median} / 325`,
        detail: 'from current run summaries',
        icon: Filter,
        tone: 'text-emerald-700 dark:text-emerald-300',
      },
      {
        label: 'Caught vs escaped',
        value: `${rows.filter((run) => run.verdict === 'real').length} / 0`,
        detail: 'real failures caught',
        icon: ShieldCheck,
      },
    ];
  }, [rows, usingDesignPreview]);

  const latestLiveRun = rows.find((run) => run.liveId);

  const toggleExpanded = (key) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const clearFilters = () => {
    setQuery('');
    setFilter('all');
    setExpanded(new Set(usingDesignPreview ? ['design-998'] : []));
  };

  return (
    <div className="flex min-h-full flex-col bg-muted/20">
      <div className="border-b bg-background/80 px-6 py-4">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-3">
          <div className="text-sm text-muted-foreground">
            Aziron / <span className="text-primary">Pulse</span> /{' '}
            <span className="font-semibold text-foreground">Runs</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative hidden sm:block">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground/50" />
              <Input
                className="h-9 w-44 cursor-not-allowed pl-8 opacity-50"
                placeholder="Search"
                disabled
                title="Global Pulse search is not integrated yet. Use Recent runs search below."
              />
            </div>
          </div>
        </div>
      </div>

      <main className="mx-auto flex w-full max-w-[1500px] flex-col gap-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Runs</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              SignalChain runs on linked repos - aziron-ui - PR_Pipelines - Impact to Risk to
              Selector to Flake to Auditor -{' '}
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                shadow mode
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={load} disabled={loading}>
              <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
              Refresh
            </Button>
            <Button asChild>
              <Link to="/pulse/runs/new">
                <Play className="h-4 w-4" />
                Start run
              </Link>
            </Button>
            {latestLiveRun ? (
              <Button asChild variant="outline">
                <Link to={`/pulse/runs/${latestLiveRun.liveId}`}>
                  <GitCommitHorizontal className="h-4 w-4" />
                  Latest run
                </Link>
              </Button>
            ) : (
              <Button
                disabled
                className="cursor-not-allowed opacity-45"
                title="No persisted Pulse test run is available yet."
              >
                <GitCommitHorizontal className="h-4 w-4" />
                Latest run
              </Button>
            )}
          </div>
        </div>

        {usingDesignPreview ? (
          <div className="rounded-lg border border-dashed bg-card px-3 py-2 text-xs text-muted-foreground">
            UI preview data is shown because no persisted Pulse test runs were returned. Persisted
            run detail and lens links enable automatically when live runs exist.
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((kpi) => (
            <KpiCard key={kpi.label} {...kpi} />
          ))}
        </div>

        <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-base font-semibold">Recent runs</h2>
              <span className="hidden text-xs text-muted-foreground sm:inline">
                selection and flake-fix runs, newest first
              </span>
            </div>
            <div className="flex-1" />
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search run #, PR, commit, test..."
                className="h-9 pl-8"
              />
            </div>
            <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border bg-background p-1">
              {FILTERS.map((item) => {
                const active = filter === item.key;
                const attention = item.key === 'attention' && counts[item.key] > 0;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFilter(item.key)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-semibold transition',
                      active
                        ? 'bg-muted text-foreground shadow-sm'
                        : attention
                          ? 'text-red-600 hover:bg-muted/60 dark:text-red-400'
                          : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                    )}
                  >
                    {item.label}
                    <span
                      className={cn(
                        'rounded px-1 text-[10px]',
                        active ? 'bg-background' : 'bg-muted'
                      )}
                    >
                      {counts[item.key]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1120px] text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="w-8 px-3 py-2" />
                  <th className="px-4 py-2 font-semibold">Run</th>
                  <th className="px-4 py-2 font-semibold">Change</th>
                  <th className="px-4 py-2 font-semibold">Type</th>
                  <th className="px-4 py-2 font-semibold">SignalChain</th>
                  <th className="px-4 py-2 font-semibold">Selected</th>
                  <th className="px-4 py-2 font-semibold">Result</th>
                  <th className="px-4 py-2 font-semibold">Lenses</th>
                  <th className="px-4 py-2 text-right font-semibold">Duration</th>
                  <th className="px-4 py-2 text-right font-semibold">Started</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((run) => {
                  const open = expanded.has(run.key);
                  return (
                    <Fragment key={run.key}>
                      <tr
                        className={cn(
                          'border-b transition-colors hover:bg-muted/40',
                          open && 'bg-muted/30'
                        )}
                      >
                        <td className="px-3 py-3 align-top">
                          <button
                            type="button"
                            onClick={() => toggleExpanded(run.key)}
                            aria-expanded={open}
                            className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            {open ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>
                        </td>
                        <td className="px-4 py-3 align-top">
                          {run.liveId ? (
                            <Link
                              to={`/pulse/runs/${run.liveId}`}
                              className="font-mono text-sm font-semibold text-primary hover:underline"
                            >
                              {run.display}
                            </Link>
                          ) : (
                            <span
                              className="font-mono text-sm font-semibold text-primary/60"
                              title="Preview row, not a persisted run."
                            >
                              {run.display}
                            </span>
                          )}
                          <div className="text-xs text-muted-foreground">SignalChain</div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <ChangeCell run={run} />
                        </td>
                        <td className="px-4 py-3 align-top">
                          <TypeChip type={run.type} />
                        </td>
                        <td className="px-4 py-3 align-top">
                          <SignalChainCell run={run} />
                        </td>
                        <td className="px-4 py-3 align-top">
                          <SelectedCell run={run} />
                        </td>
                        <td className="px-4 py-3 align-top">
                          <ResultBadge result={run.result} />
                        </td>
                        <td className="px-4 py-3 align-top">
                          <LensesCell run={run} />
                        </td>
                        <td className="px-4 py-3 text-right align-top font-mono text-xs text-muted-foreground">
                          {run.duration}
                        </td>
                        <td className="px-4 py-3 text-right align-top text-xs text-muted-foreground">
                          {run.started}
                        </td>
                      </tr>
                      {open ? (
                        <tr className="border-b bg-muted/20">
                          <td />
                          <td colSpan={9} className="px-4 pb-4 pt-0">
                            <DetailPanel run={run} />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {filteredRows.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <SearchX className="mx-auto h-7 w-7 text-muted-foreground" />
              <p className="mt-2 text-sm text-muted-foreground">No runs match these filters.</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={clearFilters}>
                <X className="h-4 w-4" />
                Clear filters
              </Button>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-xs text-muted-foreground">
            <span>
              {filteredRows.length} run{filteredRows.length === 1 ? '' : 's'}
              {filteredRows.length !== rows.length ? ` of ${rows.length}` : ''}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              SignalChain spend today - <span className="font-mono">$0.94</span> -{' '}
              <span className="font-mono">~0.9M</span> tokens - 0 escapes / 142d
            </span>
          </div>
        </section>

        <div className="rounded-lg border bg-card p-3 text-xs text-muted-foreground">
          Lens links open each run&apos;s SignalChain, Selection, Coverage, Flake docket, and
          Risk-model slice. Preview rows (no persisted run) keep their lens icons greyed out.
        </div>
      </main>
    </div>
  );
}
