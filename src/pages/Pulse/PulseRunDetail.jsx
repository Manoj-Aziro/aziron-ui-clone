import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  CircleDashed,
  Clock3,
  FileJson,
  Filter,
  GitBranch,
  GitFork,
  GitPullRequest,
  Network,
  RefreshCcw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Square,
  Target,
  TestTube2,
  Workflow,
} from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { relativeTime } from '@/lib/pulse/format';
import { pulseApi } from '@/services/pulseApiService';

const STAGE_TONE = {
  pending: 'border-slate-200 bg-slate-50 text-slate-600',
  running: 'border-blue-200 bg-blue-50 text-blue-700',
  completed: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  blocked: 'border-amber-200 bg-amber-50 text-amber-700',
  failed: 'border-red-200 bg-red-50 text-red-700',
  cancelled: 'border-slate-200 bg-slate-100 text-slate-600',
  skipped: 'border-slate-200 bg-slate-50 text-slate-500',
};

const RUN_TONE = {
  queued: 'border-blue-200 bg-blue-50 text-blue-700',
  running: 'border-sky-200 bg-sky-50 text-sky-700',
  completed: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  blocked: 'border-amber-200 bg-amber-50 text-amber-700',
  failed: 'border-red-200 bg-red-50 text-red-700',
  cancelled: 'border-slate-200 bg-slate-100 text-slate-600',
};

const ACTIVE = new Set(['queued', 'running']);

function Pill({ value, tone = STAGE_TONE }) {
  return (
    <span
      className={cn(
        'inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize',
        tone[value] || tone.pending
      )}
    >
      {value || 'pending'}
    </span>
  );
}

