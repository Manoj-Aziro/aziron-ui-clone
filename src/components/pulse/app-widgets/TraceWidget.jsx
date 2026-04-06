import { RefreshCw, AlertCircle, Loader2, Clock, Server } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useObservabilityQuery } from '@/hooks/useObservabilityQuery';

const ENDPOINT = '/api/v1/observability/traces';

/**
 * TraceWidget — polls Tempo traces and renders a summary table.
 *
 * node.props:
 *   service    - service name filter
 *   limit      - number of traces (default 20)
 *   since      - e.g. "1h"
 *   title      - widget title
 *   refreshMs  - auto-refresh interval in ms (default 30000)
 */
export default function TraceWidget({ node }) {
  const props = node?.props ?? {};
  const title = props.title ?? node?.label ?? 'Traces';
  const service = props.service ?? '';
  const limit = props.limit ?? 20;
  const since = props.since ?? '1h';
  const refreshMs = props.refreshMs ?? 30_000;

  const { data, loading, error, refresh } = useObservabilityQuery(
    ENDPOINT,
    { service, limit, since },
    refreshMs,
  );

  const traces = normalizeTraces(data);

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-2 flex-row items-center justify-between">
        <CardTitle className="text-sm">{title}</CardTitle>
        <button
          type="button"
          onClick={() => refresh()}
          className="text-muted-foreground hover:text-foreground"
          aria-label="Refresh traces"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </CardHeader>
      <CardContent className="flex-1 min-h-0 overflow-auto">
        {error && (
          <div className="flex items-center gap-1.5 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}
        {loading && !data && (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}
        {traces.length > 0 && (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b text-muted-foreground text-left">
                <th className="pb-1 pr-3 font-medium">Trace ID</th>
                <th className="pb-1 pr-3 font-medium">
                  <span className="flex items-center gap-1"><Server className="h-3 w-3" />Root Service</span>
                </th>
                <th className="pb-1 pr-3 font-medium">Root Span</th>
                <th className="pb-1 font-medium text-right">
                  <span className="flex items-center gap-1 justify-end"><Clock className="h-3 w-3" />Duration</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {traces.map((tr) => (
                <tr key={tr.traceID} className="hover:bg-muted/30 transition-colors">
                  <td className="py-1 pr-3 font-mono text-[10px] text-muted-foreground truncate max-w-[80px]">
                    {tr.traceID?.slice(0, 8)}…
                  </td>
                  <td className="py-1 pr-3">{tr.rootServiceName ?? '—'}</td>
                  <td className="py-1 pr-3 truncate max-w-[120px]">{tr.rootTraceName ?? '—'}</td>
                  <td className="py-1 text-right">{formatDuration(tr.durationMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!loading && !error && traces.length === 0 && (
          <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
            No traces
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function formatDuration(ms) {
  if (ms == null) return '—';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

/** Normalize Tempo search response → trace summary array */
function normalizeTraces(resp) {
  if (!resp) return [];
  return resp?.traces ?? resp?.data?.traces ?? resp?.result ?? [];
}
