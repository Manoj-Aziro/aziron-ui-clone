import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  Clock3,
  Filter,
  Flame,
  GaugeCircle,
  GitBranch,
  GitFork,
  GitPullRequest,
  Link2,
  ListTree,
  MinusCircle,
  Network,
  Play,
  Radar,
  RefreshCcw,
  ScanSearch,
  Scale,
  Server,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Square,
  Target,
  TestTube2,
  Unlink,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FlowTileIcon } from '@/components/icons/flow-tile-icon';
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

const PULSE_TABLE_SCROLL = 'max-h-[min(56vh,34rem)] overflow-auto';
const PULSE_TABLE_HEAD =
  'sticky top-0 z-10 bg-muted/70 text-xs uppercase text-muted-foreground shadow-[0_1px_0_hsl(var(--border)),0_8px_18px_-18px_hsl(var(--foreground))] backdrop-blur supports-[backdrop-filter]:bg-muted/80';

const ACTIVE = new Set(['queued', 'running']);
const TERMINAL = new Set(['completed', 'failed', 'cancelled', 'blocked']);

const DETAIL_SECTIONS = [
  { id: 'summary', label: 'Summary', Icon: Activity },
  { id: 'signalchain', label: 'SignalChain', Icon: GitFork },
  { id: 'blast-radius', label: 'Blast radius', Icon: Network },
  { id: 'wall-clock', label: 'Wall clock', Icon: ListTree },
  { id: 'attestation', label: 'Attestation', Icon: BadgeCheck },
];

// Builtin / stdlib call targets that dominate the raw edge list as pure noise (e.g.
// "main_with_db.go → append" ×N). The change-graph lens returns 6k+ edges, mostly these.
// We collapse them out of the "hot callees" surface — mirrors the /tmp/pulse-recon condense logic.
const EDGE_BUILTINS = new Set([
  'Add',
  'Any',
  'append',
  'make',
  'len',
  'cap',
  'new',
  'panic',
  'recover',
  'print',
  'println',
  'delete',
  'copy',
  'close',
  'String',
  'Error',
  'Errorf',
  'Sprintf',
  'Printf',
  'Println',
  'Atoi',
  'Background',
  'Sprint',
  'Fprintf',
  'TrimSpace',
  'Marshal',
  'Unmarshal',
  'Now',
  'Itoa',
  'Join',
  'Split',
  'Contains',
  'HasPrefix',
  'HasSuffix',
  'ToLower',
  'ToUpper',
  'TODO',
  'Wrap',
  'Wrapf',
]);

// denoiseEdges turns the raw change-graph edges[] (rows of {edge:"from → to"}) into a compact,
// human-readable summary instead of a 6,181-row dump. We:
//   - parse each edge on ' → ' into [from, to];
//   - dedupe distinct (from,to) pairs;
//   - count out-edges per caller and in-edges per non-builtin callee;
//   - surface the top callers + top callees and the distinct/total counts.
// All counts are derived from the deduped pair set so a caller that hits `append` 400× counts once.
function denoiseEdges(edges) {
  const empty = { total: 0, distinct: 0, callers: [], callees: [] };
  if (!Array.isArray(edges) || !edges.length) return empty;
  const seen = new Set();
  const outByCaller = new Map();
  const inByCallee = new Map();
  let total = 0;
  for (const row of edges) {
    const raw = row?.edge;
    if (typeof raw !== 'string') continue;
    total += 1;
    const parts = raw.split(' → ');
    if (parts.length < 2) continue;
    const from = parts[0].trim();
    const to = parts.slice(1).join(' → ').trim();
    if (!from || !to) continue;
    const pair = `${from}\0${to}`;
    if (seen.has(pair)) continue;
    seen.add(pair);
    outByCaller.set(from, (outByCaller.get(from) || 0) + 1);
    if (!EDGE_BUILTINS.has(to)) {
      inByCallee.set(to, (inByCallee.get(to) || 0) + 1);
    }
  }
  const callers = [...outByCaller.entries()]
    .map(([file, out_edges]) => ({ file, out_edges }))
    .sort((a, b) => b.out_edges - a.out_edges)
    .slice(0, 8);
  const callees = [...inByCallee.entries()]
    .map(([ref, in_edges]) => ({ ref, in_edges }))
    .sort((a, b) => b.in_edges - a.in_edges)
    .slice(0, 18);
  return { total, distinct: seen.size, callers, callees };
}

const baseName = (path) =>
  String(path || '')
    .split('/')
    .pop() || String(path || '');

const lower = (value) => String(value || '').toLowerCase();

function firstNumber(...values) {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return null;
}

function knownVerdict(value) {
  const v = lower(value);
  return v && v !== 'unknown' ? v : '';
}

function deriveDisplayVerdict(run, report = {}, signal = {}, metrics = {}) {
  const stored = knownVerdict(run?.verdict);
  // An all-cached "pass" executed nothing — it is a distinct display state, not the same green PASS
  // as a run that actually executed tests. report_source=all_cached is the backend's explicit marker;
  // the executed/cached fallback covers legacy runs that predate it.
  const allCached =
    lower(report?.report_source) === 'all_cached' ||
    (firstNumber(metrics.executed, report.executed) === 0 &&
      (firstNumber(metrics.cached, report.cached) || 0) > 0 &&
      TERMINAL.has(lower(run?.status)));
  if (stored === 'pass' && allCached) return 'all_cached';
  if (stored) return stored;

  const reported = knownVerdict(report?.verdict);
  if (reported === 'pass' && allCached) return 'all_cached';
  if (reported) return reported;

  const signaled = knownVerdict(signal?.verdict);
  if (signaled) return signaled;

  const status = lower(run?.status);
  if (!TERMINAL.has(status)) return lower(run?.verdict) || 'pending';
  if (status === 'failed') return 'failed';
  if (status === 'blocked') return 'blocked_infra';
  if (status === 'cancelled') return 'cancelled';

  const failed = firstNumber(
    metrics.failed,
    report.failed,
    report.real_failures_total,
    report.real_failures,
    report.change_induced_failures
  );
  if (failed && failed > 0) return 'fail_real';

  if (run?.selection_mode === 'dry_run' || report.report_source === 'selection_dry_run') {
    return 'selection_only';
  }

  const executed = firstNumber(metrics.executed, report.executed);
  const passed = firstNumber(metrics.passed, report.passed);
  const selected = firstNumber(metrics.selected, report.selected);
  const candidates = firstNumber(
    metrics.totalCandidates,
    report.total_candidates,
    report.total_candidates_ranked
  );

  if (executed === 0 && (failed == null || failed === 0)) {
    return allCached ? 'all_cached' : 'pass';
  }
  if (
    executed != null &&
    passed != null &&
    passed === executed &&
    (failed == null || failed === 0)
  ) {
    return 'pass';
  }
  if (selected === 0 && candidates === 0 && (failed == null || failed === 0)) return 'pass';

  return lower(run?.verdict) || 'unknown';
}

