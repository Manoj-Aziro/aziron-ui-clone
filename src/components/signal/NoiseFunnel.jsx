import { Braces, GitMerge, Inbox, TicketCheck, VolumeX } from 'lucide-react';

import { cn } from '@/lib/utils';

// NoiseFunnel — the five-stage noise-reduction pipeline from the prototype:
// Ingested → Normalized → Correlated → Suppressed → Incidents. Bar widths and
// the amber ("suppressed") / green ("out") accents match the prototype's funnel.

function stagesFrom(o) {
  const ingested = o.ingested || 0;
  const pctOf = (n) => (ingested ? (n / ingested) * 100 : 0);
  const sourceCount = Object.keys(o.sources || {}).length;
  const noise = Number(o.noise_reduction_pct) || 0;

  return [
    {
      key: 'ingested',
      icon: Inbox,
      label: 'Ingested',
      value: ingested,
      sub: `raw alerts from ${sourceCount} sources`,
      width: 100,
      tone: 'bg-foreground/70',
    },
    {
      key: 'normalized',
      icon: Braces,
      label: 'Normalized',
      value: o.normalized || 0,
      sub: 'unified schema',
      width: pctOf(o.normalized || 0),
      tone: 'bg-foreground/70',
    },
    {
      key: 'correlated',
      icon: GitMerge,
      label: 'Correlated',
      value: o.correlated_groups || 0,
      sub: 'groups · 5-dimension scoring',
      width: Math.max(4, pctOf(o.correlated_groups || 0)),
      tone: 'bg-primary',
    },
    {
      key: 'suppressed',
      icon: VolumeX,
      label: 'Suppressed',
      value: o.suppressed || 0,
      sub: 'duplicates · topology children',
      width: pctOf(o.suppressed || 0),
      tone: 'bg-warning',
    },
    {
      key: 'incidents',
      icon: TicketCheck,
      label: 'Incidents',
      value: o.incidents || 0,
      sub: `${noise.toFixed(1)}% noise reduction`,
      width: Math.max(3, pctOf(o.incidents || 0)),
      tone: 'bg-success',
    },
  ];
}

export default function NoiseFunnel({ overview }) {
  const stages = stagesFrom(overview || {});

  return (
    <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 xl:grid-cols-5">
      {stages.map((s) => {
        const Icon = s.icon;
        return (
          <div key={s.key} className="flex flex-col gap-2 bg-card p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <Icon className="h-3.5 w-3.5" />
              {s.label}
            </div>
            <div className="font-mono text-2xl font-bold text-foreground">
              {Number(s.value).toLocaleString()}
            </div>
            <div className="text-[11px] leading-snug text-muted-foreground">{s.sub}</div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  'h-full rounded-full transition-[width] duration-700 ease-out',
                  s.tone
                )}
                style={{ width: `${Math.min(100, s.width)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
