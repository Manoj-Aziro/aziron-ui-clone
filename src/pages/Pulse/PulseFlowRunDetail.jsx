import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Boxes,
  ChevronDown,
  Clock,
  Code2,
  Compass,
  Crosshair,
  FileCode2,
  FlaskConical,
  GitBranch,
  GitCompare,
  GitFork,
  GitMerge,
  GitPullRequest,
  Github,
  Link2,
  Microscope,
  NotebookPen,
  Radio,
  Route,
  Sparkles,
  Square,
  TriangleAlert,
  Unlink,
} from 'lucide-react';
import { toast } from 'sonner';
import { Streamdown } from 'streamdown';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Segmented } from '@/components/pulse/atoms';
import { FlowTileIcon } from '@/components/icons/flow-tile-icon';
import { cn } from '@/lib/utils';
import { relativeTime } from '@/lib/pulse/format';
import { parseFlowMemory, sectionHeadline } from '@/lib/pulse/flowMemory';
import {
  computeStageStats,
  flowContextPeak,
  flowTokenTotals,
  flowUsageStatsByStage,
  rcaEvidenceRefs,
} from '@/lib/pulse/flowStats';
import { mergeTimelineEvents, eventTimeLabel } from '@/lib/pulseTimeline';
import { pulseApi } from '@/services/pulseApiService';
import FlowMetricsPanel from '@/components/pulse/FlowMetricsPanel';
import PulseFlowTimeline, { stageDomId } from '@/components/pulse/PulseFlowTimeline';
import PulsePipelineStepper from '@/components/pulse/PulsePipelineStepper';
import PulseStageConversation from '@/components/pulse/PulseStageConversation';
import PulseWorkspaceDrawer from '@/components/pulse/PulseWorkspaceDrawer';
import StageEventsLoader from '@/components/pulse/StageEventsLoader';
import { buildFlowPipeline, buildLoopEdgeLabel } from '@/lib/pulse/pipeline';
import { testRunDefaults } from '@/lib/pulse/runDefaults';

const RUN_TONE = {
  queued: 'bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300',
  running: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  completed: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  failed: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  cancelled: 'bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300',
};

const ACTIVE = new Set(['running', 'dispatched', 'queued']);
const VIEWS = [
  { value: 'stages', label: 'Stages' },
  { value: 'all', label: 'All events' },
  { value: 'raw', label: 'Raw' },
  { value: 'blast', label: 'Blast radius' },
];
// The rail's two-level nav (matches the locked PR-review prototype). Top tabs select a domain;
// Observability adds an inner pill row that regroups the operational panes. One leaf pane is
// visible at a time so the rail never page-scrolls.
const RAIL_TABS = [
  { value: 'fix-run', label: 'Fix run', icon: GitBranch },
  { value: 'risk', label: 'Risk & Tests', icon: Crosshair },
  { value: 'observability', label: 'Observability', icon: Radio },
];
const OBS_TABS = [
  { value: 'pipeline', label: 'Pipeline' },
  { value: 'context', label: 'Context' },
  { value: 'tokens', label: 'Tokens' },
  { value: 'memory', label: 'Memory' },
  { value: 'evidence', label: 'Evidence' },
];

// Crude client-side verdict read of a flow-memory section for the outcome chips: trust an
// explicit "Verdict:" line first, else token presence (mirrors the orchestrator's parser).
function sectionVerdict(section = '', posToken, negToken) {
  if (!section) return null;
  const lines = section.split('\n').filter((l) => /verdict/i.test(l));
  const probe = (text) => {
    const up = text.toUpperCase();
    const hasPos = up.includes(posToken);
    const hasNeg = up.includes(negToken);
    if (hasPos === hasNeg) return null;
    return hasPos ? 'pos' : 'neg';
  };
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const v = probe(lines[i]);
    if (v) return v;
  }
  return probe(section);
}

const trailingInt = (url = '') => {
  const m = String(url).match(/(\d+)\s*$/);
  return m ? Number(m[1]) : null;
};

function MetaChip({ icon: Icon, children }) {
  return (
    <span className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full border bg-card px-2.5 text-xs text-muted-foreground">
      {Icon ? <Icon className="h-3 w-3" /> : null}
      {children}
    </span>
  );
}

// Group the changed files into the prototype's Workspace tree: dir lines + file lines (green dot).
function changesTree(files = []) {
  const byDir = new Map();
  for (const f of files) {
    const idx = f.path.lastIndexOf('/');
    const dir = idx >= 0 ? `${f.path.slice(0, idx)}/` : './';
    if (!byDir.has(dir)) byDir.set(dir, []);
    byDir.get(dir).push({ name: f.path.slice(idx + 1), ...f });
  }
  return [...byDir.entries()];
}

// Flow-memory doc through the app's markdown reader (same renderer as the chat/timeline), scaled
// down for the rail panel — headings, lists, inline code, and links render instead of raw "##".
function MemoryDoc({ doc }) {
  // No inner scroll cap — the rail's tab pane is the single scroll container.
  return (
    <div>
      <Streamdown
        className="prose prose-sm max-w-none dark:prose-invert [overflow-wrap:anywhere] text-xs leading-5 text-muted-foreground
          prose-headings:my-1.5 prose-headings:font-semibold prose-headings:text-primary
          prose-h2:text-xs prose-h3:text-[11px] prose-h4:text-[11px]
          prose-p:my-1.5 prose-p:text-xs prose-p:leading-5
          prose-li:my-0.5 prose-li:text-xs prose-li:leading-5 prose-ul:my-1.5 prose-ol:my-1.5
          prose-strong:text-foreground prose-code:text-[11px] prose-code:font-semibold prose-code:break-all"
      >
        {String(doc || '')}
      </Streamdown>
    </div>
  );
}

// Flat raw log (mono) — the segmented "Raw" view over every stage's events.
function RawLog({ events }) {
  if (!events.length)
    return <div className="py-6 text-center text-sm text-muted-foreground">No events yet.</div>;
  return (
    <div className="overflow-auto rounded-xl border bg-card p-3 font-mono text-[11.5px] leading-relaxed">
      {events.map((e, i) => (
        <div key={e.id || i} className="flex gap-2 py-px">
          <span className="shrink-0 select-none text-muted-foreground/60">{eventTimeLabel(e)}</span>
          <span className="min-w-0 break-words">
            <span className="font-semibold">{e.title}</span>
            {e.message ? <span className="text-muted-foreground"> — {e.message}</span> : null}
          </span>
        </div>
      ))}
    </div>
  );
}

// Last path segment of a repo-relative file path (the graph node shows the basename; the full
// path is the title attribute). Falls back to the whole string when there is no slash.
function baseName(p = '') {
  const i = String(p).lastIndexOf('/');
  return i >= 0 ? String(p).slice(i + 1) : String(p);
}

// "owner/repo" → "repo" for the consumer-repo node label (full name kept as the title).
function repoShort(full = '') {
  const i = String(full).lastIndexOf('/');
  return i >= 0 ? String(full).slice(i + 1) : String(full);
}

// "GET /api/v1/x -> Handler" → { method, path, handler } for the served-routes chips. The backend
// emits the literal "<METHOD PATH> -> <HANDLER>" string; the arrow + handler are optional.
function parseServedRoute(raw = '') {
  const [lhs, handler] = String(raw)
    .split('->')
    .map((s) => s.trim());
  const m = lhs.match(/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(.*)$/i);
  return {
    method: m ? m[1].toUpperCase() : '',
    path: m ? m[2] : lhs,
    handler: handler || '',
    raw,
  };
}

const RISK_TONE = {
  high: 'border-red-400/40 bg-red-500/10 text-red-600 dark:text-red-300',
  medium: 'border-amber-400/40 bg-amber-500/10 text-amber-600 dark:text-amber-300',
  low: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
};
// SVG fill/stroke per node kind (CSS-var-free hex so it reads on both light/dark cards — matched
// to the legend dots + badge tones below).
const COV_SVG = {
  ut: { fill: 'rgba(16,185,129,0.14)', stroke: 'rgba(16,185,129,0.5)' },
  e2e: { fill: 'rgba(139,92,246,0.14)', stroke: 'rgba(139,92,246,0.55)' },
  integration: { fill: 'rgba(14,165,233,0.14)', stroke: 'rgba(14,165,233,0.55)' },
};
const SVG_CHANGED = { fill: 'rgba(99,102,241,0.16)', stroke: 'rgba(99,102,241,0.6)' };
const SVG_SYMBOL = { fill: 'rgba(139,92,246,0.13)', stroke: 'rgba(139,92,246,0.5)' };
const SVG_ROUTE = { fill: 'rgba(14,165,233,0.12)', stroke: 'rgba(14,165,233,0.5)' };
const SVG_REPO = { fill: 'rgba(99,102,241,0.1)', stroke: 'rgba(99,102,241,0.45)' };
const SVG_REPO_UNLINKED = { fill: 'rgba(245,158,11,0.12)', stroke: 'rgba(245,158,11,0.55)' };

// Build the node-link blast-radius graph (changed files → impacted symbols / served routes →
// covering tests + cross-repo consumers) entirely from the real impact payload — no mock nodes.
// Columns are only emitted for data that exists, so a diff with no symbols/routes/consumers still
// renders a clean two-column (changed → tests) or one-column view. Edges are heuristic groupings
// (changed→symbol, symbol/changed→route, changed→test/repo): the backend gives us sets, not a
// per-symbol call graph, so we connect columns rather than fabricate precise call edges.
// `impact` here is the normalized camelCase shape from ImpactPanel's impactData memo.
function BlastRadiusGraph({ impact }) {
  const built = useMemo(() => {
    const changed = (impact.changedFiles || []).slice(0, 7);
    const symbols = (impact.symbols || []).slice(0, 6);
    const routes = (impact.routes || []).slice(0, 6);
    const tests = (impact.tests || []).slice(0, 7);
    const repos = (impact.crossRepo || []).slice(0, 5);

    // Middle column = symbols then routes; right column = tests then consumer repos.
    const mid = [
      ...symbols.map((s, i) => ({
        key: `sym-${s.id || i}`,
        label: s.name || baseName(s.file_path),
        title: `${s.kind || 'symbol'} · ${s.file_path || ''}`,
        ...SVG_SYMBOL,
        kind: 'symbol',
      })),
      ...routes.map((r, i) => {
        const pr = parseServedRoute(r);
        return {
          key: `route-${i}`,
          label:
            pr.path.length > 22
              ? `${pr.method} …${pr.path.slice(-18)}`
              : `${pr.method} ${pr.path}`.trim(),
          title: r,
          ...SVG_ROUTE,
          kind: 'route',
        };
      }),
    ];
    const right = [
      ...tests.map((t, i) => ({
        key: `test-${t.test_id || i}`,
        label: baseName(t.test_file || t.test_id || 'test'),
        title: `${t.test_id || ''} · ${t.coverage_type || ''}${t.consumer_repo ? ` · ${t.consumer_repo}` : ''}`,
        ...(COV_SVG[t.coverage_type] || COV_SVG.ut),
        kind: 'test',
      })),
      ...repos.map((c, i) => ({
        key: `repo-${c.consumer_repo || i}`,
        label: repoShort(c.consumer_repo),
        title: `${c.consumer_repo} · ${c.linked ? 'linked' : 'unlinked'}${c.indexed ? '' : ' · not indexed'}`,
        ...(c.linked ? SVG_REPO : SVG_REPO_UNLINKED),
        kind: 'repo',
      })),
    ];
    const left = changed.map((p, i) => ({
      key: `chg-${i}`,
      label: baseName(p),
      title: p,
      ...SVG_CHANGED,
      kind: 'changed',
    }));

    // Geometry: 3 evenly-spaced columns, rows centered per column. Column count collapses when a
    // column is empty so the surviving columns spread across the width.
    const cols = [left, mid, right].filter((c) => c.length);
    const COL_W = 150;
    const NODE_H = 26;
    const ROW_GAP = 12;
    const PAD = 14;
    const tallest = Math.max(1, ...cols.map((c) => c.length));
    const height = PAD * 2 + tallest * NODE_H + (tallest - 1) * ROW_GAP;
    const gapX = cols.length > 1 ? (620 - COL_W * cols.length) / (cols.length - 1) : 0;
    const placed = cols.map((col, ci) => {
      const x = ci * (COL_W + gapX);
      const colH = col.length * NODE_H + (col.length - 1) * ROW_GAP;
      const y0 = (height - colH) / 2;
      return col.map((n, ri) => ({
        ...n,
        x,
        y: y0 + ri * (NODE_H + ROW_GAP),
        w: COL_W,
        h: NODE_H,
        cx: x + COL_W / 2,
      }));
    });

    // Edges: fan each left node to every middle node, and every middle node to every right node;
    // if there is no middle column, connect left directly to right. Capped so a wide fan stays
    // legible. These are grouping edges (set membership), not a literal call graph.
    const edges = [];
    const link = (a, b) => {
      for (const s of a) for (const t of b) edges.push({ s, t });
    };
    if (placed.length === 3) {
      link(placed[0], placed[1]);
      link(placed[1], placed[2]);
    } else if (placed.length === 2) {
      link(placed[0], placed[1]);
    }
    return { placed, edges, height, COL_W };
  }, [impact]);

  if (!built.placed.length) return null;
  const { placed, edges, height } = built;

  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        <GitFork className="h-3.5 w-3.5" /> What this diff endangers
      </div>
      <svg
        viewBox={`0 0 620 ${height}`}
        className="w-full"
        role="img"
        aria-label="Blast radius graph"
      >
        <defs>
          <marker
            id="impact-arrow"
            markerWidth="7"
            markerHeight="7"
            refX="5.5"
            refY="3"
            orient="auto"
          >
            <path d="M0,0 L6,3 L0,6 Z" fill="currentColor" className="text-muted-foreground/50" />
          </marker>
        </defs>
        {edges.map(({ s, t }, i) => {
          const x1 = s.x + s.w;
          const y1 = s.y + s.h / 2;
          const x2 = t.x;
          const y2 = t.y + t.h / 2;
          return (
            <path
              key={`e-${i}`}
              d={`M${x1},${y1} C${x1 + 38},${y1} ${x2 - 38},${y2} ${x2},${y2}`}
              fill="none"
              strokeWidth="1.25"
              className="stroke-border"
              markerEnd="url(#impact-arrow)"
            />
          );
        })}
        {placed.flat().map((n) => (
          <g key={n.key}>
            <title>{n.title}</title>
            <rect
              x={n.x}
              y={n.y}
              width={n.w}
              height={n.h}
              rx="7"
              fill={n.fill}
              stroke={n.stroke}
              strokeWidth="1.25"
            />
            <text
              x={n.cx}
              y={n.y + n.h / 2 + 3.5}
              textAnchor="middle"
              fontSize="10"
              fontWeight={n.kind === 'changed' || n.kind === 'symbol' ? 700 : 600}
              className="fill-foreground"
              style={{ fontFamily: 'inherit' }}
            >
              {n.label.length > 18 ? `${n.label.slice(0, 17)}…` : n.label}
            </text>
          </g>
        ))}
      </svg>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground/80">
        <LegendDot color="rgba(99,102,241,0.85)" label="changed" />
        <LegendDot color="rgba(139,92,246,0.85)" label="symbol" />
        <LegendDot color="rgba(14,165,233,0.85)" label="route" />
        <LegendDot color="rgba(16,185,129,0.85)" label="test" />
        <LegendDot color="rgba(245,158,11,0.85)" label="cross-repo" />
      </div>
    </div>
  );
}

