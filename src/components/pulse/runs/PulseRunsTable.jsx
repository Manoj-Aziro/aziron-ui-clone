import { Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePause,
  Columns3,
  ExternalLink,
  Github,
  List,
  Loader,
  Play,
  Rows3,
  SearchX,
  Server,
  ShieldCheck,
  ShieldX,
  X,
  XCircle,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CHAIN, FILTERS, stageIndex } from '@/components/pulse/runs/pulseRunsData';

function verdictView(run) {
  if (run.state === 'running') {
    return {
      label: 'RUNNING',
      sub: 'executing',
      Icon: Loader,
      tone: 'border-blue-300 bg-blue-50 text-blue-700',
    };
  }
  if (run.status === 'blocked') {
    return {
      label: 'BLOCKED',
      sub: 'infra',
      Icon: CirclePause,
      tone: 'border-slate-300 bg-slate-100 text-slate-700',
    };
  }
  if (run.result === 'cancelled') {
    return {
      label: 'INFRA',
      sub: 'cancelled',
      Icon: Server,
      tone: 'border-slate-300 bg-slate-100 text-slate-700',
    };
  }
  if (run.verdict === 'real' || run.result === 'fail') {
    return {
      label: 'FAIL',
      sub: run.verdict === 'real' ? 'real' : 'gate',
      Icon: XCircle,
      tone: 'border-red-300 bg-red-50 text-red-700',
    };
  }
  if (run.type === 'flake-fix') {
    return {
      label: 'FLAKE',
      sub: 'fix',
      Icon: AlertTriangle,
      tone: 'border-fuchsia-300 bg-fuchsia-50 text-fuchsia-700',
    };
  }
  if (String(run.selected) === '0' && !run.executed) {
    return {
      label: 'PASS',
      sub: 'empty',
      Icon: Check,
      tone: 'border-amber-400 border-dashed bg-amber-50 text-amber-800',
    };
  }
  return {
    label: 'PASS',
    sub: 'clean',
    Icon: Check,
    tone: 'border-emerald-300 bg-emerald-50 text-emerald-700',
  };
}

function VerdictBadge({ run }) {
  const verdict = verdictView(run);
  return (
    <span
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-bold',
        verdict.tone
      )}
    >
      <verdict.Icon className={cn('h-3.5 w-3.5', run.state === 'running' && 'animate-spin')} />
      {verdict.label}
      <span className="font-medium opacity-80">{verdict.sub}</span>
    </span>
  );
}

function ChainDots({ run }) {
  const activeIndex = stageIndex(run.stage);
  return (
    <div className="mt-1 flex gap-1" aria-label="SignalChain progress">
      {CHAIN.map((stage, index) => (
        <span
          key={stage.key}
          title={stage.label}
          className="h-1.5 w-1.5 rounded-full"
          style={{
            backgroundColor:
              run.state !== 'running' || activeIndex < 0 || index <= activeIndex
                ? stage.color
                : 'hsl(var(--muted))',
          }}
        />
      ))}
    </div>
  );
}

function ResultCell({ run }) {
  if (run.state === 'running') return <span className="font-semibold text-blue-700">…live</span>;
  if (!run.executed) return <span className="text-muted-foreground">— none</span>;
  return (
    <span className={cn('font-mono font-bold', run.failed ? 'text-red-700' : 'text-emerald-700')}>
      {run.passed ?? 0}/{run.executed}
    </span>
  );
}

function formatPercentage(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return '—';
  return `${numericValue.toFixed(1).replace(/\.0$/, '')}%`;
}

function useThreadedRows(rows, enabled) {
  return useMemo(() => {
    if (!enabled) return rows.map((run) => ({ ...run, attempts: 1 }));
    const groups = new Map();
    rows.forEach((run) => {
      const key = run.pr ? `${run.repo}:${run.pr}` : run.key;
      const current = groups.get(key);
      if (current) current.attempts += 1;
      else groups.set(key, { ...run, attempts: 1 });
    });
    return [...groups.values()];
  }, [enabled, rows]);
}

