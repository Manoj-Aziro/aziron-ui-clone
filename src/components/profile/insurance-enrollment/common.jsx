import { ChevronRight, CircleCheck } from 'lucide-react';

import { getInitials } from './constants';

export function SectionStatus() {
  return (
    <span className="rounded-full border border-success/30 bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success">
      Complete
    </span>
  );
}

export function SummaryRows({ rows }) {
  return rows.map(([label, value]) => (
    <div
      key={label}
      className="flex items-start justify-between gap-2 border-b border-border/60 py-1.5 last:border-0"
    >
      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className="text-right text-xs font-medium leading-snug text-foreground">{value}</span>
    </div>
  ));
}

export function OverviewTile({ label, value, action }) {
  return (
    <div className="rounded-xl border border-border/80 bg-card text-card-foreground shadow-sm transition-shadow hover:shadow-md">
      <div className="p-4">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <div className="mt-1.5 flex items-center gap-1.5">
          <p className="min-w-0 text-sm font-semibold leading-snug text-foreground">{value}</p>
          {action}
        </div>
      </div>
    </div>
  );
}

export function MemberCoverageCard({ member }) {
  return (
    <button
      type="button"
      aria-expanded="false"
      className="rounded-xl border border-border/80 bg-card p-4 text-left shadow-sm transition-all hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <div className="flex items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary/20 to-primary/5 text-sm font-semibold text-primary ring-2 ring-background">
          {getInitials(member.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">{member.name}</p>
          <p className="text-xs text-muted-foreground">{member.relation}</p>
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-semibold text-success">
            <CircleCheck className="size-3" aria-hidden="true" />
            Covered
          </span>
        </div>
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground transition-transform"
          aria-hidden="true"
        />
      </div>
    </button>
  );
}
