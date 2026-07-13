import { Bot, Inbox, TicketCheck, Timer, VolumeX } from 'lucide-react';

import { cn } from '@/lib/utils';
import { fmtDur } from '@/lib/signal/format';

// KpiRow — the five top-line engine metrics on the Signal Overview, mirroring the
// prototype's KPI cards (Alerts ingested, Noise reduction, Incidents, MTTR, RCA
// confidence). Every value is computed by the correlation engine; this component
// only formats + lays them out. Semantic tokens only.

function KpiCard({ icon: Icon, tone, label, value, sub }) {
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
    </div>
  );
}

export default function KpiRow({ overview }) {
  const o = overview || {};
  const ingested = o.ingested || 0;
  const suppressed = o.suppressed || 0;
  const noise = Number(o.noise_reduction_pct) || 0;

  const cards = [
    {
      icon: Inbox,
      tone: 'bg-muted text-foreground',
      label: 'Alerts ingested',
      value: ingested.toLocaleString(),
      sub: `since service start · ${o.parse_errors || 0} parse errors`,
    },
    {
      icon: VolumeX,
      tone: 'bg-primary/10 text-primary',
      label: 'Noise reduction',
      value: `${noise.toFixed(1)}%`,
      sub: `${suppressed.toLocaleString()} suppressed as duplicates`,
    },
    {
      icon: TicketCheck,
      tone: 'bg-success/15 text-success',
      label: 'Incidents',
      value: String(o.incidents || 0),
      sub: `${o.open_incidents || 0} open · 0 duplicates (gate)`,
    },
    {
      icon: Timer,
      tone: 'bg-warning/15 text-warning',
      label: 'MTTR',
      value: o.mttr_seconds ? fmtDur(o.mttr_seconds) : '—',
      sub: 'resolved incidents avg',
    },
    {
      icon: Bot,
      tone: 'bg-chart-4/15 text-chart-4',
      label: 'RCA confidence',
      value: o.avg_confidence ? `${o.avg_confidence}%` : '—',
      sub: 'engine avg · gate ≥70%',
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
