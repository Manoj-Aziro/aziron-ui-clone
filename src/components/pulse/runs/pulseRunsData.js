import {
  BrainCircuit,
  Coins,
  Filter,
  Gavel,
  GitFork,
  Loader,
  Play,
  Radio,
  Scale,
  ScanSearch,
  ShieldCheck,
  Target,
  Waves,
  Wrench,
} from 'lucide-react';

import { relativeTime } from '@/lib/pulse/format';

export const CHAIN = [
  {
    key: 'impact',
    label: 'Impact Analyst',
    icon: ScanSearch,
    color: '#6E8BFF',
  },
  {
    key: 'risk',
    label: 'Risk Oracle',
    icon: BrainCircuit,
    color: '#FBBF24',
  },
  {
    key: 'selector',
    label: 'Selector',
    icon: Play,
    color: '#4DA3FF',
  },
  {
    key: 'flake',
    label: 'Flake Judge',
    icon: Scale,
    color: '#35D6A0',
  },
  {
    key: 'auditor',
    label: 'Auditor',
    icon: Gavel,
    color: '#A78BFA',
  },
];

export const LENSES = [
  { key: 'signalchain', label: 'SignalChain flow', icon: GitFork, path: 'signalchain' },
  { key: 'selection', label: 'Selection', icon: Filter, path: 'selection' },
  { key: 'coverage', label: 'Coverage map', icon: Target, path: 'coverage' },
  { key: 'flake', label: 'Flake docket', icon: Scale, path: 'flake' },
  { key: 'risk-model', label: 'Risk model', icon: BrainCircuit, path: 'risk-model' },
];

export const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'attention', label: 'Needs attention' },
  { key: 'real', label: 'Real failures' },
  { key: 'blocked', label: 'Blocked · Infra' },
  { key: 'passed', label: 'Passed' },
  { key: 'flake-fix', label: 'Flake-fix' },
];

