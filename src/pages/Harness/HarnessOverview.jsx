import { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { Waypoints } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { Button } from '@/components/ui/button';
import { harnessApi } from '@/services/harnessApiService';
import {
  HarnessEmpty,
  HarnessError,
  HarnessLoading,
  ProviderLabel,
  StatusChip,
} from '@/pages/Harness/HarnessShared';
import {
  asList,
  formatCount,
  formatLatency,
  formatPercent,
  formatTime,
  formatTokens,
  formatUsd,
  getApiErrorMessage,
} from '@/pages/Harness/harnessFormat';

const RECENT_REQUEST_LIMIT = 8;

function KpiTile({ label, value, note }) {
  return (
    <div className="rounded-lg border bg-card p-4 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1.5 text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
      {note && <p className="mt-0.5 text-[11px] text-muted-foreground">{note}</p>}
    </div>
  );
}

KpiTile.propTypes = {
  label: PropTypes.string,
  value: PropTypes.node,
  note: PropTypes.string,
};

function HourlyRequestsChart({ series }) {
  const data = useMemo(
    () =>
      (series ?? []).map((bucket) => ({
        hour: formatTime(bucket.t).replace(/:\d{2}(\s|$)/, '$1'),
        requests: Number(bucket.requests ?? 0),
      })),
    [series]
  );

  if (data.length === 0) {
    return <HarnessEmpty message="No hourly data yet." />;
  }

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <XAxis dataKey="hour" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 10 }} width={40} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: 'rgba(120, 120, 120, 0.08)' }}
            formatter={(value) => [formatCount(value), 'Requests']}
          />
          {/* --primary holds a complete oklch() color in this repo's index.css,
              so it must be used via var() directly — hsl(var(--primary)) is
              invalid CSS and renders the bars invisible. */}
          <Bar dataKey="requests" fill="var(--primary)" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

HourlyRequestsChart.propTypes = {
  series: PropTypes.arrayOf(PropTypes.shape({ t: PropTypes.string, requests: PropTypes.number })),
};

function RecentRequestsList({ rows }) {
  if (rows.length === 0) {
    return <HarnessEmpty message="No requests recorded yet." />;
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
          <span className="ml-auto font-mono text-xs tabular-nums text-muted-foreground">
            {formatLatency(row.latency_ms)}
          </span>
          <span className="w-20 text-right font-mono text-xs tabular-nums text-muted-foreground">
            {formatUsd(row.cost_usd, { precise: true })}
          </span>
          <StatusChip status={row.status} />
        </li>
      ))}
    </ul>
  );
}

RecentRequestsList.propTypes = {
  rows: PropTypes.arrayOf(PropTypes.object),
};

export default function HarnessOverview() {
  const [overview, setOverview] = useState(null);
  const [recentRequests, setRecentRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [overviewPayload, usagePayload] = await Promise.all([
        harnessApi.overview(),
        harnessApi.usage({ limit: RECENT_REQUEST_LIMIT }),
      ]);
      setOverview(overviewPayload ?? null);
      setRecentRequests(asList(usagePayload));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load the gateway overview.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Waypoints className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">Harness gateway</h1>
        </div>
        <Button size="sm" variant="outline" onClick={load} disabled={loading}>
          Refresh
        </Button>
      </div>

      {loading && <HarnessLoading />}
      {!loading && error && <HarnessError message={error} onRetry={load} />}

      {!loading && !error && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <KpiTile label="Requests · 24h" value={formatCount(overview?.requests_24h)} />
            <KpiTile label="Tokens · 24h" value={formatTokens(overview?.tokens_24h)} />
            <KpiTile label="Spend · 24h" value={formatUsd(overview?.spend_24h_usd)} />
            <KpiTile
              label="Error rate"
              value={formatPercent(overview?.error_rate)}
              note="ladder exhausted"
            />
            <KpiTile
              label="Fallback rate"
              value={formatPercent(overview?.fallback_rate)}
              note="rerouted, not dropped"
            />
          </div>

          <div className="rounded-lg border bg-card shadow-sm">
            <div className="border-b px-4 py-3">
              <h2 className="text-sm font-semibold">Requests per hour</h2>
            </div>
            <div className="p-4">
              <HourlyRequestsChart series={overview?.series} />
            </div>
          </div>

          <div className="rounded-lg border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="text-sm font-semibold">Recent requests</h2>
              <Link to="/harness/requests" className="text-xs font-medium text-primary">
                View all
              </Link>
            </div>
            <RecentRequestsList rows={recentRequests} />
          </div>
        </>
      )}
    </div>
  );
}
