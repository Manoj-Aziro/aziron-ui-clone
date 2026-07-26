import {
  Activity,
  AlertTriangle,
  BellRing,
  Flame,
  GitMerge,
  ShieldCheck,
  Timer,
  UserRoundX,
  VolumeX,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { fmtDur } from '@/lib/signal/format';

function KpiCard({ icon: Icon, tone, label, value, sub, comparison }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2.5">
        <span className={cn('grid h-8 w-8 place-items-center rounded-lg', tone)}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
      </div>
      <div className="font-mono text-3xl font-bold leading-none text-foreground">{value}</div>
      <div className="text-[11px] text-muted-foreground">{sub}</div>
      <div className="mt-auto border-t border-border/70 pt-2 font-mono text-[9.5px] text-muted-foreground">
        {comparison}
      </div>
    </div>
  );
}

const numeric = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

function deltaCopy(current, previous, formatter = (value) => String(value)) {
  if (previous === undefined || previous === null) return 'No preceding-window baseline';
  const delta = numeric(current) - numeric(previous);
  if (Math.abs(delta) < 0.001) return 'No change vs preceding window';
  return `${delta > 0 ? '+' : '−'}${formatter(Math.abs(delta))} vs preceding window`;
}

const fixed =
  (digits = 1) =>
  (value) =>
    numeric(value).toFixed(digits);
const percent = (value) => `${numeric(value).toFixed(1)}%`;

export default function KpiRow({ overview }) {
  const current = overview || {};
  const previous = current.previous_window || {};
  const ingested = numeric(current.ingested);
  const suppressed = numeric(current.suppressed);
  const activeP1P2 = numeric(current.active_p1_p2);
  const unacknowledged = numeric(current.unacknowledged);
  const unowned = numeric(current.unowned);
  const mtta = numeric(current.mtta_seconds);
  const mttr = numeric(current.mttr_seconds);
  const eventRate = numeric(current.event_rate_per_hour);
  const incidentRate = numeric(current.incident_rate_per_hour);
  const incidentConversion = numeric(current.incident_conversion_pct);
  const noise = numeric(current.noise_reduction_pct);
  const rcaCoverage = numeric(current.rca_coverage_pct);
  const sloBurning = numeric(current.slo_burning_incidents);

  const cards = [
    {
      icon: AlertTriangle,
      tone: 'bg-destructive/10 text-destructive',
      label: 'Active P1 / P2',
      value: activeP1P2.toLocaleString(),
      sub: `${numeric(current.open_incidents)} total open incidents`,
      comparison: deltaCopy(activeP1P2, previous.active_p1_p2),
    },
    {
      icon: BellRing,
      tone: 'bg-warning/15 text-warning',
      label: 'Unacknowledged',
      value: unacknowledged.toLocaleString(),
      sub: `${unowned.toLocaleString()} unowned incidents`,
      comparison: deltaCopy(unacknowledged, previous.unacknowledged),
    },
    {
      icon: UserRoundX,
      tone: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
      label: 'Unowned',
      value: unowned.toLocaleString(),
      sub: 'active incidents without an assigned responder',
      comparison: deltaCopy(unowned, previous.unowned),
    },
    {
      icon: Timer,
      tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
      label: 'MTTA',
      value: mtta ? fmtDur(mtta) : '—',
      sub: 'mean time to acknowledge',
      comparison: deltaCopy(mtta, previous.mtta_seconds, fmtDur),
    },
    {
      icon: Timer,
      tone: 'bg-warning/15 text-warning',
      label: 'MTTR',
      value: mttr ? fmtDur(mttr) : '—',
      sub: 'mean time to resolve',
      comparison: deltaCopy(mttr, previous.mttr_seconds, fmtDur),
    },
    {
      icon: Activity,
      tone: 'bg-muted text-foreground',
      label: 'Alert rate',
      value: `${eventRate.toFixed(1)}/h`,
      sub: `${ingested.toLocaleString()} accepted in this window`,
      comparison: deltaCopy(eventRate, previous.event_rate_per_hour, fixed(1)),
    },
    {
      icon: GitMerge,
      tone: 'bg-success/15 text-success',
      label: 'Incident conversion',
      value: percent(incidentConversion),
      sub: `${incidentRate.toFixed(1)} incidents/hour`,
      comparison: deltaCopy(
        incidentConversion,
        previous.incident_conversion_pct,
        (value) => `${fixed(1)(value)} points`
      ),
    },
    {
      icon: VolumeX,
      tone: 'bg-primary/10 text-primary',
      label: 'Noise reduction',
      value: percent(noise),
      sub: `${suppressed.toLocaleString()} of ${ingested.toLocaleString()} alerts suppressed`,
      comparison: deltaCopy(
        noise,
        previous.noise_reduction_pct,
        (value) => `${fixed(1)(value)} points`
      ),
    },
    {
      icon: ShieldCheck,
      tone: 'bg-chart-4/15 text-chart-4',
      label: 'RCA coverage',
      value: percent(rcaCoverage),
      sub: `${numeric(current.reporting_sources)} reporting telemetry sources`,
      comparison: deltaCopy(
        rcaCoverage,
        previous.rca_coverage_pct,
        (value) => `${fixed(1)(value)} points`
      ),
    },
    {
      icon: Flame,
      tone: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
      label: 'SLO burn',
      value: sloBurning.toLocaleString(),
      sub: 'incidents with active 1h or 6h budget burn',
      comparison: deltaCopy(sloBurning, previous.slo_burning_incidents),
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {cards.map((card) => (
        <KpiCard key={card.label} {...card} />
      ))}
    </div>
  );
}