function LegendDot({ color, label }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span
        className="inline-block h-2 w-2 rounded-sm align-middle"
        style={{ background: color }}
      />
      {label}
    </span>
  );
}

const COVERAGE_TONE = {
  ut: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
  e2e: 'border-violet-400/40 bg-violet-500/10 text-violet-600 dark:text-violet-300',
  integration: 'border-sky-400/40 bg-sky-500/10 text-sky-600 dark:text-sky-300',
};

// Map the engine's index_status (when no graph data) to an honest one-liner. 'ready' with empty
// arrays means the repo is indexed but the diff touched nothing the graph reaches.
const INDEX_STATUS_NOTE = {
  missing: 'Repo not indexed yet — blast-radius graph needs a code-intelligence index.',
  not_configured: 'Code-intelligence is not configured for this repo.',
  no_changes: 'No diff or RCA evidence yet — impact maps once files are isolated or edited.',
};

// Real blast-radius metric strip for the Risk & Tests tab. Every figure comes straight from the
// engine's impact payload — NO risk score, coverage delta, or flake suspects (a Fix flow runs no
// SignalChain / test-selection, so those have no honest source). A metric is omitted when its set
// is empty; the strip renders nothing at all when there is no graph data.
function RiskMetricStrip({ impactData }) {
  if (!impactData?.hasGraphData) return null;
  const files = impactData.impactedFiles.length || impactData.changedFiles.length;
  const symbols = impactData.symbols.length;
  const routes = impactData.routes.length;
  const tests = impactData.tests.length;
  const metrics = [
    { key: 'files', label: 'files', value: files },
    { key: 'symbols', label: 'symbols', value: symbols },
    { key: 'routes', label: 'routes', value: routes },
    { key: 'tests', label: 'tests', value: tests },
  ].filter((m) => m.value > 0);
  if (!metrics.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border bg-muted/40 px-3 py-2 text-[12px] text-muted-foreground">
      <span className="flex items-center gap-1.5 font-semibold text-foreground">
        <Crosshair className="h-3.5 w-3.5 text-violet-500" /> Blast radius
      </span>
      {metrics.map((m, i) => (
        <span key={m.key} className="inline-flex items-center gap-1">
          {i > 0 ? <span className="text-muted-foreground/50">·</span> : null}
          <b className="font-mono text-foreground">{m.value}</b> {m.label}
        </span>
      ))}
    </div>
  );
}

// ── UT & Coverage pane (Risk & Tests tab) ──────────────────────────────────────────────────────
// Shown only when the flow run was dispatched FROM a test run (run.test_run_id): the originating
// run's verdict, executed/passed/failed counts, and diff-coverage vs the gate floor, plus up to 8
// per-file coverage rows — so the fix flow's page shows what it is fixing. Every number comes off
// the existing test-run bundle + coverage lens endpoints; loading/error/empty degrade honestly.
const UT_VERDICT_TONE = {
  pass: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
  fail: 'border-red-400/40 bg-red-500/10 text-red-600 dark:text-red-300',
  muted: 'border-border bg-muted/40 text-muted-foreground',
};

