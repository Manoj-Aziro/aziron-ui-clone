import PropTypes from 'prop-types';
import { AlertTriangle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const STATUS_STYLES = {
  ok: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  fallback: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  error: 'bg-red-500/10 text-red-600 dark:text-red-400',
  blocked: 'bg-muted text-muted-foreground',
};

export function StatusChip({ status }) {
  const cls = STATUS_STYLES[status] ?? STATUS_STYLES.blocked;
  return (
    <span
      className={cn(
        'inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize',
        cls
      )}
    >
      {status || 'unknown'}
    </span>
  );
}

StatusChip.propTypes = {
  status: PropTypes.string,
};

// MCP tool lifecycle chip — active=green, pending=amber, suspended=red,
// disabled=muted (docs/HARNESS_GATEWAY_API.md §2). Distinct vocabulary from the
// request-status chip above, so it gets its own colour map.
const TOOL_STATUS_STYLES = {
  active: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  pending: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  suspended: 'bg-red-500/10 text-red-600 dark:text-red-400',
  disabled: 'bg-muted text-muted-foreground',
};

export function ToolStatusChip({ status }) {
  const cls = TOOL_STATUS_STYLES[status] ?? TOOL_STATUS_STYLES.disabled;
  return (
    <span
      className={cn(
        'inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize',
        cls
      )}
    >
      {status || 'unknown'}
    </span>
  );
}

ToolStatusChip.propTypes = {
  status: PropTypes.string,
};

// FIRST-PARTY marker for Aziron Atlas tool rows — a small primary-tinted badge
// that visually separates first-party code-intelligence tools from third-party
// MCP servers in the catalog.
export function FirstPartyBadge() {
  return (
    <span className="inline-block rounded-full border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
      First-party
    </span>
  );
}

// Provider identity colors (dot + name pairs, mirrored from the console's
// visual language). Both the API provider ids and CLI-transport ids are mapped;
// unknown providers fall back to a neutral dot. Literal class strings so Tailwind's
// JIT keeps them in the build.
const PROVIDER_DOT_STYLES = {
  anthropic: 'bg-blue-500',
  'claude-cli': 'bg-blue-500',
  openai: 'bg-emerald-500',
  'codex-cli': 'bg-emerald-500',
  xai: 'bg-amber-500',
  google: 'bg-green-600',
  ollama: 'bg-violet-500',
  cohere: 'bg-orange-500',
};

export function ProviderLabel({ provider, name }) {
  const key = String(provider || '').toLowerCase();
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span
        className={cn(
          'h-2 w-2 flex-none rounded-[3px]',
          PROVIDER_DOT_STYLES[key] ?? 'bg-muted-foreground/50'
        )}
        aria-hidden="true"
      />
      {name || provider || '—'}
    </span>
  );
}

ProviderLabel.propTypes = {
  provider: PropTypes.string,
  name: PropTypes.node,
};

export function HarnessLoading({ label = 'Loading…' }) {
  return <p className="p-6 text-sm text-muted-foreground">{label}</p>;
}

HarnessLoading.propTypes = {
  label: PropTypes.string,
};

export function HarnessError({ message, onRetry }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-6">
      <p className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
        <AlertTriangle className="h-4 w-4 text-amber-600" />
        {message || 'The Harness gateway is unreachable.'}
      </p>
      <p className="text-xs text-muted-foreground">
        In development, start the gateway with <span className="font-mono">cmd/harness-dev</span> on
        port 8090.
      </p>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

HarnessError.propTypes = {
  message: PropTypes.string,
  onRetry: PropTypes.func,
};

export function HarnessEmpty({ message }) {
  return <p className="p-6 text-sm text-muted-foreground">{message}</p>;
}

HarnessEmpty.propTypes = {
  message: PropTypes.string,
};

// Dependency-free inline SVG sparkline. Fed a real per-bucket series (never a
// fabricated one) — renders nothing below two points so an empty ledger shows no
// misleading trend. `stroke` accepts a CSS color incl. var(--primary) (resolved in
// SVG presentation attributes, same mechanism recharts uses in this repo).
export function Sparkline({
  values,
  width = 88,
  height = 26,
  stroke = 'var(--primary)',
  fill = true,
  className,
}) {
  const nums = (values ?? []).map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0));
  if (nums.length < 2) return null;
  const max = Math.max(...nums);
  const min = Math.min(...nums);
  const range = max - min || 1;
  const pts = nums.map((v, i) => {
    const x = (i / (nums.length - 1)) * width;
    const y = height - 2.5 - ((v - min) / range) * (height - 5);
    return [x, y];
  });
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [lx, ly] = pts[pts.length - 1];
  return (
    // viewBox + non-uniform scaling lets a caller stretch the spark to full width
    // (rate strips) while a fixed-size caller (KPI tile) renders 1:1.
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={className}
      aria-hidden="true"
    >
      {fill && <path d={`${d} L ${width} ${height} L 0 ${height} Z`} fill={stroke} opacity="0.1" />}
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinejoin="round"
        opacity="0.85"
      />
      <circle cx={lx} cy={ly} r="2" fill={stroke} />
    </svg>
  );
}