// Verdict presenter — test-run verdicts (pass / fail_real / fail_flaky / ...) are distinct from the
// PR-review verdicts in format.js, so we map them locally. Derived terminal verdicts avoid showing raw
// "unknown" for completed zero-failure runs whose stored row predates final-verdict backfills.
function verdictView(verdict) {
  const v = lower(verdict);
  if (v === 'pass' || v === 'pass_clean' || v === 'clean') {
    return {
      label: 'PASS',
      Icon: ShieldCheck,
      accent: 'text-emerald-600',
      iconWrap: 'border-emerald-200 bg-emerald-50',
      banner:
        'radial-gradient(120% 130% at 0% 0%, #ecfdf5 0%, transparent 46%), radial-gradient(120% 130% at 100% 0%, #f3f5fd 0%, transparent 42%), #fff',
    };
  }
  if (v === 'all_cached') {
    // A pass with ZERO execution: everything was reused from prior green runs. Distinct from PASS so
    // an "all green" banner never implies tests ran when none did.
    return {
      label: 'PASS · ALL CACHED',
      Icon: ShieldCheck,
      accent: 'text-sky-600',
      iconWrap: 'border-sky-200 bg-sky-50',
      banner:
        'radial-gradient(120% 130% at 0% 0%, #f0f9ff 0%, transparent 46%), radial-gradient(120% 130% at 100% 0%, #f3f5fd 0%, transparent 42%), #fff',
    };
  }
  if (v === 'selection_only') {
    return {
      label: 'SELECTION ONLY',
      Icon: Filter,
      accent: 'text-blue-600',
      iconWrap: 'border-blue-200 bg-blue-50',
      banner:
        'radial-gradient(120% 130% at 0% 0%, #eff6ff 0%, transparent 46%), radial-gradient(120% 130% at 100% 0%, #f3f5fd 0%, transparent 42%), #fff',
    };
  }
  if (v.startsWith('blocked')) {
    return {
      label:
        v === 'blocked_infra'
          ? 'BLOCKED · INFRA'
          : v === 'blocked_low_confidence'
            ? 'BLOCKED · LOW CONFIDENCE'
            : 'BLOCKED',
      Icon: ShieldAlert,
      accent: 'text-amber-600',
      iconWrap: 'border-amber-200 bg-amber-50',
      banner:
        'radial-gradient(120% 130% at 0% 0%, #fffbeb 0%, transparent 46%), radial-gradient(120% 130% at 100% 0%, #f3f5fd 0%, transparent 42%), #fff',
    };
  }
  if (v.startsWith('fail')) {
    const flaky = v.includes('flak');
    return {
      label: flaky ? 'FAIL · FLAKE' : v === 'fail_real' ? 'FAIL · REAL' : 'FAIL',
      Icon: ShieldAlert,
      accent: 'text-rose-600',
      iconWrap: 'border-rose-200 bg-rose-50',
      banner:
        'radial-gradient(120% 130% at 0% 0%, #fff5f6 0%, transparent 46%), radial-gradient(120% 130% at 100% 0%, #f3f5fd 0%, transparent 42%), #fff',
    };
  }
  if (v === 'cancelled') {
    return {
      label: 'CANCELLED',
      Icon: MinusCircle,
      accent: 'text-slate-600',
      iconWrap: 'border-slate-200 bg-slate-50',
      banner: '#fff',
    };
  }
  return {
    label: (verdict || 'pending').toUpperCase(),
    Icon: CircleDashed,
    accent: 'text-slate-600',
    iconWrap: 'border-slate-200 bg-slate-50',
    banner: '#fff',
  };
}

// Short human reason for the attestation state, from the backend's attestation_mode (recorded by the
// finalizer/orchestrator). Distinguishes "the Auditor audited and declined" from "attestation merely
// defaulted because nothing ran / no LLM" — states the old binary badge collapsed into one.
function attestationModeLabel(mode, attested) {
  switch (String(mode || '').toLowerCase()) {
    case 'llm':
      return attested ? 'auditor recall guard passed' : 'auditor declined — recall gaps';
    case 'no_llm_default':
      return 'defaulted — auditor LLM disabled';
    case 'llm_unavailable':
      return 'defaulted — auditor unavailable';
    case 'all_cached_reuse':
      return 'nothing executed — cache reuse';
    case 'not_run':
      return 'nothing executed — selection unsound';
    case 'skipped_blocked_infra':
      return 'infra-blocked — nothing to audit';
    default:
      return '';
  }
}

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

function Kpi({ icon: Icon, label, value, sub, accent = 'text-primary', rule, tone }) {
  return (
    <div className={cn('relative overflow-hidden rounded-xl border bg-card p-3.5 shadow-sm', tone)}>
      <span
        className={cn(
          'absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full',
          rule || 'bg-primary'
        )}
      />
      <div className="flex items-center gap-1.5 pl-2 text-[11px] font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className={cn('pl-2 font-mono text-[26px] font-black leading-tight', accent)}>
        {value}
      </div>
      {sub ? <div className="pl-2 text-[10.5px] text-muted-foreground">{sub}</div> : null}
    </div>
  );
}

const LENS_TILES = [
  { key: 'change-graph', label: 'Change graph', icon: GitBranch, to: 'change-graph' },
  { key: 'signalchain', label: 'SignalChain', icon: GitFork, to: 'signalchain' },
  { key: 'selection', label: 'Selection', icon: Filter, to: 'selection' },
  { key: 'coverage', label: 'Coverage', icon: Target, to: 'coverage' },
  { key: 'risk', label: 'Risk model', icon: BrainCircuit, to: 'risk-model' },
];