export function stageIndex(stage) {
  return CHAIN.findIndex((item) => item.key === stage);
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

function formatDurationMs(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '-';
  const totalSeconds = Math.max(1, Math.round(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

function formatRunDuration(startedAt, completedAt, running) {
  const started = startedAt ? Date.parse(startedAt) : NaN;
  if (!Number.isFinite(started)) return '-';

  const ended = completedAt ? Date.parse(completedAt) : running ? Date.now() : NaN;
  if (!Number.isFinite(ended)) return '-';

  return formatDurationMs(ended - started);
}

export function mapApiRun(run) {
  const summary = run.report_summary || {};
  const selected = summary.selected ?? summary.selected_count ?? null;
  const total =
    summary.total_candidates ?? summary.total ?? summary.total_tests ?? summary.suite_total ?? null;
  const ranked = summary.ranked ?? null;
  const createdAt = run.created_at ? relativeTime(run.created_at) : '-';
  const selectionMode = String(run.selection_mode || '');
  const isFlakeFix = run.source_type === 'flake_fix' || selectionMode.includes('flake');
  const running = ['queued', 'running'].includes(run.status);
  const result = normalizeResult(run);
  const stage =
    summary.current_stage || summary.final_stage || run.current_stage || run.stage || '';
  const display = summary.run_number
    ? `#${summary.run_number}`
    : run.pr_number
      ? `PR #${run.pr_number}`
      : '—';
  const number = Number(summary.run_number || run.pr_number);

  return {
    key: run.id,
    liveId: run.id,
    display,
    number: Number.isFinite(number) ? number : null,
    pr: run.pr_number,
    sha: run.head_sha ? String(run.head_sha).slice(0, 7) : '',
    title: run.pr_title || run.pr_url || run.repo_full_name || 'Untitled run',
    repo: run.repo_full_name || 'Unknown repository',
    repoName: String(run.repo_full_name || 'unknown')
      .split('/')
      .pop(),
    type: isFlakeFix ? 'flake-fix' : 'selection',
    state: running ? 'running' : 'done',
    stage,
    selected: selected == null ? '-' : String(selected),
    total,
    ranked,
    result,
    status: run.status,
    executed: summary.executed ?? summary.total_executed ?? null,
    passed: summary.passed ?? null,
    failed: summary.failed ?? summary.real_failures_total ?? null,
    coverage: summary.diff_coverage ?? summary.coverage ?? null,
    probability: summary.p_fail ?? summary.top_p_fail ?? null,
    attested: summary.attested ?? null,
    adjudicator: summary.adjudicator || summary.model || '',
    narrative:
      summary.reason ||
      summary.note ||
      run.error_message ||
      'Pulse persisted this run and prepared the selection and runtime evidence.',
    verdict:
      run.verdict === 'fail_real'
        ? 'real'
        : run.verdict === 'fail_flake_quarantined'
          ? 'flake'
          : undefined,
    duration: summary.duration || formatRunDuration(run.created_at, run.completed_at, running),
    started: createdAt,
    runtimePool: run.runtime_pool,
    flag: run.error_message || summary.reason || '',
    detail: {
      impacted: summary.impacted || `${run.repo_full_name || 'repo'} - PR ${run.pr_number || '-'}`,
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

export function filterRuns(rows, { filter, query }) {
  const q = query.trim().toLowerCase();

  return rows.filter((run) => {
    if (filter === 'flake-fix' && run.type !== 'flake-fix') return false;
    if (filter === 'attention' && run.verdict !== 'real' && run.result !== 'fail') {
      if (run.state !== 'running' && run.status !== 'blocked') return false;
    }
    if (filter === 'real' && run.verdict !== 'real' && run.result !== 'fail') return false;
    if (filter === 'blocked' && run.status !== 'blocked' && run.result !== 'cancelled')
      return false;
    if (filter === 'passed' && run.result !== 'pass') return false;
    if (!q) return true;

    return `${run.display} ${run.pr || ''} ${run.branch || ''} ${run.sha || ''} ${run.title} ${
      run.flag || ''
    } ${run.detail?.note || ''}`
      .toLowerCase()
      .includes(q);
  });
}

export function buildRunCounts(rows) {
  return {
    all: rows.length,
    attention: rows.filter(
      (run) =>
        run.verdict === 'real' ||
        run.result === 'fail' ||
        run.state === 'running' ||
        run.status === 'blocked'
    ).length,
    real: rows.filter((run) => run.verdict === 'real' || run.result === 'fail').length,
    blocked: rows.filter((run) => run.status === 'blocked' || run.result === 'cancelled').length,
    passed: rows.filter((run) => run.result === 'pass').length,
    'flake-fix': rows.filter((run) => run.type === 'flake-fix').length,
  };
}

function median(values) {
  return values.length ? values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)] : 0;
}

export function buildRunKpis(rows) {
  const running = rows.filter((run) => run.state === 'running').length;
  const selectedValues = rows.map((run) => Number(run.selected)).filter(Number.isFinite);
  const totalValues = rows.map((run) => Number(run.total)).filter(Number.isFinite);
  const medianSelected = median(selectedValues);
  const medianTotal = median(totalValues);
  const caught = rows.filter((run) => run.verdict === 'real').length;

  return [
    { label: 'Runs', value: rows.length, detail: 'live Pulse test runs', icon: Radio },
    {
      label: 'Running now',
      value: running,
      detail: 'queued or executing',
      icon: Loader,
      tone: 'text-blue-700 dark:text-blue-300',
    },
    {
      label: 'Median select',
      value: medianTotal ? `${medianSelected} / ${medianTotal}` : String(medianSelected),
      detail: 'median selected of candidates',
      icon: Filter,
      tone: 'text-emerald-700 dark:text-emerald-300',
    },
    {
      label: 'Real failures',
      value: caught,
      detail: caught ? 'change-induced, caught' : 'none caught yet',
      icon: ShieldCheck,
    },
  ];
}

export function latestLiveRun(rows) {
  return rows.find((run) => run.liveId) || null;
}

export const RUNS_EMPTY_NOTE =
  'No Pulse test runs yet. Start a run to populate selection, SignalChain, and verdicts — this list shows live runs only.';

export const RUNS_LENS_NOTE =
  "Lens links open each run's SignalChain, Selection, Coverage, Flake docket, and Risk-model slice. Preview rows (no persisted run) keep their lens icons greyed out.";

export function buildSpendLabel(detail) {
  return `${detail?.spend || '-'} - ${detail?.tokens || '-'}`;
}

export const RUNS_KPI_ICONS = {
  Coins,
  Filter,
  Loader,
  Play,
  Radio,
  ShieldCheck,
  Waves,
  Wrench,
};
