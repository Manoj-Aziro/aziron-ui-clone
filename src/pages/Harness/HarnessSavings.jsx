import { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Coins,
  PiggyBank,
  Sparkles,
} from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { harnessApi } from '@/services/harnessApiService';
import {
  HBar,
  HarnessError,
  HarnessLoading,
  MetaGrid,
  MonoChipCopy,
  StatCard,
  StatusChip,
} from '@/pages/Harness/HarnessShared';
import {
  formatCount,
  formatDateTime,
  formatPercent,
  formatRelative,
  formatTokens,
  formatUsd,
  formatUsdAdaptive,
  getApiErrorMessage,
} from '@/pages/Harness/harnessFormat';

// Big headline figure — reserved for MEASURED (realized) savings only.
function HeadlineFigure({ label, value, sub, accent }) {
  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          'mt-1.5 text-3xl font-semibold tabular-nums tracking-tight',
          accent === 'good' && 'text-emerald-600 dark:text-emerald-400'
        )}
      >
        {value}
      </p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

HeadlineFigure.propTypes = {
  label: PropTypes.string,
  value: PropTypes.node,
  sub: PropTypes.string,
  accent: PropTypes.oneOf(['good']),
};

// Pricing-basis chip — makes the $/token conversion behind the measured USD
// explicit and visible next to the headline. Bound to report.usd_per_mtokens;
// hidden entirely when the field is absent (never a fabricated rate).
function PriceChip({ usdPerMtok }) {
  if (usdPerMtok == null) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs text-muted-foreground">
      <Coins className="h-3.5 w-3.5 flex-none text-emerald-500" aria-hidden="true" />
      priced at{' '}
      <b className="font-semibold tabular-nums text-foreground">${formatCount(usdPerMtok)}/Mtok</b>
      <span className="text-muted-foreground/70">(real Opus)</span>
    </span>
  );
}

PriceChip.propTypes = {
  usdPerMtok: PropTypes.number,
};

// The page's own guarantees — static documentation, not derived data. Shown in every
// state so the honesty contract is visible even when Atlas is degraded.
const CHARTER_RULES = [
  {
    id: 'measured-only',
    text: (
      <>
        Headlines sum <b>measured rows only</b> — estimates are shown, never added in.
      </>
    ),
  },
  {
    id: 'baselines-measured',
    text: (
      <>
        Baselines are <b>measured from real gateway LLM runs</b>; estimated rows are tagged and
        never summed into measured.
      </>
    ),
  },
  {
    id: 'losses-persist',
    text: (
      <>
        <b>Losses persist.</b> Negative deltas stay on the ledger; floored only at display.
      </>
    ),
  },
  {
    id: 'cache-separate',
    text: (
      <>
        Provider prompt-cache discounts are a <b>separate line</b> — never double-counted.
      </>
    ),
  },
  {
    id: 'seat-join',
    text: (
      <>
        Seat attribution via the <b>gateway session join</b> — run ↔ session ↔ key ↔ seat.
      </>
    ),
  },
  {
    id: 'suppress-on-degrade',
    text: (
      <>
        When Atlas is unreachable savings are <b>suppressed</b>, never estimated to fill the gap.
      </>
    ),
  },
];

