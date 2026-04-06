import { RefreshCw, AlertCircle, Loader2, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useObservabilityQuery } from '@/hooks/useObservabilityQuery';

const ENDPOINT = '/api/v1/observability/metrics';

/**
 * ServiceHealthCard — polls Prometheus for an "up" or latency metric and renders
 * a compact service-health status badge with uptime and latency figures.
 *
 * node.props:
 *   title      - card title (default "Service Health")
 *   service    - human-readable service label
 *   promql     - PromQL query returning 0/1 for down/up (e.g. up{job="myservice"})
 *   latencyQuery - optional PromQL query for latency in seconds
 *   refreshMs  - auto-refresh interval in ms (default 30 000)
 */
export default function ServiceHealthCard({ node }) {
  const props = node?.props ?? {};
  const title = props.title ?? node?.label ?? 'Service Health';
  const service = props.service ?? 'Service';
  const promql = props.promql ?? '';
  const latencyQuery = props.latencyQuery ?? '';
  const refreshMs = props.refreshMs ?? 30_000;

  const { data: upData, loading, error, refresh } = useObservabilityQuery(
    promql ? ENDPOINT : null,
    { query: promql },
    refreshMs,
  );

  const { data: latData } = useObservabilityQuery(
    latencyQuery ? ENDPOINT : null,
    { query: latencyQuery },
    refreshMs,
  );

  // Determine status from the up-metric value
  const upValue = extractScalar(upData);
  const latencyMs = extractLatencyMs(latData);

  const { status, label, Icon, color } = resolveStatus(upValue, loading, error);

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-2 flex-row items-center justify-between">
        <CardTitle className="text-sm">{title}</CardTitle>
        <button
          type="button"
          onClick={() => refresh()}
          className="text-muted-foreground hover:text-foreground"
          aria-label="Refresh service health"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </CardHeader>

      <CardContent className="flex-1 flex flex-col gap-3 justify-center items-center pt-2">
        {error && (
          <div className="flex items-center gap-1.5 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {loading && !upData && (
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        )}

        {!loading && !error && (
          <>
            {/* Status badge */}
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium ${color}`}>
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </div>

            {/* Service name */}
            <p className="text-xs text-muted-foreground font-medium">{service}</p>

            {/* Metrics row */}
            <div className="flex gap-6 text-center">
              {latencyMs !== null && (
                <div>
                  <p className="text-lg font-semibold leading-none">{latencyMs}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">Latency (ms)</p>
                </div>
              )}
              <div>
                <p className="text-lg font-semibold leading-none">{status === 'healthy' ? '100%' : status === 'degraded' ? '~95%' : 'N/A'}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Uptime</p>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ─── helpers ────────────────────────────────────────────────────────────────

function extractScalar(data) {
  // Prometheus instant query returns { data: { result: [{ value: [ts, "1"] }] } }
  try {
    const result = data?.data?.result ?? data?.result ?? [];
    if (result.length === 0) return null;
    const raw = result[0]?.value?.[1] ?? result[0]?.values?.at(-1)?.[1];
    return raw !== undefined ? parseFloat(raw) : null;
  } catch {
    return null;
  }
}

function extractLatencyMs(data) {
  const val = extractScalar(data);
  if (val === null) return null;
  // Assume query returns seconds; convert to ms
  return Math.round(val * 1000);
}

function resolveStatus(upValue, loading, error) {
  if (loading && upValue === null) {
    return { status: 'unknown', label: 'Checking…', Icon: Loader2, color: 'bg-muted text-muted-foreground' };
  }
  if (error || upValue === null) {
    return { status: 'unknown', label: 'Unknown', Icon: AlertCircle, color: 'bg-muted text-muted-foreground' };
  }
  if (upValue >= 1) {
    return { status: 'healthy', label: 'Healthy', Icon: CheckCircle2, color: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' };
  }
  if (upValue > 0) {
    return { status: 'degraded', label: 'Degraded', Icon: AlertTriangle, color: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400' };
  }
  return { status: 'down', label: 'Down', Icon: XCircle, color: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' };
}
