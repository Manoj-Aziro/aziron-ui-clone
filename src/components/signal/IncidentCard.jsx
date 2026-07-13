import { Link } from 'react-router-dom';
import { Ticket } from 'lucide-react';

import { cn } from '@/lib/utils';
import { ago } from '@/lib/signal/format';
import { SeverityBadge, StateBadge, SourceChip } from '@/components/signal/atoms';

// IncidentCard — one incident on the board. Mirrors the prototype's `.icard`:
// severity + state + id header, title + service, the involved-source chips, an
// events/suppressed/age meta row, and a Jira + RCA-confidence footer. The whole
// card links to the incident detail route.
export default function IncidentCard({ incident }) {
  const rca = incident.rca;
  const sources = incident.sources || [];
  return (
    <Link
      to={`/signal/incidents/${incident.id}`}
      className="block rounded-xl border border-border bg-card p-3 shadow-sm transition-colors hover:border-ring/50 hover:bg-accent/40"
    >
      <div className="flex items-center gap-2">
        <SeverityBadge severity={incident.severity} />
        <StateBadge state={incident.state} reopenCount={incident.reopen_count} />
        <span className="ml-auto font-mono text-[10px] text-muted-foreground">{incident.id}</span>
      </div>

      <div className="mt-2 line-clamp-2 text-sm font-semibold text-foreground">
        {incident.title}
      </div>
      <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{incident.service}</div>

      {sources.length ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {sources.map((source) => (
            <SourceChip key={source} source={source} />
          ))}
        </div>
      ) : null}

      <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[11px] text-muted-foreground">
        <span>
          <b className="text-foreground">{incident.event_count ?? 0}</b> events
        </span>
        <span>·</span>
        <span>
          <b className="text-foreground">{incident.suppressed_count ?? 0}</b> suppressed
        </span>
        <span>·</span>
        <span>{ago(incident.opened_at)}</span>
      </div>

      {incident.jira || rca ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {incident.jira ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
              <Ticket className="h-3 w-3" />
              {incident.jira.key}
              {incident.jira.simulated ? ' · sim' : ''}
            </span>
          ) : null}
          {rca ? (
            <span
              className={cn(
                'text-[10px] font-bold',
                rca.pending
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              )}
            >
              RCA {rca.confidence ?? 0}%{rca.pending ? ' · pending' : ''}
            </span>
          ) : null}
        </div>
      ) : null}
    </Link>
  );
}
