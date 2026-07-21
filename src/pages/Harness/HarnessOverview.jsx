import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { CheckCircle2, Waypoints } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { harnessApi } from '@/services/harnessApiService';
import {
  BudgetBar,
  HarnessError,
  HarnessLoading,
  HealthChip,
  ProviderLabel,
  RangeSelector,
  SpendByProviderBars,
  StatTile,
  StatusChip,
  TrafficChart,
} from '@/pages/Harness/HarnessShared';
import {
  aggregateProviders,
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
  toMillis,
} from '@/pages/Harness/harnessFormat';

const POLL_MS = 10_000;
const FEED_LIMIT = 8;
const EVENT_LIMIT = 12;
// One broad ledger pull feeds the live feed, the events list and — because the
// /overview endpoint only ever returns a 24h series — the client-side 7d/30d
// aggregation. Every derived figure still traces to a real ledger row.
const LEDGER_LIMIT = 500;

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

// Range → window length, bucket granularity, and the copy shown on the traffic
// and spend cards. 24h rides the server's own hourly series; 7d/30d bucket the
// ledger by day.
const RANGE_MS = { '24h': 24 * HOUR_MS, '7d': 7 * DAY_MS, '30d': 30 * DAY_MS };
const RANGE_STEP = { '24h': HOUR_MS, '7d': DAY_MS, '30d': DAY_MS };
const RANGE_META = {
  '24h': { chartSub: 'per hour · last 24 h', spendSub: 'last 24 h by provider', dur: '24 h' },
  '7d': { chartSub: 'per day · last 7 days', spendSub: 'last 7 days by provider', dur: '7 days' },
  '30d': {
    chartSub: 'per day · last 30 days',
    spendSub: 'last 30 days by provider',
    dur: '30 days',
  },
};

// Sparkline accents — requests/latency ride the brand primary; spend/fallback/
// error reuse the status-chip families so a KPI's trend colour echoes its meaning.
const SPARK = { spend: '#8b5cf6', fallback: '#f59e0b', error: '#ef4444' };
const EMPTY_DELTA = { dir: 'flat', text: '' };

const toneFor = (dir, up, down) => (dir === 'up' ? up : dir === 'down' ? down : 'muted');

// Nearest-rank percentile over a real latency sample; null (not 0) when the
// bucket has no measured latency so a caller can render an honest gap.
function percentile(nums, p) {
  const arr = (nums ?? []).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (arr.length === 0) return null;
  const idx = Math.min(arr.length - 1, Math.max(0, Math.ceil((p / 100) * arr.length) - 1));
  return arr[idx];
}

// Bucket real ledger rows onto a fixed time grid — [startMs, startMs+count*step)
// — keeping empty buckets so the series shows honest zero-traffic gaps rather
// than a compressed, misleading curve.
function bucketize(rows, startMs, stepMs, count) {
  const buckets = Array.from({ length: count }, (_, i) => ({
    t: startMs + i * stepMs,
    requests: 0,
    ok: 0,
    fallback: 0,
    error: 0,
    blocked: 0,
    tokens: 0,
    spend: 0,
    latencies: [],
  }));
  for (const r of rows ?? []) {
    const t = toMillis(r.ts);
    if (t == null) continue;
    const idx = Math.floor((t - startMs) / stepMs);
    if (idx < 0 || idx >= count) continue;
    const b = buckets[idx];
    b.requests += 1;
    if (r.status && b[r.status] !== undefined) b[r.status] += 1;
    b.tokens += (Number(r.tokens_in) || 0) + (Number(r.tokens_out) || 0);
    b.spend += Number(r.cost_usd) || 0;
    const ms = Number(r.latency_ms);
    if (Number.isFinite(ms) && ms > 0) b.latencies.push(ms);
  }
  return buckets;
}

// Roll a window of ledger rows into the scalar KPIs (real rows only — every
// request counts, even a blocked/exhausted row that carries no served provider).
function windowStats(rows) {
  let requests = 0;
  let ok = 0;
  let fb = 0;
  let er = 0;
  let blk = 0;
  let tokens = 0;
  let spend = 0;
  const lat = [];
  for (const r of rows ?? []) {
    requests += 1;
    if (r.status === 'ok') ok += 1;
    else if (r.status === 'fallback') fb += 1;
    else if (r.status === 'error') er += 1;
    else if (r.status === 'blocked') blk += 1;
    tokens += (Number(r.tokens_in) || 0) + (Number(r.tokens_out) || 0);
    spend += Number(r.cost_usd) || 0;
    const ms = Number(r.latency_ms);
    if (Number.isFinite(ms) && ms > 0) lat.push(ms);
  }
  return {
    requests,
    ok,
    fb,
    er,
    blk,
    tokens,
    spend,
    p50: percentile(lat, 50),
    p95: percentile(lat, 95),
    fbRate: requests ? fb / requests : 0,
    erRate: requests ? er / requests : 0,
  };
}