function RunCard({ onSelect, run }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(run)}
      className="block w-full border-b bg-card p-4 text-left transition-colors hover:bg-accent/50"
    >
      <div className="flex items-start justify-between gap-3">
        <VerdictBadge run={run} />
        <span className="whitespace-nowrap text-xs text-muted-foreground">{run.started}</span>
      </div>
      <div className="mt-3 flex items-center gap-2 font-semibold">
        <Github className="h-4 w-4 text-muted-foreground" />
        {run.display}
        <span className="truncate text-xs font-normal text-muted-foreground">{run.repoName}</span>
      </div>
      <p className="mt-2 truncate text-sm">{run.title}</p>
      {run.flag ? <p className="mt-1 truncate text-xs text-amber-700">{run.flag}</p> : null}
      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {run.selected} / {run.total ?? '—'} selected
        </span>
        <ResultCell run={run} />
        <span className="font-mono">{run.duration}</span>
      </div>
    </button>
  );
}

function RunsBoard({ onSelect, rows }) {
  const columns = [
    ['Needs attention', (run) => run.verdict === 'real' || run.result === 'fail'],
    ['Blocked · Infra', (run) => run.status === 'blocked' || run.result === 'cancelled'],
    ['Running', (run) => run.state === 'running'],
    ['Passed', (run) => run.result === 'pass'],
  ];
  return (
    <div className="grid min-w-[760px] grid-cols-4 gap-3 p-3">
      {columns.map(([label, predicate]) => {
        const columnRows = rows.filter(predicate);
        return (
          <section key={label} className="rounded-lg bg-muted/45 p-2" aria-label={label}>
            <h3 className="mb-2 flex items-center justify-between px-1 text-xs font-bold">
              {label}
              <span className="rounded-full bg-card px-2 py-0.5 text-muted-foreground">
                {columnRows.length}
              </span>
            </h3>
            <div className="space-y-2">
              {columnRows.map((run) => (
                <button
                  key={run.key}
                  type="button"
                  onClick={() => onSelect(run)}
                  className="block w-full rounded-lg border bg-card p-3 text-left shadow-sm hover:border-primary/40"
                >
                  <VerdictBadge run={run} />
                  <div className="mt-2 truncate text-sm font-semibold">
                    {run.display} · {run.repoName}
                  </div>
                  <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">{run.title}</div>
                  <div className="mt-3 flex justify-between text-[11px] text-muted-foreground">
                    <span>
                      {run.selected}/{run.total ?? '—'}
                    </span>
                    <span>{run.duration}</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function EvidenceTile({ label, value, detail, tone }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border bg-muted/20 p-2.5">
      <div className="text-[10px] font-semibold text-muted-foreground underline decoration-dotted underline-offset-2">
        {label}
      </div>
      <div
        className={cn(
          'mt-0.5 truncate font-mono text-lg font-black leading-tight tabular-nums',
          tone
        )}
        title={String(value)}
      >
        {value}
      </div>
      <div className="mt-0.5 truncate text-[10px] text-muted-foreground">{detail}</div>
    </div>
  );
}

function RunInspector({ feedback, onClose, onFeedback, run }) {
  const verdict = verdictView(run);
  const activeStage = stageIndex(run.stage);
  const candidateTotal = run.total ?? '—';
  const executed = run.executed ?? 0;
  const passed = run.passed ?? 0;
  const failed = run.failed ?? 0;
  const scrollContainerRef = useRef(null);

  useLayoutEffect(() => {
    if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
  }, [run.key]);

  return (
    <>
      <button
        type="button"
        aria-label="Close run inspector"
        onClick={onClose}
        className="fixed inset-0 z-30 bg-black/30 md:hidden"
      />
      <aside
        aria-label={`Run ${run.display} details`}
        className="fixed inset-x-0 bottom-0 top-24 z-40 flex min-h-0 flex-col overflow-hidden border-l bg-card shadow-2xl md:static md:z-auto md:h-full md:max-h-full md:w-[min(42vw,430px)] md:min-w-[360px] md:self-stretch md:shadow-none"
      >
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <span className="truncate font-mono text-xs font-bold">
            {String(run.key).slice(0, 8)}
          </span>
          <span className="text-[11px] text-muted-foreground">github</span>
          <span className="truncate text-[11px] text-muted-foreground">
            · {run.display} · {run.sha || 'index'}
          </span>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="ml-auto h-8 w-8"
            aria-label="Close details"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div
          ref={scrollContainerRef}
          data-testid="run-inspector-scroll"
          className="min-h-0 flex-1 overscroll-contain overflow-y-auto"
        >
          <section className="border-b p-4">
            <div className="flex items-center gap-3">
              <div
                className={cn('grid h-11 w-11 place-items-center rounded-xl border', verdict.tone)}
              >
                <verdict.Icon
                  className={cn('h-6 w-6', run.state === 'running' && 'animate-spin')}
                />
              </div>
              <div>
                <div
                  className={cn(
                    'text-2xl font-black leading-none',
                    run.result === 'fail'
                      ? 'text-red-700'
                      : run.result === 'pass'
                        ? 'text-emerald-700'
                        : 'text-foreground'
                  )}
                >
                  {verdict.label}
                </div>
                <div className="mt-1 text-xs font-semibold">{verdict.sub}</div>
              </div>
            </div>
            <span
              className={cn(
                'mt-3 inline-flex rounded-md px-2 py-1 text-[11px] font-semibold',
                run.attested ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-100 text-amber-800'
              )}
            >
              {run.attested ? (
                <ShieldCheck className="mr-1 h-3.5 w-3.5" />
              ) : (
                <ShieldX className="mr-1 h-3.5 w-3.5" />
              )}
              {run.attested ? 'attested' : 'not attested'}
            </span>
          </section>

          <section className="border-b p-4">
            <p className="text-[13px] leading-relaxed">
              A change reached <b>{candidateTotal} candidate suites</b>. Pulse selected{' '}
              <b>{run.selected}</b>
              {executed ? (
                <>
                  {' '}
                  and executed <b>{executed} tests</b> —{' '}
                  <b className="text-emerald-700">{passed} passed</b>
                  {failed ? (
                    <>
                      , <b className="text-red-700">{failed} failed</b>
                    </>
                  ) : null}
                  .
                </>
              ) : (
                <>. {run.narrative}</>
              )}
            </p>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
              <span>
                repo <b className="text-foreground">{run.repo}</b>
              </span>
              <span>
                change <b className="font-mono text-foreground">{run.sha || 'index'}</b>
              </span>
              {run.adjudicator ? (
                <span>
                  adjudicated by <b className="text-foreground">{run.adjudicator}</b>
                </span>
              ) : null}
              <span>
                started <b className="text-foreground">{run.started}</b>
              </span>
            </div>
          </section>

          <section className="border-b p-4">
            <h3 className="mb-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Evidence
            </h3>
            <div className="grid grid-cols-3 gap-2">
              <EvidenceTile
                label="Selected"
                value={`${run.selected}/${candidateTotal}`}
                detail="candidates"
              />
              <EvidenceTile label="Executed" value={executed} detail="tests run" />
              <EvidenceTile
                label="Passed"
                value={passed}
                detail={executed ? `${Math.round((passed / executed) * 100)}% green` : 'none'}
                tone="text-emerald-700"
              />
              <EvidenceTile
                label="Failed"
                value={failed}
                detail={failed ? 'real' : 'none'}
                tone={failed ? 'text-red-700' : ''}
              />
              <EvidenceTile
                label="Coverage"
                value={formatPercentage(run.coverage)}
                detail="diff"
                tone={run.coverage != null && run.coverage < 80 ? 'text-amber-700' : ''}
              />
              <EvidenceTile
                label="P(fail)"
                value={run.probability == null ? '—' : Number(run.probability).toFixed(2)}
                detail="top candidate"
              />
            </div>
          </section>

          <section className="border-b p-4">
            <h3 className="mb-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              SignalChain
            </h3>
            <ol className="space-y-3">
              {CHAIN.map((stage, index) => {
                const hasRun = run.state !== 'running' || activeStage < 0 || index < activeStage;
                const active = run.state === 'running' && index === activeStage;
                return (
                  <li key={stage.key} className="flex gap-3">
                    <span
                      className={cn(
                        'grid h-7 w-7 shrink-0 place-items-center rounded-lg border',
                        hasRun
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : active
                            ? 'border-blue-300 bg-blue-50 text-blue-700'
                            : 'border-dashed text-muted-foreground'
                      )}
                    >
                      {hasRun ? (
                        <Check className="h-4 w-4" />
                      ) : active ? (
                        <Loader className="h-4 w-4 animate-spin" />
                      ) : (
                        '–'
                      )}
                    </span>
                    <div className="min-w-0 pt-0.5">
                      <div className="text-xs font-bold">
                        {stage.label}{' '}
                        <span
                          className={cn(
                            'ml-1 rounded px-1.5 py-0.5 text-[9px]',
                            hasRun
                              ? 'bg-emerald-50 text-emerald-700'
                              : active
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-muted text-muted-foreground'
                          )}
                        >
                          {hasRun ? 'RAN' : active ? 'ACTIVE' : 'PENDING'}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-muted-foreground">
                        {hasRun
                          ? 'stage evidence recorded'
                          : active
                            ? 'processing run evidence'
                            : 'awaiting prior stage'}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="p-4">
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Human check
            </h3>
            <div className="mt-3 flex items-center gap-2">
              <span className="mr-auto text-xs font-semibold">Verdict correct?</span>
              {feedback ? (
                <span className="text-xs font-semibold text-emerald-700">{feedback}</span>
              ) : (
                <>
                  <Button variant="outline" size="sm" onClick={() => onFeedback('Confirmed')}>
                    ✓ Yes
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => onFeedback('Flagged')}>
                    × No
                  </Button>
                </>
              )}
            </div>
          </section>
        </div>

        <div className="shrink-0 border-t bg-card p-4">
          <Button asChild className="w-full">
            <Link to={`/pulse/runs/${run.liveId}`}>
              Open full run <ExternalLink className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </aside>
    </>
  );
}

export default function PulseRunsTable({
  counts,
  filter,
  filteredRows,
  loading,
  onClearFilters,
  onFilterChange,
  onStartRun,
  rows,
}) {
  const [mode, setMode] = useState('list');
  const [density, setDensity] = useState('comfortable');
  const [threaded, setThreaded] = useState(true);
  const [selectedRun, setSelectedRun] = useState(null);
  const [feedbackByRun, setFeedbackByRun] = useState({});
  const displayRows = useThreadedRows(filteredRows, threaded);

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden bg-card">
      <div className="flex min-h-12 items-center gap-2 overflow-x-auto border-b px-3 py-2 sm:px-4">
        <div className="flex items-center gap-1" role="tablist" aria-label="Run verdict filters">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={filter === item.key}
              onClick={() => onFilterChange(item.key)}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-transparent px-2.5 text-xs font-semibold text-muted-foreground hover:bg-accent',
                filter === item.key && 'border-border bg-accent text-foreground shadow-sm',
                item.key === 'attention' && 'text-red-700'
              )}
            >
              {item.label}
              <span
                className={cn(
                  'rounded-full bg-muted px-1.5 text-[10px]',
                  item.key === 'attention' && 'bg-red-100 text-red-700'
                )}
              >
                {counts[item.key]}
              </span>
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2 pl-3">
          <div className="inline-flex rounded-lg border bg-muted p-0.5">
            <button
              type="button"
              aria-pressed={mode === 'list'}
              onClick={() => setMode('list')}
              className={cn(
                'inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-semibold',
                mode === 'list' ? 'bg-card shadow-sm' : 'text-muted-foreground'
              )}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              aria-pressed={mode === 'board'}
              onClick={() => setMode('board')}
              className={cn(
                'inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-semibold',
                mode === 'board' ? 'bg-card shadow-sm' : 'text-muted-foreground'
              )}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Board
            </button>
          </div>
          <div className="hidden rounded-lg border bg-muted p-0.5 lg:inline-flex">
            {['comfortable', 'compact'].map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={density === value}
                onClick={() => setDensity(value)}
                className={cn(
                  'h-8 rounded-md px-2.5 text-xs font-semibold capitalize',
                  density === value ? 'bg-card shadow-sm' : 'text-muted-foreground'
                )}
              >
                {value}
              </button>
            ))}
          </div>
          <Button
            variant={threaded ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setThreaded((value) => !value)}
            aria-pressed={threaded}
            className="hidden whitespace-nowrap xl:inline-flex"
          >
            <Rows3 className="h-3.5 w-3.5" />
            Thread re-runs
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-auto">
          {mode === 'board' ? (
            <RunsBoard rows={displayRows} onSelect={setSelectedRun} />
          ) : (
            <>
              <div className="md:hidden">
                {displayRows.map((run) => (
                  <RunCard key={run.key} run={run} onSelect={setSelectedRun} />
                ))}
              </div>
              <table className="hidden w-full min-w-[900px] border-separate border-spacing-0 text-sm md:table">
                <thead className="sticky top-0 z-10 bg-card">
                  <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                    {['Verdict', 'Run', 'Change', 'Selected', 'Result', 'Duration', 'Started'].map(
                      (label) => (
                        <th key={label} className="border-b px-3 py-2 font-bold first:pl-4">
                          {label}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody>
                  {displayRows.map((run) => {
                    return (
                      <Fragment key={run.key}>
                        <tr
                          onClick={() => setSelectedRun(run)}
                          aria-selected={selectedRun?.key === run.key}
                          className={cn(
                            'group cursor-pointer hover:bg-accent/45',
                            selectedRun?.key === run.key && 'bg-accent/70',
                            run.state === 'running' &&
                              '[&>td:first-child]:border-l-[3px] [&>td:first-child]:border-l-blue-500'
                          )}
                        >
                          <td
                            className={cn(
                              'border-b px-3 first:pl-4',
                              density === 'compact' ? 'py-1.5' : 'py-3'
                            )}
                          >
                            <VerdictBadge run={run} />
                          </td>
                          <td className="border-b px-3 py-2">
                            <div className="flex items-center gap-2">
                              <Github className="h-4 w-4 text-muted-foreground" />
                              <button
                                type="button"
                                className="font-mono font-bold hover:text-primary hover:underline"
                              >
                                {run.display}
                              </button>
                              <span className="max-w-28 truncate text-xs text-muted-foreground">
                                {run.repoName}
                              </span>
                            </div>
                            <div
                              className={cn(
                                'ml-6 font-mono text-[11px] text-muted-foreground',
                                density === 'compact' && 'hidden'
                              )}
                            >
                              {run.sha || 'index'} · {run.type}
                            </div>
                            <ChainDots run={run} />
                          </td>
                          <td className="max-w-[360px] border-b px-3 py-2">
                            <div className="truncate font-medium" title={run.title}>
                              {run.title}
                            </div>
                            {run.flag ? (
                              <div
                                className={cn(
                                  'mt-1 truncate text-[11px] text-amber-700',
                                  density === 'compact' && 'hidden'
                                )}
                              >
                                <AlertTriangle className="mr-1 inline h-3 w-3" />
                                {run.flag}
                              </div>
                            ) : null}
                            {run.attempts > 1 ? (
                              <span className="mt-1 inline-flex rounded bg-blue-50 px-1.5 text-[10px] font-semibold text-blue-700">
                                {run.attempts} attempts
                              </span>
                            ) : null}
                          </td>
                          <td className="border-b px-3 py-2">
                            <span className="font-mono font-bold">{run.selected}</span>
                            <span className="text-muted-foreground"> / {run.total ?? '—'}</span>
                            {run.ranked ? (
                              <div className="font-mono text-[11px] text-muted-foreground">
                                {run.ranked} ranked
                              </div>
                            ) : null}
                          </td>
                          <td className="border-b px-3 py-2">
                            <ResultCell run={run} />
                          </td>
                          <td className="whitespace-nowrap border-b px-3 py-2 font-mono text-xs">
                            {run.duration}
                          </td>
                          <td className="whitespace-nowrap border-b px-3 py-2 text-xs text-muted-foreground">
                            {run.started}
                          </td>
                        </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}
          {!loading && displayRows.length === 0 ? (
            <div className="grid min-h-64 place-items-center p-8 text-center">
              <div>
                <SearchX className="mx-auto h-7 w-7 text-muted-foreground" />
                <p className="mt-2 text-sm text-muted-foreground">
                  {rows.length ? 'No runs match this view.' : 'No Pulse test runs yet.'}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={rows.length ? onClearFilters : onStartRun}
                >
                  {rows.length ? <X className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {rows.length ? 'Clear filters' : 'Start a run'}
                </Button>
              </div>
            </div>
          ) : null}
          {loading ? (
            <div className="grid min-h-64 place-items-center">
              <Loader className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : null}
        </div>
        {selectedRun ? (
          <RunInspector
            run={selectedRun}
            feedback={feedbackByRun[selectedRun.key]}
            onClose={() => setSelectedRun(null)}
            onFeedback={(value) =>
              setFeedbackByRun((current) => ({ ...current, [selectedRun.key]: value }))
            }
          />
        ) : null}
      </div>

      <footer className="flex min-h-10 items-center justify-between gap-3 border-t px-4 text-xs text-muted-foreground">
        <span>
          {displayRows.length} run{displayRows.length === 1 ? '' : 's'} of {rows.length} ·
          SignalChain usage rolled up per-run
        </span>
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline">Rows per page 25</span>
          <Button variant="outline" size="icon" className="h-7 w-7" disabled>
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span>1 / 1</span>
          <Button variant="outline" size="icon" className="h-7 w-7" disabled>
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </footer>
    </section>
  );
}