function StageTimeline({ stages }) {
  return (
    <div className="grid gap-3 lg:grid-cols-7">
      {stages.map((stage) => (
        <div key={stage.stage_key} className="rounded-xl border bg-card p-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
              {stage.status === 'completed' ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : stage.status === 'running' ? (
                <CircleDashed className="h-4 w-4 animate-spin" />
              ) : (
                <Clock3 className="h-4 w-4" />
              )}
            </div>
            <Pill value={stage.status} />
          </div>
          <div className="mt-3 text-sm font-semibold">{stage.title}</div>
          <p className="mt-1 min-h-10 text-xs leading-relaxed text-muted-foreground">
            {stage.summary || 'Waiting…'}
          </p>
          {stage.duration_ms ? (
            <div className="mt-2 font-mono text-[11px] text-muted-foreground">
              {stage.duration_ms}ms
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function KeyValue({ label, value }) {
  return (
    <div className="rounded-lg bg-muted/40 p-3">
      <div className="text-[10px] font-semibold uppercase text-muted-foreground">{label}</div>
      <div className="mt-1 break-words text-sm font-semibold">{value || '—'}</div>
    </div>
  );
}

function JsonBlock({ value }) {
  return (
    <pre className="max-h-[32rem] overflow-auto rounded-xl border bg-muted/30 p-3 text-xs leading-relaxed">
      {JSON.stringify(value || {}, null, 2)}
    </pre>
  );
}

const LENS_TILES = [
  { key: 'signalchain', label: 'SignalChain', icon: GitFork, to: 'signalchain' },
  { key: 'selection', label: 'Selection', icon: Filter, to: 'selection' },
  { key: 'coverage', label: 'Coverage', icon: Target, to: 'coverage' },
  { key: 'flake', label: 'Flake docket', icon: Scale, to: 'flake' },
  { key: 'risk', label: 'Risk model', icon: BrainCircuit, to: 'risk-model' },
];

// llmTiersRan counts how many SignalChain tiers ACTUALLY invoked an LLM, derived from the
// signal_memory doc rather than tier.status. The backend stamps every tier 'completed' once its
// pipeline stage ran (even deterministic non-LLM stages), so tier.status overstates LLM execution
// (e.g. a run where only the Flake Judge called an LLM still reports 5/5). The honest per-run truth
// is the set of "## <Role> (<model>)" section headers the stages wrote into signal_memory — only a
// stage that produced LLM output emits one. We count distinct headers, capped at the tier count.
function llmTiersRan(sig) {
  const tiers = sig?.tiers || [];
  const mem = sig?.signal_memory;
  if (typeof mem !== 'string' || !mem) return 0;
  const headers = new Set();
  for (const line of mem.split('\n')) {
    if (!line.startsWith('## ')) continue;
    // Header form: "## <Role> (<model>)" — key off the role text before the model parenthetical.
    const role = line.slice(3).split('(')[0].trim().toLowerCase();
    if (role) headers.add(role);
  }
  return Math.min(headers.size, tiers.length);
}

// LensSpine is the run-detail acceptance UI: five deep-link tiles to each test-intelligence lens,
// scoped to this run. Summary numbers come from the signalchain + selection + coverage lens slices
// (the flake tile stays a deep link — its docket is empty for healthy runs, so a "0" would be noise).
function LensSpine({ runId }) {
  const [sig, setSig] = useState(null);
  const [sel, setSel] = useState(null);
  const [cov, setCov] = useState(null);
  useEffect(() => {
    if (!runId) return undefined;
    let cancelled = false;
    pulseApi
      .runLens(runId, 'signalchain')
      .then((d) => !cancelled && setSig(d))
      .catch(() => {});
    pulseApi
      .runLens(runId, 'selection')
      .then((d) => !cancelled && setSel(d))
      .catch(() => {});
    pulseApi
      .runLens(runId, 'coverage')
      .then((d) => !cancelled && setCov(d))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [runId]);
  const value = (key) => {
    if (key === 'signalchain') {
      const tiers = sig?.tiers || [];
      // Report tiers that actually ran an LLM (from signal_memory), not the pipeline 'completed'
      // status the backend stamps on every stage — see llmTiersRan. "ran" makes the partial count
      // honest: e.g. "1/5 ran" when only the Flake Judge invoked an LLM.
      return tiers.length ? `${llmTiersRan(sig)}/${tiers.length} ran` : '—';
    }
    if (key === 'selection') return sel ? `${sel.selected ?? 0} / ${sel.total_unit ?? 0}` : '—';
    if (key === 'coverage') {
      // diff_coverage is scoped to the PR's changed files and is only meaningful once at least one
      // changed file was actually measured (diff_coverage_source !== 'none'). When nothing in the
      // diff was measured, 0% would read as "0% covered" rather than "not measured" — keep the
      // honest 'view →' fallback for that case instead of stamping a misleading zero.
      const measured = cov?.changed_files_measured ?? 0;
      if (cov && measured > 0 && cov.diff_coverage_source && cov.diff_coverage_source !== 'none') {
        return `${Number(cov.diff_coverage ?? 0).toFixed(1)}% diff`;
      }
      return 'view →';
    }
    if (key === 'flake') {
      const q = (sel?.suites || []).filter((s) => s.quarantined).length;
      return q ? `${q} quarantined` : 'view →';
    }
    if (key === 'risk') return sig?.verdict && sig.verdict !== 'unknown' ? sig.verdict : 'view →';
    return 'view →';
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {LENS_TILES.map(({ key, label, icon: Icon, to }) => (
        <Link
          key={key}
          to={`/pulse/${to}?run=${runId}`}
          className="group rounded-xl border bg-card p-4 shadow-sm transition hover:border-primary/50 hover:shadow"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary/10 text-primary">
              <Icon className="h-4 w-4" />
            </span>
            {label}
          </div>
          <div className="mt-2 text-lg font-bold tracking-tight">{value(key)}</div>
          <div className="mt-1 text-xs text-primary opacity-0 transition group-hover:opacity-100">
            Open lens →
          </div>
        </Link>
      ))}
    </div>
  );
}

export default function PulseRunDetail() {
  const { runId, view } = useParams();
  const navigate = useNavigate();
  const [bundle, setBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const timerRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const data = await pulseApi.testRun(runId);
      setBundle(data || null);
      return data?.run?.status;
    } catch (error) {
      toast.error(error.message || 'Failed to load run');
      return null;
    } finally {
      setLoading(false);
    }
  }, [runId]);

  useEffect(() => {
    load();
  }, [load]);

  const run = bundle?.run;
  const stages = bundle?.stages || [];
  const selection = useMemo(() => bundle?.selection || [], [bundle?.selection]);
  const artifacts = bundle?.artifacts || [];
  const report = useMemo(() => run?.report_summary || {}, [run?.report_summary]);
  const isActive = run && ACTIVE.has(run.status);

  useEffect(() => {
    if (!isActive) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      return undefined;
    }
    timerRef.current = window.setInterval(load, 3000);
    return () => timerRef.current && window.clearInterval(timerRef.current);
  }, [isActive, load]);

  const counts = useMemo(() => {
    const out = { selected: 0, cached: 0, skipped: 0 };
    selection.forEach((item) => {
      if (item.action === 'run' || item.action === 'widen') out.selected += 1;
      else if (item.action === 'cache') out.cached += 1;
      else out.skipped += 1;
    });
    return out;
  }, [selection]);

  const cancel = async () => {
    setCancelling(true);
    try {
      const data = await pulseApi.cancelTestRun(runId);
      setBundle(data || bundle);
      toast.success('Run cancelled');
    } catch (error) {
      toast.error(error.message || 'Failed to cancel run');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Loading run…</div>;
  }

  if (!run) {
    return (
      <div className="p-10 text-center">
        <div className="text-sm font-semibold">Run not found</div>
        <Button className="mt-4" onClick={() => navigate('/pulse/runs')}>
          Back to runs
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col gap-5 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={() => navigate('/pulse/runs')}
            title="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-semibold tracking-tight">
                {run.repo_full_name}
              </h1>
              <Badge variant="secondary">PR #{run.pr_number}</Badge>
              <Pill value={run.status} tone={RUN_TONE} />
            </div>
            <p className="mt-1 truncate text-sm text-muted-foreground">
              {run.pr_title || run.pr_url}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <GitPullRequest className="h-3.5 w-3.5" />
                <a
                  href={run.pr_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:underline"
                >
                  Open PR
                </a>
              </span>
              <span>{relativeTime(run.created_at)}</span>
              {run.base_branch || run.head_branch ? (
                <span className="inline-flex items-center gap-1">
                  <GitBranch className="h-3.5 w-3.5" />
                  {run.base_branch || 'base'} ← {run.head_branch || 'head'}
                </span>
              ) : null}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={load}>
            <RefreshCcw className="h-4 w-4" />
            Refresh
          </Button>
          {ACTIVE.has(run.status) ? (
            <Button variant="outline" onClick={cancel} disabled={cancelling}>
              <Square className="h-4 w-4" />
              {cancelling ? 'Cancelling…' : 'Cancel'}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        <KeyValue label="Verdict" value={run.verdict} />
        <KeyValue label="Mode" value={run.selection_mode} />
        <KeyValue
          label="Scope"
          value={[run.scope_unit && 'UT', run.scope_e2e && 'E2E'].filter(Boolean).join(' + ')}
        />
        <KeyValue label="Runtime" value={`${run.runtime_pool} · ${run.runner_count} runners`} />
      </div>

      {run.error_message ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <div className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="h-4 w-4" />
            Attention required
          </div>
          <p className="mt-1">{run.error_message}</p>
        </div>
      ) : null}

      <StageTimeline stages={stages} />

      <LensSpine runId={runId} />

      <Tabs defaultValue={view || 'selection'} className="rounded-xl border bg-card p-4 shadow-sm">
        <TabsList className="flex w-full flex-wrap justify-start">
          <TabsTrigger value="selection">
            <TestTube2 className="mr-1.5 h-3.5 w-3.5" />
            Selection
          </TabsTrigger>
          <TabsTrigger value="change-graph">
            <Network className="mr-1.5 h-3.5 w-3.5" />
            Change graph
          </TabsTrigger>
          <TabsTrigger value="coverage">
            <BarChart3 className="mr-1.5 h-3.5 w-3.5" />
            Coverage
          </TabsTrigger>
          <TabsTrigger value="flake">
            <ShieldAlert className="mr-1.5 h-3.5 w-3.5" />
            Flake docket
          </TabsTrigger>
          <TabsTrigger value="risk">
            <Workflow className="mr-1.5 h-3.5 w-3.5" />
            Risk
          </TabsTrigger>
          <TabsTrigger value="report">
            <FileJson className="mr-1.5 h-3.5 w-3.5" />
            Report
          </TabsTrigger>
        </TabsList>

        <TabsContent value="selection" className="mt-4">
          <div className="mb-3 grid gap-2 sm:grid-cols-3">
            <KeyValue label="Selected" value={counts.selected} />
            <KeyValue label="Cached" value={counts.cached} />
            <KeyValue label="Skipped" value={counts.skipped} />
          </div>
          <div className="overflow-hidden rounded-xl border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Action</th>
                  <th className="px-3 py-2">Scope</th>
                  <th className="px-3 py-2">Suite</th>
                  <th className="px-3 py-2">P(fail)</th>
                  <th className="px-3 py-2">Reason</th>
                </tr>
              </thead>
              <tbody>
                {selection.map((item) => (
                  <tr key={item.id} className="border-t">
                    <td className="px-3 py-2">
                      <Badge
                        variant={
                          item.action === 'run' || item.action === 'widen' ? 'default' : 'secondary'
                        }
                      >
                        {item.action}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">{item.scope}</td>
                    <td className="px-3 py-2">
                      <div className="font-semibold">{item.suite_name}</div>
                      <div className="text-xs text-muted-foreground">{item.framework}</div>
                    </td>
                    <td className="px-3 py-2 font-mono">{Number(item.p_fail || 0).toFixed(2)}</td>
                    <td className="px-3 py-2 text-muted-foreground">{item.reason}</td>
                  </tr>
                ))}
                {!selection.length ? (
                  <tr>
                    <td colSpan="5" className="px-3 py-8 text-center text-muted-foreground">
                      Selection has not been computed yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="change-graph" className="mt-4">
          <JsonBlock value={run.change_graph} />
        </TabsContent>

        <TabsContent value="coverage" className="mt-4">
          <div className="rounded-xl border bg-muted/20 p-5 text-sm text-muted-foreground">
            Coverage ingestion starts after runtime execution uploads coverage XML/JSON artifacts.
            The current run payload keeps the report slot ready without fabricating coverage.
          </div>
        </TabsContent>

        <TabsContent value="flake" className="mt-4">
          <div className="rounded-xl border bg-muted/20 p-5 text-sm text-muted-foreground">
            Flake Judge starts after execution artifacts exist. Quarantined tests were{' '}
            {run.include_quarantined ? 'eligible' : 'excluded'} for this selection.
          </div>
        </TabsContent>

        <TabsContent value="risk" className="mt-4">
          <JsonBlock
            value={{
              risk_budget: run.risk_budget,
              selection_mode: run.selection_mode,
              selected: counts.selected,
              cached: counts.cached,
              skipped: counts.skipped,
              code_intel_status: run.change_graph?.index_status,
            }}
          />
        </TabsContent>

        <TabsContent value="report" className="mt-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {report.attested ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Attested
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                <ShieldX className="h-3.5 w-3.5" />
                Un-attested
              </span>
            )}
            {report.report_source ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                Source: <span className="font-mono">{report.report_source}</span>
              </span>
            ) : null}
          </div>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <JsonBlock value={run.report_summary} />
            <div className="space-y-3">
              <h3 className="text-sm font-semibold">Artifacts</h3>
              {artifacts.map((artifact) => (
                <div key={artifact.id} className="rounded-lg border bg-muted/20 p-3">
                  <div className="text-sm font-semibold">{artifact.name}</div>
                  <div className="mt-1 text-xs text-muted-foreground">{artifact.kind}</div>
                </div>
              ))}
              {!artifacts.length ? (
                <div className="rounded-lg border bg-muted/20 p-3 text-sm text-muted-foreground">
                  No artifacts yet.
                </div>
              ) : null}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to={`/pulse/change-graph?run=${run.id}`}>Open change graph page</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to={`/pulse/selection?run=${run.id}`}>Open selection page</Link>
        </Button>
      </div>
    </div>
  );
}
