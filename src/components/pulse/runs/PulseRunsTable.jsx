import { Fragment } from 'react';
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
  GitFork,
  Loader,
  Maximize2,
  Play,
  Radio,
  ScanSearch,
  Search,
  SearchX,
  ShieldX,
  Waves,
  Wrench,
  X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  buildSpendLabel,
  CHAIN,
  FILTERS,
  LENSES,
  stageIndex,
} from '@/components/pulse/runs/pulseRunsData';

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
  const ActiveIcon = activeStage?.icon || GitFork;

  return (
    <div className="flex flex-col gap-1">
      {running && currentIndex >= 0 ? (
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
      ) : running ? (
        <span className="inline-flex w-max items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
          <GitFork className="h-3 w-3" />
          stage unknown
        </span>
      ) : (
        <span className="inline-flex w-max items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
          <Check className="h-3 w-3" />
          chain done
        </span>
      )}
      <div className="flex items-center gap-1">
        {CHAIN.map((stage, index) => {
          const active = running && currentIndex >= 0 ? index <= currentIndex : !running;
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
          : `${lens.label} - awaiting persisted run`;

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
    ['Spend', buildSpendLabel(run.detail), Coins],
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
            title="This run is not yet persisted."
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

function PulseRunsEmptyState({ loading, onClearFilters, onStartRun, rowsLength }) {
  return (
    <div className="px-4 py-12 text-center">
      {loading ? (
        <>
          <Loader className="mx-auto h-7 w-7 animate-spin text-muted-foreground" />
          <p className="mt-2 text-sm text-muted-foreground">Loading live Pulse runs…</p>
        </>
      ) : rowsLength === 0 ? (
        <>
          <Radio className="mx-auto h-7 w-7 text-muted-foreground" />
          <p className="mt-2 text-sm text-muted-foreground">No Pulse test runs yet.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={onStartRun}>
            <Play className="h-4 w-4" />
            Start a run
          </Button>
        </>
      ) : (
        <>
          <SearchX className="mx-auto h-7 w-7 text-muted-foreground" />
          <p className="mt-2 text-sm text-muted-foreground">No runs match these filters.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={onClearFilters}>
            <X className="h-4 w-4" />
            Clear filters
          </Button>
        </>
      )}
    </div>
  );
}

export default function PulseRunsTable({
  counts,
  expanded,
  filter,
  filteredRows,
  loading,
  onClearFilters,
  onQueryChange,
  onStartRun,
  onToggleExpanded,
  onFilterChange,
  query,
  rows,
}) {
  return (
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
            onChange={(event) => onQueryChange(event.target.value)}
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
                onClick={() => onFilterChange(item.key)}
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
                  className={cn('rounded px-1 text-[10px]', active ? 'bg-background' : 'bg-muted')}
                >
                  {counts[item.key]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-h-[min(64vh,46rem)] overflow-auto">
        <table className="w-full min-w-[1120px] text-sm">
          <thead className="sticky top-0 z-10 bg-muted/70 shadow-[0_1px_0_hsl(var(--border)),0_8px_18px_-18px_hsl(var(--foreground))] backdrop-blur supports-[backdrop-filter]:bg-muted/80">
            <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="w-8 px-3 py-2" />
              <th className="px-4 py-2 font-semibold">Run</th>
              <th className="px-4 py-2 font-semibold">Change</th>
              <th className="px-4 py-2 font-semibold">Type</th>
              <th className="px-4 py-2 font-semibold">SignalChain</th>
              <th className="px-4 py-2 font-semibold">Selected</th>
              <th className="px-4 py-2 font-semibold">Result</th>
              <th className="px-4 py-2 font-semibold">Lenses</th>
              <th className="w-24 px-4 py-2 text-right font-semibold">Duration</th>
              <th className="w-32 px-4 py-2 text-right font-semibold">Started</th>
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
                        onClick={() => onToggleExpanded(run.key)}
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
                    <td className="whitespace-nowrap px-4 py-3 text-right align-top font-mono text-xs text-muted-foreground">
                      {run.duration}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right align-top text-xs text-muted-foreground">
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
        <PulseRunsEmptyState
          loading={loading}
          onClearFilters={onClearFilters}
          onStartRun={onStartRun}
          rowsLength={rows.length}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-xs text-muted-foreground">
        <span>
          {filteredRows.length} run{filteredRows.length === 1 ? '' : 's'}
          {filteredRows.length !== rows.length ? ` of ${rows.length}` : ''}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />
          SignalChain usage metrics unavailable in the runs list
        </span>
      </div>
    </section>
  );
}
