import { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { AlertTriangle, CheckCircle2, PiggyBank, Sparkles } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { harnessApi } from '@/services/harnessApiService';
import { HBar, HarnessError, HarnessLoading, StatCard } from '@/pages/Harness/HarnessShared';
import {
  formatCount,
  formatDateTime,
  formatTokens,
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

// Savings-by-source bars — rendered ONLY when the report carries a real `sources`
// breakdown. No synthetic split is invented when the field is absent.
function SourceBars({ sources }) {
  const max = sources.reduce((m, s) => Math.max(m, Math.abs(Number(s.usd) || 0)), 0);
  return (
    <div className="rounded-lg border bg-card shadow-sm">
      <div className="border-b px-4 py-3">
        <h2 className="text-sm font-semibold">Where the savings come from</h2>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          measured only · cost-equivalent tokens
        </p>
      </div>
      <div className="flex flex-col gap-2.5 p-4">
        {sources.map((s) => {
          const usd = Number(s.usd) || 0;
          const neg = usd < 0;
          return (
            <HBar
              key={s.key || s.label}
              label={s.label || s.key}
              pct={max > 0 ? (Math.abs(usd) / max) * 100 : 0}
              value={formatUsdAdaptive(usd)}
              barClassName={neg ? 'bg-red-500' : 'bg-primary'}
              valueClassName={neg ? 'text-red-600 dark:text-red-400' : undefined}
            />
          );
        })}
      </div>
    </div>
  );
}

SourceBars.propTypes = { sources: PropTypes.arrayOf(PropTypes.object) };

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

function RunStatusChip({ status }) {
  return (
    <span className="inline-block rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium capitalize text-muted-foreground">
      {status || 'unknown'}
    </span>
  );
}

RunStatusChip.propTypes = {
  status: PropTypes.string,
};

function RecentRunsTable({ runs }) {
  if (!Array.isArray(runs) || runs.length === 0) {
    return <p className="p-4 text-sm text-muted-foreground">No recent recall activity.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/50">
          <tr className="border-b text-left text-muted-foreground">
            <th className="px-4 py-3">Prompt</th>
            <th className="px-4 py-3 text-right">Freq</th>
            <th className="px-4 py-3 text-right">Avg tokens</th>
            <th className="px-4 py-3 text-right">ROI tokens</th>
            <th className="px-4 py-3 text-right">Hot score</th>
            <th className="px-4 py-3">Last seen</th>
            <th className="px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run, index) => (
            <tr
              key={`${run.prompt}-${run.last_seen}-${index}`}
              className="border-b last:border-0 hover:bg-muted/40"
            >
              <td className="max-w-md px-4 py-3">
                <span className="line-clamp-2 text-xs">{run.prompt || '—'}</span>
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                {formatCount(run.frequency)}
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                {formatTokens(run.avg_tokens)}
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatTokens(run.roi_tokens)}
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-muted-foreground">
                {formatCount(Math.round(Number(run.hot_score ?? 0)))}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                {formatDateTime(run.last_seen)}
              </td>
              <td className="px-4 py-3">
                <RunStatusChip status={run.status} />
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
  const runs = Array.isArray(report?.runs) ? report.runs : [];
  const sources = Array.isArray(report?.sources) ? report.sources : [];

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <PiggyBank className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">Savings</h1>
        </div>
        <div className="flex items-center gap-3">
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
          {/* Measured is headlined; the sumstrip carries the muted secondary figures. */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <HeadlineFigure
              label="Measured savings · USD"
              value={formatUsdAdaptive(measured.usd)}
              accent="good"
              sub="realized — Atlas's own attributed figures"
            />
            <HeadlineFigure
              label="Measured savings · tokens"
              value={formatTokens(measured.tokens)}
              accent="good"
              sub="priced from measured savings only"
            />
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
            <StatCard value={formatCount(runs.length)} label="recall runs · in window" />
            <StatCard
              value={report.scope ? report.scope : 'org'}
              accent="muted"
              label="attribution scope"
            />
          </div>

          {sources.length > 0 ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <SourceBars sources={sources} />
              <HonestyCharter />
            </div>
          ) : (
            <HonestyCharter />
          )}

          <div className="rounded-lg border bg-card shadow-sm">
            <div className="border-b px-4 py-3">
              <h2 className="text-sm font-semibold">Tokens saved · 30 days</h2>
            </div>
            <div className="p-4">
              <TokensSavedChart series={report.series} />
            </div>
          </div>

          <div className="rounded-lg border bg-card shadow-sm">
            <div className="border-b px-4 py-3">
              <h2 className="text-sm font-semibold">Recent recall activity</h2>
            </div>
            <RecentRunsTable runs={runs} />
          </div>

          {report.note && (
            <p className="text-[11px] leading-relaxed text-muted-foreground">{report.note}</p>
          )}
        </>
      )}
    </div>
  );
}
