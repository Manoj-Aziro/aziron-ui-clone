import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { CheckCircle2, Waypoints } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { harnessApi } from '@/services/harnessApiService';
import {
  DeltaChip,
  HBar,
  HarnessEmpty,
  HarnessError,
  HarnessLoading,
  ProviderLabel,
  Sparkline,
  StatusChip,
} from '@/pages/Harness/HarnessShared';
import {
  asList,
  deltaInfo,
  deltaPoints,
  formatCount,
  formatLatency,
  formatPercent,
  formatTime,
  formatTokens,
  formatUsdAdaptive,
  getApiErrorMessage,
  providerBarClass,
} from '@/pages/Harness/harnessFormat';

const RECENT_LIMIT = 8;
const POLL_MS = 10_000;

// Stacked-bar fills — ok rides the brand primary; fallback/error/blocked reuse the
// same amber/red/orange families as the status chips so the split reads at a glance.
const STATUS_FILL = {
  ok: 'var(--primary)',
  fallback: '#f59e0b',
  error: '#ef4444',
  blocked: '#f97316',
};
const STATUS_LABEL = { ok: 'Succeeded', fallback: 'Fallback', error: 'Error', blocked: 'Blocked' };
const STACK_ORDER = ['ok', 'fallback', 'error', 'blocked'];

