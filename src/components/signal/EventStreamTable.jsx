import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { SourceChip } from '@/components/signal/atoms';
import { cn } from '@/lib/utils';
import { hhmmss, sevToP } from '@/lib/signal/format';

// EventStreamTable — the unified event stream from the prototype Events view.
// Every ingested alert in the unified schema, with the engine's per-event
// correlation decision. Every identified event opens a detail drawer; the drawer
// carries the explicit incident deep-link when correlation attached one.

const SEV_TONE = {
  P1: 'text-destructive bg-destructive/10 border-destructive/30',
  P2: 'text-warning bg-warning/10 border-warning/30',
  P3: 'text-warning bg-warning/10 border-warning/30',
  P4: 'text-muted-foreground bg-muted border-border',
};

const DECISION_TONE = {
  new_incident: 'text-destructive bg-destructive/10 border-destructive/30',
  attached: 'text-warning bg-warning/10 border-warning/30',
  suppressed: 'text-warning bg-warning/10 border-warning/30',
  buffered: 'text-muted-foreground bg-muted border-border',
  observed: 'text-muted-foreground bg-muted/60 border-border',
};

function PBadge({ severity }) {
  const p = sevToP(severity);
  return (
    <span
      className={cn(
        'inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        SEV_TONE[p] || SEV_TONE.P4
      )}
    >
      {p}
    </span>
  );
}

function DecisionTag({ decision, incidentId }) {
  const key = decision || 'observed';
  return (
    <span
      className={cn(
        'inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-semibold',
        DECISION_TONE[key] || DECISION_TONE.observed
      )}
    >
      {key.replace('_', ' ')}
      {incidentId ? ` → ${incidentId}` : ''}
    </span>
  );
}

function CoverageTag({ coverage, lowCoverage }) {
  const measured = Number.isFinite(Number(coverage));
  if (!measured && !lowCoverage) return <span aria-label="Coverage unavailable">—</span>;
  const percent = Math.round(Number(coverage || 0) * 100);
  return (
    <span
      className={cn(
        'inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-semibold',
        lowCoverage
          ? 'border-destructive/30 bg-destructive/10 text-destructive'
          : 'border-border bg-muted/60 text-muted-foreground'
      )}
      title={
        lowCoverage
          ? 'Low correlation coverage: structurally reachable score is below 40%'
          : 'Structurally reachable correlation weight'
      }
    >
      {percent}%{lowCoverage ? ' low' : ''}
    </span>
  );
}

function ConfidenceTag({ confidence, band }) {
  if (!Number.isFinite(Number(confidence))) {
    return <span aria-label="Advisory confidence unavailable">—</span>;
  }
  const label = band ? band.replace('_', ' ') : 'advisory';
  return (
    <span
      className={cn(
        'inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-semibold',
        band === 'auto_merge'
          ? 'border-success/30 bg-success/10 text-success'
          : 'border-primary/20 bg-primary/5 text-primary'
      )}
      title="Calibrated advisory probability; deterministic correlation remains authoritative"
    >
      {Math.round(Number(confidence) * 100)}% {label}
    </span>
  );
}

export default function EventStreamTable({ events, onRowClick }) {
  const rows = events || [];

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[110px]">Time</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Event type</TableHead>
            <TableHead>Class</TableHead>
            <TableHead>Service</TableHead>
            <TableHead className="w-[70px]">Sev</TableHead>
            <TableHead className="w-[70px]">Score</TableHead>
            <TableHead>Coverage</TableHead>
            <TableHead>Advisory</TableHead>
            <TableHead>Decision</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length ? (
            rows.map((ev) => {
              const clickable = Boolean(ev.event_id);
              return (
                <TableRow
                  key={ev.event_id}
                  className={cn(clickable && 'cursor-pointer')}
                  onClick={clickable ? () => onRowClick?.(ev.event_id) : undefined}
                  onKeyDown={
                    clickable
                      ? (event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            onRowClick?.(ev.event_id);
                          }
                        }
                      : undefined
                  }
                  tabIndex={clickable ? 0 : undefined}
                  aria-label={clickable ? `Inspect event ${ev.event_id}` : undefined}
                >
                  <TableCell className="font-mono text-[11px] text-muted-foreground">
                    {hhmmss(ev.timestamp)}
                  </TableCell>
                  <TableCell>
                    <SourceChip source={ev.source} />
                  </TableCell>
                  <TableCell className="text-[12.5px] font-medium text-foreground">
                    {ev.event_type}
                  </TableCell>
                  <TableCell className="font-mono text-[10.5px] text-muted-foreground">
                    {ev.class}
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-foreground">
                    {ev.service}
                  </TableCell>
                  <TableCell>
                    <PBadge severity={ev.severity} />
                  </TableCell>
                  <TableCell className="font-mono text-[10.5px] text-muted-foreground">
                    {ev.score ? ev.score.toFixed(2) : ''}
                  </TableCell>
                  <TableCell>
                    <CoverageTag coverage={ev.coverage} lowCoverage={ev.low_coverage} />
                  </TableCell>
                  <TableCell>
                    <ConfidenceTag confidence={ev.confidence} band={ev.confidence_band} />
                  </TableCell>
                  <TableCell>
                    <DecisionTag decision={ev.decision} incidentId={ev.incident_id} />
                  </TableCell>
                </TableRow>
              );
            })
          ) : (
            <TableRow>
              <TableCell colSpan={10} className="py-10 text-center text-sm text-muted-foreground">
                No live events match the current operational filters.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
