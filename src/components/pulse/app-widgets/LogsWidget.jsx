import { RefreshCw, AlertCircle, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useObservabilityQuery } from '@/hooks/useObservabilityQuery';

const ENDPOINT = '/api/v1/observability/logs';

/**
 * LogsWidget — polls Loki logs and renders a scrollable log stream.
 *
 * node.props:
 *   logql      - LogQL query string
 *   title      - widget title
 *   limit      - number of log lines (default 100)
 *   since      - time range as Go duration e.g. "1h"
 *   refreshMs  - auto-refresh interval in ms (default 15000)
 */
export default function LogsWidget({ node }) {
  const props = node?.props ?? {};
  const title = props.title ?? node?.label ?? 'Logs';
  const logql = props.logql ?? '';
  const limit = props.limit ?? 100;
  const since = props.since ?? '1h';
  const refreshMs = props.refreshMs ?? 15_000;

  const { data, loading, error, refresh } = useObservabilityQuery(
    logql ? ENDPOINT : null,
    { query: logql, limit, since },
    refreshMs,
  );

  const lines = normalizeLoki(data);

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-2 flex-row items-center justify-between">
        <CardTitle className="text-sm">{title}</CardTitle>
        <button
          type="button"
          onClick={() => refresh()}
          className="text-muted-foreground hover:text-foreground"
          aria-label="Refresh logs"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </CardHeader>
      <CardContent className="flex-1 min-h-0 overflow-hidden">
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
        {lines.length > 0 && (
          <div className="h-full overflow-y-auto font-mono text-[11px] space-y-0.5 pr-1">
            {lines.map((line, i) => (
              <div key={i} className="flex gap-2 leading-snug">
                <span className="shrink-0 text-muted-foreground">
                  {formatNs(line.ts)}
                </span>
                <span className={`${levelColor(line.level)} break-all`}>{line.text}</span>
              </div>
            ))}
          </div>
        )}
        {!loading && !error && lines.length === 0 && (
          <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
            No logs
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function formatNs(nsStr) {
  if (!nsStr) return '';
  const ms = Math.floor(Number(nsStr) / 1e6);
  return new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function levelColor(level) {
  if (!level) return '';
  const l = level.toLowerCase();
  if (l === 'error' || l === 'err') return 'text-red-500';
  if (l === 'warn' || l === 'warning') return 'text-yellow-500';
  if (l === 'debug') return 'text-blue-400';
  return '';
}

/** Normalize Loki streams response → [{ ts, level, text }] */
function normalizeLoki(resp) {
  if (!resp) return [];
  const streams = resp?.data?.result ?? resp?.result ?? [];
  const lines = [];
  for (const stream of streams) {
    const level = stream.stream?.level ?? stream.stream?.severity ?? '';
    for (const [ts, text] of stream.values ?? []) {
      lines.push({ ts, level, text });
    }
  }
  return lines.sort((a, b) => Number(a.ts) - Number(b.ts));
}