const shortHour = (value) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:00`;
};

const toneFor = (dir, up, down) => (dir === 'up' ? up : dir === 'down' ? down : 'muted');

// ---- KPI tile -------------------------------------------------------------
function MetricTile({ label, value, note, delta, badge, spark }) {
  return (
    <div className="rounded-lg border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        {delta && <span className="ml-auto">{delta}</span>}
      </div>
      <div className="mt-1.5 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
          {note && <p className="mt-0.5 text-[11px] text-muted-foreground">{note}</p>}
          {badge}
        </div>
        {spark && <div className="flex-none pb-0.5">{spark}</div>}
      </div>
    </div>
  );
}

MetricTile.propTypes = {
  label: PropTypes.string,
  value: PropTypes.node,
  note: PropTypes.node,
  delta: PropTypes.node,
  badge: PropTypes.node,
  spark: PropTypes.node,
};

// ---- Traffic (stacked ok/fallback/error/blocked) --------------------------
function TrafficChart({ series }) {
  const data = useMemo(
    () =>
      (series ?? []).map((b) => ({
        hour: shortHour(b.t),
        ok: Number(b.ok ?? 0),
        fallback: Number(b.fallback ?? 0),
        error: Number(b.error ?? 0),
        blocked: Number(b.blocked ?? 0),
      })),
    [series]
  );

  if (data.length === 0) return <HarnessEmpty message="No hourly traffic yet." />;

  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <XAxis
            dataKey="hour"
            tick={{ fontSize: 10 }}
            interval="preserveStartEnd"
            minTickGap={24}
          />
          <YAxis tick={{ fontSize: 10 }} width={34} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: 'rgba(120,120,120,0.08)' }}
            formatter={(value, name) => [formatCount(value), STATUS_LABEL[name] ?? name]}
            labelFormatter={(label) => `Hour ${label}`}
          />
          {STACK_ORDER.map((key, i) => (
            <Bar
              key={key}
              dataKey={key}
              stackId="traffic"
              fill={STATUS_FILL[key]}
              radius={i === STACK_ORDER.length - 1 ? [2, 2, 0, 0] : undefined}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

TrafficChart.propTypes = { series: PropTypes.arrayOf(PropTypes.object) };

function TrafficLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {STACK_ORDER.map((key) => (
        <span
          key={key}
          className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground"
        >
          <i className="h-2 w-2 rounded-[3px]" style={{ background: STATUS_FILL[key] }} />
          {STATUS_LABEL[key]}
        </span>
      ))}
    </div>
  );
}

// A per-bucket rate strip (fallback / error) below the traffic chart — fed the real
// per-hour counts, with the current 24h rate as the trailing figure.
function RateStrip({ label, values, rate, stroke }) {
  return (
    <div className="grid grid-cols-[128px_1fr] items-center gap-3">
      <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <i className="h-2 w-2 rounded-[3px]" style={{ background: stroke }} />
        {label}
        <b className="ml-auto font-semibold tabular-nums text-foreground/80">{rate}</b>
      </span>
      <div className="h-6">
        {values.some((v) => v > 0) ? (
          <Sparkline values={values} width={520} height={24} stroke={stroke} className="w-full" />
        ) : (
          <div className="h-px w-full translate-y-3 bg-border" />
        )}
      </div>
    </div>
  );
}

RateStrip.propTypes = {
  label: PropTypes.string,
  values: PropTypes.arrayOf(PropTypes.number),
  rate: PropTypes.string,
  stroke: PropTypes.string,
};

// ---- Live requests feed ---------------------------------------------------
function LiveFeed({ rows }) {
  if (rows.length === 0) return <HarnessEmpty message="No requests recorded yet." />;
  return (
    <ul className="divide-y">
      {rows.map((row) => (
        <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
          <span className="w-20 font-mono text-xs tabular-nums text-muted-foreground">
            {formatTime(row.ts)}
          </span>
          <span className="min-w-28 text-sm font-medium">{row.key_name || row.key_id || '—'}</span>
          <span className="text-xs text-muted-foreground">
            <span className="font-mono">{row.model_requested}</span>
            {row.resolved_model && row.resolved_model !== row.model_requested && (
              <>
                {' → '}
                <span className="font-mono">{row.resolved_model}</span>
              </>
            )}
          </span>
          <span className="text-xs text-muted-foreground">
            <ProviderLabel provider={row.provider} />
          </span>
          <span className="ml-auto font-mono text-xs tabular-nums text-muted-foreground">
            {formatLatency(row.latency_ms)}
          </span>
          <span className="w-20 text-right font-mono text-xs tabular-nums text-muted-foreground">
            {formatUsdAdaptive(row.cost_usd)}
          </span>
          <StatusChip status={row.status} />
        </li>
      ))}
    </ul>
  );
}

LiveFeed.propTypes = { rows: PropTypes.arrayOf(PropTypes.object) };

// ---- Events derived from the real ledger ----------------------------------
const EVENT_STYLES = {
  fallback: { icon: '▲', wrap: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
  error: { icon: '!', wrap: 'bg-red-500/10 text-red-600 dark:text-red-400' },
  blocked: { icon: '■', wrap: 'bg-orange-500/10 text-orange-600 dark:text-orange-400' },
};

function eventDescription(row) {
  const key = row.key_name || row.key_id || 'a key';
  const model = row.resolved_model || row.model_requested || 'model';
  const strong = <b className="font-semibold text-foreground">{key}</b>;
  if (row.status === 'fallback') {
    return (
      <>
        {strong} rerouted — {model} served via {row.provider || 'a fallback provider'}
      </>
    );
  }
  if (row.status === 'blocked') {
    return (
      <>
        {strong} blocked — {model} denied by governance
      </>
    );
  }
  return (
    <>
      {strong} failed — ladder exhausted on {model}
      {Number(row.attempts) > 1 ? ` after ${row.attempts} attempts` : ''}
    </>
  );
}

function OverviewEvents({ rows }) {
  const incidents = (rows ?? []).filter((r) => r.status && r.status !== 'ok');
  if (incidents.length === 0) {
    return (
      <div className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
        <CheckCircle2 className="h-4 w-4 flex-none text-emerald-500" />
        No incidents — gateway healthy
      </div>
    );
  }
  return (
    <ul className="divide-y">
      {incidents.map((row) => {
        const s = EVENT_STYLES[row.status] ?? EVENT_STYLES.error;
        return (
          <li key={row.id} className="flex items-start gap-3 px-4 py-2.5 text-xs">
            <span
              className={cn(
                'grid h-5 w-5 flex-none place-items-center rounded text-[11px] font-bold',
                s.wrap
              )}
              aria-hidden="true"
            >
              {s.icon}
            </span>
            <span className="leading-relaxed text-muted-foreground">{eventDescription(row)}</span>
            <span className="ml-auto whitespace-nowrap text-[11px] text-muted-foreground">
              {formatTime(row.ts)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

OverviewEvents.propTypes = { rows: PropTypes.arrayOf(PropTypes.object) };

function CardHead({ title, sub, action }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {sub && <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

CardHead.propTypes = { title: PropTypes.node, sub: PropTypes.node, action: PropTypes.node };

// ---- Page -----------------------------------------------------------------
export default function HarnessOverview() {
  const [overview, setOverview] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Keep a ref to the loader so the polling effect need not re-subscribe.
  const loadRef = useRef(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const [overviewPayload, usagePayload] = await Promise.all([
        harnessApi.overview(),
        harnessApi.usage({ limit: RECENT_LIMIT }),
      ]);
      setOverview(overviewPayload ?? null);
      setRecent(asList(usagePayload));
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load the gateway overview.'));
    } finally {
      if (silent) setRefreshing(false);
      else setLoading(false);
    }
  }, []);

  loadRef.current = load;

  useEffect(() => {
    load();
  }, [load]);

  // Visibility-aware 10s polling: never poll a hidden tab; refresh on return.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') loadRef.current?.({ silent: true });
    };
    const id = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const prev = overview?.prev ?? {};
  const latency = overview?.latency_ms ?? {};
  const unpriced = Number(overview?.unpriced_requests_24h ?? 0);
  const reqSeries = useMemo(
    () => (overview?.series ?? []).map((b) => Number(b.requests ?? 0)),
    [overview]
  );
  const fbSeries = useMemo(
    () => (overview?.series ?? []).map((b) => Number(b.fallback ?? 0)),
    [overview]
  );
  const erSeries = useMemo(
    () => (overview?.series ?? []).map((b) => Number(b.error ?? 0)),
    [overview]
  );
  const spendByProvider = Array.isArray(overview?.spend_by_provider)
    ? overview.spend_by_provider
    : [];
  const maxSpend = spendByProvider.reduce((m, p) => Math.max(m, Number(p.usd) || 0), 0);

  const dReq = deltaInfo(overview?.requests_24h, prev.requests_24h);
  const dTok = deltaInfo(overview?.tokens_24h, prev.tokens_24h);
  const dSpend = deltaInfo(overview?.spend_24h_usd, prev.spend_24h_usd);
  const dErr = deltaPoints(overview?.error_rate, prev.error_rate);
  const dFb = deltaPoints(overview?.fallback_rate, prev.fallback_rate);

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Waypoints className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">Harness gateway</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            Live · updates every 10s
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => load({ silent: true })}
            disabled={loading || refreshing}
          >
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </Button>
        </div>
      </div>

      {loading && <HarnessLoading />}
      {!loading && error && !overview && <HarnessError message={error} onRetry={() => load()} />}

      {!loading && overview && (
        <>
          {/* KPI tiles */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <MetricTile
              label="Requests · 24h"
              value={formatCount(overview.requests_24h)}
              note="vs previous 24h"
              delta={<DeltaChip delta={dReq} tone={toneFor(dReq.dir, 'good', 'muted')} />}
              spark={reqSeries.some((v) => v > 0) ? <Sparkline values={reqSeries} /> : null}
            />
            <MetricTile
              label="Spend · 24h"
              value={formatUsdAdaptive(overview.spend_24h_usd)}
              note="all providers"
              delta={<DeltaChip delta={dSpend} tone={toneFor(dSpend.dir, 'warn', 'good')} />}
              badge={
                unpriced > 0 ? (
                  <span className="mt-1 inline-block rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                    {formatCount(unpriced)} unpriced
                  </span>
                ) : null
              }
            />
            <MetricTile
              label="Tokens · 24h"
              value={formatTokens(overview.tokens_24h)}
              note="in + out"
              delta={<DeltaChip delta={dTok} tone={toneFor(dTok.dir, 'good', 'muted')} />}
            />
            <MetricTile
              label="p50 latency"
              value={formatLatency(latency.p50)}
              note={`p95 ${formatLatency(latency.p95)}`}
            />
            <MetricTile
              label="Fallback rate"
              value={formatPercent(overview.fallback_rate)}
              note="rerouted, not dropped"
              delta={<DeltaChip delta={dFb} tone={toneFor(dFb.dir, 'warn', 'good')} />}
            />
            <MetricTile
              label="Error rate"
              value={formatPercent(overview.error_rate)}
              note="ladder exhausted"
              delta={<DeltaChip delta={dErr} tone={toneFor(dErr.dir, 'bad', 'good')} />}
            />
          </div>

          {/* Traffic + spend */}
          <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
            <div className="rounded-lg border bg-card shadow-sm">
              <CardHead title="Traffic" sub="per hour · last 24h" action={<TrafficLegend />} />
              <div className="p-4">
                <TrafficChart series={overview.series} />
                <div className="mt-3 flex flex-col gap-1.5">
                  <RateStrip
                    label="Fallbacks"
                    values={fbSeries}
                    rate={formatPercent(overview.fallback_rate)}
                    stroke={STATUS_FILL.fallback}
                  />
                  <RateStrip
                    label="Errors"
                    values={erSeries}
                    rate={formatPercent(overview.error_rate)}
                    stroke={STATUS_FILL.error}
                  />
                </div>
              </div>
            </div>

            <div className="rounded-lg border bg-card shadow-sm">
              <CardHead title="Spend · 24h" sub="by provider" />
              <div className="px-4 pb-2 pt-4">
                <p className="text-2xl font-semibold tabular-nums tracking-tight">
                  {formatUsdAdaptive(overview.spend_24h_usd)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  measured cost across {formatCount(spendByProvider.length)}{' '}
                  {spendByProvider.length === 1 ? 'provider' : 'providers'}
                  {unpriced > 0 ? ` · ${formatCount(unpriced)} unpriced` : ''}
                </p>
              </div>
              <div className="flex flex-col gap-2.5 px-4 pb-4 pt-2">
                {spendByProvider.length === 0 ? (
                  <p className="py-2 text-xs text-muted-foreground">
                    No provider spend in the last 24h.
                  </p>
                ) : (
                  spendByProvider.map((p) => (
                    <HBar
                      key={p.provider}
                      label={<ProviderLabel provider={p.provider} />}
                      pct={maxSpend > 0 ? (Number(p.usd) / maxSpend) * 100 : 0}
                      value={formatUsdAdaptive(p.usd)}
                      barClassName={providerBarClass(p.provider)}
                    />
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Live feed + events */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-lg border bg-card shadow-sm">
              <CardHead
                title="Live requests"
                sub="latest through the gateway"
                action={
                  <Link to="/harness/requests" className="text-xs font-medium text-primary">
                    Open requests →
                  </Link>
                }
              />
              <LiveFeed rows={recent} />
            </div>
            <div className="rounded-lg border bg-card shadow-sm">
              <CardHead title="Events" sub="derived from the request ledger" />
              <OverviewEvents rows={recent} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