// The 5 SignalChain agents, in pipeline order. role/sub are static identity; everything else
// (model, status, summary, duration) is bound from the signalchain lens tiers[] at render time.
const SIGNALCHAIN_AGENTS = [
  { key: 'impact', label: 'Impact Analyst', Icon: ScanSearch, tint: 'bg-blue-50 text-primary' },
  { key: 'risk', label: 'Risk Oracle', Icon: GaugeCircle, tint: 'bg-amber-50 text-amber-600' },
  { key: 'selector', label: 'Selector', Icon: GitFork, tint: 'bg-blue-50 text-primary' },
  { key: 'flake', label: 'Flake Judge', Icon: Scale, tint: 'bg-rose-50 text-rose-600' },
  { key: 'auditor', label: 'Auditor', Icon: ShieldX, tint: 'bg-amber-50 text-amber-600' },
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

// auditorDetail pulls the Auditor's verdict-driving evidence out of its tier — the recall escapes
// (uncovered impacted files) and the attestation state — for the spotlight panel. It prefers the
// structured stage metadata and falls back to parsing the summary sentence ("…covering test are
// <file>, <file>, …."), so it works on runs that predate the structured fields. Returns null when
// there is no auditor tier yet (the run is still upstream of the Auditor).
function auditorDetail(tiers) {
  const list = tiers || [];
  const t = list.find((x) => x?.key === 'auditor' || x?.stage_key === 'auditor') || list[4];
  if (!t) return null;
  const meta = t.metadata || {};
  let files = Array.isArray(meta.uncovered_impacted_files)
    ? meta.uncovered_impacted_files.filter((f) => typeof f === 'string' && f)
    : [];
  if (!files.length && typeof t.summary === 'string') {
    const m = t.summary.match(/covering test (?:is|are)\s+(.+?)\.?\s*$/i);
    if (m)
      files = m[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
  }
  const escapes = typeof meta.escapes === 'number' ? meta.escapes : files.length;
  const status = String(t.status || '').toLowerCase();
  return {
    tier: t,
    files,
    escapes,
    attested: Boolean(meta.attested),
    mode: String(meta.attestation_mode || '').toLowerCase(),
    status,
    skipped: status === 'skipped',
    note: String(meta.recall_note || '').trim(),
  };
}

// SignalChain stepper — a compact glance strip of all five agents (each with its own one-line metric)
// plus a spotlight panel that leads with the verdict-driving Auditor: its recall escapes as file tags
// when it declined, or the clean attestation when it signed. Moving the Auditor's variable-length file
// list out of an equal grid cell (where 12+ files blew the row height out) into a dedicated band keeps
// every agent scannable and foregrounds why the run halted. This supersedes the standalone "Audit
// findings" panel — the recall escapes now live here, beside the agents that produced them.
function SignalChainStepper({ sig }) {
  const tiers = sig?.tiers || [];
  const verdict = String(sig?.verdict || '').toLowerCase();
  const ran = llmTiersRan(sig);
  // Primary model: every tier currently runs claude-sonnet-4-6 — surface the first non-empty.
  const model = tiers.find((t) => t?.model)?.model || '';
  const halted = verdict.startsWith('fail') || verdict === 'blocked';
  const aud = auditorDetail(tiers);
  const [showAllEscapes, setShowAllEscapes] = useState(false);
  const ESCAPE_PREVIEW = 10;

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FlowTileIcon className="h-4 w-4 text-indigo-500" />
          <h2 className="text-[15px] font-bold">SignalChain</h2>
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-600">
            {tiers.length || SIGNALCHAIN_AGENTS.length} agents
            {model ? ` · ${model}` : ''}
          </span>
          {tiers.length ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              {ran}/{tiers.length} ran
            </span>
          ) : null}
        </div>
        {halted ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-600">
            <ShieldX className="h-3 w-3" />
            halted at Auditor · unsigned
          </span>
        ) : sig?.attested && String(sig?.attestation_mode || 'llm').toLowerCase() === 'llm' ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-600">
            <ShieldCheck className="h-3 w-3" />
            signed · attested
          </span>
        ) : sig?.attested ? (
          // Attestation defaulted (auditor never audited: LLM unavailable/disabled, cache reuse…) —
          // a green "signed · attested" beside "0/5 ran" reads as a contradiction. Amber + the
          // mode-specific reason keeps the header honest.
          <span
            className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-600"
            title={attestationModeLabel(sig?.attestation_mode, true)}
          >
            <ShieldCheck className="h-3 w-3" />
            attestation defaulted
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-5">
        {SIGNALCHAIN_AGENTS.map((agent, idx) => {
          const tier = tiers[idx] || {};
          const status = String(tier.status || 'pending').toLowerCase();
          const isLast = idx === SIGNALCHAIN_AGENTS.length - 1;
          const auditorHeld = isLast && halted;
          let StatusIcon = Clock3;
          let statusColor = 'text-slate-400';
          if (auditorHeld) {
            StatusIcon = MinusCircle;
            statusColor = 'text-amber-500';
          } else if (agent.key === 'flake' && halted) {
            StatusIcon = AlertCircle;
            statusColor = 'text-rose-500';
          } else if (status === 'completed') {
            StatusIcon = CheckCircle2;
            statusColor = 'text-emerald-500';
          } else if (status === 'running') {
            StatusIcon = CircleDashed;
            statusColor = 'text-sky-500';
          } else if (status === 'failed') {
            StatusIcon = XCircle;
            statusColor = 'text-rose-500';
          } else if (status === 'skipped') {
            // A deliberate no-op (fail-open LLM skip, nothing to execute) — not "still waiting".
            StatusIcon = MinusCircle;
            statusColor = 'text-slate-400';
          } else if (status === 'blocked') {
            StatusIcon = ShieldAlert;
            statusColor = 'text-amber-500';
          }
          const dur =
            typeof tier.duration_ms === 'number'
              ? tier.duration_ms >= 1000
                ? `${(tier.duration_ms / 1000).toFixed(1)}s`
                : `${tier.duration_ms}ms`
              : '';
          // The meta line must never dress a skipped tier in the chain's model: an agent that never
          // dispatched shows "skipped · not dispatched" (the old fallback rendered "gpt-5.4 · ruled"
          // for agents that never ran). Deterministic tiers (Selector) are labeled as such.
          const meta = tier.deterministic
            ? ['deterministic', dur].filter(Boolean).join(' · ')
            : status === 'skipped'
              ? ['skipped', tier.model ? `${tier.model} unavailable` : 'not dispatched']
                  .filter(Boolean)
                  .join(' · ')
              : [tier.model || (status === 'pending' ? 'pending' : ''), dur]
                  .filter(Boolean)
                  .join(' · ') || 'pending';
          // The Auditor's own summary can be a long recall-escape file dump; in the strip it shows a
          // short verdict line (the files live in the spotlight band below), while every other agent
          // keeps its one-line summary. Clamped in render so no card ever grows the row.
          const cardSummary =
            agent.key === 'auditor' && aud
              ? aud.skipped
                ? tier.summary || 'not dispatched'
                : aud.attested
                  ? 'attested — recall clean'
                  : `declined · ${aud.escapes} recall escape${aud.escapes === 1 ? '' : 's'}`
              : tier.summary || tier.role || 'Waiting…';
          return (
            <div
              key={agent.key}
              className={cn(
                'rounded-xl border p-3',
                auditorHeld ? 'border-amber-200 bg-amber-50' : 'bg-card'
              )}
            >
              <div className="flex items-center justify-between">
                <span className={cn('grid h-7 w-7 place-items-center rounded-lg', agent.tint)}>
                  <agent.Icon className="h-4 w-4" />
                </span>
                <StatusIcon
                  className={cn(
                    'h-4 w-4',
                    statusColor,
                    status === 'running' && !auditorHeld && 'animate-spin'
                  )}
                />
              </div>
              <div className="mt-2 text-[13px] font-bold">{agent.label}</div>
              <div className="font-mono text-[10px] text-muted-foreground">{meta}</div>
              <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                {cardSummary}
              </p>
            </div>
          );
        })}
      </div>

      {aud && !aud.skipped ? (
        <div
          className={cn(
            'mt-3 rounded-xl border p-3.5',
            aud.attested ? 'border-emerald-200 bg-emerald-50/60' : 'border-amber-200 bg-amber-50/60'
          )}
        >
          <div className="flex items-center gap-2">
            {aud.attested ? (
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            ) : (
              <ShieldX className="h-4 w-4 text-amber-600" />
            )}
            <span className="text-[13px] font-bold">
              {aud.attested
                ? 'Auditor signed the run — recall clean'
                : 'Auditor halted the chain — unsigned'}
            </span>
            <span className="ml-auto font-mono text-[10px] text-muted-foreground">
              {[aud.tier.model, aud.escapes ? `${aud.escapes} escapes` : '']
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
          {!aud.attested && aud.files.length ? (
            <>
              <p className="mt-1.5 text-[11.5px] leading-snug text-muted-foreground">
                {aud.escapes} changed file{aud.escapes === 1 ? '' : 's'} reached the diff with no
                dedicated covering test.
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(showAllEscapes ? aud.files : aud.files.slice(0, ESCAPE_PREVIEW)).map((f) => (
                  <span
                    key={f}
                    className="rounded-md bg-amber-100 px-2 py-0.5 font-mono text-[10px] text-amber-700"
                    title={f}
                  >
                    {f.split('/').pop()}
                  </span>
                ))}
                {aud.files.length > ESCAPE_PREVIEW ? (
                  <button
                    type="button"
                    onClick={() => setShowAllEscapes((v) => !v)}
                    className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 hover:bg-amber-100"
                  >
                    {showAllEscapes ? 'show fewer' : `+${aud.files.length - ESCAPE_PREVIEW} more`}
                  </button>
                ) : null}
              </div>
            </>
          ) : !aud.attested && aud.note ? (
            <p className="mt-1.5 text-[11.5px] leading-snug text-muted-foreground">{aud.note}</p>
          ) : aud.attested ? (
            <p className="mt-1.5 text-[11.5px] leading-snug text-muted-foreground">
              Every impacted file has covering tests — the Auditor signed the report.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// BlastRadiusMini — a compact, self-contained blast-radius summary built from the de-noised
// change-graph edges. Intentionally NOT importing the full ChangeGraph views (owned by a sibling
// page); this is a small "top callers / hot callees" preview with a deep-link to the full lens.
function BlastRadiusMini({ graph, denoise, runId }) {
  const callers = denoise.callers.slice(0, 6);
  const callees = denoise.callees.slice(0, 8);
  const maxOut = callers[0]?.out_edges || 1;
  const maxIn = callees[0]?.in_edges || 1;
  const crossRepo = (graph?.cross_repo_impacts || []).filter((c) => !c.linked);

  return (
    <div className="rounded-xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-primary" />
          <h3 className="text-[14px] font-bold">Blast radius</h3>
        </div>
        <span className="inline-flex items-center rounded-full border bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          de-noised · {denoise.distinct.toLocaleString()} distinct of{' '}
          {denoise.total.toLocaleString()} · builtins collapsed
        </span>
      </div>
      <div className="grid gap-4 p-4 md:grid-cols-2">
        <div>
          <div className="mb-2 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
            Top changed callers
          </div>
          <div className="space-y-1.5">
            {callers.length ? (
              callers.map((c) => (
                <div key={c.file} className="flex items-center gap-2">
                  <span
                    className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground"
                    title={c.file}
                  >
                    {c.file}
                  </span>
                  <div className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.round((c.out_edges / maxOut) * 100)}%` }}
                    />
                  </div>
                  <span className="w-12 shrink-0 text-right font-mono text-[10.5px] text-muted-foreground">
                    {c.out_edges.toLocaleString()}
                  </span>
                </div>
              ))
            ) : (
              <div className="text-[11px] text-muted-foreground">No edges resolved.</div>
            )}
          </div>
        </div>
        <div>
          <div className="mb-2 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
            Hot callees (builtins removed)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {callees.length ? (
              callees.map((c) => (
                <span
                  key={c.ref}
                  className="inline-flex items-center gap-1 rounded-md border bg-muted/30 px-1.5 py-0.5 font-mono text-[10.5px]"
                  title={`${c.ref} · ${c.in_edges} callers`}
                >
                  <span className="text-foreground">{c.ref}</span>
                  <span
                    className="text-muted-foreground"
                    style={{ opacity: 0.5 + 0.5 * (c.in_edges / maxIn) }}
                  >
                    {c.in_edges}
                  </span>
                </span>
              ))
            ) : (
              <div className="text-[11px] text-muted-foreground">No non-builtin callees.</div>
            )}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5">
        <span className="text-[10.5px] text-muted-foreground">
          {graph?.served_routes?.length ?? graph?.served_routes ?? 0} served routes ·{' '}
          {graph?.impacted_services?.length ?? 0} impacted services
          {crossRepo.length ? (
            <span className="ml-1 font-semibold text-rose-600">
              · {crossRepo.length} cross-repo blind spot{crossRepo.length === 1 ? '' : 's'}
            </span>
          ) : null}
        </span>
        <Link
          to={`/pulse/change-graph?run=${runId}`}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
        >
          View blast radius
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

const TL_TONE = {
  info: { dot: 'border-primary', icon: 'text-primary' },
  ok: { dot: 'border-emerald-400', icon: 'text-emerald-500' },
  warn: { dot: 'border-amber-400', icon: 'text-amber-500' },
  bad: { dot: 'border-rose-400', icon: 'text-rose-500' },
  pending: { dot: 'border-slate-300', icon: 'text-slate-400' },
};

// Map a backend stage status to a timeline tone + glyph. Derived from bundle.stages[].
function stageTimelineTone(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'completed') return { tone: 'ok', Icon: CheckCircle2 };
  if (s === 'failed') return { tone: 'bad', Icon: XCircle };
  if (s === 'running') return { tone: 'info', Icon: CircleDashed };
  if (s === 'blocked') return { tone: 'warn', Icon: ShieldAlert };
  // skipped is a deliberate no-op (e.g. "nothing to execute"), not a stuck pending stage.
  if (s === 'skipped' || s === 'cancelled') return { tone: 'pending', Icon: MinusCircle };
  return { tone: 'pending', Icon: Clock3 };
}

// Vertical event timeline from bundle.stages[] — the prototype's "Run timeline" rail.
function RunTimeline({ stages }) {
  if (!stages.length) {
    return (
      <div className="rounded-xl border bg-muted/20 p-5 text-sm text-muted-foreground">
        No stage events yet — the timeline fills in as the run progresses.
      </div>
    );
  }
  return (
    <div className="relative pl-7">
      <span className="absolute bottom-2 left-[9px] top-1.5 w-0.5 bg-border" aria-hidden />
      {stages.map((stage, idx) => {
        const { tone, Icon } = stageTimelineTone(stage.status);
        const t = TL_TONE[tone] || TL_TONE.pending;
        const dur =
          typeof stage.duration_ms === 'number' && stage.duration_ms > 0
            ? stage.duration_ms >= 1000
              ? `${(stage.duration_ms / 1000).toFixed(1)}s`
              : `${stage.duration_ms}ms`
            : '';
        return (
          <div
            key={stage.stage_key || stage.id || idx}
            className={cn('relative', idx === stages.length - 1 ? 'pb-0.5' : 'pb-4')}
          >
            <span
              className={cn(
                'absolute -left-7 top-0.5 grid h-5 w-5 place-items-center rounded-full border-2 bg-card',
                t.dot
              )}
            >
              <Icon
                className={cn('h-3 w-3', t.icon, stage.status === 'running' && 'animate-spin')}
              />
            </span>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[13px] font-semibold">{stage.title || stage.stage_key}</div>
              {dur ? (
                <span className="font-mono text-[10.5px] text-muted-foreground">{dur}</span>
              ) : null}
            </div>
            {stage.summary ? (
              <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
                {stage.summary}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

// LensSpine — the deep-link lens nav. Summary numbers come from the signalchain + selection +
// coverage lens slices (already fetched by the page and passed down; the flake/risk tiles stay
// deep links). Kept as a horizontal pill rail at the top of the lens body.
function LensNav({ runId, sig, sel, cov }) {
  const value = (key) => {
    if (key === 'change-graph') return 'graph';
    if (key === 'signalchain') {
      const tiers = sig?.tiers || [];
      // Report tiers that actually ran an LLM (from signal_memory), not the pipeline 'completed'
      // status the backend stamps on every stage — see llmTiersRan.
      return tiers.length ? `${llmTiersRan(sig)}/${tiers.length} ran` : '—';
    }
    if (key === 'selection') return sel ? `${sel.selected ?? 0} / ${sel.total_unit ?? 0}` : '—';
    if (key === 'coverage') {
      // diff_coverage is only meaningful once at least one changed file was measured.
      const measured = cov?.changed_files_measured ?? 0;
      if (cov && measured > 0 && cov.diff_coverage_source && cov.diff_coverage_source !== 'none') {
        return `${Number(cov.diff_coverage ?? 0).toFixed(1)}% diff`;
      }
      return 'view';
    }
    if (key === 'risk') return sig?.verdict && sig.verdict !== 'unknown' ? sig.verdict : 'view';
    return 'view';
  };
  return (
    <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-5">
      {LENS_TILES.map(({ key, label, icon: Icon, to }) => (
        <Link
          key={key}
          to={`/pulse/${to}?run=${runId}`}
          className="group rounded-xl border bg-card p-3 shadow-sm transition hover:border-primary/50 hover:shadow"
        >
          <div className="flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">
            <span className="grid h-6 w-6 place-items-center rounded-lg bg-primary/10 text-primary">
              <Icon className="h-3.5 w-3.5" />
            </span>
            {label}
          </div>
          <div className="mt-1.5 text-[15px] font-bold tracking-tight">{value(key)}</div>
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
  const [loadError, setLoadError] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  const [feedbackState, setFeedbackState] = useState('');
  const [activeSection, setActiveSection] = useState('summary');
  // Command-center lenses, fetched at page level (hero + KPIs + stepper + blast all read them).
  const [sig, setSig] = useState(null);
  const [sel, setSel] = useState(null);
  const [graph, setGraph] = useState(null);
  const [cov, setCov] = useState(null);
  const timerRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setLoadError(null);
      const data = await pulseApi.testRun(runId);
      setBundle(data || null);
      return data?.run?.status;
    } catch (error) {
      setLoadError(error);
      setBundle(null);
      toast.error(error.message || 'Failed to load run');
      return null;
    } finally {
      setLoading(false);
    }
  }, [runId]);

  // Lens panels (signalchain agents, selection, change-graph, coverage) populate progressively as the
  // pipeline runs, so they must refresh on the same cadence as the bundle while a run is active —
  // otherwise the page just shows the empty mount-time snapshot for the whole run. Each lens guards its
  // own failure so one empty lens never blanks the others (e.g. coverage is empty before runtime upload).
  const loadLenses = useCallback(() => {
    if (!runId) return;
    const grab = (lens, setter) =>
      pulseApi
        .runLens(runId, lens)
        .then((d) => setter(d))
        .catch(() => {});
    grab('signalchain', setSig);
    grab('selection', setSel);
    grab('change-graph', setGraph);
    grab('coverage', setCov);
  }, [runId]);

  useEffect(() => {
    load();
  }, [load]);

  // Initial lens load on mount / run change. While the run is active these are re-fetched on the poll
  // cadence (see the interval effect below), with one final fetch when the run reaches a terminal state.
  useEffect(() => {
    loadLenses();
  }, [loadLenses]);

  const run = bundle?.run;
  const stages = bundle?.stages || [];
  const artifacts = useMemo(() => bundle?.artifacts || [], [bundle?.artifacts]);
  const selectionRows = useMemo(() => bundle?.selection || [], [bundle?.selection]);
  const report = useMemo(() => run?.report_summary || {}, [run?.report_summary]);
  const isActive = run && ACTIVE.has(run.status);
  const timelineActive =
    Boolean(isActive) ||
    stages.some((stage) => ACTIVE.has(String(stage?.status || '').toLowerCase()));
  const activeTimelineStage =
    stages.find((stage) => ACTIVE.has(String(stage?.status || '').toLowerCase())) ||
    stages.find((stage) => String(stage?.status || '').toLowerCase() === 'pending');
  const wasActiveRef = useRef(false);

  // While the run is active, poll BOTH the bundle (status/stages/verdict) and the lens panels every 3s
  // so the whole page stays live. On the active -> terminal transition, fire one last refresh so the
  // settled page shows the final report / coverage / signalchain instead of a stale near-final snapshot.
  useEffect(() => {
    if (isActive) {
      wasActiveRef.current = true;
      timerRef.current = window.setInterval(() => {
        load();
        loadLenses();
      }, 3000);
      return () => {
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
      };
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (wasActiveRef.current) {
      wasActiveRef.current = false;
      load();
      loadLenses();
    }
    return undefined;
  }, [isActive, load, loadLenses]);

  const denoise = useMemo(() => denoiseEdges(graph?.edges), [graph?.edges]);

  // Cross-repo blind spots + impacted services + churn come from the change-graph lens (guarded).
  const crossRepo = useMemo(
    () => (graph?.cross_repo_impacts || []).filter((c) => !c.linked),
    [graph?.cross_repo_impacts]
  );
  const impactedServices = useMemo(
    () => graph?.impacted_services || [],
    [graph?.impacted_services]
  );
  const unlinkedDeps = useMemo(
    () => graph?.unlinked_dependencies || [],
    [graph?.unlinked_dependencies]
  );
  const churn = useMemo(() => {
    const files = graph?.files || [];
    return [...files]
      .filter((f) => f?.path)
      .sort((a, b) => (b.changes || 0) - (a.changes || 0))
      .slice(0, 5);
  }, [graph?.files]);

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

  const navigateToSection = (sectionId) => {
    setActiveSection(sectionId);
    const target = document.getElementById(`run-detail-${sectionId}`);
    target?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    target?.focus({ preventScroll: true });
  };

  if (loading) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Loading run…</div>;
  }

  if (!run && loadError) {
    const status = loadError.status ? `HTTP ${loadError.status}` : 'Request failed';
    return (
      <div className="mx-auto max-w-xl p-10 text-center">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-red-50 text-red-600">
          <AlertCircle className="h-5 w-5" />
        </div>
        <div className="mt-4 text-sm font-semibold">Could not load run</div>
        <div className="mt-2 text-sm text-muted-foreground">
          {status}: {loadError.message || 'Pulse request failed'}
        </div>
        <div className="mt-5 flex justify-center gap-3">
          <Button variant="outline" onClick={() => load()}>
            Retry
          </Button>
          <Button onClick={() => navigate('/pulse/runs')}>Back to runs</Button>
        </div>
      </div>
    );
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

  const baseSha = run.base_sha || graph?.base_sha;
  const headSha = run.head_sha || graph?.head_sha;
  const indexStatus = graph?.index_status || run.change_graph?.index_status;
  const maxDepth = graph?.max_depth ?? run.change_graph?.max_depth;
  const shortSha = (s) => (s ? String(s).slice(0, 8) : null);

  // KPI numbers — prefer the selection lens (authoritative executed/passed/failed), fall back to the
  // run.report_summary so the tiles still render before the lens resolves.
  const selected = sel?.selected ?? report.selected ?? selectionRows.length;
  const totalCandidates = sel?.total_unit ?? graph?.candidate_suites ?? report.total_candidates;
  const cached = sel?.cached ?? report.cached ?? 0;
  const executed = sel?.executed ?? report.executed;
  const passed = sel?.passed ?? report.passed;
  const failed = sel?.failed ?? report.failed;
  const passRate =
    typeof passed === 'number' && typeof executed === 'number' && executed > 0
      ? `${((passed / executed) * 100).toFixed(1)}% green`
      : null;
  const servedRoutes = graph?.served_routes?.length ?? graph?.served_routes ?? null;
  const attested = report.attested ?? sig?.attested ?? false;
  const attestationMode = sig?.attestation_mode || report.attestation_mode || '';
  // Slice 4 verdict feedback — disagree routes through the escape ledger like "@aziron verdict-wrong".
  // (The Auditor's recall findings moved into the SignalChain spotlight band.)
  const sendVerdictFeedback = async (correct) => {
    try {
      const res = await pulseApi.verdictFeedback(runId, correct, '');
      setFeedbackState(correct ? 'confirmed — thanks' : 'recorded on the escape ledger');
      if (res?.detail) toast.success(res.detail);
    } catch (error) {
      toast.error(error.message || 'Feedback failed');
    }
  };
  const realFailures = typeof failed === 'number' ? failed : null;
  const adjudicator = sig?.tiers?.find((t) => t?.model)?.model || 'claude-sonnet-4-6';
  const displayVerdict = deriveDisplayVerdict(run, report, sig, {
    selected,
    totalCandidates,
    executed,
    passed,
    failed,
    cached,
  });
  const vv = verdictView(displayVerdict);

  return (
    <div className="mx-auto flex min-h-full w-full max-w-[1500px] flex-col gap-4 p-5 sm:p-6">
      {/* run identity / actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            variant="outline"
            size="icon"
            onClick={() => navigate('/pulse/runs')}
            title="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div
            className="grid h-8 w-8 place-items-center rounded-lg text-white"
            style={{ background: 'linear-gradient(135deg,#4468AE,#4f46e5)' }}
          >
            <Activity className="h-4 w-4" />
          </div>
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <span className="truncate font-mono font-bold">{shortSha(run.id) || runId}</span>
            <span className={cn('font-mono text-xs font-semibold', vv.accent)}>
              {displayVerdict}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Pill value={run.status} tone={RUN_TONE} />
          {run.pr_url ? (
            <Button asChild variant="outline" size="sm">
              <a href={run.pr_url} target="_blank" rel="noreferrer">
                <GitPullRequest className="h-3.5 w-3.5" />
                PR #{run.pr_number}
              </a>
            </Button>
          ) : null}
          {report.fix_flow_run_id && report.fix_flow_definition_id ? (
            <Button asChild variant="outline" size="sm" data-testid="ut-fix-flow-link">
              <Link
                to={`/pulse/flows/${report.fix_flow_definition_id}/runs/${report.fix_flow_run_id}`}
              >
                <GitFork className="h-3.5 w-3.5" />
                UT fix flow
              </Link>
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              load();
              loadLenses();
            }}
          >
            <RefreshCcw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          {ACTIVE.has(run.status) ? (
            <Button variant="outline" size="sm" onClick={cancel} disabled={cancelling}>
              <Square className="h-3.5 w-3.5" />
              {cancelling ? 'Cancelling…' : 'Cancel'}
            </Button>
          ) : null}
        </div>
      </div>

      {/* HERO verdict banner */}
      <div
        id="run-detail-summary"
        tabIndex={-1}
        className={cn(
          'relative scroll-mt-20 overflow-hidden rounded-xl border bg-card shadow-sm outline-none',
          timelineActive && 'border-primary/20'
        )}
      >
        {timelineActive ? (
          <div
            className="pointer-events-none absolute inset-x-3 top-0 z-10 overflow-hidden rounded-b-full [mask-image:linear-gradient(90deg,transparent,black_7%,black_93%,transparent)]"
            aria-label={activeTimelineStage?.name || 'Run timeline'}
          >
            <div data-testid="pulse-run-active-progress" className="pulse-stage-underline" />
          </div>
        ) : null}
        <div className="p-6" style={{ background: vv.banner }}>
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="min-w-0">
              <div className="flex items-center gap-3.5">
                <div
                  className={cn(
                    'grid h-14 w-14 shrink-0 place-items-center rounded-2xl border',
                    vv.iconWrap
                  )}
                >
                  <vv.Icon className={cn('h-7 w-7', vv.accent)} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={cn(
                        'text-[34px] font-black leading-none tracking-tight',
                        vv.accent
                      )}
                    >
                      {vv.label}
                    </span>
                    {attested ? (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-600"
                        title={attestationModeLabel(attestationMode, true)}
                      >
                        <ShieldCheck className="h-3 w-3" />
                        attested
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-600"
                        title={attestationModeLabel(attestationMode, false)}
                      >
                        <ShieldX className="h-3 w-3" />
                        not attested
                        {attestationModeLabel(attestationMode, false)
                          ? ` · ${attestationModeLabel(attestationMode, false)}`
                          : ''}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
                    <span className="font-semibold text-foreground">{run.repo_full_name}</span>
                    {run.pr_number ? (
                      <>
                        <span className="text-muted-foreground/50">·</span>
                        <span>PR #{run.pr_number}</span>
                      </>
                    ) : null}
                    {baseSha && headSha ? (
                      <>
                        <span className="text-muted-foreground/50">·</span>
                        <span className="font-mono">{shortSha(baseSha)}</span>
                        <ArrowRight className="h-3 w-3 text-muted-foreground/50" />
                        <span className="font-mono font-bold text-foreground">
                          {shortSha(headSha)}
                        </span>
                      </>
                    ) : null}
                    {indexStatus ? (
                      <>
                        <span className="text-muted-foreground/50">·</span>
                        <span>
                          index <span className="font-semibold text-foreground">{indexStatus}</span>
                          {maxDepth != null ? ` · depth ${maxDepth}` : ''}
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>

              <p className="mt-4 max-w-2xl text-[14.5px] leading-relaxed">
                {run.pr_title ? <span className="font-semibold">{run.pr_title}. </span> : null}
                {typeof graph?.changed_files === 'number' ? (
                  <>
                    A change to <b>{graph.changed_files} files</b>
                    {typeof graph?.changed_symbols === 'number' ? (
                      <>
                        {' '}
                        / <b>{graph.changed_symbols} symbols</b>
                      </>
                    ) : null}{' '}
                    reached <b>{totalCandidates ?? '—'} candidate suites</b>.{' '}
                  </>
                ) : null}
                {typeof selected === 'number' && typeof executed === 'number' ? (
                  <>
                    Pulse ran <b className="text-primary">{selected}</b>
                    {cached ? <> ({cached} cached)</> : <> (nothing cached)</>}, executing{' '}
                    <b>{executed} tests</b> —{' '}
                    {typeof passed === 'number' ? (
                      <b className="text-emerald-600">{passed} passed</b>
                    ) : null}
                    {typeof failed === 'number' && failed > 0 ? (
                      <>
                        , <b className="text-rose-600">{failed} failed</b>
                      </>
                    ) : null}
                    .{' '}
                  </>
                ) : null}
                {vv.label.startsWith('FAIL') && report.reason ? (
                  <>
                    Why: <b className="text-foreground">{report.reason}</b>{' '}
                  </>
                ) : null}
                {attested
                  ? 'The Auditor attested that the selection covered the change.'
                  : attestationModeLabel(attestationMode, false)
                    ? `Not attested — ${attestationModeLabel(attestationMode, false)}.`
                    : ''}
              </p>
            </div>

            {/* verdict basis ribbon */}
            <div className="w-[238px] shrink-0 rounded-xl border bg-card/80 p-3.5">
              <div className="mb-2.5 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
                Verdict basis
              </div>
              <div className="space-y-2 text-[12px]">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Real failures</span>
                  <span className={cn('font-mono font-bold', realFailures ? 'text-rose-600' : '')}>
                    {realFailures ?? '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Loopbacks</span>
                  <span className="font-mono font-bold">{sig?.loopbacks?.length ?? 0}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Recall blind spots</span>
                  <span
                    className={cn('font-mono font-bold', crossRepo.length ? 'text-amber-600' : '')}
                  >
                    {crossRepo.length}
                  </span>
                </div>
                <div className="my-1 h-px bg-border" />
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Adjudicated by</span>
                  <span className="font-mono font-semibold text-foreground">{adjudicator}</span>
                </div>
              </div>
            </div>
          </div>

          {/* KPI strip */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Kpi
              icon={Filter}
              label="Selected"
              rule="bg-primary"
              value={
                <>
                  {selected ?? '—'}
                  {totalCandidates != null ? (
                    <span className="text-sm font-bold text-muted-foreground/70">
                      /{totalCandidates}
                    </span>
                  ) : null}
                </>
              }
              sub={`candidates · ${cached || 0} cached`}
            />
            <Kpi
              icon={Play}
              label="Executed"
              rule="bg-indigo-500"
              accent="text-indigo-600"
              value={executed ?? '—'}
              sub="tests run"
            />
            <Kpi
              icon={CheckCheck}
              label="Passed"
              rule="bg-emerald-500"
              accent="text-emerald-600"
              value={passed ?? '—'}
              sub={passRate || 'awaiting results'}
            />
            <Kpi
              icon={XCircle}
              label="Failed"
              rule="bg-rose-500"
              accent="text-rose-600"
              value={failed ?? '—'}
              sub={failed ? 'see flake docket' : 'none'}
            />
            <Kpi
              icon={GitBranch}
              label="Served routes"
              rule="bg-amber-500"
              accent="text-amber-600"
              value={servedRoutes ?? '—'}
              sub={`${impactedServices.length} services impacted`}
            />
            <Kpi
              icon={Radar}
              label="Blind spots"
              rule="bg-rose-500"
              accent={crossRepo.length ? 'text-rose-600' : 'text-emerald-600'}
              tone={crossRepo.length ? 'border-rose-200 bg-rose-50' : ''}
              value={crossRepo.length}
              sub={crossRepo.length ? 'unlinked cross-repo' : 'all linked'}
            />
          </div>
        </div>
      </div>

      <nav
        aria-label="Run detail sections"
        className="sticky top-0 z-20 -mx-5 border-y bg-background/90 px-5 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:-mx-6 sm:px-6"
      >
        <div className="flex gap-1 overflow-x-auto">
          {DETAIL_SECTIONS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={activeSection === id ? 'location' : undefined}
              onClick={() => navigateToSection(id)}
              className={cn(
                'inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-transparent px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                activeSection === id && 'border-border bg-accent text-foreground shadow-sm'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {id === 'signalchain' ? (
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] leading-none">
                  {sig?.tiers?.length || SIGNALCHAIN_AGENTS.length}
                </span>
              ) : null}
              {id === 'attestation' && !attested ? (
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-label="Not attested" />
              ) : null}
            </button>
          ))}
        </div>
      </nav>

      {run.error_message ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <div className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="h-4 w-4" />
            Attention required
          </div>
          <p className="mt-1">{run.error_message}</p>
        </div>
      ) : null}

      {/* SignalChain stepper */}
      <section
        id="run-detail-signalchain"
        tabIndex={-1}
        className="scroll-mt-20 outline-none"
        aria-label="SignalChain"
      >
        <SignalChainStepper sig={sig} />
      </section>

      {/* BODY: lens + timeline (left) · right rail */}
      <div className="grid gap-4 lg:grid-cols-[1fr_330px]">
        <div className="min-w-0 space-y-4">
          <LensNav runId={runId} sig={sig} sel={sel} cov={cov} />
          <section
            id="run-detail-blast-radius"
            tabIndex={-1}
            className="scroll-mt-20 outline-none"
            aria-label="Blast radius"
          >
            <BlastRadiusMini graph={graph} denoise={denoise} runId={runId} />
          </section>

          <section
            id="run-detail-wall-clock"
            tabIndex={-1}
            className="scroll-mt-20 rounded-xl border bg-card p-4 shadow-sm outline-none"
            aria-label="Wall clock"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ListTree className="h-4 w-4 text-primary" />
                <h2 className="text-[15px] font-bold">Run timeline</h2>
              </div>
              <span className="inline-flex items-center rounded-full border bg-muted/40 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                {relativeTime(run.created_at)}
              </span>
            </div>
            <RunTimeline stages={stages} />
          </section>
        </div>

        {/* RIGHT RAIL */}
        <div className="space-y-4">
          {crossRepo.length ? (
            <div className="overflow-hidden rounded-xl border border-rose-200 bg-card shadow-sm">
              <div className="flex items-center gap-2 border-b border-rose-200 bg-rose-50 px-4 py-3">
                <Radar className="h-4 w-4 text-rose-600" />
                <span className="text-[13px] font-bold text-rose-600">Cross-repo blind spot</span>
                <span className="ml-auto inline-flex items-center rounded-full border border-rose-200 bg-card px-2 py-0.5 text-[11px] font-semibold uppercase text-rose-600">
                  {crossRepo[0].risk_level || 'high'}
                </span>
              </div>
              <div className="p-4">
                <p className="text-[12px] leading-relaxed">
                  This change serves a route consumed by <b>{crossRepo[0].consumer_repo}</b>, but
                  that repo is <b className="text-rose-600">not linked or indexed</b> — so its tests
                  could not be selected.
                </p>
                <div className="mt-3 space-y-2 text-[11.5px]">
                  {crossRepo[0].via_routes?.length ? (
                    <div className="flex items-start gap-2">
                      <span className="w-16 shrink-0 pt-0.5 text-[10px] font-bold uppercase text-muted-foreground">
                        Via route
                      </span>
                      <span className="break-all font-mono text-foreground">
                        {crossRepo[0].via_routes[0]}
                      </span>
                    </div>
                  ) : null}
                  {crossRepo[0].calling_files?.length ? (
                    <div className="flex items-start gap-2">
                      <span className="w-16 shrink-0 pt-0.5 text-[10px] font-bold uppercase text-muted-foreground">
                        Caller
                      </span>
                      <span className="break-all font-mono text-foreground">
                        {crossRepo[0].calling_files[0]}
                      </span>
                    </div>
                  ) : null}
                  {crossRepo[0].tests_total ? (
                    <div className="flex items-start gap-2">
                      <span className="w-16 shrink-0 pt-0.5 text-[10px] font-bold uppercase text-muted-foreground">
                        Uncovered
                      </span>
                      <span className="text-foreground">
                        <b>{crossRepo[0].tests_total} tests</b> never ran
                      </span>
                    </div>
                  ) : null}
                </div>
                <Link
                  to="/pulse/settings"
                  className="mt-3.5 flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 py-2 text-[12px] font-semibold text-white hover:bg-rose-700"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Link {baseName(crossRepo[0].consumer_repo)} to close the gap
                </Link>
              </div>
            </div>
          ) : null}

          {impactedServices.length ? (
            <div className="rounded-xl border bg-card p-4 shadow-sm">
              <div className="mb-3 flex items-center gap-2">
                <Server className="h-4 w-4 text-muted-foreground" />
                <span className="text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
                  Impacted services · {impactedServices.length}
                </span>
                {unlinkedDeps.length ? (
                  <span className="ml-auto inline-flex items-center rounded-full border bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                    {unlinkedDeps.length} unlinked
                  </span>
                ) : null}
              </div>
              <div className="space-y-2">
                {impactedServices.map((svc) => (
                  <div
                    key={svc.service_name}
                    className="flex items-center justify-between rounded-lg border bg-muted/20 p-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-mono text-[12px] font-bold">
                        {svc.service_name}
                      </div>
                      <div className="truncate text-[10.5px] text-muted-foreground">
                        {svc.dependency_type}
                        {svc.endpoints_used?.length
                          ? ` · ${svc.endpoints_used.slice(0, 2).join(' · ')}`
                          : ''}
                      </div>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                        svc.risk_level === 'high'
                          ? 'bg-rose-50 text-rose-600'
                          : svc.risk_level === 'medium'
                            ? 'bg-amber-50 text-amber-600'
                            : 'bg-slate-100 text-slate-600'
                      )}
                    >
                      {svc.risk_level || 'low'}
                    </span>
                  </div>
                ))}
              </div>
              {unlinkedDeps.length ? (
                <div className="mt-3 flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
                  <Unlink className="h-3 w-3" />
                  {unlinkedDeps.length} dependencies reach repos that aren&apos;t indexed — impact
                  unanalyzable.
                </div>
              ) : null}
            </div>
          ) : null}

          {churn.length ? (
            <div className="rounded-xl border bg-card p-4 shadow-sm">
              <div className="mb-3 flex items-center gap-2">
                <Flame className="h-4 w-4 text-muted-foreground" />
                <span className="text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
                  Top churn
                </span>
                {typeof graph?.changed_files === 'number' ? (
                  <span className="ml-auto inline-flex items-center rounded-full border bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                    {graph.changed_files} files
                  </span>
                ) : null}
              </div>
              <div className="space-y-2.5">
                {churn.map((f) => {
                  const max = churn[0]?.changes || 1;
                  return (
                    <div key={f.path}>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span
                          className="truncate font-mono text-[11px] text-foreground"
                          title={f.path}
                        >
                          {baseName(f.path)}
                        </span>
                        <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">
                          {f.changes ?? 0}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.round(((f.changes || 0) / max) * 100)}%`,
                            background: 'linear-gradient(90deg,#4468AE,#4f46e5)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* attestation badge */}
          <section
            id="run-detail-attestation"
            tabIndex={-1}
            className="scroll-mt-20 rounded-xl border bg-muted/20 p-4 shadow-sm outline-none"
            aria-label="Attestation"
          >
            <div className="mb-3 flex items-center gap-2">
              <BadgeCheck className="h-4 w-4 text-muted-foreground" />
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
                Attestation
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'grid h-11 w-11 shrink-0 place-items-center rounded-xl border',
                  attested ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'
                )}
              >
                {attested ? (
                  <ShieldCheck className="h-5 w-5 text-emerald-600" />
                ) : (
                  <ShieldX className="h-5 w-5 text-amber-600" />
                )}
              </div>
              <div className="min-w-0">
                <div
                  className={cn(
                    'text-[13px] font-bold',
                    attested ? 'text-emerald-600' : 'text-amber-600'
                  )}
                >
                  {attested ? 'Attested' : 'Not attested'}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  verdict <span className="font-mono">{displayVerdict}</span>
                  {realFailures
                    ? ` · ${realFailures} real failure${realFailures === 1 ? '' : 's'}`
                    : ''}
                </div>
                {attestationModeLabel(attestationMode, attested) ? (
                  <div className="text-[11px] text-muted-foreground">
                    {attestationModeLabel(attestationMode, attested)}
                  </div>
                ) : null}
              </div>
            </div>
            <div className="mt-3 space-y-1.5 border-t pt-3 text-[11px]">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Adjudicator</span>
                <span className="font-mono text-foreground">{adjudicator}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Loopbacks</span>
                <span className="font-mono text-foreground">{sig?.loopbacks?.length ?? 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Run id</span>
                <span className="font-mono text-foreground">{shortSha(run.id) || runId}</span>
              </div>
              {report.report_source ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Source</span>
                  <span className="font-mono text-foreground">{report.report_source}</span>
                </div>
              ) : null}
            </div>
            {/* Slice 4: verdict feedback — disagree routes through the escape ledger like
                "@aziron verdict-wrong" (a wrong pass relabels the change; a wrong block logs a
                precision signal). */}
            <div className="mt-3 flex items-center gap-2 border-t pt-3">
              <span className="text-[11px] text-muted-foreground">Verdict correct?</span>
              {feedbackState ? (
                <span className="text-[11px] font-medium text-emerald-600">{feedbackState}</span>
              ) : (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => sendVerdictFeedback(true)}
                  >
                    Yes
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-[11px] text-rose-600"
                    onClick={() => sendVerdictFeedback(false)}
                  >
                    No — verdict wrong
                  </Button>
                </>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* The Auditor's recall verdict (escapes, recall note, uncovered files) now renders inside the
          SignalChain spotlight band, beside the agents that produced it — no separate panel. */}

      {/* raw detail tabs — secondary, behind a toggle */}
      <div className="rounded-xl border bg-card shadow-sm">
        <button
          type="button"
          onClick={() => setShowRaw((s) => !s)}
          className="flex w-full items-center justify-between px-4 py-3 text-left"
        >
          <span className="flex items-center gap-2 text-sm font-semibold">
            <TestTube2 className="h-4 w-4 text-muted-foreground" />
            Raw detail · selection table, change graph, report
          </span>
          {showRaw ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          )}
        </button>
        {showRaw ? (
          <div className="border-t p-4">
            <Tabs defaultValue={view || 'selection'}>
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
                <TabsTrigger value="report">
                  <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                  Report
                </TabsTrigger>
              </TabsList>

              <TabsContent value="selection" className="mt-4">
                <div className={cn('rounded-xl border', PULSE_TABLE_SCROLL)}>
                  <table className="w-full text-left text-sm">
                    <thead className={PULSE_TABLE_HEAD}>
                      <tr>
                        <th className="px-3 py-2">Action</th>
                        <th className="px-3 py-2">Scope</th>
                        <th className="px-3 py-2">Suite</th>
                        <th className="px-3 py-2">P(fail)</th>
                        <th className="px-3 py-2">Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectionRows.map((item) => (
                        <tr key={item.id} className="border-t">
                          <td className="px-3 py-2">
                            <Badge
                              variant={
                                item.action === 'run' || item.action === 'widen'
                                  ? 'default'
                                  : 'secondary'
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
                          <td className="px-3 py-2 font-mono">
                            {Number(item.p_fail || 0).toFixed(2)}
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">{item.reason}</td>
                        </tr>
                      ))}
                      {!selectionRows.length ? (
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
                {(() => {
                  const g = run.change_graph || graph || {};
                  const files = g.files || g.changed_files || [];
                  const symbols = g.symbols || g.impacted_symbols || [];
                  const edges = g.edges || [];
                  const cross = g.cross_repo_impacts || g.impacts || [];
                  const fname = (f) =>
                    typeof f === 'string' ? f : f.path || f.file || f.name || '';
                  const sname = (s) =>
                    typeof s === 'string' ? s : s.symbol || s.name || s.path || '';
                  // Real importer/caller edges only — drop the stdlib/keyword noise the raw graph carries.
                  const realEdges = edges.filter(
                    (e) => e?.to_ref && !EDGE_BUILTINS.has(e.to_ref) && e.from_file
                  );
                  if (!files.length && !edges.length) {
                    return (
                      <div className="rounded-xl border bg-muted/20 p-5 text-sm text-muted-foreground">
                        No change graph was built for this run.
                      </div>
                    );
                  }
                  return (
                    <div className="space-y-4">
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {[
                          ['Changed files', files.length],
                          ['Impacted symbols', symbols.length],
                          ['Import edges', edges.length],
                          ['Cross-repo', cross.length],
                        ].map(([label, value]) => (
                          <div key={label} className="rounded-lg border bg-muted/20 px-3 py-2">
                            <div className="text-xs text-muted-foreground">{label}</div>
                            <div className="text-xl font-semibold">{value}</div>
                          </div>
                        ))}
                      </div>
                      {files.length ? (
                        <div>
                          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Changed files
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {files.map((f, i) => (
                              <span
                                key={i}
                                className="rounded-md border bg-background px-2 py-0.5 font-mono text-xs"
                              >
                                {fname(f)}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : null}
                      {symbols.length ? (
                        <div>
                          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Impacted symbols
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {symbols.slice(0, 30).map((s, i) => (
                              <Badge key={i} variant="secondary" className="font-mono">
                                {sname(s)}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      ) : null}
                      {realEdges.length ? (
                        <div className={cn('rounded-xl border', PULSE_TABLE_SCROLL)}>
                          <table className="w-full text-left text-sm">
                            <thead className={PULSE_TABLE_HEAD}>
                              <tr>
                                <th className="px-3 py-2">From file</th>
                                <th className="px-3 py-2">Edge</th>
                                <th className="px-3 py-2">To</th>
                              </tr>
                            </thead>
                            <tbody>
                              {realEdges.slice(0, 40).map((e, i) => (
                                <tr key={i} className="border-t">
                                  <td className="px-3 py-1.5 font-mono text-xs">{e.from_file}</td>
                                  <td className="px-3 py-1.5">
                                    <Badge variant="secondary">{e.edge_type || 'ref'}</Badge>
                                  </td>
                                  <td className="px-3 py-1.5 font-mono text-xs">{e.to_ref}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {realEdges.length > 40 ? (
                            <div className="border-t px-3 py-2 text-xs text-muted-foreground">
                              +{realEdges.length - 40} more edges — open the change-graph page for
                              the full graph.
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })()}
              </TabsContent>

              <TabsContent value="coverage" className="mt-4">
                {cov && !cov.empty ? (
                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {[
                        [
                          'Diff coverage',
                          cov.diff_coverage != null ? `${cov.diff_coverage}%` : 'n/a',
                          cov.diff_coverage_source === 'changed_line_pct'
                            ? 'changed lines, measured this run'
                            : cov.diff_coverage_source || 'this run',
                        ],
                        ['Changed files measured', cov.changed_files_measured ?? '—', 'this run'],
                        [
                          'Changed files covered',
                          cov.changed_files_covered ?? '—',
                          'have coverage',
                        ],
                        ['Files covered (repo)', cov.files_covered ?? '—', 'whole-repo'],
                      ].map(([label, value, sub]) => (
                        <div key={label} className="rounded-lg border bg-muted/20 px-3 py-3">
                          <div className="text-xs text-muted-foreground">{label}</div>
                          <div className="mt-1 text-2xl font-bold leading-none">{value}</div>
                          {sub ? (
                            <div className="mt-1 text-[11px] text-muted-foreground">{sub}</div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                    {cov.note ? (
                      <div className="rounded-lg border bg-muted/10 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                        {cov.note}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="rounded-xl border bg-muted/20 p-5 text-sm text-muted-foreground">
                    Coverage ingestion starts after runtime execution uploads coverage artifacts.
                  </div>
                )}
              </TabsContent>

              <TabsContent value="report" className="mt-4">
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
                  {(() => {
                    const r = run.report_summary || {};
                    const v = r.verdict && r.verdict !== 'unknown' ? r.verdict : displayVerdict;
                    const tone =
                      v === 'pass'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : v === 'fail_real'
                          ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                          : v === 'fail_flake_quarantined'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-slate-500/15 text-slate-700 dark:text-slate-300';
                    const metrics = [
                      ['Passed', r.passed],
                      ['Change-induced', r.change_induced_failures],
                      ['Inherited (standing-red)', r.inherited_failures],
                      ['Real failures', r.real_failures_total ?? r.real_failures],
                      ['Selected', r.selected],
                      ['Cached', r.cached],
                      ['Candidates', r.total_candidates],
                    ].filter(([, val]) => val != null);
                    return (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold',
                              tone
                            )}
                          >
                            <ShieldCheck className="h-4 w-4" />
                            {v || 'unknown'}
                          </span>
                          {r.attested ? <Badge variant="secondary">attested</Badge> : null}
                          {r.report_source ? (
                            <span className="text-xs text-muted-foreground">
                              source: {r.report_source}
                            </span>
                          ) : null}
                        </div>
                        {metrics.length ? (
                          <div className="grid gap-2 sm:grid-cols-3">
                            {metrics.map(([label, val]) => (
                              <div key={label} className="rounded-lg border bg-muted/20 px-3 py-2">
                                <div className="text-xs text-muted-foreground">{label}</div>
                                <div className="text-lg font-semibold">{val}</div>
                              </div>
                            ))}
                          </div>
                        ) : null}
                        {r.reason ? (
                          <div className="rounded-lg border bg-muted/10 px-3 py-2 text-sm leading-relaxed text-muted-foreground">
                            {r.reason}
                          </div>
                        ) : null}
                      </div>
                    );
                  })()}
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
          </div>
        ) : null}
      </div>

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
