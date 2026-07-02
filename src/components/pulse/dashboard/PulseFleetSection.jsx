import { AlertOctagon } from 'lucide-react';
import { Link } from 'react-router-dom';

import { EmptyState } from '@/components/pulse/atoms';
import { cn } from '@/lib/utils';

import { FleetPulseSkeleton } from './PulseDashboardSkeletons';
import { formatNumber } from './pulseDashboardData';

const BAR_TONES = {
  primary: 'bg-chart-3/60 last:bg-chart-4',
  success: 'bg-destructive/35 last:bg-success',
  warning: 'bg-warning/40 last:bg-muted-foreground/50',
  muted: 'bg-muted-foreground/30 last:bg-muted-foreground/50',
};

function SparkBars({ bars, tone = 'primary' }) {
  return (
    <div className="mt-2 flex h-6 items-end gap-[3px]" aria-hidden="true">
      {bars.map((height, index) => (
        <span
          key={`${height}-${index}`}
          className={cn('h-1 w-full rounded-sm transition-[height]', BAR_TONES[tone])}
          style={{ height: `${height}%` }}
        />
      ))}
    </div>
  );
}

function FleetPulseCard({
  label,
  value,
  valueClassName,
  detail,
  note,
  icon: Icon,
  bars,
  barTone,
  status,
  statusClassName,
  progress,
  to,
  onClick,
}) {
  const className =
    'group min-h-[9.5rem] border-b border-r border-border p-4 text-left transition-colors hover:bg-accent/40 md:last:border-r-0 xl:border-b-0 xl:last:border-r-0';
  const content = (
    <>
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className="mt-1.5 flex items-baseline gap-2">
        <span className={cn('font-mono text-2xl font-bold', valueClassName)}>
          {formatNumber(value)}
        </span>
        {detail ? (
          <span className="font-mono text-[10px] text-muted-foreground">{detail}</span>
        ) : null}
        {status ? (
          <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium', statusClassName)}>
            {status}
          </span>
        ) : null}
      </div>
      {typeof progress === 'number' ? (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div className="h-full bg-warning/70" style={{ width: `${progress}%` }} />
        </div>
      ) : (
        <SparkBars bars={bars} tone={barTone} />
      )}
      {note ? <div className="mt-1 text-[10px] text-muted-foreground">{note}</div> : null}
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {content}
      </button>
    );
  }

  if (to) {
    return (
      <Link to={to} className={className}>
        {content}
      </Link>
    );
  }

  return <div className={className}>{content}</div>;
}

export default function PulseFleetSection({ error, loading, stats, viewportRef }) {
  if (loading) return <FleetPulseSkeleton />;

  if (error) {
    return (
      <section ref={viewportRef} aria-label="Fleet pulse">
        <div className="rounded-xl border border-border bg-card">
          <EmptyState icon={AlertOctagon} title="Fleet pulse unavailable" className="py-10">
            {error.message || 'Pulse could not load fleet telemetry right now.'}
          </EmptyState>
        </div>
      </section>
    );
  }

  return (
    <section ref={viewportRef} aria-label="Fleet pulse">
      <div className="grid overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        {stats.map((stat) => (
          <FleetPulseCard key={stat.label} {...stat} />
        ))}
      </div>
    </section>
  );
}