const dayLabel = (t) => {
  const ms = toMillis(t);
  if (ms == null) return '';
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

// Normalise the selected range into one view object the JSX renders. 24h trusts
// the server's authoritative /overview scalars + hourly series; 7d/30d derive
// everything from the ledger window, with the prior equal window for deltas.
function computeView(range, overview, ledger, now) {
  const rangeMs = RANGE_MS[range] ?? RANGE_MS['24h'];
  const stepMs = RANGE_STEP[range] ?? HOUR_MS;
  const windowRows = (ledger ?? []).filter((r) => {
    const t = toMillis(r.ts);
    return t != null && t >= now - rangeMs && t <= now;
  });
  const incidents = windowRows.filter((r) => r.status && r.status !== 'ok').slice(0, EVENT_LIMIT);

  if (range === '24h' && overview) {
    const series = Array.isArray(overview.series) ? overview.series : [];
    const startMs = series.length ? toMillis(series[0].t) : now - rangeMs;
    // Ledger buckets on the same hourly grid supply spend/token/latency trends
    // the /overview series does not carry.
    const hourly = bucketize(ledger, startMs ?? now - rangeMs, HOUR_MS, series.length || 24);
    const prev = overview.prev ?? {};
    const lat = overview.latency_ms ?? {};
    return {
      requests: Number(overview.requests_24h ?? 0),
      tokens: Number(overview.tokens_24h ?? 0),
      spend: Number(overview.spend_24h_usd ?? 0),
      errorRate: Number(overview.error_rate ?? 0),
      fallbackRate: Number(overview.fallback_rate ?? 0),
      p50: Number(lat.p50 ?? 0),
      p95: Number(lat.p95 ?? 0),
      unpriced: Number(overview.unpriced_requests_24h ?? 0),
      series,
      labelFor: undefined,
      spendByProvider: Array.isArray(overview.spend_by_provider) ? overview.spend_by_provider : [],
      deltas: {
        req: deltaInfo(overview.requests_24h, prev.requests_24h),
        spend: deltaInfo(overview.spend_24h_usd, prev.spend_24h_usd),
        tok: deltaInfo(overview.tokens_24h, prev.tokens_24h),
        // /overview.prev carries no latency baseline — hide the chip rather than
        // invent a comparison.
        lat: EMPTY_DELTA,
        fb: deltaPoints(overview.fallback_rate, prev.fallback_rate),
        er: deltaPoints(overview.error_rate, prev.error_rate),
      },
      sparks: {
        req: series.map((b) => Number(b.requests ?? 0)),
        spend: hourly.map((b) => b.spend),
        tok: hourly.map((b) => b.tokens),
        lat: hourly.map((b) => percentile(b.latencies, 50) ?? 0),
        fb: series.map((b) => Number(b.fallback ?? 0)),
        er: series.map((b) => Number(b.error ?? 0)),
      },
      incidents,
    };
  }

  // 7d / 30d — real ledger aggregation.
  const count = Math.max(1, Math.round(rangeMs / stepMs));
  const startMs = now - count * stepMs;
  const buckets = bucketize(ledger, startMs, stepMs, count);
  const cur = windowStats(windowRows);
  const prevRows = (ledger ?? []).filter((r) => {
    const t = toMillis(r.ts);
    return t != null && t >= now - 2 * rangeMs && t < now - rangeMs;
  });
  const prev = windowStats(prevRows);
  const spendByProvider = [...aggregateProviders(windowRows).entries()]
    .map(([provider, e]) => ({ provider, usd: e.spend, requests: e.requests }))
    .sort((a, b) => b.usd - a.usd);
  const unpriced = windowRows.filter(
    (r) =>
      (r.status === 'ok' || r.status === 'fallback') &&
      r.provider &&
      (Number(r.cost_usd) || 0) === 0 &&
      (Number(r.tokens_in) || 0) + (Number(r.tokens_out) || 0) > 0
  ).length;
  return {
    requests: cur.requests,
    tokens: cur.tokens,
    spend: cur.spend,
    errorRate: cur.erRate,
    fallbackRate: cur.fbRate,
    p50: cur.p50 ?? 0,
    p95: cur.p95 ?? 0,
    unpriced,
    series: buckets.map((b) => ({
      t: b.t,
      requests: b.requests,
      ok: b.ok,
      fallback: b.fallback,
      error: b.error,
      blocked: b.blocked,
    })),
    labelFor: dayLabel,
    spendByProvider,
    deltas: {
      req: deltaInfo(cur.requests, prev.requests),
      spend: deltaInfo(cur.spend, prev.spend),
      tok: deltaInfo(cur.tokens, prev.tokens),
      lat: deltaInfo(cur.p50, prev.p50),
      fb: deltaPoints(cur.fbRate, prev.fbRate),
      er: deltaPoints(cur.erRate, prev.erRate),
    },
    sparks: {
      req: buckets.map((b) => b.requests),
      spend: buckets.map((b) => b.spend),
      tok: buckets.map((b) => b.tokens),
      lat: buckets.map((b) => percentile(b.latencies, 50) ?? 0),
      fb: buckets.map((b) => b.fallback),
      er: buckets.map((b) => b.error),
    },
    incidents,
  };
}

const gatewayHealth = (view) => {
  if (!view || view.requests === 0) return 'idle';
  if (view.errorRate >= 0.5) return 'down';
  if (view.errorRate > 0 || view.fallbackRate > 0.1) return 'degraded';
  return 'healthy';
};

// ---- Local (page-specific) pieces ----------------------------------------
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

// Legend mirrors the shared TrafficChart palette (requests = primary, fallbacks
// = amber, errors = red).
function TrafficLegend() {
  const items = [
    ['Requests', 'var(--primary)'],
    ['Fallbacks', SPARK.fallback],
    ['Errors', SPARK.error],
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {items.map(([label, color]) => (
        <span
          key={label}
          className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground"
        >
          <i className="h-2 w-2 rounded-[3px]" style={{ background: color }} />
          {label}
        </span>
      ))}
    </div>
  );
}

function UnpricedBadge({ n }) {
  if (!(n > 0)) return null;
  return (
    <span className="mt-1 inline-block rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
      {formatCount(n)} unpriced
    </span>
  );
}

UnpricedBadge.propTypes = { n: PropTypes.number };

function LiveFeed({ rows }) {
  if (rows.length === 0) {
    return <p className="p-4 text-sm text-muted-foreground">No requests recorded yet.</p>;
  }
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
          <span className="ml-auto w-20 text-right font-mono text-xs tabular-nums text-muted-foreground">
            {formatUsdAdaptive(row.cost_usd)}
          </span>
          <span className="w-16 text-right font-mono text-xs tabular-nums text-muted-foreground">
            {formatLatency(row.latency_ms)}
          </span>
          <StatusChip status={row.status} />
        </li>
      ))}
    </ul>
  );
}

