import IncidentCard from '@/components/signal/IncidentCard';

// IncidentBoard — the four-lane FORMING / OPEN / QUIET / RESOLVED board.
// `lanes` is [{ id, label, dot, note, items }] as produced by useSignalIncidents.
export default function IncidentBoard({ lanes }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      {lanes.map((lane) => (
        <div key={lane.id} className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: lane.dot }} />
            <span className="text-sm font-semibold text-foreground">{lane.label}</span>
            <span className="ml-auto rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
              {lane.items.length}
            </span>
          </div>
          <p className="px-1 text-[11px] leading-snug text-muted-foreground">{lane.note}</p>
          <div className="flex flex-col gap-2.5">
            {lane.items.length ? (
              lane.items.map((incident) => <IncidentCard key={incident.id} incident={incident} />)
            ) : (
              <div className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
                None.
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
