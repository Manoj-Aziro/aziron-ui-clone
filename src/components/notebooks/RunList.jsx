import { CheckCircle, XCircle, Clock, Loader2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

const STATUS_STYLES = {
  success: { icon: CheckCircle, color: 'text-green-500', iconExtra: '' },
  error: { icon: XCircle, color: 'text-red-500', iconExtra: '' },
  timeout: { icon: Clock, color: 'text-yellow-500', iconExtra: '' },
  running: { icon: Loader2, color: 'text-blue-500', iconExtra: 'animate-spin' },
};

function StatusIcon({ status, className = '' }) {
  const cfg = STATUS_STYLES[status] ?? STATUS_STYLES.error;
  const Icon = cfg.icon;
  return <Icon className={`h-3.5 w-3.5 shrink-0 ${cfg.color} ${cfg.iconExtra} ${className}`} />;
}

function formatDuration(seconds) {
  if (seconds == null) return null;
  if (seconds < 1) return `${Math.round(seconds * 1000)}ms`;
  if (seconds < 60) return `${seconds.toFixed(2)}s`;
  const m = Math.floor(seconds / 60);
  const s = (seconds % 60).toFixed(0);
  return `${m}m ${s}s`;
}

// Extract a stable short identifier:
// 1. Prefer last 6 chars of run.id (UUID).
// 2. Fall back to last 6 chars of run_name (typically the seconds of the timestamp).
function shortId(run) {
  const raw = run?.id || run?.run_name || '';
  const cleaned = String(raw).replace(/[^a-zA-Z0-9]/g, '');
  return cleaned.slice(-6) || '------';
}

// Parse the ISO-ish timestamp embedded in run_name (e.g. "..._2026-05-07T10-07-34")
// or fall back to started_at / created_at fields.
function getRunTimestamp(run) {
  if (run?.started_at) {
    const d = new Date(run.started_at);
    if (!isNaN(d.getTime())) return d;
  }
  if (run?.created_at) {
    const d = new Date(run.created_at);
    if (!isNaN(d.getTime())) return d;
  }
  const m = String(run?.run_name || '').match(/_(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})/);
  if (m) {
    const iso = `${m[1]}T${m[2]}:${m[3]}:${m[4]}`;
    const d = new Date(iso);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

function formatRunTime(d) {
  if (!d) return '—';
  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  const time = d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  if (sameDay) return time;
  const date = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `${date} · ${time}`;
}

export function RunList({ runs, loading, selectedRunName, onSelect }) {
  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Run History
        </span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="space-y-1 p-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : runs.length === 0 ? (
          <div className="p-4 text-center text-sm text-muted-foreground">No runs yet.</div>
        ) : (
          <ul className="divide-y">
            {runs.map((run) => {
              const ts = getRunTimestamp(run);
              const dur = formatDuration(run.duration_seconds);
              const id = shortId(run);
              const isSelected = selectedRunName === run.run_name;
              return (
                <li
                  key={run.run_name || run.id}
                  onClick={() => onSelect(run)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelect(run);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className={`flex items-start gap-2 px-3 py-2 cursor-pointer hover:bg-muted/50 transition-colors ${
                    isSelected ? 'bg-muted' : ''
                  }`}
                >
                  <StatusIcon status={run.status} className="mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-medium text-foreground truncate">
                        {formatRunTime(ts)}
                      </span>
                      {dur && (
                        <span className="ml-auto text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                          {dur}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span
                        className={`text-[10px] uppercase tracking-wide font-semibold ${
                          STATUS_STYLES[run.status]?.color ?? 'text-muted-foreground'
                        }`}
                      >
                        {run.status || 'unknown'}
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground/80 truncate">
                        #{id}
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