LiveFeed.propTypes = { rows: PropTypes.arrayOf(PropTypes.object) };

// Events are derived from real ledger rows — fallback = amber, error = red,
// blocked = orange — never fabricated. A clean window says so honestly.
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
  if (rows.length === 0) {
    return (
      <div className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
        <CheckCircle2 className="h-4 w-4 flex-none text-emerald-500" />
        No incidents — gateway healthy
      </div>
    );
  }
  return (
    <ul className="divide-y">
      {rows.map((row) => {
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

// ---- Page -----------------------------------------------------------------
export default function HarnessOverview() {
  const [overview, setOverview] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [keys, setKeys] = useState([]);
  const [range, setRange] = useState('24h');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadRef = useRef(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const [overviewPayload, usagePayload, keysPayload] = await Promise.all([
        harnessApi.overview(),
        harnessApi.usage({ limit: LEDGER_LIMIT }),
        // Keys feed the month-to-date hero; a keys failure degrades that number
        // to an honest empty rather than failing the whole page.
        harnessApi.keys().catch(() => []),
      ]);
      setOverview(overviewPayload ?? null);
      setLedger(asList(usagePayload));
      setKeys(asList(keysPayload));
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

  // Range switching is a pure re-derivation over data already in hand (no
  // refetch) — snappy, and every number still traces to a real row.
  const view = useMemo(
    () => (overview || ledger.length ? computeView(range, overview, ledger, Date.now()) : null),
    [range, overview, ledger]
  );

  const feedRows = useMemo(() => ledger.slice(0, FEED_LIMIT), [ledger]);
  const mtd = useMemo(
    () => (keys ?? []).reduce((sum, k) => sum + (Number(k.spend_month_usd) || 0), 0),
    [keys]
  );
  const keyCount = (keys ?? []).length;
  const health = gatewayHealth(view);

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Waypoints className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">Harness gateway</h1>
          {view && <HealthChip status={health} />}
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

      <div className="flex flex-wrap items-center gap-3">
        <RangeSelector value={range} onChange={setRange} />
        <span className="text-[11px] text-muted-foreground">window · {RANGE_META[range].dur}</span>
      </div>

      {loading && <HarnessLoading />}
      {!loading && error && !view && <HarnessError message={error} onRetry={() => load()} />}

      {!loading && view && (
        <>
          {/* KPI tiles — each with a period-over-period delta chip + a real sparkline */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <StatTile
              label="Requests"
              value={formatCount(view.requests)}
              delta={view.deltas.req}
              deltaTone={toneFor(view.deltas.req.dir, 'good', 'muted')}
              sparkline={view.sparks.req}
              note="vs previous period"
            />
            <StatTile
              label="Spend"
              value={formatUsdAdaptive(view.spend)}
              delta={view.deltas.spend}
              deltaTone={toneFor(view.deltas.spend.dir, 'warn', 'good')}
              sparkline={view.sparks.spend}
              sparkColor={SPARK.spend}
              note="all providers"
              badge={<UnpricedBadge n={view.unpriced} />}
            />
            <StatTile
              label="Tokens"
              value={formatTokens(view.tokens)}
              delta={view.deltas.tok}
              deltaTone={toneFor(view.deltas.tok.dir, 'good', 'muted')}
              sparkline={view.sparks.tok}
              note="in + out"
            />
            <StatTile
              label="p50 latency"
              value={formatLatency(view.p50)}
              delta={view.deltas.lat}
              deltaTone={toneFor(view.deltas.lat.dir, 'bad', 'good')}
              sparkline={view.sparks.lat}
              note={`p95 ${formatLatency(view.p95)}`}
            />
            <StatTile
              label="Fallback rate"
              value={formatPercent(view.fallbackRate)}
              delta={view.deltas.fb}
              deltaTone={toneFor(view.deltas.fb.dir, 'warn', 'good')}
              sparkline={view.sparks.fb}
              sparkColor={SPARK.fallback}
              note="rerouted, not dropped"
            />
            <StatTile
              label="Error rate"
              value={formatPercent(view.errorRate)}
              delta={view.deltas.er}
              deltaTone={toneFor(view.deltas.er.dir, 'bad', 'good')}
              sparkline={view.sparks.er}
              sparkColor={SPARK.error}
              note="ladder exhausted"
            />
          </div>

          {/* Traffic + spend */}
          <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
            <div className="rounded-lg border bg-card shadow-sm">
              <CardHead
                title="Traffic"
                sub={RANGE_META[range].chartSub}
                action={<TrafficLegend />}
              />
              <div className="p-4">
                <TrafficChart
                  series={view.series}
                  labelFor={view.labelFor}
                  fallbackRate={formatPercent(view.fallbackRate)}
                  errorRate={formatPercent(view.errorRate)}
                  emptyMessage="No traffic in this window."
                />
              </div>
            </div>

            <div className="rounded-lg border bg-card shadow-sm">
              <CardHead title="Spend" sub="month to date" />
              <div className="px-4 pb-2 pt-4">
                <p className="text-2xl font-semibold tabular-nums tracking-tight">
                  {formatUsdAdaptive(mtd)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  across {formatCount(keyCount)} {keyCount === 1 ? 'key' : 'keys'} · resets on the
                  1st
                </p>
                <div className="mt-3">
                  <BudgetBar used={mtd} cap={null} />
                </div>
              </div>
              <div className="px-4 pb-1 pt-3">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {RANGE_META[range].spendSub}
                </span>
              </div>
              <div className="px-4 pb-4 pt-2">
                <SpendByProviderBars
                  rows={view.spendByProvider}
                  emptyMessage={`No provider spend in the last ${RANGE_META[range].dur}.`}
                />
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
              <LiveFeed rows={feedRows} />
            </div>
            <div className="rounded-lg border bg-card shadow-sm">
              <CardHead title="Events" sub={`incidents · last ${RANGE_META[range].dur}`} />
              <OverviewEvents rows={view.incidents} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
