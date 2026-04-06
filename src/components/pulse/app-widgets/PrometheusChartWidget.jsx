import { RefreshCw, AlertCircle, Loader2 } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useObservabilityQuery } from '@/hooks/useObservabilityQuery';

const ENDPOINT = '/api/v1/observability/metrics';

/**
 * PrometheusChartWidget — polls Prometheus metrics and renders as a line chart.
 *
 * @param {{ node: object, liveData?: object }} props
 *   node.props.promql   - PromQL query string
 *   node.props.title    - widget title
 *   node.props.range    - time range e.g. "1h"
 *   node.props.step     - resolution step e.g. "15s"
 *   node.props.refreshMs - auto-refresh interval in ms (default 30000)
 */
export default function PrometheusChartWidget({ node }) {
  const props = node?.props ?? {};
  const title = props.title ?? node?.label ?? 'Metrics';
  const promql = props.promql ?? '';
  const range = props.range ?? '1h';
  const step = props.step ?? '30s';
  const refreshMs = props.refreshMs ?? 30_000;

  const { data, loading, error, refresh } = useObservabilityQuery(
    promql ? ENDPOINT : null,
    { query: promql, range, step },
    refreshMs,
  );

  const chartData = normalizePrometheus(data);

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-2 flex-row items-center justify-between">
        <CardTitle className="text-sm">{title}</CardTitle>
        <button
          type="button"
          onClick={() => refresh()}
          className="text-muted-foreground hover:text-foreground"
          aria-label="Refresh metrics"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </CardHeader>
      <CardContent className="flex-1 min-h-0">
        {error && (
          <div className="flex items-center gap-1.5 text-xs text-destructive h-full">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}
        {loading && !data && (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}
        {chartData.length > 0 && (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="time" tick={{ fontSize: 10 }} tickFormatter={formatTs} />
              <YAxis tick={{ fontSize: 10 }} width={40} />
              <Tooltip
                labelFormatter={formatTs}
                contentStyle={{ fontSize: 11 }}
              />
              {Object.keys(chartData[0] ?? {})
                .filter((k) => k !== 'time')
                .map((key, i) => (
                  <Line
                    key={key}
                    type="monotone"
                    dataKey={key}
                    stroke={COLORS[i % COLORS.length]}
                    dot={false}
                    strokeWidth={1.5}
                  />
                ))}
            </LineChart>
          </ResponsiveContainer>
        )}
        {!loading && !error && chartData.length === 0 && (
          <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
            No data
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const COLORS = ['#6366f1', '#22d3ee', '#f59e0b', '#10b981', '#f43f5e'];

function formatTs(ts) {
  if (!ts) return '';
  const d = new Date(typeof ts === 'number' ? ts * 1000 : ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** Normalize Prometheus range_query result → [{ time, metric_label: value }] */
function normalizePrometheus(resp) {
  if (!resp) return [];
  const results = resp?.data?.result ?? resp?.result ?? [];
  if (!Array.isArray(results) || !results.length) return [];

  // Build a unified timeline
  const timeMap = {};
  results.forEach((series, idx) => {
    const label =
      (series.metric?.__name__ ??
      Object.entries(series.metric ?? {})
        .map(([k, v]) => `${k}="${v}"`)
        .join(',')) ||
      `series_${idx}`;
    (series.values ?? []).forEach(([ts, val]) => {
      const t = Number(ts);
      if (!timeMap[t]) timeMap[t] = { time: t };
      timeMap[t][label] = parseFloat(val);
    });
  });

  return Object.values(timeMap).sort((a, b) => a.time - b.time);
}