function UtCoveragePane({ testRunId, bundle, cov, loading, error }) {
  if (!testRunId) return null;
  const tr = bundle?.run || null;
  const report = tr?.report_summary || {};

  if (loading && !tr) {
    return (
      <div
        data-testid="flow-ut-coverage"
        className="rounded-xl border bg-card px-3 py-4 text-center text-[12px] text-muted-foreground"
      >
        Loading test run…
      </div>
    );
  }
  if (error && !tr) {
    return (
      <div
        data-testid="flow-ut-coverage"
        className="rounded-xl border border-red-300/60 bg-red-50 px-3 py-2 text-[12px] text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300"
      >
        UT run unavailable: {error}
      </div>
    );
  }
  if (!tr) {
    return (
      <div
        data-testid="flow-ut-coverage"
        className="rounded-xl border bg-card px-3 py-4 text-center text-[12px] text-muted-foreground"
      >
        No test-run data yet.
      </div>
    );
  }

  const verdictRaw = String(
    (tr.verdict && tr.verdict !== 'unknown' ? tr.verdict : '') || report.verdict || tr.status || ''
  ).toLowerCase();
  const tone = verdictRaw.startsWith('pass')
    ? 'pass'
    : verdictRaw.startsWith('fail')
      ? 'fail'
      : 'muted';
  const failed = typeof report.failed === 'number' ? report.failed : null;
  const passed = typeof report.passed === 'number' ? report.passed : null;
  const executed = typeof report.executed === 'number' ? report.executed : null;
  const diff = cov?.diff_coverage ?? report.diff_coverage;
  const floor = report.coverage_floor ?? cov?.coverage_floor;
  const pct1 = (n) => (Math.round(Number(n) * 10) / 10).toString();

  // Per-file rows off the coverage lens areas[] — changed files first (the gate's subject), padded
  // with unchanged measured files, capped at 8 for the rail.
  const rows = Array.isArray(cov?.areas) ? cov.areas.filter((a) => a?.area) : [];
  const changedRows = rows.filter((r) => r.changed);
  const fileRows = [...changedRows, ...rows.filter((r) => !r.changed)].slice(0, 8);

  return (
    <div data-testid="flow-ut-coverage" className="rounded-xl border bg-card p-3">
      <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        <FlaskConical className="h-3.5 w-3.5" /> UT &amp; Coverage
        <Link
          to={`/pulse/runs/${testRunId}`}
          data-testid="flow-ut-run-link"
          className="ml-auto font-semibold normal-case tracking-normal text-primary hover:underline"
        >
          Open test run
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px] text-muted-foreground">
        {verdictRaw ? (
          <span
            data-testid="flow-ut-verdict"
            className={cn(
              'inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase',
              UT_VERDICT_TONE[tone]
            )}
          >
            {verdictRaw.replace(/_/g, ' ')}
          </span>
        ) : null}
        {failed != null ? (
          <span>
            <b className={cn('font-mono', failed > 0 ? 'text-red-500' : 'text-foreground')}>
              {failed}
            </b>{' '}
            failed
          </span>
        ) : null}
        {passed != null ? (
          <span>
            <b className="font-mono text-emerald-500">{passed}</b> passed
          </span>
        ) : null}
        {executed != null ? (
          <span>
            <b className="font-mono text-foreground">{executed}</b> executed
          </span>
        ) : null}
      </div>
      {diff != null ? (
        <div className="mt-2 text-[12px] text-muted-foreground" data-testid="flow-ut-diff-coverage">
          diff coverage <b className="font-mono text-foreground">{pct1(diff)}%</b>
          {floor != null ? (
            <>
              {' '}
              vs floor <b className="font-mono text-foreground">{pct1(floor)}%</b>
              {Number(diff) < Number(floor) ? (
                <span className="ml-1.5 font-mono text-[10px] font-bold uppercase text-red-500">
                  below floor
                </span>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
      {fileRows.length ? (
        <div className="mt-2 flex flex-col">
          {fileRows.map((r) => (
            <div
              key={r.area}
              className="flex items-center gap-2 border-b py-1 text-[12px] last:border-b-0"
            >
              <FileCode2 className="h-3 w-3 shrink-0 text-muted-foreground" />
              <span
                className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground"
                title={r.area}
              >
                {r.area}
              </span>
              {r.changed ? (
                <span className="shrink-0 rounded-md border border-violet-400/40 bg-violet-500/10 px-1 py-px font-mono text-[9.5px] font-bold uppercase text-violet-600 dark:text-violet-300">
                  changed
                </span>
              ) : null}
              <span className="shrink-0 font-mono text-[10.5px] text-foreground">
                {r.lines_pct != null ? `${pct1(r.lines_pct)}%` : '—'}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-2 text-[11px] text-muted-foreground/70">
          No per-file coverage rows reported.
        </div>
      )}
    </div>
  );
}

// ── Full-width interactive blast radius (center-timeline "Blast radius" view) ──────────────────
// The roomy sibling of the rail's compact BlastRadiusGraph. Same REAL impact payload (impactData),
// same two-pane prototype model (left = node-link graph "what this diff endangers", right = the
// covering-tests list), but interactive: clicking a node traces its reachable path (highlight,
// dim the rest) AND filters the right pane to the reached tests, with a focus chip + clear — the
// prototype's graphClick / graphClear, done the React way (a focusId state → derived reachable
// set) instead of imperative DOM mutation. NO fabricated nodes, no PR-risk / coverage-Δ / flake
// (a Fix flow has no SignalChain test-selection — those have no honest source here).
//
// READABILITY CAP: the payload can be enormous (640 files · 159 symbols · 253 routes). The GRAPH
// is capped to a readable top-N per column with a "+N more" affordance; the tests LIST shows more
// (scrollable) with a "+N more" footer. Highest-signal first: changed files, then impacted
// symbols/routes, then cross-repo tests.
const GRAPH_CAP = { changed: 7, symbol: 6, route: 6, test: 5, repo: 3 };
const TESTS_LIST_CAP = 40;

// Stable row/selection key for a test (consumer_repo scopes it so the same file in two repos is
// distinct). Mirrors the graph node testKey so a graph focus filters the list.
const testKey = (t, i) => `${t.consumer_repo || ''}:${t.test_id || i}`;

// What the in-pod runner.js MVP adapter can ACTUALLY execute, by file extension:
//   vitest → .js/.jsx/.ts/.tsx (runs by file)   |   go → .go (runs the file's PACKAGE)
// Anything else (pytest .py, playwright/cypress specs, repo-smoke, unknown) is DROPPED by the
// backend and counted in skipped_count — so we must NOT present it as a runnable explicit pick.
const VITEST_FILE = /\.(?:test|spec)\.(?:m|c)?[jt]sx?$|\.[jt]sx?$/i;
const GO_FILE = /\.go$/i;
function executableFramework(file = '') {
  const f = String(file);
  if (GO_FILE.test(f)) return 'go';
  if (VITEST_FILE.test(f)) return 'vitest';
  return null;
}

// A test is runnable as an explicit pick only when it is (1) single-repo (cross-repo has no
// execution path — needs its own PR) AND (2) executable by the runner. e2e/playwright-typed picks
// are dropped by the runner even if the file looks like a script, so we exclude coverage_type=e2e
// from the runnable set too — the user should not be told it will run when it won't.
//   reason: 'ok' | 'cross_repo' | 'framework' | 'no_file'
function testRunnability(t, repo) {
  const file = t.test_file || '';
  if (t.consumer_repo && t.consumer_repo !== repo) return { runnable: false, reason: 'cross_repo' };
  if (!file) return { runnable: false, reason: 'no_file' };
  const fw = executableFramework(file);
  if (!fw) return { runnable: false, reason: 'framework' };
  if (t.coverage_type === 'e2e') return { runnable: false, reason: 'framework' };
  return { runnable: true, reason: 'ok', framework: fw };
}

// Resolve the connected git connection (and its id) whose repo_full_name matches the PR url's
// owner/repo — mirrors PulseStartRun's match so source.repoId is a real connection id, not a guess.
function prRepoSlug(prUrl = '') {
  try {
    const url = new URL(String(prUrl).trim());
    const parts = url.pathname.split('/').filter(Boolean);
    if (!url.hostname.includes('github.com') || parts.length < 4 || parts[2] !== 'pull') return '';
    return `${parts[0]}/${parts[1]}`.toLowerCase();
  } catch {
    return '';
  }
}

function FullBlastRadius({ impactData, impactLoading, prUrl, flowRunId, testSettings, fleet }) {
  const navigate = useNavigate();
  const [focusId, setFocusId] = useState('');
  // Selected test keys. Lazily seeded from "all runnable" the first time we have tests; thereafter
  // the user owns it. We never auto-include a non-runnable (cross-repo / non-vitest-go / e2e) test.
  const [selected, setSelected] = useState(null);
  const [triggering, setTriggering] = useState(false);

  // Connected git connections → resolve source.repoId from the PR url's owner/repo (mirrors
  // PulseStartRun). repoId stays '' until resolved; the Run button is disabled meanwhile so we
  // never POST a run we can't bind to a single connected repo.
  const [connections, setConnections] = useState([]);
  useEffect(() => {
    let alive = true;
    pulseApi
      .gitConnections()
      .then((data) => {
        if (alive) setConnections(data?.connections || []);
      })
      .catch(() => {
        if (alive) setConnections([]);
      });
    return () => {
      alive = false;
    };
  }, []);
  const resolvedRepoId = useMemo(() => {
    const slug = prRepoSlug(prUrl);
    if (!slug) return '';
    const match = connections.find((c) =>
      String(c.repo_full_name || '')
        .toLowerCase()
        .endsWith(slug)
    );
    return match?.id || '';
  }, [connections, prUrl]);

  // Build the graph model (nodes + edges) ONCE from the capped payload. Node ids are stable
  // strings; edges are grouping edges (set membership), not a literal call graph — the backend
  // gives us sets, not a per-symbol call graph, so we fan changed→symbol/route→test like the
  // compact graph does. Reachability later walks these edges.
  const model = useMemo(() => {
    if (!impactData?.hasGraphData) return null;
    const changedSrc = (
      impactData.impactedFiles?.length
        ? impactData.impactedFiles.map((f) => f.file_path)
        : impactData.changedFiles || []
    ).filter(Boolean);
    const changed = changedSrc.slice(0, GRAPH_CAP.changed);
    const symbols = (impactData.symbols || []).slice(0, GRAPH_CAP.symbol);
    const routes = (impactData.routes || []).slice(0, GRAPH_CAP.route);
    const testsAll = impactData.tests || [];
    const tests = testsAll.slice(0, GRAPH_CAP.test);
    const repos = (impactData.crossRepo || []).slice(0, GRAPH_CAP.repo);

    const left = changed.map((p, i) => ({
      id: `chg-${i}`,
      label: baseName(p),
      title: p,
      ...SVG_CHANGED,
      kind: 'changed',
    }));
    const mid = [
      ...symbols.map((s, i) => ({
        id: `sym-${s.id || i}`,
        label: s.name || baseName(s.file_path),
        title: `${s.kind || 'symbol'} · ${s.file_path || ''}`,
        ...SVG_SYMBOL,
        kind: 'symbol',
      })),
      ...routes.map((r, i) => {
        const pr = parseServedRoute(r);
        return {
          id: `route-${i}`,
          label:
            pr.path.length > 30
              ? `${pr.method} …${pr.path.slice(-26)}`
              : `${pr.method} ${pr.path}`.trim(),
          title: r,
          ...SVG_ROUTE,
          kind: 'route',
        };
      }),
    ];
    const right = [
      ...tests.map((t, i) => ({
        id: `test-${t.test_id || i}`,
        label: baseName(t.test_file || t.test_id || 'test'),
        title: `${t.test_id || ''} · ${t.coverage_type || ''}${t.consumer_repo ? ` · ${t.consumer_repo}` : ''}`,
        // Right-pane test rows key off the GRAPH node id so a graph click can filter the list.
        testKey: `${t.consumer_repo || ''}:${t.test_id || i}`,
        ...(COV_SVG[t.coverage_type] || COV_SVG.ut),
        kind: 'test',
      })),
      ...repos.map((c, i) => ({
        id: `repo-${c.consumer_repo || i}`,
        label: repoShort(c.consumer_repo),
        title: `${c.consumer_repo} · ${c.linked ? 'linked' : 'unlinked'}${c.indexed ? '' : ' · not indexed'}`,
        ...(c.linked ? SVG_REPO : SVG_REPO_UNLINKED),
        kind: 'repo',
      })),
    ];

    // Geometry: up to 3 evenly-spaced columns, rows centered per column. Empty columns collapse so
    // the survivors spread across the full width. Wider than the rail graph (980 vs 620).
    const cols = [left, mid, right].filter((c) => c.length);
    const VB_W = 980;
    const COL_W = 212;
    const NODE_H = 34;
    const ROW_GAP = 16;
    const PAD = 18;
    const tallest = Math.max(1, ...cols.map((c) => c.length));
    const height = PAD * 2 + tallest * NODE_H + (tallest - 1) * ROW_GAP;
    const gapX = cols.length > 1 ? (VB_W - COL_W * cols.length) / (cols.length - 1) : 0;
    const placed = cols.map((col, ci) => {
      const x = ci * (COL_W + gapX);
      const colH = col.length * NODE_H + (col.length - 1) * ROW_GAP;
      const y0 = (height - colH) / 2;
      return col.map((n, ri) => ({
        ...n,
        x,
        y: y0 + ri * (NODE_H + ROW_GAP),
        w: COL_W,
        h: NODE_H,
        cx: x + COL_W / 2,
      }));
    });

    const edges = [];
    const link = (a, b) => {
      for (const s of a) for (const t of b) edges.push([s.id, t.id]);
    };
    if (placed.length === 3) {
      link(placed[0], placed[1]);
      link(placed[1], placed[2]);
    } else if (placed.length === 2) {
      link(placed[0], placed[1]);
    }

    const byId = {};
    for (const n of placed.flat()) byId[n.id] = n;
    return {
      placed,
      edges,
      byId,
      height,
      VB_W,
      // "+N more" counts per column (what the cap hid).
      moreChanged: Math.max(0, changedSrc.length - changed.length),
      moreSymbols: Math.max(0, (impactData.symbols || []).length - symbols.length),
      moreRoutes: Math.max(0, (impactData.routes || []).length - routes.length),
    };
  }, [impactData]);

  // Reachable node-id set from the focused node (mirrors the prototype's reachSet): a test walks
  // BACKWARD to its upstream symbols/changed; everything else walks FORWARD toward tests.
  const reachable = useMemo(() => {
    if (!model || !focusId || !model.byId[focusId]) return null;
    const focus = model.byId[focusId];
    const set = new Set([focusId]);
    const frontier = [focusId];
    const backward = focus.kind === 'test';
    while (frontier.length) {
      const cur = frontier.pop();
      for (const [a, b] of model.edges) {
        if (backward && b === cur && !set.has(a)) {
          set.add(a);
          frontier.push(a);
        } else if (!backward && a === cur && !set.has(b)) {
          set.add(b);
          frontier.push(b);
        }
      }
    }
    return set;
  }, [model, focusId]);

  // Tests reached by the current focus (graph node testKeys) → filters the right-pane list.
  const reachedTestKeys = useMemo(() => {
    if (!reachable) return null;
    const keys = new Set();
    for (const id of reachable) {
      const n = model.byId[id];
      if (n?.kind === 'test' && n.testKey) keys.add(n.testKey);
    }
    return keys;
  }, [reachable, model]);

  // ── Selection model ──────────────────────────────────────────────────────────────────────────
  // Compute the graph-filtered visible tests + per-row runnability + the runnable key universe,
  // ALL before the early returns so hook order is stable. `repo` is impactData.repo (the run's
  // single bound repo). Cross-repo / non-vitest-go / e2e rows are not runnable.
  const repo = impactData?.repo || '';
  const allTests = useMemo(() => impactData?.tests || [], [impactData]);
  const visibleTests = useMemo(() => {
    if (reachedTestKeys && reachedTestKeys.size) {
      return allTests.filter((t, i) => reachedTestKeys.has(testKey(t, i)));
    }
    return allTests;
  }, [allTests, reachedTestKeys]);
  // Map every visible test → { key, runnable, reason } (index is its index WITHIN allTests so the
  // key stays consistent with the row key, which is computed against allTests order in render).
  const visibleRunnable = useMemo(() => {
    const out = [];
    allTests.forEach((t, i) => {
      const key = testKey(t, i);
      if (reachedTestKeys && reachedTestKeys.size && !reachedTestKeys.has(key)) return;
      out.push({ t, key, ...testRunnability(t, repo) });
    });
    return out;
  }, [allTests, reachedTestKeys, repo]);
  // The runnable key universe within the CURRENT visible set (used by select-all + counts).
  const runnableKeys = useMemo(
    () => visibleRunnable.filter((r) => r.runnable).map((r) => r.key),
    [visibleRunnable]
  );
  // ALL runnable keys across every test (not just the capped/filtered view) — the default selection
  // and the "select all" target so the +N hidden beyond the cap are included honestly.
  const allRunnableKeys = useMemo(() => {
    const keys = [];
    allTests.forEach((t, i) => {
      const r = testRunnability(t, repo);
      if (r.runnable) keys.push(testKey(t, i));
    });
    return keys;
  }, [allTests, repo]);

  // Seed the selection ONCE (default = all runnable). After seeding the user owns the set; we only
  // prune keys that no longer exist (e.g. impact payload changed) so we never send a stale pick.
  useEffect(() => {
    if (!allTests.length) return;
    setSelected((cur) => {
      if (cur === null) return new Set(allRunnableKeys);
      const valid = new Set(allRunnableKeys);
      const next = new Set();
      cur.forEach((k) => valid.has(k) && next.add(k));
      return next;
    });
  }, [allTests.length, allRunnableKeys]);

  // Selection-derived run defaults must be computed before the empty-state returns so hook order is
  // stable when impact graph data is still loading or absent.
  const sel = useMemo(() => selected || new Set(), [selected]);
  const chosenRunnable = useMemo(
    () =>
      allTests.filter((t, i) => {
        const r = testRunnability(t, repo);
        return r.runnable && sel.has(testKey(t, i));
      }),
    [allTests, repo, sel]
  );
  const runDefaults = useMemo(
    () =>
      testRunDefaults({
        settings: testSettings,
        fleet,
        selectedTestCount: chosenRunnable.length,
      }),
    [chosenRunnable.length, fleet, testSettings]
  );

  // Loading / empty states — honest, never fabricated.
  if (impactLoading && !impactData) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border bg-card py-12 text-center">
        <FlowTileIcon className="h-6 w-6 animate-pulse text-muted-foreground" />
        <div className="text-[13px] text-muted-foreground">Mapping blast radius…</div>
      </div>
    );
  }
  if (!impactData?.hasGraphData || !model) {
    const note = impactData ? INDEX_STATUS_NOTE[impactData.status] : '';
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border bg-card px-6 py-12 text-center">
        <GitFork className="h-6 w-6 text-muted-foreground" />
        <div className="text-[13px] font-medium text-muted-foreground">
          No blast radius mapped yet
        </div>
        <div className="max-w-[420px] text-[12px] text-muted-foreground">
          {note ||
            'The code-intelligence engine maps impact once the RCA isolates the root cause and the Coder edits files.'}
        </div>
      </div>
    );
  }

  const { symbols, routes, tests, unlinked } = impactData;
  const headFiles = impactData.impactedFiles.length || impactData.changedFiles.length;
  const shownTests = visibleTests.slice(0, TESTS_LIST_CAP);
  const focusNode = focusId ? model.byId[focusId] : null;

  // ── Selection-derived run state (post-seed; `selected` is a Set, '' until the seed effect runs) ─
  // The runnable picks the user has chosen (within the CURRENT visible set is what the header
  // counts/select-all act on; the actual run sends ALL chosen runnable picks across the payload).
  const runnableVisibleSelected = runnableKeys.filter((k) => sel.has(k));
  const selectedCount = chosenRunnable.length;
  const totalRunnable = allRunnableKeys.length;
  const visibleRunnableCount = runnableKeys.length;
  // select-all header checkbox is over the runnable VISIBLE set (incl. the +N beyond the cap).
  const allVisibleSelected =
    visibleRunnableCount > 0 && runnableVisibleSelected.length === visibleRunnableCount;
  const someVisibleSelected = runnableVisibleSelected.length > 0 && !allVisibleSelected;

  // scope.unit/e2e derived from the coverage_type of the CHOSEN picks (ut/integration => unit,
  // e2e => e2e). Backend honors this against the run's scope toggles; an e2e pick on a unit-only
  // run is skipped server-side, so we set the scope that actually matches what was chosen.
  const anySelectedUT = chosenRunnable.some(
    (t) => t.coverage_type === 'ut' || t.coverage_type === 'integration'
  );
  const anySelectedE2E = chosenRunnable.some((t) => t.coverage_type === 'e2e');

  const toggleRow = (key, runnable) => {
    if (!runnable) return;
    setSelected((cur) => {
      const next = new Set(cur || []);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const toggleAllVisible = () => {
    setSelected((cur) => {
      const next = new Set(cur || []);
      if (allVisibleSelected) runnableKeys.forEach((k) => next.delete(k));
      else runnableKeys.forEach((k) => next.add(k));
      return next;
    });
  };

  // Why the Run button is disabled (drives the tooltip).
  const runBlockedReason = !prUrl
    ? 'This flow has no PR URL — a test run is bound to a GitHub pull request.'
    : !resolvedRepoId
      ? `No connected repo matches ${prRepoSlug(prUrl) || 'this PR'} — link it in Pulse Settings to run tests.`
      : selectedCount === 0
        ? 'Select at least one runnable test.'
        : '';
  const canRun = !runBlockedReason && !triggering;

  const runSelected = async () => {
    if (!canRun) return;
    setTriggering(true);
    try {
      const bundle = await pulseApi.createTestRun({
        triggerSource: 'manual',
        source: { type: 'pr', repoId: resolvedRepoId, prUrl },
        scope: { unit: anySelectedUT, e2e: anySelectedE2E },
        selectionMode: 'explicit',
        riskBudget: runDefaults.riskBudget,
        selectedTests: chosenRunnable.map((t) => ({
          testId: t.test_id || '',
          testFile: t.test_file || '',
          coverageType: t.coverage_type || '',
          consumerRepo: t.consumer_repo || '',
        })),
        runtime: {
          pool: runDefaults.runtimePool,
          runnerCount: runDefaults.runnerCount,
        },
        metadata: { entryPoint: 'flow_blast_radius', flowRunId },
      });
      const runId = bundle?.run?.id || bundle?.id;
      toast.success(`Queued ${selectedCount} test${selectedCount === 1 ? '' : 's'}`, {
        action: runId
          ? { label: 'View run', onClick: () => navigate(`/pulse/runs/${runId}`) }
          : undefined,
      });
    } catch (err) {
      toast.error(err?.message || 'Failed to queue test run');
    } finally {
      setTriggering(false);
    }
  };

  // Strip metrics — REAL counts only (no PR-risk / coverage-Δ / flake; a Fix flow has no source).
  const strip = [
    { label: `file${headFiles === 1 ? '' : 's'}`, value: headFiles },
    symbols.length
      ? { label: `symbol${symbols.length === 1 ? '' : 's'}`, value: symbols.length }
      : null,
    routes.length
      ? { label: `route${routes.length === 1 ? '' : 's'}`, value: routes.length }
      : null,
    tests.length ? { label: `test${tests.length === 1 ? '' : 's'}`, value: tests.length } : null,
  ].filter(Boolean);

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      {/* header metric strip — real counts straight off the engine payload */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <FlowTileIcon className="h-4 w-4 text-violet-500" />
          <h2 className="text-[13px] font-bold">Blast radius</h2>
        </div>
        {strip.map((m, i) => (
          <span
            key={m.label}
            className="flex items-center gap-1 text-[12.5px] text-muted-foreground"
          >
            {i > 0 ? <span className="text-muted-foreground/40">·</span> : null}
            <b className="font-mono text-foreground">{m.value}</b> {m.label}
          </span>
        ))}
        {focusNode ? (
          <span className="ml-auto inline-flex items-center gap-2 rounded-md bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground">
            <span className="truncate" title={focusNode.title}>
              {focusNode.label}
            </span>
            <span className="opacity-80">
              · {reachedTestKeys ? reachedTestKeys.size : 0} test
              {reachedTestKeys?.size === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              onClick={() => setFocusId('')}
              className="underline underline-offset-2 hover:no-underline"
            >
              clear
            </button>
          </span>
        ) : null}
      </div>

      {/* amber unlinked-repo banner from unlinked_dependencies */}
      {unlinked.length ? (
        <div className="mx-4 mt-3 flex gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-500/40 dark:bg-amber-500/10">
          <Unlink className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="min-w-0">
            <div className="mb-1 text-[12.5px] font-bold text-amber-700 dark:text-amber-300">
              {unlinked.length} dependent repo{unlinked.length === 1 ? '' : 's'} not fully linked —
              blast radius may be incomplete
            </div>
            <div className="flex flex-col gap-1">
              {unlinked.map((u) => (
                <div key={u.repo} className="text-[11.5px] leading-snug text-muted-foreground">
                  <span className="font-mono text-foreground">{u.repo}</span>
                  {' — '}
                  {u.reason === 'not_indexed' ? 'not indexed' : 'not linked'}
                  {u.detail ? (
                    <span className="text-muted-foreground/80"> · {u.detail}</span>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <div>
        {/* ── GRAPH: full-width interactive node-link map (stacked above the tests list so the
             viewBox renders ~1:1 and every file/function label stays readable) ── */}
        <div className="border-b p-4">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-widest text-muted-foreground">
              <GitFork className="h-3.5 w-3.5" /> What this diff endangers
            </div>
            <span className="rounded-md border bg-muted/40 px-2 py-0.5 text-[10.5px] text-muted-foreground">
              tap a node to trace
            </span>
          </div>
          <svg
            viewBox={`0 0 ${model.VB_W} ${model.height}`}
            className="w-full"
            role="img"
            aria-label="Interactive blast radius graph"
          >
            <defs>
              <marker
                id="fbr-arrow"
                markerWidth="8"
                markerHeight="8"
                refX="6"
                refY="3"
                orient="auto"
              >
                <path
                  d="M0,0 L6,3 L0,6 Z"
                  fill="currentColor"
                  className="text-muted-foreground/50"
                />
              </marker>
            </defs>
            {model.edges.map(([a, b], i) => {
              const s = model.byId[a];
              const t = model.byId[b];
              if (!s || !t) return null;
              const x1 = s.x + s.w;
              const y1 = s.y + s.h / 2;
              const x2 = t.x;
              const y2 = t.y + t.h / 2;
              const on = !reachable || (reachable.has(a) && reachable.has(b));
              return (
                <path
                  key={`fe-${i}`}
                  d={`M${x1},${y1} C${x1 + 50},${y1} ${x2 - 50},${y2} ${x2},${y2}`}
                  fill="none"
                  strokeWidth="1.4"
                  className="stroke-border transition-opacity"
                  style={{ opacity: on ? 1 : 0.08 }}
                  markerEnd="url(#fbr-arrow)"
                />
              );
            })}
            {model.placed.flat().map((n) => {
              const on = !reachable || reachable.has(n.id);
              const isActive = focusId === n.id;
              return (
                <g
                  key={n.id}
                  className="focus:outline-none"
                  style={{
                    cursor: 'pointer',
                    opacity: on ? 1 : 0.16,
                    outline: 'none',
                    transition: 'opacity .18s',
                  }}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setFocusId((cur) => (cur === n.id ? '' : n.id))}
                >
                  <title>{n.title}</title>
                  <rect
                    x={n.x}
                    y={n.y}
                    width={n.w}
                    height={n.h}
                    rx="8"
                    fill="none"
                    stroke="hsl(var(--primary))"
                    strokeOpacity={isActive ? 0.34 : 0}
                    strokeWidth={isActive ? 7 : 0}
                  />
                  <rect
                    x={n.x}
                    y={n.y}
                    width={n.w}
                    height={n.h}
                    rx="8"
                    fill={n.fill}
                    stroke={isActive ? 'hsl(var(--primary))' : n.stroke}
                    strokeWidth={isActive ? 2.8 : 1.4}
                  />
                  <text
                    x={n.cx}
                    y={n.y + n.h / 2 + 3.5}
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight={n.kind === 'changed' || n.kind === 'symbol' ? 700 : 600}
                    className="fill-foreground"
                    style={{ fontFamily: 'inherit', pointerEvents: 'none' }}
                  >
                    {n.label.length > 30 ? `${n.label.slice(0, 29)}…` : n.label}
                  </text>
                </g>
              );
            })}
          </svg>
          {/* "+N more" affordance per column (graph is capped for readability) */}
          {model.moreChanged || model.moreSymbols || model.moreRoutes ? (
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-muted-foreground/70">
              {model.moreChanged ? <span>+{model.moreChanged} more changed</span> : null}
              {model.moreSymbols ? <span>+{model.moreSymbols} more symbols</span> : null}
              {model.moreRoutes ? <span>+{model.moreRoutes} more routes</span> : null}
            </div>
          ) : null}
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-muted-foreground/80">
            <LegendDot color="rgba(99,102,241,0.85)" label="changed" />
            <LegendDot color="rgba(139,92,246,0.85)" label="symbol" />
            <LegendDot color="rgba(14,165,233,0.85)" label="route" />
            <LegendDot color="rgba(16,185,129,0.85)" label="test" />
            <LegendDot color="rgba(245,158,11,0.85)" label="cross-repo" />
          </div>
        </div>

        {/* ── RIGHT PANE: high-value tests list (filtered by focus) — pick + Run ── */}
        <div className="p-4">
          <div className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            {/* select-all/none over the runnable VISIBLE set (incl. the +N beyond the cap) */}
            <label
              className={cn(
                'flex select-none items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-widest text-muted-foreground',
                visibleRunnableCount ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
              )}
            >
              <input
                type="checkbox"
                className="h-3.5 w-3.5 cursor-pointer accent-violet-500 disabled:cursor-not-allowed"
                disabled={!visibleRunnableCount}
                checked={allVisibleSelected}
                ref={(el) => {
                  if (el) el.indeterminate = someVisibleSelected;
                }}
                onChange={toggleAllVisible}
              />
              <FlaskConical className="h-3.5 w-3.5" /> High-value tests to run
            </label>
            <span className="font-mono text-[10.5px] text-muted-foreground/70">
              {focusNode ? `${visibleTests.length} reached` : `${tests.length} total`}
              {totalRunnable < tests.length ? (
                <span className="text-muted-foreground/50"> · {totalRunnable} runnable</span>
              ) : null}
            </span>
            {/* primary Run button — "Run all (n)" when every runnable test is picked, else "Run selected (n)" */}
            <div className="ml-auto" title={runBlockedReason || undefined}>
              <Button
                type="button"
                size="sm"
                onClick={runSelected}
                disabled={!canRun}
                className="h-7 gap-1.5 bg-violet-600 px-3 text-[12px] font-semibold text-white hover:bg-violet-600/90 disabled:opacity-50"
              >
                {triggering ? (
                  <>
                    <FlowTileIcon className="h-3.5 w-3.5 animate-spin" /> Queuing…
                  </>
                ) : (
                  <>
                    <FlaskConical className="h-3.5 w-3.5" />
                    {selectedCount > 0 && selectedCount === totalRunnable
                      ? `Run all (${selectedCount})`
                      : `Run selected (${selectedCount})`}
                  </>
                )}
              </Button>
            </div>
          </div>
          {tests.length ? (
            <div className="grid max-h-[440px] grid-cols-1 gap-1.5 overflow-auto sm:grid-cols-2 xl:grid-cols-3">
              {visibleRunnable.slice(0, TESTS_LIST_CAP).map(({ t, key, runnable, reason }) => {
                const crossRepo = reason === 'cross_repo';
                const checked = runnable && sel.has(key);
                return (
                  <div
                    key={key}
                    className={cn(
                      'flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[12px]',
                      checked ? 'border-violet-400/50 bg-violet-500/[0.07]' : 'bg-muted/40',
                      !runnable && 'opacity-70'
                    )}
                  >
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-violet-500 disabled:cursor-not-allowed"
                      checked={checked}
                      disabled={!runnable}
                      title={
                        crossRepo
                          ? 'Cross-repo — needs its own PR to run'
                          : !runnable
                            ? 'Not auto-runnable (only vitest/go unit tests run here)'
                            : undefined
                      }
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggleRow(key, runnable)}
                    />
                    <FlaskConical className="h-3 w-3 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
                      {t.test_file || t.test_id}
                    </span>
                    {crossRepo ? (
                      <span
                        className="hidden shrink-0 items-center gap-1 truncate font-mono text-[10px] text-amber-600/90 dark:text-amber-400/90 sm:inline-flex"
                        title={`${t.consumer_repo} — needs its own PR`}
                      >
                        {repoShort(t.consumer_repo)} · needs its own PR
                      </span>
                    ) : !runnable ? (
                      <span
                        className="hidden shrink-0 truncate text-[10px] text-muted-foreground/60 sm:inline"
                        title="Only vitest/go unit tests run from here"
                      >
                        not auto-runnable
                      </span>
                    ) : null}
                    {t.coverage_type ? (
                      <span
                        className={cn(
                          'shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase',
                          COVERAGE_TONE[t.coverage_type] || COVERAGE_TONE.ut
                        )}
                      >
                        {t.coverage_type}
                      </span>
                    ) : null}
                  </div>
                );
              })}
              {visibleTests.length > shownTests.length ? (
                <div className="col-span-full pt-1 text-center text-[11px] text-muted-foreground/70">
                  +{visibleTests.length - shownTests.length} more
                </div>
              ) : null}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed py-8 text-center text-[12px] text-muted-foreground">
              No covering tests indexed for this blast radius.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// The Impact tab. Renders the REAL code-intelligence blast-radius graph + tests/routes/cross-repo
// rows when the endpoint returned graph data; otherwise falls back to the flow-memory + diff file
// list (the original honest Impact view), and finally the empty state. No fabricated nodes.
function ImpactPanel({
  impactData,
  impactLoading,
  impactError,
  impactFiles,
  impactCounts,
  changeTotals,
  canReview,
  onReviewChanges,
  onOpenEditor,
}) {
  const actions = (
    <div className="mt-2.5 grid grid-cols-2 gap-2">
      <Button
        variant="outline"
        size="sm"
        disabled={!canReview || !changeTotals.count}
        onClick={onReviewChanges}
      >
        <GitCompare className="h-3.5 w-3.5" /> Review changes
      </Button>
      <Button variant="outline" size="sm" disabled={!canReview} onClick={onOpenEditor}>
        <Code2 className="h-3.5 w-3.5" /> Open editor
      </Button>
    </div>
  );

  // 1) Real engine graph — only when it returned at least one impacted file/symbol/route/test/repo.
  if (impactData?.hasGraphData) {
    const {
      repo,
      changedFiles,
      impactedFiles,
      symbols,
      routes,
      tests,
      crossRepo,
      unlinked,
      maxDepth,
    } = impactData;
    return (
      <div className="flex flex-col gap-3">
        {/* header line: blast-radius scale, sourced from the engine */}
        <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
          <FlowTileIcon className="h-3.5 w-3.5 shrink-0 text-violet-500" />
          <span>
            <b className="text-foreground">{impactedFiles.length || changedFiles.length}</b> file
            {(impactedFiles.length || changedFiles.length) === 1 ? '' : 's'} in blast radius
            {symbols.length ? (
              <>
                {' · '}
                <b className="text-foreground">{symbols.length}</b> symbol
                {symbols.length === 1 ? '' : 's'}
              </>
            ) : null}
            {tests.length ? (
              <>
                {' · '}
                <b className="text-foreground">{tests.length}</b> test
                {tests.length === 1 ? '' : 's'}
              </>
            ) : null}
          </span>
        </div>

        {/* amber banner: dependent repos that exist but aren't linked / indexed */}
        {unlinked.length ? (
          <div className="flex gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-2.5 dark:border-amber-500/40 dark:bg-amber-500/10">
            <Unlink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0">
              <div className="mb-1 text-[12px] font-bold text-amber-700 dark:text-amber-300">
                {unlinked.length} dependent repo{unlinked.length === 1 ? '' : 's'} not fully linked
              </div>
              <div className="flex flex-col gap-1">
                {unlinked.map((u) => (
                  <div key={u.repo} className="text-[11px] leading-snug text-muted-foreground">
                    <span className="font-mono text-foreground">{u.repo}</span>
                    {' — '}
                    {u.reason === 'not_indexed' ? 'not indexed' : 'not linked'}
                    {u.detail ? (
                      <span className="text-muted-foreground/80"> · {u.detail}</span>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {/* node-link blast-radius graph (changed → symbols/routes → tests + cross-repo) */}
        <BlastRadiusGraph impact={impactData} />

        {/* served-routes chip strip */}
        {routes.length ? (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              <Route className="h-3.5 w-3.5" /> Served routes ({routes.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {routes.map((r, i) => {
                const pr = parseServedRoute(r);
                return (
                  <span
                    key={`${r}-${i}`}
                    title={r}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-md border bg-card px-2 py-0.5 text-[10.5px]"
                  >
                    {pr.method ? (
                      <span className="font-mono font-bold text-sky-600 dark:text-sky-300">
                        {pr.method}
                      </span>
                    ) : null}
                    <span className="truncate font-mono text-muted-foreground">{pr.path}</span>
                  </span>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* high-value tests to run (flattened, deduped, with consumer-repo provenance) */}
        {tests.length ? (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              <FlaskConical className="h-3.5 w-3.5" /> Tests to run ({tests.length})
            </div>
            <div className="flex flex-col gap-1.5">
              {tests.map((t, i) => (
                <div
                  key={`${t.consumer_repo || ''}:${t.test_id || i}`}
                  className="flex items-center gap-2 rounded-lg border bg-muted/40 px-2.5 py-1.5 text-[12px]"
                >
                  <FlaskConical className="h-3 w-3 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
                    {t.test_file || t.test_id}
                  </span>
                  {t.consumer_repo && t.consumer_repo !== repo ? (
                    <span className="hidden shrink-0 truncate font-mono text-[10px] text-muted-foreground/70 sm:inline">
                      {repoShort(t.consumer_repo)}
                    </span>
                  ) : null}
                  {t.coverage_type ? (
                    <span
                      className={cn(
                        'shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase',
                        COVERAGE_TONE[t.coverage_type] || COVERAGE_TONE.ut
                      )}
                    >
                      {t.coverage_type}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* per-consumer-repo rows: linked badge + test count + via-routes */}
        {crossRepo.length ? (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              <Boxes className="h-3.5 w-3.5 text-violet-500" /> Cross-repo consumers (
              {crossRepo.length})
            </div>
            <div className="flex flex-col gap-2">
              {crossRepo.map((c) => (
                <div key={c.consumer_repo} className="rounded-lg border bg-card p-2.5">
                  <div className="flex items-center gap-2">
                    <Boxes className="h-3.5 w-3.5 shrink-0 text-violet-500" />
                    <span className="min-w-0 flex-1 truncate font-mono text-[12px] font-semibold text-foreground">
                      {c.consumer_repo}
                    </span>
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold',
                        c.linked
                          ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                          : 'border-amber-400/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                      )}
                    >
                      {c.linked ? <Link2 className="h-3 w-3" /> : <Unlink className="h-3 w-3" />}
                      {c.linked ? 'linked' : 'unlinked'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    <span>
                      <b className="text-foreground">{c.tests_total ?? (c.tests || []).length}</b>{' '}
                      covering test{(c.tests_total ?? (c.tests || []).length) === 1 ? '' : 's'}
                      {c.tests_truncated ? '+' : ''}
                    </span>
                    {c.risk_level ? (
                      <span
                        className={cn(
                          'rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase',
                          RISK_TONE[c.risk_level] || RISK_TONE.low
                        )}
                      >
                        {c.risk_level}
                      </span>
                    ) : null}
                    {!c.indexed ? (
                      <span className="rounded-md border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-amber-600 dark:text-amber-300">
                        not indexed
                      </span>
                    ) : null}
                  </div>
                  {(c.via_routes || []).length ? (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {c.via_routes.slice(0, 6).map((vr, i) => (
                        <span
                          key={`${vr}-${i}`}
                          title={vr}
                          className="max-w-full truncate rounded border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                        >
                          {vr}
                        </span>
                      ))}
                      {c.via_routes.length > 6 ? (
                        <span className="px-1 py-0.5 text-[10px] text-muted-foreground/70">
                          +{c.via_routes.length - 6} more
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* impacted-file list (engine-ranked, with reason + risk) */}
        {impactedFiles.length ? (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              <GitFork className="h-3.5 w-3.5" /> Impacted files
              {typeof maxDepth === 'number' ? (
                <span className="font-mono normal-case text-muted-foreground/70">
                  depth ≤ {maxDepth}
                </span>
              ) : null}
            </div>
            <div className="flex flex-col">
              {impactedFiles.map((f, i) => (
                <div
                  key={`${f.file_path}-${i}`}
                  className="flex items-center gap-2 border-b py-1.5 text-[12px] last:border-b-0"
                  title={f.reason || ''}
                >
                  <FileCode2 className="h-3 w-3 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
                    {f.file_path}
                  </span>
                  {typeof f.depth === 'number' ? (
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground/60">
                      d{f.depth}
                    </span>
                  ) : null}
                  {f.risk_level ? (
                    <span
                      className={cn(
                        'shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase',
                        RISK_TONE[f.risk_level] || RISK_TONE.low
                      )}
                    >
                      {f.risk_level}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {actions}
      </div>
    );
  }

  // 2) Loading: the first fetch is in flight and we have nothing to show yet.
  if (impactLoading && !impactData) {
    return (
      <div className="flex flex-col items-center gap-2 py-6 text-center">
        <FlowTileIcon className="h-5 w-5 animate-pulse text-muted-foreground" />
        <div className="text-[12px] text-muted-foreground">Mapping blast radius…</div>
      </div>
    );
  }

  // 3) Fallback: the engine returned no graph data (unindexed repo / no changes / not configured),
  // but the flow-memory RCA refs + diff still give us an honest implicated-file list.
  if (impactFiles.length) {
    const statusNote = impactData ? INDEX_STATUS_NOTE[impactData.status] : '';
    return (
      <div>
        <div className="mb-2.5 flex items-center gap-2 text-[12.5px] text-muted-foreground">
          <GitFork className="h-3.5 w-3.5 shrink-0" />
          <span>
            <b className="text-foreground">{impactCounts.total}</b> file
            {impactCounts.total === 1 ? '' : 's'} implicated ·{' '}
            <b className="text-foreground">{impactCounts.changed}</b> changed so far
          </span>
        </div>
        {impactError ? (
          <div className="mb-2.5 rounded-md border border-red-300/60 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">
            Blast-radius graph unavailable: {impactError}
          </div>
        ) : statusNote ? (
          <div className="mb-2.5 rounded-md border border-amber-300/60 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
            {statusNote}
          </div>
        ) : !changeTotals.count ? (
          <div className="mb-2.5 rounded-md border border-amber-300/60 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
            Root-cause area isolated — no changes pushed yet.
          </div>
        ) : null}
        <div className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          Files this fix touches
        </div>
        <div className="flex flex-col">
          {impactFiles.map((f) => (
            <div
              key={f.path}
              className="flex items-center gap-2 border-b py-1.5 text-[12px] last:border-b-0"
            >
              <FileCode2 className="h-3 w-3 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
                {f.path}
              </span>
              {f.adds != null || f.dels != null ? (
                <span className="shrink-0 font-mono text-[10.5px]">
                  <span className="font-bold text-emerald-500">+{f.adds || 0}</span>{' '}
                  <span className="font-bold text-red-500">−{f.dels || 0}</span>
                </span>
              ) : null}
              <span
                className={cn(
                  'shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold',
                  f.source === 'both'
                    ? 'border-violet-400/40 bg-violet-500/10 text-violet-600 dark:text-violet-300'
                    : f.source === 'root-cause'
                      ? 'border-amber-400/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                      : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                )}
              >
                {f.source}
              </span>
            </div>
          ))}
        </div>
        {actions}
      </div>
    );
  }

  // 4) Honest empty state.
  return (
    <div className="flex flex-col items-center gap-2 py-4 text-center">
      <GitFork className="h-5 w-5 text-muted-foreground" />
      <div className="text-[12px] font-medium text-muted-foreground">No impact mapped yet</div>
      <div className="max-w-[220px] text-[11px] text-muted-foreground">
        Impact appears as the RCA isolates the root cause and the Coder edits files.
      </div>
    </div>
  );
}

export default function PulseFlowRunDetail() {
  const { flowId, runId } = useParams();
  const navigate = useNavigate();
  const [def, setDef] = useState(null);
  const [run, setRun] = useState(null);
  const [stages, setStages] = useState([]);
  const [flowRepos, setFlowRepos] = useState([]);
  const [memory, setMemory] = useState('');
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('stages');
  const [eventsByStage, setEventsByStage] = useState({});
  const [openByKey, setOpenByKey] = useState({});
  const [changes, setChanges] = useState(null);
  const [impact, setImpact] = useState(null);
  const [impactLoading, setImpactLoading] = useState(false);
  const [impactError, setImpactError] = useState('');
  const [testSettings, setTestSettings] = useState({});
  const [fleet, setFleet] = useState(null);
  const [stageModel, setStageModel] = useState('');
  const [stopping, setStopping] = useState(false);
  const [drawer, setDrawer] = useState({ open: false, tab: 'changes' });
  // Rail mini-map selection — set by clicking a Pipeline row. Falls back to the current (last)
  // stage; without it, a completed run kept the Reviewer highlighted no matter what was clicked.
  const [focusedMode, setFocusedMode] = useState('');
  const [railTab, setRailTab] = useState('fix-run');
  const [obsTab, setObsTab] = useState('pipeline');
  const [sumOpen, setSumOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const timer = useRef(null);
  const loadSeq = useRef(0);
  // The tab panes share one scroll container — without a reset, a scrolled Memory tab leaves the
  // next tab's content clipped at a stale scroll offset.
  const paneRef = useRef(null);
  useEffect(() => {
    if (paneRef.current) paneRef.current.scrollTop = 0;
  }, [railTab, obsTab]);

  const loadRun = useCallback(async () => {
    // Sequence guard: only the LATEST call may commit. Without it a slow poll response (or a
    // response for a previous runId — the component stays mounted across run navigation) can land
    // after a newer one and regress run/stage state.
    const seq = ++loadSeq.current;
    try {
      const data = await pulseApi.flowRun(runId);
      if (seq !== loadSeq.current) return null;
      setRun(data?.run || null);
      setStages(data?.stages || []);
      setFlowRepos(Array.isArray(data?.repos) ? data.repos : []);
      setMemory(data?.memory || '');
      return data?.run?.status;
    } catch (error) {
      if (seq === loadSeq.current) toast.error(error.message || 'Failed to load flow run');
      return null;
    }
  }, [runId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [f, settingsRes, fleetRes] = await Promise.all([
          pulseApi.flow(flowId),
          pulseApi.testControlSettings().catch(() => null),
          pulseApi.fleet().catch(() => null),
        ]);
        if (!cancelled) setDef(f || null);
        if (!cancelled) {
          setTestSettings(settingsRes?.settings || {});
          setFleet(fleetRes);
        }
      } catch {
        /* definition is best-effort; the run still renders */
      }
      await loadRun();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [flowId, loadRun]);

  const isRunning = run && (run.status === 'queued' || run.status === 'running');

  useEffect(() => {
    if (!isRunning) {
      if (timer.current) window.clearInterval(timer.current);
      return undefined;
    }
    timer.current = window.setInterval(loadRun, 4000);
    return () => timer.current && window.clearInterval(timer.current);
  }, [isRunning, loadRun]);

  // Coarse ticker so live stage durations advance without re-render storms.
  useEffect(() => {
    if (!isRunning) return undefined;
    const t = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, [isRunning]);

  // The run summary is LLM-generated server-side after the run turns terminal — the regular poll
  // has stopped by then, so refetch a few times until it lands (bounded; older runs without an
  // LLM configured just stay on the static description).
  const summaryTries = useRef(0);
  useEffect(() => {
    if (!run || isRunning || run.summary || summaryTries.current >= 5) return undefined;
    const t = window.setTimeout(() => {
      summaryTries.current += 1;
      loadRun();
    }, 4000);
    return () => window.clearTimeout(t);
  }, [run, isRunning, loadRun]);

  const onStageEvents = useCallback((sessionId, events) => {
    setEventsByStage((prev) => ({ ...prev, [sessionId]: events }));
  }, []);

  const parsedMemory = useMemo(() => parseFlowMemory(memory), [memory]);
  const statsByStage = useMemo(() => {
    const out = {};
    for (const [sid, events] of Object.entries(eventsByStage)) {
      out[sid] = computeStageStats(events);
    }
    return out;
  }, [eventsByStage]);

  // Latest stage run per node (loopbacks add repeats) → mini-map statuses.
  const stageByNode = useMemo(() => {
    const m = {};
    for (const st of stages) m[st.node_id] = st;
    return m;
  }, [stages]);

  // The stage driving the rail (workspace/changes/live tags): the running one, else newest w/ session.
  const currentStage = useMemo(() => {
    const running = stages.find((s) => ACTIVE.has(String(s.status).toLowerCase()) && s.session_id);
    if (running) return running;
    const withSession = stages.filter((s) => s.session_id);
    return withSession[withSession.length - 1] || null;
  }, [stages]);

  // Changed files for the Workspace tree (read from git on the shared flow branch).
  useEffect(() => {
    const sid = currentStage?.session_id;
    if (!sid) return undefined;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await pulseApi.getChanges(sid);
        if (!cancelled) setChanges(res);
      } catch {
        /* changes are best-effort (empty before the first commit) */
      }
    };
    load();
    if (!isRunning)
      return () => {
        cancelled = true;
      };
    const t = window.setInterval(load, 20000);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, [currentStage?.session_id, isRunning]);

  // Real blast-radius from the code-intelligence engine. The endpoint is fail-open (always 200
  // with an index_status), so we fetch once the run has inputs that could yield impact — RCA
  // evidence in flow memory OR changed files in the diff — and refetch when those change (a new
  // stage completes / the diff grows). `stageSig` (count + statuses) and the changed-file count
  // form the refetch key without re-running on every poll that returns identical state.
  const rcaRefCount = useMemo(
    () => rcaEvidenceRefs(parsedMemory.rca, 40).length,
    [parsedMemory.rca]
  );
  const changedFileCount = changes?.files?.length || 0;
  const hasImpactInputs = rcaRefCount > 0 || changedFileCount > 0;
  const stageSig = useMemo(() => stages.map((s) => `${s.node_id}:${s.status}`).join('|'), [stages]);

  useEffect(() => {
    if (!runId || !hasImpactInputs) return undefined;
    let cancelled = false;
    setImpactLoading(true);
    setImpactError('');
    pulseApi
      .flowRunImpact(runId)
      .then((res) => {
        if (cancelled) return;
        setImpact(res || null);
      })
      .catch((err) => {
        if (cancelled) return;
        setImpactError(err.message || 'Failed to load impact');
      })
      .finally(() => {
        if (!cancelled) setImpactLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [runId, hasImpactInputs, changedFileCount, stageSig, rcaRefCount]);

  // UT & Coverage pane data — only when this flow run was dispatched from a test run (the backend
  // stamps run.test_run_id). One fetch per test_run_id: the originating run is terminal by the time
  // a fix flow exists, so no polling. The coverage lens is best-effort (absent on legacy runs).
  const testRunId = run?.test_run_id || '';
  const [utBundle, setUtBundle] = useState(null);
  const [utCov, setUtCov] = useState(null);
  const [utLoading, setUtLoading] = useState(false);
  const [utError, setUtError] = useState('');
  useEffect(() => {
    if (!testRunId) return undefined;
    let cancelled = false;
    setUtLoading(true);
    setUtError('');
    Promise.all([
      pulseApi.testRun(testRunId),
      pulseApi.runLens(testRunId, 'coverage').catch(() => null),
    ])
      .then(([bundle, covLens]) => {
        if (cancelled) return;
        setUtBundle(bundle || null);
        setUtCov(covLens || null);
      })
      .catch((err) => {
        if (!cancelled) setUtError(err.message || 'Failed to load test run');
      })
      .finally(() => {
        if (!cancelled) setUtLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [testRunId]);

  // Repo agent skills the orchestrator applied to this run's stages (run.skills_applied — absent
  // on runs without mapped skills). skillsByNode drives the per-stage-card chip; uniqueSkills the
  // rail Summary "Repo skills" row.
  const skillsApplied = useMemo(
    () => (Array.isArray(run?.skills_applied) ? run.skills_applied.filter((s) => s && s.slug) : []),
    [run?.skills_applied]
  );
  const skillsByNode = useMemo(() => {
    const m = {};
    for (const s of skillsApplied) if (s.node_id && !m[s.node_id]) m[s.node_id] = s;
    return m;
  }, [skillsApplied]);
  const uniqueSkills = useMemo(() => {
    const seen = new Map();
    for (const s of skillsApplied) if (!seen.has(s.slug)) seen.set(s.slug, s);
    return [...seen.values()];
  }, [skillsApplied]);

  // Model chip — recorded by pulse in the stage session's fix-output workspace metadata.
  useEffect(() => {
    const sid = currentStage?.session_id;
    if (!sid) return undefined;
    let cancelled = false;
    pulseApi
      .fix(sid)
      .then((out) => {
        if (cancelled) return;
        const ws = out?.metadata?.workspace || out?.metadata?.sandbox || {};
        if (ws.llm_model) setStageModel(ws.llm_model);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentStage?.session_id]);

  const graph = def?.graph || null;
  const graphNodes = useMemo(() => (Array.isArray(graph?.nodes) ? graph.nodes : []), [graph]);
  const graphEdges = useMemo(() => (Array.isArray(graph?.edges) ? graph.edges : []), [graph]);
  const flowPipeline = useMemo(() => buildFlowPipeline(graphNodes), [graphNodes]);
  const loopEdgeLabel = useMemo(() => buildLoopEdgeLabel(graphEdges), [graphEdges]);
  const allEvents = useMemo(() => {
    let merged = [];
    for (const events of Object.values(eventsByStage)) {
      merged = mergeTimelineEvents(merged, events);
    }
    return merged;
  }, [eventsByStage]);

  // Usage metrics use the per-stage sliced stats, NOT the session-keyed statsByStage: in one-runner
  // mode all stages share one session, so session-keyed stats collapse the run into "1 stage" (see
  // flowUsageStatsByStage). Legacy per-stage-session runs pass through unchanged.
  const usageByStage = useMemo(
    () => flowUsageStatsByStage(stages, eventsByStage),
    [stages, eventsByStage]
  );
  const totals = useMemo(() => flowTokenTotals(usageByStage), [usageByStage]);
  const contextPeak = useMemo(() => flowContextPeak(usageByStage), [usageByStage]);
  const contextFiles = useMemo(() => {
    const set = new Set();
    for (const s of Object.values(statsByStage)) (s?.filesRead || []).forEach((f) => set.add(f));
    return [...set];
  }, [statsByStage]);

  const doneCount = flowPipeline.filter((p) => stageByNode[p.mode]?.status === 'completed').length;
  const issueNumber = trailingInt(run?.trigger_url);
  const repoPRs = useMemo(
    () =>
      (flowRepos || [])
        .filter((repo) => String(repo?.pr_url || '').trim())
        .map((repo) => ({
          repo: repo.repo_full_name || repo.full_name || '',
          role: repo.role || '',
          prUrl: repo.pr_url,
          prNumber: trailingInt(repo.pr_url),
          filesChanged: Number(repo.files_changed || 0),
        })),
    [flowRepos]
  );

  // Summary strip: first sentence of the LLM summary as the headline, the rest behind "More".
  const summaryParts = useMemo(() => {
    const s = String(run?.summary || '').trim();
    if (!s) return null;
    const m = s.match(/^[\s\S]*?[.!?](?=\s|$)/);
    const head = m ? m[0] : s;
    return { head, rest: s.slice(head.length).trim() };
  }, [run?.summary]);

  // Outcome chips, derived from the flow memory (no backend dependency). In a UT fix flow the
  // coverage_verify section carries the authoritative PASS/FAIL — and the plain '## QA' heading
  // prefix-matches the UT headings too, so the generic QA chip is suppressed there to avoid a
  // duplicate chip for the same verdict.
  const outcomeChips = useMemo(() => {
    const chips = [];
    const qa = parsedMemory.coverage_verify
      ? null
      : sectionVerdict(parsedMemory.qa, 'PASS', 'FAIL');
    if (qa)
      chips.push({
        tone: qa === 'pos' ? 'ok' : 'warn',
        text: qa === 'pos' ? 'QA · PASS' : 'QA · FAIL',
      });
    const ut = sectionVerdict(parsedMemory.coverage_verify, 'PASS', 'FAIL');
    if (ut)
      chips.push({
        tone: ut === 'pos' ? 'ok' : 'warn',
        text: ut === 'pos' ? 'UT · PASS' : 'UT · FAIL',
      });
    const rev = sectionVerdict(parsedMemory.reviewer, 'APPROVE', 'REQUEST');
    if (rev)
      chips.push({
        tone: rev === 'pos' ? 'ok' : 'warn',
        text: rev === 'pos' ? 'Review · APPROVE' : 'Review · CHANGES',
      });
    if (run?.cycle_count > 0)
      chips.push({
        tone: 'muted',
        text: `↺ ${run.cycle_count} loopback${run.cycle_count > 1 ? 's' : ''}`,
      });
    return chips;
  }, [parsedMemory.qa, parsedMemory.coverage_verify, parsedMemory.reviewer, run?.cycle_count]);
  const changeTotals = useMemo(() => {
    const files = changes?.files || [];
    return {
      adds: files.reduce((n, f) => n + (f.additions || 0), 0),
      dels: files.reduce((n, f) => n + (f.deletions || 0), 0),
      count: files.length,
    };
  }, [changes]);

  // Impact panel — the fix's real blast radius, built ONLY from data already loaded: the RCA's
  // cited evidence files (root-cause area) unioned with the Coder's changed files (what shipped).
  // `source` marks each row: 'root-cause' (cited by RCA only), 'changed' (in the diff only),
  // 'both' (cited AND edited — the strongest signal). RCA refs can be path:line (symbol-level) —
  // we key the union by FILE path, but keep `cited` so the row can note the RCA pointed inside it.
  const impactFiles = useMemo(() => {
    const map = new Map();
    for (const e of rcaEvidenceRefs(parsedMemory.rca, 40)) {
      const path = e.ref.includes(':') ? e.ref.slice(0, e.ref.indexOf(':')) : e.ref;
      const row = map.get(path) || { path, source: 'root-cause', adds: null, dels: null };
      row.cited = true;
      map.set(path, row);
    }
    for (const f of changes?.files || []) {
      const existing = map.get(f.path);
      const adds = typeof f.additions === 'number' ? f.additions : null;
      const dels = typeof f.deletions === 'number' ? f.deletions : null;
      if (existing) {
        existing.source = 'both';
        existing.adds = adds;
        existing.dels = dels;
      } else {
        map.set(f.path, { path: f.path, source: 'changed', adds, dels, cited: false });
      }
    }
    // Order: cited-and-changed first (highest signal), then root-cause-only, then changed-only —
    // each group alphabetical for a stable list.
    const rank = { both: 0, 'root-cause': 1, changed: 2 };
    return [...map.values()].sort(
      (a, b) => rank[a.source] - rank[b.source] || a.path.localeCompare(b.path)
    );
  }, [parsedMemory.rca, changes]);

  const impactCounts = useMemo(() => {
    let cited = 0;
    let changed = 0;
    for (const f of impactFiles) {
      if (f.source === 'root-cause' || f.source === 'both') cited += 1;
      if (f.source === 'changed' || f.source === 'both') changed += 1;
    }
    return { total: impactFiles.length, cited, changed };
  }, [impactFiles]);

  // Real-impact rendering signals. The endpoint is fail-open, so a payload can be present yet
  // carry only an index_status (missing / not_configured / no_changes) with every array empty —
  // we render the engine's graph ONLY when it returned at least one impacted file, symbol, route,
  // test, or cross-repo consumer; otherwise we fall back to the flow-memory + diff Impact view.
  const impactData = useMemo(() => {
    if (!impact) return null;
    const impactedFiles = impact.impacted_files || [];
    const symbols = impact.matched_symbols || [];
    const routes = impact.served_routes || [];
    const tests = impact.tests || [];
    const crossRepo = impact.cross_repo_impacts || [];
    const unlinked = impact.unlinked_dependencies || [];
    const hasGraphData =
      impactedFiles.length > 0 ||
      symbols.length > 0 ||
      routes.length > 0 ||
      tests.length > 0 ||
      crossRepo.length > 0;
    return {
      status: impact.index_status || '',
      repo: impact.repo_full_name || '',
      changedFiles: impact.changed_files || [],
      changedFilesSource: impact.changed_files_source || {},
      impactedFiles,
      symbols,
      routes,
      tests,
      crossRepo,
      unlinked,
      maxDepth: impact.max_depth,
      hasGraphData,
    };
  }, [impact]);

  // Rail mini-map click → open + scroll to the stage card (prototype behavior). The mini-map is
  // keyed by MODE; stage runs and placeholders are keyed by graph NODE id — identical on the
  // built-in flow but not necessarily on custom graphs, so resolve mode → node id via the stage
  // runs first, then the graph.
  const focusStage = useCallback(
    (stageId) => {
      setFocusedMode(stageId);
      const runsOfNode = stages.filter((s) => (s.node_id || s.mode) === stageId);
      const st = runsOfNode[runsOfNode.length - 1];
      const nodeId =
        st?.node_id ||
        graphNodes.find((n) => n.id === stageId || n.mode === stageId)?.id ||
        stageId;
      const key = st?.id || `pending-${nodeId}`;
      setOpenByKey((prev) => ({ ...prev, [key]: true }));
      window.setTimeout(() => {
        document
          .getElementById(stageDomId(st || { node_id: nodeId, id: null }))
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    },
    [stages, graphNodes]
  );

  // Stop the whole RUN, not just the in-flight stage session — a session-only cancel
  // left the orchestrator free to dispatch the next stage (and the run stuck "running").
  const stopFlow = useCallback(async () => {
    if (!runId) return;
    setStopping(true);
    try {
      await pulseApi.cancelFlowRun(runId);
      toast.success('Flow run cancelled');
      await loadRun();
    } catch (error) {
      toast.error(error.message || 'Failed to stop');
    } finally {
      setStopping(false);
    }
  }, [runId, loadRun]);

  if (loading) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Loading flow run…</div>;
  }
  if (!run) {
    return (
      <div className="p-10 text-center text-sm text-muted-foreground">Flow run not found.</div>
    );
  }

  const liveStageMode = currentStage && isRunning ? currentStage.node_id || currentStage.mode : '';

  return (
    <div className="mx-auto flex min-h-full max-w-[1380px] flex-col gap-4 p-5">
      {/* ── header ── */}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/pulse')}>
          <ArrowLeft className="h-4 w-4" /> Pulse
        </Button>
        <span className="grid h-9 w-9 place-items-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
          <GitMerge className="h-[18px] w-[18px]" />
        </span>
        <div className="text-[15px] font-bold">
          {run.title?.trim() ? run.title : `Fix flow${def?.name ? `: ${def.name}` : ''}`}
        </div>
        <Badge className={RUN_TONE[run.status] || RUN_TONE.queued}>
          {isRunning && liveStageMode ? `Running · ${liveStageMode}` : run.status}
        </Badge>
        {run.pr_url ? (
          <a
            href={run.pr_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
          >
            <GitPullRequest className="h-4 w-4" /> View PR
          </a>
        ) : null}
        <div className="flex-1" />
        {isRunning ? (
          <Button
            variant="outline"
            size="sm"
            onClick={stopFlow}
            disabled={stopping || !currentStage}
          >
            <Square className="h-3.5 w-3.5 text-red-500" /> {stopping ? 'Stopping…' : 'Stop'}
          </Button>
        ) : null}
      </div>

      {/* ── meta chips (prototype meta strip; swipe row on phones) ── */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&>*]:flex-none">
        <MetaChip icon={GitMerge}>
          flow <b className="text-foreground">{def?.name || 'Auto-fix (multi-mode)'}</b>
        </MetaChip>
        {run.branch_name ? (
          <MetaChip icon={GitBranch}>
            <span className="max-w-[260px] truncate font-mono text-[11px] text-foreground">
              {run.branch_name}
            </span>
          </MetaChip>
        ) : null}
        {run.trigger_url ? (
          <a href={run.trigger_url} target="_blank" rel="noreferrer">
            <MetaChip icon={Github}>
              issue <b className="text-foreground">{issueNumber ? `#${issueNumber}` : 'link'}</b>
            </MetaChip>
          </a>
        ) : null}
        {stageModel ? (
          <MetaChip icon={Sparkles}>
            model <span className="font-mono text-[11px] text-foreground">{stageModel}</span>
          </MetaChip>
        ) : null}
        {run.created_at ? (
          <MetaChip icon={Clock}>
            started <b className="text-foreground">{relativeTime(run.created_at)}</b>
          </MetaChip>
        ) : null}
      </div>

      {run.error_message ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {run.error_message}
        </div>
      ) : null}

      {/* Hidden loaders: fetch + stream every stage session's events once for all views/panels. */}
      {stages
        .filter((s) => s.session_id)
        .map((s) => (
          <StageEventsLoader
            key={s.session_id}
            sessionId={s.session_id}
            active={ACTIVE.has(String(s.status).toLowerCase())}
            onEvents={onStageEvents}
          />
        ))}

      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_392px] xl:gap-5">
        {/* ── flow timeline column ── */}
        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 text-[13px] font-bold uppercase tracking-wide text-muted-foreground">
              <Activity className="h-4 w-4 text-primary" /> Flow timeline
              {isRunning ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold normal-case text-emerald-600 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  streaming{liveStageMode ? ` · ${liveStageMode}` : ''}
                </span>
              ) : null}
            </div>
            <Segmented options={VIEWS} value={view} onChange={setView} />
          </div>

          {view === 'stages' ? (
            <PulseFlowTimeline
              stages={stages}
              graphNodes={graphNodes}
              memory={parsedMemory}
              eventsByStage={eventsByStage}
              statsByStage={statsByStage}
              openByKey={openByKey}
              onToggle={(key, open) => setOpenByKey((prev) => ({ ...prev, [key]: open }))}
              now={now}
              skillsByNode={skillsByNode}
            />
          ) : view === 'all' ? (
            <div className="rounded-xl border bg-card p-4">
              <PulseStageConversation
                events={allEvents}
                active={Boolean(isRunning)}
                status={run.status}
              />
            </div>
          ) : view === 'blast' ? (
            <FullBlastRadius
              impactData={impactData}
              impactLoading={impactLoading}
              prUrl={run?.pr_url}
              flowRunId={run?.id}
              testSettings={testSettings}
              fleet={fleet}
            />
          ) : (
            <RawLog events={allEvents} />
          )}
        </div>

        {/* ── rail: ONE viewport-fit sticky card — summary strip → pipeline stepper → tabs.
            Below md it folds ABOVE the timeline (order-first) with the tab pane height capped. ── */}
        <aside className="order-first flex min-w-0 flex-col md:order-none md:sticky md:top-4">
          <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="flex items-center gap-2 border-b px-3.5 py-2.5 text-[12px] font-bold uppercase tracking-wide text-muted-foreground">
              <Compass className="h-3.5 w-3.5" /> Summary
              <Badge className={cn('ml-auto', RUN_TONE[run.status] || RUN_TONE.queued)}>
                {run.status}
              </Badge>
            </div>

            {/* summary strip: LLM headline + outcome chips; the full summary expands on More */}
            <div className="px-3.5 pt-3">
              {summaryParts ? (
                <Streamdown
                  className="prose prose-sm max-w-none dark:prose-invert [overflow-wrap:anywhere] text-[13px] font-semibold leading-snug text-foreground
                    prose-p:my-0 prose-p:text-[13px] prose-p:leading-snug
                    prose-strong:text-foreground prose-code:text-xs prose-code:font-semibold prose-code:break-all"
                >
                  {summaryParts.head}
                </Streamdown>
              ) : (
                <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                  Autonomous multi-mode <b className="text-foreground">fix</b>
                  {issueNumber ? (
                    <>
                      {' '}
                      for issue <b className="text-foreground">#{issueNumber}</b>
                    </>
                  ) : null}{' '}
                  — Architect plans, RCA isolates the root cause, the Coder implements, QA tests,
                  and the Reviewer opens the PR on APPROVE.
                </p>
              )}
              {outcomeChips.length ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {outcomeChips.map((c) => (
                    <span
                      key={c.text}
                      className={cn(
                        'inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold',
                        c.tone === 'ok'
                          ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                          : c.tone === 'warn'
                            ? 'border-amber-400/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                            : 'border-border text-muted-foreground'
                      )}
                    >
                      {c.text}
                    </span>
                  ))}
                </div>
              ) : null}
              {uniqueSkills.length ? (
                <div
                  data-testid="flow-repo-skills"
                  className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground"
                >
                  <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                    <Sparkles className="h-3 w-3 text-primary" /> Repo skills
                  </span>
                  {uniqueSkills.map((s) => (
                    <span
                      key={s.slug}
                      title={`${s.name || s.slug}${s.path ? `\n${s.path}` : ''}${
                        s.role ? `\nrole: ${s.role}` : ''
                      }`}
                      className="inline-flex max-w-full items-center gap-1 rounded-md border bg-card px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                    >
                      {s.role ? <span className="text-primary">{s.role}</span> : null}
                      <span className="truncate text-muted-foreground">{s.slug}</span>
                    </span>
                  ))}
                </div>
              ) : null}
              {sumOpen && summaryParts?.rest ? (
                <Streamdown
                  className="prose prose-sm mt-2 max-w-none dark:prose-invert [overflow-wrap:anywhere] text-[12.5px] leading-relaxed text-muted-foreground
                    prose-p:my-1.5 prose-p:text-[12.5px] prose-p:leading-relaxed
                    prose-li:my-0.5 prose-li:text-[12.5px] prose-ul:my-1.5
                    prose-strong:text-foreground prose-code:text-xs prose-code:font-semibold prose-code:break-all"
                >
                  {summaryParts.rest}
                </Streamdown>
              ) : null}
              {summaryParts?.rest ? (
                <button
                  type="button"
                  onClick={() => setSumOpen((v) => !v)}
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-500 hover:underline"
                >
                  {sumOpen ? 'Less' : 'More'}
                  <ChevronDown
                    className={cn('h-3 w-3 transition-transform', sumOpen && 'rotate-180')}
                  />
                </button>
              ) : null}
            </div>

            {run.pr_url ? (
              <a
                href={run.pr_url}
                target="_blank"
                rel="noreferrer"
                className="mx-3.5 mb-1 mt-3 flex items-center justify-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-[12.5px] font-bold text-primary hover:bg-primary/15"
              >
                <GitPullRequest className="h-3.5 w-3.5" /> View PR
                {trailingInt(run.pr_url) ? ` #${trailingInt(run.pr_url)}` : ''}
              </a>
            ) : null}
            {repoPRs.length > 1 ? (
              <div className="mx-3.5 mt-3 rounded-lg border bg-background/60 p-2.5">
                <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  <GitPullRequest className="h-3 w-3" />
                  Repository PRs
                </div>
                <div className="space-y-1.5">
                  {repoPRs.map((repo) => (
                    <a
                      key={`${repo.repo}:${repo.prUrl}`}
                      href={repo.prUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`${repo.repo || 'repository'} ${repo.role || ''} PR ${repo.prNumber || ''}${repo.filesChanged > 0 ? ` ${repo.filesChanged} file${repo.filesChanged === 1 ? '' : 's'}` : ''}`.trim()}
                      className="flex items-center gap-2 rounded-md border border-transparent px-2 py-1.5 text-xs hover:border-primary/30 hover:bg-primary/5"
                    >
                      <span
                        className="min-w-0 flex-1 truncate font-semibold text-foreground"
                        title={repo.repo}
                      >
                        {repoShort(repo.repo)}
                      </span>
                      {repo.role ? (
                        <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                          {repo.role}
                        </Badge>
                      ) : null}
                      <span className="font-mono text-[11px] text-primary">
                        {repo.prNumber ? `#${repo.prNumber}` : 'PR'}
                      </span>
                      {repo.filesChanged > 0 ? (
                        <span className="text-[11px] text-muted-foreground">
                          {repo.filesChanged} file{repo.filesChanged === 1 ? '' : 's'}
                        </span>
                      ) : null}
                    </a>
                  ))}
                </div>
              </div>
            ) : null}

            {/* pipeline stepper (horizontal miniature + loop arcs) */}
            <div className="mt-3 border-t px-3.5 pb-1 pt-3">
              <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                <span>Pipeline</span>
                <span className="font-mono normal-case">
                  {doneCount} / {flowPipeline.length} done
                  {run.cycle_count > 0
                    ? ` · ${run.cycle_count} loopback${run.cycle_count > 1 ? 's' : ''}`
                    : ''}
                </span>
              </div>
              <PulsePipelineStepper
                pipeline={flowPipeline}
                stages={stages}
                onSelect={focusStage}
                focusedMode={focusedMode || (isRunning ? currentStage?.node_id || '' : '')}
                matchKey="node_id"
                loopEdgeLabel={loopEdgeLabel}
              />
            </div>

            {/* top tabs (Fix run · Risk & Tests · Observability): one domain visible, pane
                scrolls internally — the rail never page-scrolls */}
            <div className="border-t px-2.5 pb-1.5 pt-2">
              <Segmented
                className="w-full justify-between [&>button]:flex-1 [&>button]:justify-center"
                options={RAIL_TABS}
                value={railTab}
                onChange={setRailTab}
              />
            </div>
            {/* Pane auto-fits its tab's content; the max keeps the whole rail card inside the
                viewport (long content scrolls internally — never page scroll). */}
            <div
              ref={paneRef}
              className="max-h-[320px] overflow-auto px-3.5 pb-3.5 pt-1 md:max-h-[calc(100vh-24rem)]"
            >
              {railTab === 'fix-run' ? (
                <div>
                  <div className="mb-2.5 flex items-center gap-2 text-[12.5px] text-muted-foreground">
                    <GitBranch className="h-3.5 w-3.5 shrink-0" /> branch{' '}
                    <span className="truncate font-mono text-foreground">{run.branch_name}</span>
                    {currentStage && isRunning ? (
                      <span className="ml-auto text-[11px] text-sky-500">
                        {currentStage.node_id || currentStage.mode} · live
                      </span>
                    ) : null}
                  </div>
                  {changeTotals.count > 0 ? (
                    <>
                      <div className="mb-3 ml-1 border-l-2 border-border pl-3 font-mono text-[11.5px] leading-[1.95] text-muted-foreground">
                        {changesTree(changes?.files).map(([dir, files]) => (
                          <div key={dir}>
                            <div className="text-muted-foreground/70">{dir}</div>
                            {files.map((f) => (
                              <div key={f.path} className="flex items-center gap-1.5 text-primary">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                {f.name}
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                      <div className="mb-3 font-mono text-[11.5px] text-muted-foreground">
                        <span className="font-bold text-emerald-500">+{changeTotals.adds}</span>{' '}
                        <span className="font-bold text-red-500">−{changeTotals.dels}</span> ·{' '}
                        {changeTotals.count} file{changeTotals.count === 1 ? '' : 's'} changed
                      </div>
                    </>
                  ) : (
                    <div className="mb-3 text-xs text-muted-foreground">No changes pushed yet.</div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!currentStage?.session_id}
                      onClick={() => setDrawer({ open: true, tab: 'changes' })}
                    >
                      <GitCompare className="h-3.5 w-3.5" /> Review changes
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!currentStage?.session_id}
                      onClick={() => setDrawer({ open: true, tab: 'editor' })}
                    >
                      <Code2 className="h-3.5 w-3.5" /> Open editor
                    </Button>
                  </div>
                </div>
              ) : null}

              {railTab === 'risk' ? (
                <div className="flex flex-col gap-3">
                  {/* the originating test run's verdict + coverage, when this flow fixes one */}
                  <UtCoveragePane
                    testRunId={testRunId}
                    bundle={utBundle}
                    cov={utCov}
                    loading={utLoading}
                    error={utError}
                  />
                  {/* real blast-radius counts straight off the impact payload (no risk score) */}
                  <RiskMetricStrip impactData={impactData} />
                  <ImpactPanel
                    impactData={impactData}
                    impactLoading={impactLoading}
                    impactError={impactError}
                    impactFiles={impactFiles}
                    impactCounts={impactCounts}
                    changeTotals={changeTotals}
                    canReview={Boolean(currentStage?.session_id)}
                    onReviewChanges={() => setDrawer({ open: true, tab: 'changes' })}
                    onOpenEditor={() => setDrawer({ open: true, tab: 'editor' })}
                  />
                </div>
              ) : null}

              {railTab === 'observability' ? (
                <div className="flex flex-col gap-3">
                  {/* inner pill row — Pipeline · Context · Tokens · Memory · Evidence · Raw */}
                  <div className="flex flex-wrap gap-1 rounded-lg border bg-muted/40 p-1">
                    {OBS_TABS.map((opt) => {
                      const on = opt.value === obsTab;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setObsTab(opt.value)}
                          className={cn(
                            'rounded-md px-2.5 py-1 text-[11px] font-semibold transition',
                            on
                              ? 'bg-card text-foreground shadow-sm'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {obsTab === 'pipeline' ? (
                    <div>
                      <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                        <span>Stage activity</span>
                        <span className="font-mono normal-case">
                          {doneCount} / {flowPipeline.length} done
                        </span>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        {flowPipeline.map((p) => {
                          const st = stageByNode[p.mode];
                          const status = String(st?.status || 'pending').toLowerCase();
                          const live = ACTIVE.has(status);
                          const done = status === 'completed';
                          const failed = status === 'failed';
                          return (
                            <button
                              key={p.mode}
                              type="button"
                              disabled={!st}
                              onClick={() => focusStage(p.mode)}
                              className={cn(
                                'flex items-center gap-2 rounded-lg border bg-card px-2.5 py-1.5 text-left text-[12px] transition',
                                st ? 'hover:bg-muted/50' : 'opacity-60'
                              )}
                            >
                              <span
                                className={cn(
                                  'h-2 w-2 shrink-0 rounded-full',
                                  done
                                    ? 'bg-emerald-500'
                                    : failed
                                      ? 'bg-red-500'
                                      : live
                                        ? 'animate-pulse bg-sky-500'
                                        : 'bg-muted-foreground/30'
                                )}
                              />
                              <p.Icon className={cn('h-3.5 w-3.5 shrink-0', p.tone)} />
                              <span className="min-w-0 flex-1 truncate font-semibold text-foreground">
                                {p.label}
                                <span className="ml-1.5 font-normal text-muted-foreground/70">
                                  {p.sub}
                                </span>
                              </span>
                              <span
                                className={cn(
                                  'shrink-0 font-mono text-[10px] uppercase',
                                  done
                                    ? 'text-emerald-500'
                                    : failed
                                      ? 'text-red-500'
                                      : live
                                        ? 'text-sky-500'
                                        : 'text-muted-foreground/60'
                                )}
                              >
                                {st ? status : '—'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {obsTab === 'tokens' ? (
                    <FlowMetricsPanel tab="tokens" totals={totals} stageModel={stageModel} />
                  ) : null}

                  {obsTab === 'context' ? (
                    <FlowMetricsPanel tab="context" contextPeak={contextPeak} />
                  ) : null}

                  {obsTab === 'evidence' ? (
                    <div>
                      {parsedMemory.rca ? (
                        <>
                          <div className="flex gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-2.5 dark:border-amber-500/40 dark:bg-amber-500/10">
                            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                            <div>
                              <div className="mb-1 text-[12px] font-bold text-amber-700 dark:text-amber-300">
                                Root cause
                              </div>
                              <div className="text-[12px] leading-relaxed text-muted-foreground">
                                {sectionHeadline(parsedMemory.rca, 260)}
                              </div>
                            </div>
                          </div>
                          {rcaEvidenceRefs(parsedMemory.rca).length ? (
                            <div className="mt-2">
                              {rcaEvidenceRefs(parsedMemory.rca).map((e) => (
                                <div
                                  key={e.ref}
                                  className="flex items-center gap-2 border-b py-1.5 text-[12px] last:border-b-0"
                                >
                                  <FileCode2 className="h-3 w-3 shrink-0 text-muted-foreground" />
                                  <span className="truncate font-mono text-[11px] text-muted-foreground">
                                    {e.ref}
                                  </span>
                                  <span className="ml-auto font-mono text-[10.5px] text-emerald-500">
                                    {e.kind}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </>
                      ) : (
                        <div className="flex flex-col items-center gap-2 py-4 text-center">
                          <Microscope className="h-5 w-5 text-muted-foreground" />
                          <div className="text-[12px] font-medium text-muted-foreground">
                            No root cause yet
                          </div>
                          <div className="max-w-[200px] text-[11px] text-muted-foreground">
                            The RCA stage appends the root cause to flow memory.
                          </div>
                        </div>
                      )}

                      <div className="mb-1.5 mt-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                        Context used{contextFiles.length ? ` · ${contextFiles.length} files` : ''}
                      </div>
                      {contextFiles.length ? (
                        <div className="flex flex-col">
                          {contextFiles.slice(0, 8).map((f) => (
                            <div key={f} className="flex items-center gap-2 py-1 text-[12px]">
                              <FileCode2 className="h-3 w-3 shrink-0 text-muted-foreground" />
                              <span className="min-w-0 truncate font-mono text-[11px] text-muted-foreground">
                                {f}
                              </span>
                              <span className="ml-auto font-mono text-[10.5px] text-muted-foreground/70">
                                read
                              </span>
                            </div>
                          ))}
                          <div className="flex items-center gap-2 py-1 text-[12px]">
                            <NotebookPen className="h-3 w-3 shrink-0 text-muted-foreground" />
                            <span className="font-mono text-[11px] text-muted-foreground">
                              .pulse/flow-memory.md
                            </span>
                            <span className="ml-auto font-mono text-[10.5px] text-primary">
                              shared
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="py-1 text-xs text-muted-foreground">No files read yet.</div>
                      )}
                    </div>
                  ) : null}

                  {obsTab === 'memory' ? (
                    memory ? (
                      <MemoryDoc doc={memory} />
                    ) : (
                      <div className="py-1 text-xs text-muted-foreground">
                        No findings recorded yet.
                      </div>
                    )
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </aside>
      </div>

      <PulseWorkspaceDrawer
        open={drawer.open}
        onClose={() => setDrawer((d) => ({ ...d, open: false }))}
        sessionId={currentStage?.session_id}
        branch={run.branch_name}
        state={
          currentStage && ACTIVE.has(String(currentStage.status).toLowerCase()) ? 'ready' : 'paused'
        }
        initialTab={drawer.tab}
        workspacePath={
          currentStage?.session_id
            ? `/api/v1/pulse/sessions/${encodeURIComponent(currentStage.session_id)}/ide/`
            : undefined
        }
        label="flow workspace"
      />
    </div>
  );
}
