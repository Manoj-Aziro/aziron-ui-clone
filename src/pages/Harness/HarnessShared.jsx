import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { AlertTriangle, Check, Copy } from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  budgetTone,
  formatCount,
  formatPercent,
  formatUsd,
  formatUsdAdaptive,
  providerBarClass,
  toMillis,
} from '@/pages/Harness/harnessFormat';

const STATUS_STYLES = {
  ok: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  fallback: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  error: 'bg-red-500/10 text-red-600 dark:text-red-400',
  blocked: 'bg-muted text-muted-foreground',
  // A live/paused key or plan reuses the same green/amber semantics as ok/fallback
  // so one chip vocabulary spans request status and lifecycle state.
  active: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  paused: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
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

// Standalone provider identity dot — the square glyph shared by ProviderLabel,
// the ladder step's key line and any bare "which provider" marker.
export function ProviderDot({ provider, className }) {
  const key = String(provider || '').toLowerCase();
  return (
    <span
      className={cn(
        'h-2 w-2 flex-none rounded-[3px]',
        PROVIDER_DOT_STYLES[key] ?? 'bg-muted-foreground/50',
        className
      )}
      aria-hidden="true"
    />
  );
}

ProviderDot.propTypes = {
  provider: PropTypes.string,
  className: PropTypes.string,
};

export function ProviderLabel({ provider, name }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <ProviderDot provider={provider} />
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

// Provider/tool health pill — a coloured dot + word. `idle` (no traffic) is a
// muted, honest state distinct from a green "healthy": a provider the ledger
// simply has not exercised is not asserted to be up.
const HEALTH_STYLES = {
  healthy: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  degraded: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  down: 'bg-red-500/10 text-red-600 dark:text-red-400',
  idle: 'bg-muted text-muted-foreground',
};

export function HealthChip({ status, label }) {
  const cls = HEALTH_STYLES[status] ?? HEALTH_STYLES.idle;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize',
        cls
      )}
    >
      <span className="h-1.5 w-1.5 flex-none rounded-full bg-current" aria-hidden="true" />
      {label || status || 'unknown'}
    </span>
  );
}

HealthChip.propTypes = {
  status: PropTypes.oneOf(['healthy', 'degraded', 'down', 'idle']),
  label: PropTypes.node,
};

// Monthly-budget bar. Colour follows spend vs cap (green/amber/red); a key or
// plan with no cap configured shows an honest "no cap" with a dim, non-metric
// track — never a fabricated percentage.
const BUDGET_FILL = {
  good: 'bg-emerald-500',
  warn: 'bg-amber-500',
  bad: 'bg-red-500',
  muted: 'bg-muted-foreground/40',
};

export function BudgetBar({ used, cap, className }) {
  const spent = Number(used) || 0;
  const capNum = cap == null || cap === '' ? null : Number(cap);
  const capped = capNum != null && Number.isFinite(capNum) && capNum > 0;
  const pct = capped ? Math.round((spent / capNum) * 100) : null;
  const fill = BUDGET_FILL[budgetTone(pct)];
  return (
    <div className={cn('min-w-[128px]', className)}>
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold tabular-nums text-foreground">
          {formatUsdAdaptive(spent)}
        </span>
        <span className="tabular-nums text-muted-foreground">
          {capped ? `/ ${formatUsd(capNum)} · ${pct}%` : 'no cap'}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn('h-full rounded-full', fill)}
          style={{
            width: capped ? `${Math.min(100, Math.max(2, pct))}%` : '100%',
            opacity: capped ? 1 : 0.3,
          }}
        />
      </div>
    </div>
  );
}

BudgetBar.propTypes = {
  used: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  cap: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  className: PropTypes.string,
};

// Mono pill (key prefix, seat name, endpoint) with an optional status dot.
export function MonoChip({ children, dot, className }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border bg-muted/60 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground',
        className
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 flex-none rounded-full', dot)} aria-hidden="true" />}
      {children}
    </span>
  );
}

MonoChip.propTypes = {
  children: PropTypes.node,
  dot: PropTypes.string,
  className: PropTypes.string,
};