Sparkline.propTypes = {
  values: PropTypes.arrayOf(PropTypes.number),
  width: PropTypes.number,
  height: PropTypes.number,
  stroke: PropTypes.string,
  fill: PropTypes.bool,
  className: PropTypes.string,
};

// Period-over-period delta chip. `dir` comes from deltaInfo/deltaPoints; `tone`
// lets the caller decide the semantics (more requests = good, more spend = warn,
// higher error rate = bad). Renders nothing when there is no label to show.
const DELTA_TONE_STYLES = {
  good: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  warn: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  bad: 'bg-red-500/10 text-red-600 dark:text-red-400',
  muted: 'bg-muted text-muted-foreground',
};

export function DeltaChip({ delta, tone = 'muted' }) {
  if (!delta || !delta.text) return null;
  return (
    <span
      className={cn(
        'inline-block rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
        DELTA_TONE_STYLES[tone] ?? DELTA_TONE_STYLES.muted
      )}
    >
      {delta.text}
    </span>
  );
}

DeltaChip.propTypes = {
  delta: PropTypes.shape({ dir: PropTypes.string, text: PropTypes.string }),
  tone: PropTypes.oneOf(['good', 'warn', 'bad', 'muted']),
};

// Sumstrip stat card — the compact "big number + caption" tile that heads the
// MCP-tools, Providers and Savings pages. `accent` tints the number.
const STAT_ACCENT_STYLES = {
  default: 'text-foreground',
  good: 'text-emerald-600 dark:text-emerald-400',
  muted: 'text-muted-foreground',
};

export function StatCard({ value, label, accent = 'default' }) {
  return (
    <div className="rounded-lg border bg-card px-4 py-3 shadow-sm">
      <div className={cn('text-lg font-semibold tabular-nums', STAT_ACCENT_STYLES[accent])}>
        {value}
      </div>
      <div className="mt-0.5 text-[11px] text-muted-foreground">{label}</div>
    </div>
  );
}

StatCard.propTypes = {
  value: PropTypes.node,
  label: PropTypes.node,
  accent: PropTypes.oneOf(['default', 'good', 'muted']),
};

// Horizontal bar row — used for spend-by-provider and (when real data exists)
// savings-by-source. `pct` is the already-computed 0..100 share; a real-but-tiny
// value still shows a 2% sliver so it is not invisible.
export function HBar({ label, pct, value, barClassName = 'bg-primary', valueClassName }) {
  const share = Math.max(0, Math.min(100, Number(pct) || 0));
  // A real-but-tiny share keeps a 2% sliver; a genuine zero shows an empty track.
  const barWidth = share > 0 ? Math.max(2, share) : 0;
  return (
    <div className="grid grid-cols-[minmax(96px,150px)_1fr_auto] items-center gap-3">
      <div className="flex min-w-0 items-center gap-1.5 truncate text-xs font-medium">{label}</div>
      <div className="h-2.5 overflow-hidden rounded bg-muted/60">
        <div className={cn('h-full rounded', barClassName)} style={{ width: `${barWidth}%` }} />
      </div>
      <div className={cn('text-right text-xs tabular-nums text-muted-foreground', valueClassName)}>
        {value}
      </div>
    </div>
  );
}

HBar.propTypes = {
  label: PropTypes.node,
  pct: PropTypes.number,
  value: PropTypes.node,
  barClassName: PropTypes.string,
  valueClassName: PropTypes.string,
};

// Pinned tool-definition hash as a mono chip with a health dot. A suspended tool
// reads as hash drift (amber); anything else shows the pinned hash pinned green.
export function PinnedHashChip({ hash, drift = false }) {
  if (!hash) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 font-mono text-[11px]',
        drift
          ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
          : 'border-border bg-muted/60 text-muted-foreground'
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 flex-none rounded-full',
          drift ? 'bg-amber-500' : 'bg-emerald-500'
        )}
        aria-hidden="true"
      />
      {drift ? `${hash} · drift` : hash}
    </span>
  );
}

PinnedHashChip.propTypes = {
  hash: PropTypes.string,
  drift: PropTypes.bool,
};
