import { AlertTriangle, RefreshCcw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { countSecuritySeverity, SECURITY_SEVERITIES } from '@/pages/Security/securityMetrics';

// Shared Security visual vocabulary — the overview and the scan detail page render posture with
// the same score ring, stat blocks, and stacked severity distribution so the two pages read as
// one surface.

// One swatch per severity, used by every bar/legend/dot on the Security pages.
export const SEVERITY_BAR_CLASSES = {
  critical: 'bg-red-500',
  high: 'bg-orange-500',
  medium: 'bg-amber-500',
  low: 'bg-slate-400',
  info: 'bg-slate-300 dark:bg-slate-600',
};

export function totalSeverityCount(counts = {}, severities = SECURITY_SEVERITIES) {
  return severities.reduce((sum, severity) => sum + countSecuritySeverity(counts, severity), 0);
}

// Shared failed-to-load state for Security pages/sections: what broke, why (when the API said),
// and a retry — instead of a silent empty panel.
export function LoadError({ title = 'Something went wrong', detail, onRetry, className }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-6 text-center',
        className
      )}
    >
      <span className="grid h-9 w-9 place-items-center rounded-xl border border-destructive/30 bg-destructive/10 text-destructive">
        <AlertTriangle className="h-[18px] w-[18px]" />
      </span>
      <div className="text-sm font-semibold">{title}</div>
      <p className="max-w-md text-xs leading-5 text-muted-foreground">
        {detail || 'The request failed. Check your connection or try again.'}
      </p>
      {onRetry ? (
        <Button size="sm" variant="outline" onClick={onRetry} className="mt-1 gap-1.5">
          <RefreshCcw className="h-3.5 w-3.5" />
          Retry
        </Button>
      ) : null}
    </div>
  );
}

const RING_SIZES = {
  lg: { box: 'h-28 w-28', text: 'text-3xl' },
  sm: { box: 'h-20 w-20', text: 'text-xl' },
};

// Donut gauge for a security score. stroke="currentColor" picks the color up from
// getSecurityScore's valueClass, so the ring, number, and label always agree on the risk tier.
export function ScoreRing({ score, size = 'lg' }) {
  const { box, text } = RING_SIZES[size] || RING_SIZES.lg;
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const filled = (Math.max(0, Math.min(100, score.score)) / 100) * circumference;
  return (
    <div className={cn('relative shrink-0', box)}>
      <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
        <circle cx="56" cy="56" r={radius} fill="none" strokeWidth="10" className="stroke-muted" />
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          stroke="currentColor"
          strokeDasharray={`${filled} ${circumference}`}
          className={cn('transition-[stroke-dasharray] duration-700', score.valueClass)}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <span className={cn('font-semibold tabular-nums', text, score.valueClass)}>
          {score.score}
        </span>
      </div>
    </div>
  );
}

export function StatBlock({ label, value, helper, tone = 'text-foreground' }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className={cn('mt-1 text-2xl font-semibold tabular-nums', tone)}>{value}</div>
      <p className="mt-0.5 truncate text-xs text-muted-foreground">{helper}</p>
    </div>
  );
}

// Single stacked bar showing how findings split across severities (GitHub language-bar style)
// with a count legend — proportion at a glance instead of five disconnected tiles.
export function SeverityDistribution({ counts, label = 'Open findings by severity' }) {
  const total = totalSeverityCount(counts);
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <span className="rounded-full border bg-background px-2 py-0.5 text-xs font-semibold tabular-nums">
          {total} open
        </span>
      </div>
      {total > 0 ? (
        <>
          <div className="mt-2.5 flex h-2.5 gap-px overflow-hidden rounded-full bg-muted">
            {SECURITY_SEVERITIES.map((severity) => {
              const value = countSecuritySeverity(counts, severity);
              if (!value) return null;
              return (
                <div
                  key={severity}
                  title={`${severity}: ${value}`}
                  className={SEVERITY_BAR_CLASSES[severity]}
                  style={{ width: `${Math.max(2, (value / total) * 100)}%` }}
                />
              );
            })}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
            {SECURITY_SEVERITIES.map((severity) => (
              <span key={severity} className="inline-flex items-center gap-1.5 text-xs">
                <span className={cn('h-2 w-2 rounded-full', SEVERITY_BAR_CLASSES[severity])} />
                <span className="capitalize text-muted-foreground">{severity}</span>
                <span className="font-semibold tabular-nums">
                  {countSecuritySeverity(counts, severity)}
                </span>
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-2.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          No open findings in this view.
        </p>
      )}
    </div>
  );
}
