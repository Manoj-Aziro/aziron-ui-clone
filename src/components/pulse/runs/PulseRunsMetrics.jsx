import { cn } from '@/lib/utils';

function KpiCard({ icon: Icon, label, value, detail, tone }) {
  return (
    <div className="flex min-h-[9.5rem] flex-col rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </span>
        <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      </div>
      <div className={cn('mt-3 text-[30px] font-bold leading-none tracking-tight', tone)}>
        {value}
      </div>
      <div className="mt-2 text-xs text-muted-foreground">{detail}</div>
    </div>
  );
}

export default function PulseRunsMetrics({ kpis }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {kpis.map((kpi) => (
        <KpiCard key={kpi.label} {...kpi} />
      ))}
    </div>
  );
}
