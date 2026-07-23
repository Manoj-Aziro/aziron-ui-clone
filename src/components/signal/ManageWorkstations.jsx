import { useState } from 'react';
import { ArrowLeft, ArrowRight, Archive, BookOpen, Layers, Pencil, Plus } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import RunbookAuthoring from '@/components/signal/RunbookAuthoring';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ago } from '@/lib/signal/format';
import {
  workstationDisplayName,
  workstationLabels,
} from '@/pages/Signal/hooks/useSignalWorkstations';

// ManageWorkstations — the manage-workstations table ported from renderWsManage().
// Engine-owned rows (default + seeded) show real live stats and disable
// rename/archive; user-created rows are WIP shells with full row actions.

function LabelChips({ labels }) {
  const entries = workstationLabels(labels);
  if (!entries.length) {
    return <span className="text-[11px] text-muted-foreground">no labels</span>;
  }
  return (
    <span className="inline-flex flex-wrap gap-1">
      {entries.map(([k, v]) => (
        <span
          key={k}
          className="inline-flex items-center rounded border border-border bg-muted/50 px-1.5 font-mono text-[10px] leading-[1.6] text-muted-foreground"
        >
          <span className="text-muted-foreground/70">{k}:</span>
          {v}
        </span>
      ))}
    </span>
  );
}

export default function ManageWorkstations({
  workstations,
  active,
  onOpen,
  onNew,
  onBack,
  onRename,
  onArchive,
  onRunbookPublished,
}) {
  const [runbooksFor, setRunbooksFor] = useState(null);
  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
        <Layers className="h-4 w-4 text-muted-foreground" />
        <span className="text-[13px] font-semibold text-foreground">Workstations</span>
        <span className="text-[10.5px] text-muted-foreground">
          · {workstations.length} — labels, wiring depth and incident load at a glance
        </span>
        <Button variant="outline" size="sm" className="ml-auto gap-1.5" onClick={onNew}>
          <Plus className="h-3.5 w-3.5" /> New workstation
        </Button>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={onBack}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to board
        </Button>
      </div>
      <div className="overflow-x-auto">
        <Table className="min-w-[900px]">
          <TableHeader>
            <TableRow>
              <TableHead>Workstation</TableHead>
              <TableHead>Labels</TableHead>
              <TableHead>Sources wired</TableHead>
              <TableHead>Receiving</TableHead>
              <TableHead>Incidents open</TableHead>
              <TableHead>Last event</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {workstations.map((w) => {
              const s = w.stats || {};
              const locked = w.id === 'default' || w.seeded;
              return (
                <TableRow key={w.id}>
                  <TableCell className="min-w-[190px]">
                    <span className="font-semibold text-foreground">
                      {workstationDisplayName(w)}
                    </span>
                    {w.id === active ? (
                      <span className="ml-2 rounded border border-primary bg-primary/15 px-1.5 py-px text-[9.5px] font-bold tracking-[0.08em] text-primary">
                        ACTIVE
                      </span>
                    ) : w.local ? (
                      <span className="ml-2 rounded border border-warning bg-warning/15 px-1.5 py-px text-[9.5px] font-bold tracking-[0.08em] text-warning">
                        local
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <LabelChips labels={w.labels} />
                  </TableCell>
                  <TableCell className="font-mono">
                    {!w.local ? (
                      <span>
                        <b className="text-foreground">{s.wired || 0}</b> of {s.sources || 0}
                      </span>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        local draft — not on the server
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="font-mono">
                    {!w.local ? <b className="text-foreground">{s.receiving || 0}</b> : '—'}
                  </TableCell>
                  <TableCell className="font-mono">
                    {!w.local ? <b className="text-foreground">{s.incidents || 0}</b> : '—'}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {s.last ? ago(s.last) : '—'}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1 px-2 text-[11.5px]"
                        onClick={() => onOpen(w.id)}
                      >
                        <ArrowRight className="h-3.5 w-3.5" /> Open
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={locked}
                        title={locked ? 'Engine-owned workstation — cannot be renamed' : undefined}
                        className={cn('h-7 gap-1 px-2 text-[11.5px]')}
                        onClick={() => (!locked ? onRename(w) : undefined)}
                      >
                        <Pencil className="h-3.5 w-3.5" /> Rename
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={locked}
                        title={locked ? 'Engine-owned workstation — cannot be archived' : undefined}
                        className={cn('h-7 gap-1 px-2 text-[11.5px]')}
                        onClick={() => (!locked ? onArchive(w) : undefined)}
                      >
                        <Archive className="h-3.5 w-3.5" /> Archive
                      </Button>
                      {!w.local ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1 px-2 text-[11.5px]"
                          onClick={() => setRunbooksFor(runbooksFor === w.id ? null : w.id)}
                        >
                          <BookOpen className="h-3.5 w-3.5" /> Runbooks
                          {w.runbooks?.length ? ` (${w.runbooks.length})` : ''}
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {runbooksFor
              ? (() => {
                  const w = workstations.find((x) => x.id === runbooksFor);
                  if (!w) return null;
                  return (
                    <TableRow key={`${w.id}-runbooks`}>
                      <TableCell colSpan={7} className="bg-muted/20">
                        <div className="px-1 py-2">
                          <div className="mb-2 text-[12px] font-semibold text-foreground">
                            Runbooks · {workstationDisplayName(w)}
                          </div>
                          <RunbookAuthoring
                            workstationId={w.id}
                            runbooks={w.runbooks || []}
                            onPublished={onRunbookPublished}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })()
              : null}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