// Two-column label/value grid for a request/plan detail meta panel. Accepts the
// list as `items` (existing callers) or `pairs` — same [{label, value}] shape.
export function MetaGrid({ items, pairs }) {
  const list = pairs ?? items ?? [];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
      {list.map((item, i) => (
        <div key={typeof item.label === 'string' ? item.label : i} className="min-w-0">
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {item.label}
          </dt>
          <dd className="mt-0.5 truncate text-xs font-medium text-foreground">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const META_PAIR_SHAPE = PropTypes.arrayOf(
  PropTypes.shape({ label: PropTypes.node, value: PropTypes.node })
);

MetaGrid.propTypes = {
  items: META_PAIR_SHAPE,
  pairs: META_PAIR_SHAPE,
};

// Presentational segmented tab bar (state owned by the caller). Used for the
// request-detail Ladder trace / Request / Response tabs.
export function TabBar({ tabs, active, onSelect, className }) {
  return (
    <div
      className={cn('inline-flex gap-1 rounded-lg border bg-muted/50 p-1', className)}
      role="tablist"
    >
      {(tabs ?? []).map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={active === tab.key}
          onClick={() => onSelect(tab.key)}
          className={cn(
            'rounded-md px-3 py-1 text-[11px] font-semibold transition-colors',
            active === tab.key
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

TabBar.propTypes = {
  tabs: PropTypes.arrayOf(PropTypes.shape({ key: PropTypes.string, label: PropTypes.node })),
  active: PropTypes.string,
  onSelect: PropTypes.func,
  className: PropTypes.string,
};

// Mono square provider glyph (first initial) tinted by provider identity — the
// catalog row's icon. Colour matches the ProviderLabel dot family.
const GLYPH_STYLES = {
  anthropic: 'border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400',
  'claude-cli': 'border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400',
  openai: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  'codex-cli': 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  xai: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
  google: 'border-green-600/30 bg-green-600/10 text-green-700 dark:text-green-400',
  ollama: 'border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-400',
  cohere: 'border-orange-500/30 bg-orange-500/10 text-orange-600 dark:text-orange-400',
};

export function ProviderGlyph({ provider, label }) {
  const key = String(provider || '').toLowerCase();
  const ch = String(label || provider || '?')
    .trim()
    .charAt(0)
    .toUpperCase();
  return (
    <span
      className={cn(
        'grid h-9 w-9 flex-none place-items-center rounded-lg border text-sm font-bold',
        GLYPH_STYLES[key] ?? 'border-border bg-muted text-muted-foreground'
      )}
      aria-hidden="true"
    >
      {ch || '?'}
    </span>
  );
}

ProviderGlyph.propTypes = {
  provider: PropTypes.string,
  label: PropTypes.node,
};

// Violet seat badge for CLI-transport providers (claude-cli / codex-cli) that
// bill against a login seat rather than a metered API key.
export function SeatBadge({ children = 'CLI seat' }) {
  return (
    <span className="inline-block whitespace-nowrap rounded-full border border-violet-500/30 bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-600 dark:text-violet-400">
      {children}
    </span>
  );
}

SeatBadge.propTypes = {
  children: PropTypes.node,
};

// ---------------------------------------------------------------------------
// Composite primitives — the pages compose these; every one is prop-driven and
// styled with theme tokens (var(--primary), bg-card, text-muted-foreground …) so
// it renders correctly under both the light and dark app themes.
// ---------------------------------------------------------------------------

// KPI tile: an uppercase label + optional delta chip, a big tabular value, an
// optional note/badge, and an optional trailing sparkline. `sparkline` accepts a
// numeric series (rendered via <Sparkline>, suppressed when all-zero) or a ready
// node. `delta` is a deltaInfo/deltaPoints result ({dir, text} — `val` also read).
export function StatTile({
  label,
  value,
  delta,
  deltaTone = 'muted',
  sparkline,
  sparkColor = 'var(--primary)',
  note,
  badge,
  accent = 'default',
  className,
}) {
  const spark = Array.isArray(sparkline) ? (
    sparkline.some((v) => Number(v) > 0) ? (
      <Sparkline values={sparkline} stroke={sparkColor} />
    ) : null
  ) : (
    sparkline
  );
  const deltaText = delta?.text ?? delta?.val ?? null;
  return (
    <div className={cn('rounded-lg border bg-card p-4 shadow-sm', className)}>
      <div className="flex items-center gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        {deltaText && (
          <span className="ml-auto">
            <DeltaChip delta={{ dir: delta.dir, text: deltaText }} tone={deltaTone} />
          </span>
        )}
      </div>
      <div className="mt-1.5 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p
            className={cn(
              'text-2xl font-semibold tabular-nums tracking-tight',
              STAT_ACCENT_STYLES[accent]
            )}
          >
            {value}
          </p>
          {note && <p className="mt-0.5 text-[11px] text-muted-foreground">{note}</p>}
          {badge}
        </div>
        {spark && <div className="flex-none pb-0.5">{spark}</div>}
      </div>
    </div>
  );
}

StatTile.propTypes = {
  label: PropTypes.node,
  value: PropTypes.node,
  delta: PropTypes.shape({
    dir: PropTypes.string,
    text: PropTypes.string,
    val: PropTypes.string,
  }),
  deltaTone: PropTypes.oneOf(['good', 'warn', 'bad', 'muted']),
  sparkline: PropTypes.oneOfType([PropTypes.arrayOf(PropTypes.number), PropTypes.node]),
  sparkColor: PropTypes.string,
  note: PropTypes.node,
  badge: PropTypes.node,
  accent: PropTypes.oneOf(['default', 'good', 'muted']),
  className: PropTypes.string,
};

// Segmented tab bar (caller-owned state). `items` accepts {key|id|value, label,
// count?}; `onChange` receives the selected key. Same segmented look as TabBar so
// the two read as one control family.
export function Tabs({ items, active, onChange, className }) {
  const list = (items ?? []).map((it) => ({
    key: it.key ?? it.id ?? it.value,
    label: it.label ?? it.name ?? it.key,
    count: it.count,
  }));
  return (
    <div
      className={cn('inline-flex gap-1 rounded-lg border bg-muted/50 p-1', className)}
      role="tablist"
    >
      {list.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={active === t.key}
          onClick={() => onChange?.(t.key)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[11px] font-semibold transition-colors',
            active === t.key
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {t.label}
          {t.count != null && (
            <span className="rounded-full bg-muted px-1.5 text-[10px] font-bold tabular-nums">
              {t.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

Tabs.propTypes = {
  items: PropTypes.arrayOf(PropTypes.object),
  active: PropTypes.string,
  onChange: PropTypes.func,
  className: PropTypes.string,
};

// 24h / 7d / 30d window picker — a preset Tabs. Override `options` for a
// different set; `onChange` receives the range key.
const DEFAULT_RANGES = [
  { key: '24h', label: '24 h' },
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
];

export function RangeSelector({ value, onChange, options = DEFAULT_RANGES, className }) {
  return <Tabs items={options} active={value} onChange={onChange} className={className} />;
}

RangeSelector.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func,
  options: PropTypes.arrayOf(PropTypes.object),
  className: PropTypes.string,
};

// Traffic chart palette — requests ride the brand primary; succeeded/fallback/
// error reuse the status-chip families so the tooltip split reads at a glance.
const TRAFFIC_COLORS = {
  requests: 'var(--primary)',
  ok: '#10b981',
  fallback: '#f59e0b',
  error: '#ef4444',
};

// Default per-bucket x label: HH:00 from an epoch/ISO `t`; falls back to the raw
// value so a pre-formatted bucket label passes through untouched.
const defaultBucketLabel = (t) => {
  const ms = toMillis(t);
  if (ms == null) return String(t ?? '');
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:00`;
};

function TrafficTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  const rows = [
    ['Requests', d.requests, TRAFFIC_COLORS.requests],
    ['Succeeded', d.ok, TRAFFIC_COLORS.ok],
    ['Fallbacks', d.fallback, TRAFFIC_COLORS.fallback],
    ['Errors', d.error, TRAFFIC_COLORS.error],
  ];
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <div className="mb-1 font-semibold text-foreground">{d.label}</div>
      <div className="flex flex-col gap-0.5">
        {rows.map(([name, v, c]) => (
          <div key={name} className="flex items-center gap-2">
            <span className="h-2 w-2 flex-none rounded-[3px]" style={{ background: c }} />
            <span className="text-muted-foreground">{name}</span>
            <b className="ml-auto tabular-nums text-foreground">{formatCount(v)}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

TrafficTooltip.propTypes = {
  active: PropTypes.bool,
  payload: PropTypes.arrayOf(PropTypes.object),
};

// A per-bucket rate strip (fallback / error) under the traffic area — real per
// bucket counts as a mini sparkline with the window rate as the trailing figure;
// an all-zero series shows a flat baseline rather than a fabricated trend.
function TrafficSubStrip({ label, values, rate, color }) {
  return (
    <div className="grid grid-cols-[128px_1fr] items-center gap-3">
      <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <i className="h-2 w-2 flex-none rounded-[3px]" style={{ background: color }} />
        {label}
        <b className="ml-auto font-semibold tabular-nums text-foreground/80">{rate}</b>
      </span>
      <div className="h-6">
        {values.some((v) => Number(v) > 0) ? (
          <Sparkline values={values} width={520} height={24} stroke={color} className="w-full" />
        ) : (
          <div className="h-px w-full translate-y-3 bg-border" />
        )}
      </div>
    </div>
  );
}

TrafficSubStrip.propTypes = {
  label: PropTypes.string,
  values: PropTypes.arrayOf(PropTypes.number),
  rate: PropTypes.node,
  color: PropTypes.string,
};

// Requests area chart + a hover tooltip (requests / succeeded / fallbacks /
// errors) + optional fallback & error sub-strips. Each bucket is
// {t, requests?, ok?, fallback?, error?, blocked?}; `requests` and `ok` are
// derived from the parts when absent. Real series only — an empty ledger renders
// an honest empty state, never a fabricated curve.
export function TrafficChart({
  series,
  height = 208,
  showStrips = true,
  labelFor,
  fallbackRate,
  errorRate,
  emptyMessage = 'No traffic in this window.',
  className,
}) {
  const data = useMemo(
    () =>
      (series ?? []).map((b) => {
        const ok = Number(b.ok ?? 0);
        const fallback = Number(b.fallback ?? 0);
        const error = Number(b.error ?? 0);
        const blocked = Number(b.blocked ?? 0);
        const requests = b.requests != null ? Number(b.requests) : ok + fallback + error + blocked;
        return {
          label: labelFor ? labelFor(b.t ?? b.label) : defaultBucketLabel(b.t ?? b.label),
          requests,
          ok: b.ok != null ? ok : Math.max(0, requests - fallback - error - blocked),
          fallback,
          error,
          blocked,
        };
      }),
    [series, labelFor]
  );

  if (data.length === 0) return <HarnessEmpty message={emptyMessage} />;

  const fbValues = data.map((d) => d.fallback);
  const erValues = data.map((d) => d.error);
  const totalReq = data.reduce((s, d) => s + d.requests, 0);
  const sum = (arr) => arr.reduce((s, v) => s + v, 0);
  const fbRate = fallbackRate ?? (totalReq > 0 ? formatPercent(sum(fbValues) / totalReq) : '—');
  const erRate = errorRate ?? (totalReq > 0 ? formatPercent(sum(erValues) / totalReq) : '—');

  return (
    <div className={cn('w-full', className)}>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="harness-traffic-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--primary)" stopOpacity="0.26" />
                <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10 }}
              interval="preserveStartEnd"
              minTickGap={28}
            />
            <YAxis tick={{ fontSize: 10 }} width={34} allowDecimals={false} />
            <Tooltip
              cursor={{ stroke: 'rgba(120,120,120,0.35)', strokeWidth: 1 }}
              content={<TrafficTooltip />}
            />
            <Area
              type="monotone"
              dataKey="requests"
              stroke="var(--primary)"
              strokeWidth={1.8}
              fill="url(#harness-traffic-fill)"
              activeDot={{ r: 3.5, strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {showStrips && (
        <div className="mt-3 flex flex-col gap-1.5">
          <TrafficSubStrip
            label="Fallbacks"
            values={fbValues}
            rate={fbRate}
            color={TRAFFIC_COLORS.fallback}
          />
          <TrafficSubStrip
            label="Errors"
            values={erValues}
            rate={erRate}
            color={TRAFFIC_COLORS.error}
          />
        </div>
      )}
    </div>
  );
}

TrafficChart.propTypes = {
  series: PropTypes.arrayOf(PropTypes.object),
  height: PropTypes.number,
  showStrips: PropTypes.bool,
  labelFor: PropTypes.func,
  fallbackRate: PropTypes.node,
  errorRate: PropTypes.node,
  emptyMessage: PropTypes.string,
  className: PropTypes.string,
};

// Spend-by-provider horizontal bars. `rows` = [{provider, name?, usd|spend}];
// bars are normalised to the largest value and tinted by provider identity. A
// real-but-tiny share keeps a visible sliver (via HBar); an empty list is honest.
export function SpendByProviderBars({
  rows,
  valueKey = 'usd',
  formatValue = formatUsdAdaptive,
  emptyMessage = 'No provider spend in this window.',
  className,
}) {
  const list = (rows ?? []).map((r) => ({
    provider: r.provider ?? r.type ?? r.id,
    name: r.name,
    value: Number(r[valueKey] ?? r.spend ?? r.usd ?? 0) || 0,
  }));
  if (list.length === 0) return <HarnessEmpty message={emptyMessage} />;
  const max = list.reduce((m, r) => Math.max(m, r.value), 0);
  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      {list.map((r) => (
        <HBar
          key={String(r.provider ?? r.name)}
          label={<ProviderLabel provider={r.provider} name={r.name} />}
          pct={max > 0 ? (r.value / max) * 100 : 0}
          value={formatValue(r.value)}
          barClassName={providerBarClass(r.provider)}
        />
      ))}
    </div>
  );
}

SpendByProviderBars.propTypes = {
  rows: PropTypes.arrayOf(PropTypes.object),
  valueKey: PropTypes.string,
  formatValue: PropTypes.func,
  emptyMessage: PropTypes.string,
  className: PropTypes.string,
};

// Mono chip that copies its full text to the clipboard on click (key prefixes,
// request ids, endpoints). `label` overrides the visible text while `text` stays
// the copied payload; a transient check confirms the copy.
export function MonoChipCopy({ text, label, className }) {
  const [copied, setCopied] = useState(false);
  const value = text == null ? '' : String(text);
  if (!value) return <span className="text-xs text-muted-foreground">—</span>;
  const onCopy = async () => {
    try {
      await navigator.clipboard?.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // Clipboard blocked (insecure origin / denied) — leave the chip unchanged
      // rather than asserting a copy that did not happen.
    }
  };
  return (
    <button
      type="button"
      onClick={onCopy}
      title={copied ? 'Copied' : 'Copy'}
      aria-label={copied ? 'Copied' : `Copy ${value}`}
      className={cn(
        'group inline-flex max-w-full items-center gap-1.5 rounded-md border bg-muted/60 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:text-foreground',
        className
      )}
    >
      <span className="truncate">{label ?? value}</span>
      {copied ? (
        <Check className="h-3 w-3 flex-none text-emerald-500" aria-hidden="true" />
      ) : (
        <Copy
          className="h-3 w-3 flex-none opacity-50 transition-opacity group-hover:opacity-100"
          aria-hidden="true"
        />
      )}
    </button>
  );
}

MonoChipCopy.propTypes = {
  text: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  label: PropTypes.node,
  className: PropTypes.string,
};

// One rung of a plan's fallback ladder: a numbered node on a connecting spine,
// the resolved model + provider-tinted key line, the trigger condition, and the
// served/success rollup. NOTE: React reserves `key`, so the key label is passed
// as `keyLabel` (alias `keyRef`), never `key`. `state` highlights a simulated
// attempt (active | win | fail | dim); `result` shows its mono outcome.
const LADDER_STATE_STYLES = {
  active: 'border-primary/60 ring-2 ring-primary/15',
  win: 'border-emerald-500/50',
  fail: 'border-red-500/50',
  dim: 'border-border opacity-45',
};

const LADDER_RESULT_TONE = {
  win: 'text-emerald-600 dark:text-emerald-400',
  fail: 'text-red-600 dark:text-red-400',
  active: 'text-primary',
};

export function LadderStep({
  order,
  provider,
  model,
  keyLabel,
  keyRef,
  condition,
  served,
  success,
  state,
  result,
  first,
  last,
  className,
}) {
  const label = keyLabel ?? keyRef;
  // Spine segment: connects this node's centre to its neighbours across the
  // stack gap. A lone step (first && last) draws none.
  let spine = null;
  if (!(first && last)) {
    spine = first ? 'top-1/2 -bottom-2' : last ? '-top-2 bottom-1/2' : '-top-2 -bottom-2';
  }
  return (
    <div
      className={cn(
        'relative flex items-center gap-3 rounded-lg border bg-card py-2.5 pl-2.5 pr-3.5 transition-colors',
        LADDER_STATE_STYLES[state] ?? 'border-border',
        className
      )}
    >
      {spine && (
        <span className={cn('absolute left-[21px] w-px bg-border', spine)} aria-hidden="true" />
      )}
      <span className="relative z-10 grid h-6 w-6 flex-none place-items-center rounded-full border bg-background text-[10px] font-bold text-muted-foreground">
        {order}
      </span>
      <div className="min-w-0">
        <div className="truncate text-xs font-semibold text-foreground">{model || '—'}</div>
        <div className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
          <ProviderDot provider={provider} />
          <span className="truncate">{label || provider || '—'}</span>
        </div>
      </div>
      {condition && (
        <span className="ml-auto whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground">
          {condition}
        </span>
      )}
      {(served != null || success != null) && (
        <div
          className={cn(
            'text-right text-[10.5px] leading-relaxed text-muted-foreground',
            condition ? '' : 'ml-auto'
          )}
        >
          {served != null && (
            <div>
              <b className="font-semibold text-foreground/80 tabular-nums">{served}</b> served
            </div>
          )}
          {success != null && (
            <div>
              <b className="font-semibold text-foreground/80 tabular-nums">{success}</b> ok
            </div>
          )}
        </div>
      )}
      {result != null && (
        <span className={cn('ml-3 font-mono text-[10.5px]', LADDER_RESULT_TONE[state])}>
          {result}
        </span>
      )}
    </div>
  );
}

LadderStep.propTypes = {
  order: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  provider: PropTypes.string,
  model: PropTypes.node,
  keyLabel: PropTypes.node,
  keyRef: PropTypes.node,
  condition: PropTypes.node,
  served: PropTypes.node,
  success: PropTypes.node,
  state: PropTypes.oneOf(['active', 'win', 'fail', 'dim']),
  result: PropTypes.node,
  first: PropTypes.bool,
  last: PropTypes.bool,
  className: PropTypes.string,
};

// Master–detail split: a list column beside a detail column that collapses to a
// single stacked column below `lg`. `ratio` is the lg column template (underscores
// read as spaces), applied through a CSS var so any split works.
export function TwoPanel({ list, detail, ratio = '1.1fr_1fr', className }) {
  return (
    <div
      className={cn('grid gap-4 lg:grid-cols-[var(--tp-cols)]', className)}
      style={{ '--tp-cols': String(ratio).replace(/_/g, ' ') }}
    >
      <div className="min-w-0">{list}</div>
      <div className="min-w-0">{detail}</div>
    </div>
  );
}

TwoPanel.propTypes = {
  list: PropTypes.node,
  detail: PropTypes.node,
  ratio: PropTypes.string,
  className: PropTypes.string,
};