function HonestyCharter() {
  return (
    <div className="rounded-lg border bg-card shadow-sm">
      <div className="border-b px-4 py-3">
        <h2 className="text-sm font-semibold">Honesty charter</h2>
        <p className="mt-0.5 text-[11px] text-muted-foreground">rules this page obeys</p>
      </div>
      <ul className="flex flex-col gap-2.5 p-4">
        {CHARTER_RULES.map((rule) => (
          <li key={rule.id} className="flex items-start gap-2.5 text-xs text-muted-foreground">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-none text-emerald-500" />
            <span className="leading-relaxed [&_b]:font-semibold [&_b]:text-foreground">
              {rule.text}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Where the savings come from — real recall-tier composition.
// tier_breakdown is an object keyed by tier; automation replay is the dominant
// source (a trusted skill template re-runs deterministically, no LLM call). Bars
// are proportional to each tier's share of the served total so the displayed % and
// the bar width agree. live_llm is the PAID tier — kept in the mix for an honest
// composition, tinted muted so it never reads as savings.
// ---------------------------------------------------------------------------
const TIER_META = {
  automation_replay: { label: 'Deterministic replay', bar: 'bg-emerald-500' },
  exact_cache: { label: 'Exact cache', bar: 'bg-primary' },
  semantic_cache: { label: 'Semantic cache', bar: 'bg-blue-500' },
  live_llm: { label: 'Live LLM (paid)', bar: 'bg-muted-foreground/50' },
};
const TIER_ORDER = ['automation_replay', 'exact_cache', 'semantic_cache', 'live_llm'];

function TierBreakdown({ breakdown }) {
  const rows = TIER_ORDER.map((key) => ({
    key,
    label: TIER_META[key].label,
    bar: TIER_META[key].bar,
    value: Number(breakdown?.[key] ?? 0) || 0,
  }));
  const total = rows.reduce((s, r) => s + Math.abs(r.value), 0);

  return (
    <div className="rounded-lg border bg-card shadow-sm">
      <div className="border-b px-4 py-3">
        <h2 className="text-sm font-semibold">Where the savings come from</h2>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          recall-tier composition · how each served request was answered
        </p>
      </div>
      {total === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">No served requests in this window.</p>
      ) : (
        <div className="flex flex-col gap-3 p-4">
          <div className="flex flex-col gap-2.5">
            {rows.map((r) => {
              const pct = total > 0 ? (r.value / total) * 100 : 0;
              return (
                <HBar
                  key={r.key}
                  label={r.label}
                  pct={pct}
                  barClassName={r.bar}
                  value={
                    <span>
                      {formatCount(r.value)}
                      <span className="ml-1.5 text-muted-foreground/70">{Math.round(pct)}%</span>
                    </span>
                  }
                />
              );
            })}
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            <b className="font-semibold text-foreground">Deterministic replay</b> is the dominant
            source: a trusted recall template re-runs its recorded steps deterministically, so the
            gateway serves the request without ever paying for the model call. Each replay is valued
            at the real Opus baseline that first established the recall — expand a recall below for
            the exact run.
          </p>
        </div>
      )}
    </div>
  );
}

TierBreakdown.propTypes = {
  breakdown: PropTypes.object,
};

// ---------------------------------------------------------------------------
// Savings by skill — the heart of "where each dollar comes from". Each row is a
// skill (trusted automation); expanding it reveals the MEASURED baseline (the real
// LLM run that established the per-run token cost), its provenance, and the exact
// template steps that replay deterministically.
// ---------------------------------------------------------------------------
const SKILL_STATE_STYLES = {
  trusted: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  candidate: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  proposed: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  shadow: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  disabled: 'bg-muted text-muted-foreground',
  rejected: 'bg-red-500/10 text-red-600 dark:text-red-400',
};

function SkillStateBadge({ state }) {
  const cls =
    SKILL_STATE_STYLES[String(state || '').toLowerCase()] ?? 'bg-muted text-muted-foreground';
  return (
    <span
      className={cn(
        'inline-block flex-none rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize',
        cls
      )}
    >
      {state || 'unknown'}
    </span>
  );
}

SkillStateBadge.propTypes = {
  state: PropTypes.string,
};

// One template step — its recall tier as a mono chip beside the shell command.
function TierChip({ tier }) {
  return (
    <span className="inline-block flex-none rounded border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
      {tier || '—'}
    </span>
  );
}

TierChip.propTypes = {
  tier: PropTypes.string,
};

// The MEASURED/estimated token split for a skill or device row — measured in the
// emerald "counts as savings" tone, estimated dimmed. They are shown side by side
// but computed separately; estimated is never folded into the measured figure.
function SplitCell({ measured, estimated }) {
  return (
    <div className="text-right leading-tight">
      <div className="font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
        {formatTokens(measured)}
      </div>
      <div className="font-mono text-[10px] tabular-nums text-muted-foreground">
        {formatTokens(estimated)} est
      </div>
    </div>
  );
}

SplitCell.propTypes = {
  measured: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  estimated: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
};

function SkillDetail({ skill, usdPerMtok }) {
  const ev = skill?.baseline_evidence ?? {};
  const prov = skill?.provenance ?? {};
  const steps = Array.isArray(skill?.steps) ? skill.steps : [];
  const provPairs = [
    { label: 'Author', value: prov.author || '—' },
    { label: 'Author device', value: prov.author_device || '—' },
    { label: 'Approved by', value: prov.approved_by || '—' },
    { label: 'Approved at', value: prov.approved_at ? formatDateTime(prov.approved_at) : '—' },
    { label: 'Origin', value: prov.origin || '—' },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Measured baseline — the real LLM run that priced this skill's per-run cost. */}
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Measured baseline
        </p>
        {ev.request_id ? (
          <p className="mt-1 text-xs leading-relaxed text-foreground">
            Measured from a real LLM run: <b>{ev.model || '—'}</b>, {formatCount(ev.in)}+
            {formatCount(ev.out)} tok,{' '}
            <b className="text-emerald-600 dark:text-emerald-400">
              {formatUsd(ev.cost_usd, { precise: true })}
            </b>{' '}
            — request <MonoChipCopy text={ev.request_id} />
            {ev.source && <span className="text-muted-foreground"> · via {ev.source}</span>}
          </p>
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">
            No measured baseline recorded for this skill.
          </p>
        )}
        <p className="mt-1 text-[11px] text-muted-foreground">
          Baseline size:{' '}
          <b className="tabular-nums text-foreground/80">{formatTokens(skill?.baseline_tokens)}</b>{' '}
          tok/run
          {usdPerMtok != null && (
            <> · every replay saves that against ${formatCount(usdPerMtok)}/Mtok</>
          )}
          .
        </p>
      </div>

      {/* Provenance — who authored it, on which device, who approved it, how it arrived. */}
      <div>
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Provenance
        </p>
        <MetaGrid pairs={provPairs} />
      </div>

      {/* Template steps — the deterministic replay body (each step's recall tier + command). */}
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Template steps · {steps.length}
        </p>
        {steps.length === 0 ? (
          <p className="mt-1 text-xs text-muted-foreground">No recorded steps.</p>
        ) : (
          <ol className="mt-1.5 flex flex-col gap-1.5">
            {steps.map((s, i) => (
              <li key={`${s.run ?? 'step'}-${i}`} className="flex items-start gap-2.5">
                <span className="mt-0.5 grid h-4 w-4 flex-none place-items-center rounded-full border bg-background text-[9px] font-bold tabular-nums text-muted-foreground">
                  {i + 1}
                </span>
                <TierChip tier={s.tier} />
                <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-foreground">
                  {s.run || '—'}
                </code>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

SkillDetail.propTypes = {
  skill: PropTypes.object,
  usdPerMtok: PropTypes.number,
};

function SkillRow({ skill, usdPerMtok }) {
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <>
      <tr
        className="cursor-pointer border-b hover:bg-muted/40"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <td className="px-4 py-3">
          <div className="flex items-start gap-2">
            <Chevron
              className="mt-0.5 h-4 w-4 flex-none text-muted-foreground"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate font-medium text-foreground">
                  {skill?.title || skill?.slug || '—'}
                </span>
                <SkillStateBadge state={skill?.state} />
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                <span className="font-mono">{skill?.slug || '—'}</span>
                {skill?.version != null && <span>· v{skill.version}</span>}
              </div>
            </div>
          </div>
        </td>
        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
          {formatCount(skill?.runs)}
        </td>
        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
          {formatTokens(skill?.tokens_saved)}
        </td>
        <td className="px-4 py-3">
          <SplitCell measured={skill?.measured_tokens} estimated={skill?.estimated_tokens} />
        </td>
        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
          {formatUsdAdaptive(skill?.usd)}
        </td>
      </tr>
      {open && (
        <tr className="border-b bg-muted/20">
          <td colSpan={5} className="px-4 py-4 pl-10">
            <SkillDetail skill={skill} usdPerMtok={usdPerMtok} />
          </td>
        </tr>
      )}
    </>
  );
}

SkillRow.propTypes = {
  skill: PropTypes.object,
  usdPerMtok: PropTypes.number,
};

function SkillTable({ skills, usdPerMtok }) {
  if (!Array.isArray(skills) || skills.length === 0) {
    return <p className="p-4 text-sm text-muted-foreground">No attributed recalls yet.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/50">
          <tr className="border-b text-left text-muted-foreground">
            <th className="px-4 py-3">Recall</th>
            <th className="px-4 py-3 text-right">Runs</th>
            <th className="px-4 py-3 text-right">Tokens saved</th>
            <th className="px-4 py-3 text-right">Measured / est</th>
            <th className="px-4 py-3 text-right">USD</th>
          </tr>
        </thead>
        <tbody>
          {skills.map((skill, i) => (
            <SkillRow key={skill?.slug || i} skill={skill} usdPerMtok={usdPerMtok} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

SkillTable.propTypes = {
  skills: PropTypes.arrayOf(PropTypes.object),
  usdPerMtok: PropTypes.number,
};

// ---------------------------------------------------------------------------
// Savings by device — which spoke/host the replayed runs executed on.
// ---------------------------------------------------------------------------
function DeviceTable({ devices }) {
  if (!Array.isArray(devices) || devices.length === 0) {
    return <p className="p-4 text-sm text-muted-foreground">No attributed devices yet.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/50">
          <tr className="border-b text-left text-muted-foreground">
            <th className="px-4 py-3">Device</th>
            <th className="px-4 py-3">User</th>
            <th className="px-4 py-3 text-right">Runs</th>
            <th className="px-4 py-3 text-right">Tokens saved</th>
            <th className="px-4 py-3 text-right">USD</th>
            <th className="px-4 py-3 text-right">Failure rate</th>
          </tr>
        </thead>
        <tbody>
          {devices.map((d, i) => {
            const failure = Number(d?.failure_rate ?? 0) || 0;
            return (
              <tr key={d?.device_id || i} className="border-b last:border-0 hover:bg-muted/40">
                <td className="px-4 py-3">
                  <div className="font-medium text-foreground">
                    {d?.hostname || d?.device_id || '—'}
                  </div>
                  {d?.hostname && d?.device_id && (
                    <div className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                      {d.device_id}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{d?.username || '—'}</td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                  {formatCount(d?.runs)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatTokens(d?.tokens_saved)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatUsdAdaptive(d?.usd)}
                </td>
                <td
                  className={cn(
                    'px-4 py-3 text-right font-mono text-xs tabular-nums',
                    failure > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'
                  )}
                >
                  {formatPercent(failure)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

DeviceTable.propTypes = {
  devices: PropTypes.arrayOf(PropTypes.object),
};

// ---------------------------------------------------------------------------
// Recent runs — the raw recall ledger. Each run is tagged measured/estimate so a
// reader can trace which figures fed the measured headline.
// ---------------------------------------------------------------------------
function SourceTag({ source }) {
  const s = String(source || '').toLowerCase();
  const measured = s === 'measured';
  return (
    <span
      className={cn(
        'inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold',
        measured
          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
      )}
    >
      {source || 'unknown'}
    </span>
  );
}

SourceTag.propTypes = {
  source: PropTypes.string,
};

function RecentRunsTable({ runs }) {
  if (!Array.isArray(runs) || runs.length === 0) {
    return <p className="p-4 text-sm text-muted-foreground">No recent recall runs.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/50">
          <tr className="border-b text-left text-muted-foreground">
            <th className="px-4 py-3">Recall</th>
            <th className="px-4 py-3">Device</th>
            <th className="px-4 py-3">Seat</th>
            <th className="px-4 py-3">Mode</th>
            <th className="px-4 py-3 text-right">Tokens saved</th>
            <th className="px-4 py-3">Source</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">When</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run, i) => (
            <tr key={run?.id || i} className="border-b last:border-0 hover:bg-muted/40">
              <td className="px-4 py-3 font-mono text-xs text-foreground">{run?.slug || '—'}</td>
              <td className="px-4 py-3 text-xs text-muted-foreground">
                {run?.hostname || run?.device_id || '—'}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                {run?.seat_id || '—'}
              </td>
              <td className="px-4 py-3 text-xs capitalize text-muted-foreground">
                {run?.mode || '—'}
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatTokens(run?.tokens_saved)}
              </td>
              <td className="px-4 py-3">
                <SourceTag source={run?.tokens_source} />
              </td>
              <td className="px-4 py-3">
                <StatusChip status={run?.status} />
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                {formatRelative(run?.ts)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

RecentRunsTable.propTypes = {
  runs: PropTypes.arrayOf(PropTypes.object),
};

function TokensSavedChart({ series }) {
  const data = useMemo(
    () =>
      (series ?? []).map((point) => ({
        day: String(point.day || '').slice(5), // MM-DD
        tokens: Number(point.tokens_saved ?? 0),
      })),
    [series]
  );

  if (data.length === 0) {
    return <p className="p-4 text-sm text-muted-foreground">No daily series yet.</p>;
  }

  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <XAxis dataKey="day" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 10 }} width={44} tickFormatter={formatTokens} />
          <Tooltip
            cursor={{ fill: 'rgba(120, 120, 120, 0.08)' }}
            formatter={(value) => [formatCount(value), 'Tokens saved']}
          />
          {/* --primary is a complete oklch() color in this repo — use via var()
              directly; hsl(var(--primary)) is invalid and renders bars invisible. */}
          <Bar dataKey="tokens" fill="var(--primary)" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

TokensSavedChart.propTypes = {
  series: PropTypes.arrayOf(PropTypes.object),
};

function AtlasChip({ url }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs text-muted-foreground">
      <Sparkles className="h-3.5 w-3.5 flex-none text-primary" />
      <span className="font-medium text-foreground">Powered by Aziron Atlas</span>
      {url && (
        <>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{url}</span>
        </>
      )}
    </span>
  );
}

AtlasChip.propTypes = {
  url: PropTypes.string,
};

// Section shell — a titled card that wraps a table/chart section. Keeps every
// section visually consistent with the existing console cards.
function SectionCard({ title, subtitle, children }) {
  return (
    <div className="rounded-lg border bg-card shadow-sm">
      <div className="border-b px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[11px] text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

SectionCard.propTypes = {
  title: PropTypes.node,
  subtitle: PropTypes.node,
  children: PropTypes.node,
};

export default function HarnessSavings() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const payload = await harnessApi.savings();
      setReport(payload ?? null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load the savings report.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const atlasOk = Boolean(report?.atlas_ok);
  const measured = report?.measured ?? {};
  const estimated = report?.estimated ?? {};
  const tierBreakdown = report?.tier_breakdown ?? {};
  const bySkill = Array.isArray(report?.by_skill) ? report.by_skill : [];
  const byDevice = Array.isArray(report?.by_device) ? report.by_device : [];
  const recentRuns = Array.isArray(report?.recent_runs) ? report.recent_runs : [];
  const usdPerMtok = report?.usd_per_mtokens == null ? null : Number(report.usd_per_mtokens) || 0;

  // Total attributed runs — devices cover every run, so prefer their sum; fall
  // back to the skill sum, then the recent-run sample. Never a fabricated count.
  const sumRuns = (list) => list.reduce((s, r) => s + (Number(r?.runs) || 0), 0);
  const totalRuns =
    byDevice.length > 0
      ? sumRuns(byDevice)
      : bySkill.length > 0
        ? sumRuns(bySkill)
        : recentRuns.length;

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <PiggyBank className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">Savings</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {report && atlasOk && <PriceChip usdPerMtok={usdPerMtok} />}
          {report && <AtlasChip url={report.atlas_url} />}
          <Button size="sm" variant="outline" onClick={load} disabled={loading}>
            Refresh
          </Button>
        </div>
      </div>

      {loading && <HarnessLoading />}
      {!loading && error && <HarnessError message={error} onRetry={load} />}

      {/* Atlas unreachable → explicit degrade banner. Never fake zeros as savings:
          the measured/estimated figures are suppressed entirely, but the honesty
          charter still shows so the contract is visible. */}
      {!loading && !error && report && !atlasOk && (
        <>
          <div className="flex flex-col items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/5 p-6">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
              <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400" />
              Atlas unreachable — savings unavailable
            </p>
            <p className="text-xs text-muted-foreground">
              {report.note ||
                'The Aziron Atlas recall ledger could not be reached. Savings are never estimated to fill the gap.'}
            </p>
            <Button size="sm" variant="outline" onClick={load} className="mt-1">
              Retry
            </Button>
          </div>
          <HonestyCharter />
        </>
      )}

      {!loading && !error && report && atlasOk && (
        <>
          {/* 2 · Headline — MEASURED only, priced from measured tokens at $/Mtok. */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <HeadlineFigure
              label="Measured savings · USD"
              value={formatUsdAdaptive(measured.usd)}
              accent="good"
              sub="realized — priced from measured tokens only"
            />
            <HeadlineFigure
              label="Measured savings · tokens"
              value={formatTokens(measured.tokens)}
              accent="good"
              sub="cost-equivalent tokens avoided"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
            <PriceChip usdPerMtok={usdPerMtok} />
            <span>
              measured USD = measured tokens ÷ 1M ×{' '}
              {usdPerMtok != null ? `$${formatCount(usdPerMtok)}` : 'rate'} — estimated rows are
              tracked separately, never summed in.
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              value={formatUsdAdaptive(estimated.usd)}
              accent="muted"
              label="estimated · USD — tracked, never headlined"
            />
            <StatCard
              value={formatTokens(estimated.tokens)}
              accent="muted"
              label="estimated · tokens"
            />
            <StatCard value={formatCount(totalRuns)} label="attributed recall runs" />
            <StatCard
              value={report.scope ? report.scope : 'org'}
              accent="muted"
              label="attribution scope"
            />
          </div>

          {/* 3 · Where the savings come from — real recall-tier composition. */}
          <TierBreakdown breakdown={tierBreakdown} />

          {/* 4 · Savings by skill — the core evidence (expandable per row). */}
          <SectionCard
            title="Savings by recall"
            subtitle="every replayed recall · expand a row for its measured baseline, provenance and template"
          >
            <SkillTable skills={bySkill} usdPerMtok={usdPerMtok} />
          </SectionCard>

          {/* 5 · Savings by device. */}
          <SectionCard title="Savings by device" subtitle="which host executed the replayed runs">
            <DeviceTable devices={byDevice} />
          </SectionCard>

          {/* 6 · Recent runs — the raw recall ledger. */}
          <SectionCard
            title="Recent runs"
            subtitle="raw recall ledger · each run tagged measured or estimate"
          >
            <RecentRunsTable runs={recentRuns} />
          </SectionCard>

          {/* 7 · Tokens saved 30-day chart + 8 · Honesty charter. */}
          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard title="Tokens saved · 30 days">
              <div className="p-4">
                <TokensSavedChart series={report.series} />
              </div>
            </SectionCard>
            <HonestyCharter />
          </div>

          {report.note && (
            <p className="text-[11px] leading-relaxed text-muted-foreground">{report.note}</p>
          )}
        </>
      )}
    </div>
  );
}
