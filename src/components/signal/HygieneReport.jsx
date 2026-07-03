import { BellOff, EyeOff, Sparkles, Stethoscope, Unplug, Volume2, Waves } from 'lucide-react';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { SourceChip, sourceMeta } from '@/components/signal/atoms';
import { ago } from '@/lib/signal/format';
import { cn } from '@/lib/utils';

// HygieneReport — the Alert Hygiene view from the prototype, reimplemented in
// React + shadcn. All findings are computed live by the engine from the
// correlation record (GET /signal/api/v1/hygiene): the noisiest signatures, the
// always-suppressed (dead) alerts, flappers, sources that never contributed to an
// incident, and alerts that expired only ever "observed". Everything below is a
// weekly-review artefact — nothing here is editable.

function Panel({ icon: Icon, title, hint, className, children }) {
  return (
    <section className={cn('overflow-hidden rounded-xl border border-border bg-card', className)}>
      <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
        <Icon className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {hint ? <span className="ml-auto text-[10px] text-muted-foreground">{hint}</span> : null}
      </div>
      {children}
    </section>
  );
}

function Meter({ value }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${Math.min(100, Math.max(0, value || 0))}%` }}
        />
      </div>
      <span className="font-mono text-[10.5px] text-muted-foreground">
        {Number(value || 0).toFixed(1)}%
      </span>
    </div>
  );
}

function EmptyRow({ span, children }) {
  return (
    <TableRow>
      <TableCell colSpan={span} className="py-8 text-center text-sm text-muted-foreground">
        {children}
      </TableCell>
    </TableRow>
  );
}

export default function HygieneReport({ hygiene }) {
  const h = hygiene || {};
  const noisiest = h.noisiest || [];
  const alwaysSuppressed = h.always_suppressed || [];
  const flapping = h.flapping || [];
  const neverIncident = h.never_incident || [];
  const observed = h.observed_only || { count: 0, examples: [] };
  const recommendations = h.recommendations || [];

  return (
    <div className="space-y-4">
      {/* Recommendations */}
      <Panel
        icon={Sparkles}
        title="Recommendations"
        hint="generated per finding · GET /signal/api/v1/hygiene"
      >
        <div className="space-y-2 p-4">
          {recommendations.length ? (
            recommendations.map((rec, i) => (
              <div key={i} className="flex items-start gap-3">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/15 font-mono text-[11px] font-bold text-primary">
                  {i + 1}
                </span>
                <span className="text-[13px] leading-snug text-foreground">{rec}</span>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">
              No findings yet — run a scenario from Overview or the simulator CLI first.
            </p>
          )}
        </div>
      </Panel>

      {/* Findings section label */}
      <div className="flex items-center gap-2 pt-1">
        <Stethoscope className="h-4 w-4 text-muted-foreground" />
        <span className="text-sm font-semibold text-foreground">Findings</span>
        <span className="text-[11px] text-muted-foreground">
          · {h.signatures ?? 0} distinct signatures over {(h.ingested ?? 0).toLocaleString()}{' '}
          ingested events
        </span>
      </div>

      {/* Noisiest signatures */}
      <Panel
        icon={Volume2}
        title="Noisiest signatures"
        hint="top by event count · md5(class|resource|env) — the same key the engine correlates on"
      >
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Signature</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Event type</TableHead>
                <TableHead>Service</TableHead>
                <TableHead className="w-[70px]">Count</TableHead>
                <TableHead className="w-[160px]">% of ingested</TableHead>
                <TableHead className="w-[110px]">Last seen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {noisiest.length ? (
                noisiest.map((n, i) => (
                  <TableRow key={`${n.signature}-${i}`}>
                    <TableCell className="font-mono text-[10.5px] text-muted-foreground">
                      {n.signature}…
                    </TableCell>
                    <TableCell>
                      <SourceChip source={n.source} />
                    </TableCell>
                    <TableCell className="text-[12.5px] font-medium text-foreground">
                      {n.event_type}
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-foreground">
                      {n.service}
                    </TableCell>
                    <TableCell className="font-mono text-[12px] font-bold text-foreground">
                      {n.count}
                    </TableCell>
                    <TableCell>
                      <Meter value={n.pct_of_total} />
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-muted-foreground">
                      {ago(n.last_seen)}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <EmptyRow span={7}>No alert signatures yet.</EmptyRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Panel>

      {/* Always suppressed + Flapping */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          icon={BellOff}
          title="Always suppressed"
          hint="100% duplicates, ≥5 occurrences — delete or downgrade"
        >
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event type</TableHead>
                  <TableHead>Service</TableHead>
                  <TableHead className="w-[70px]">Count</TableHead>
                  <TableHead className="w-[130px]">Outcome</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {alwaysSuppressed.length ? (
                  alwaysSuppressed.map((a, i) => (
                    <TableRow key={`${a.event_type}-${i}`}>
                      <TableCell className="text-[12.5px] font-medium text-foreground">
                        {a.event_type}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-foreground">
                        {a.service}
                      </TableCell>
                      <TableCell className="font-mono text-[12px] font-bold text-foreground">
                        {a.count}
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center rounded-md border border-warning/30 bg-warning/10 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                          100% suppressed
                        </span>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <EmptyRow span={4}>
                    None — every ≥5-occurrence signature opened or escalated at least once.
                  </EmptyRow>
                )}
              </TableBody>
            </Table>
          </div>
        </Panel>

        <Panel
          icon={Waves}
          title="Flapping signatures"
          hint="> 3 same-signature alerts in 10m collapsed"
        >
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event type</TableHead>
                  <TableHead>Service</TableHead>
                  <TableHead className="w-[140px]">Flap suppressions</TableHead>
                  <TableHead className="w-[70px]">Count</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {flapping.length ? (
                  flapping.map((a, i) => (
                    <TableRow key={`${a.event_type}-${i}`}>
                      <TableCell className="text-[12.5px] font-medium text-foreground">
                        {a.event_type}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-foreground">
                        {a.service}
                      </TableCell>
                      <TableCell className="font-mono text-[12px] font-bold text-foreground">
                        {a.flap_suppressions}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-muted-foreground">
                        {a.count}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <EmptyRow span={4}>No flap suppressions recorded.</EmptyRow>
                )}
              </TableBody>
            </Table>
          </div>
        </Panel>
      </div>

      {/* Never-incident + observed-only */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel icon={Unplug} title="Never contributed to an incident" hint="review alert value">
          {neverIncident.length ? (
            <ul className="divide-y divide-border">
              {neverIncident.map((s, i) => {
                const meta = sourceMeta(s.source);
                return (
                  <li key={`${s.source}-${i}`} className="flex items-center gap-3 px-4 py-3">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: meta.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium text-foreground">
                        {meta.name}
                      </div>
                      <div className="font-mono text-[10.5px] text-muted-foreground">
                        {s.count} events · last {ago(s.last_seen)}
                      </div>
                    </div>
                    <span className="text-[10.5px] font-bold text-warning">review alert value</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-4 py-6 text-sm text-muted-foreground">
              Every source has contributed to at least one incident.
            </p>
          )}
        </Panel>

        <Panel
          icon={EyeOff}
          title="Expired as observed"
          hint={`${observed.count ?? 0} alerts nobody would have acted on`}
        >
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event type</TableHead>
                  <TableHead>Service</TableHead>
                  <TableHead className="w-[90px]">Observed</TableHead>
                  <TableHead className="w-[70px]">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(observed.examples || []).length ? (
                  observed.examples.map((x, i) => (
                    <TableRow key={`${x.event_type}-${i}`}>
                      <TableCell className="text-[12.5px] font-medium text-foreground">
                        {x.event_type}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-foreground">
                        {x.service}
                      </TableCell>
                      <TableCell className="font-mono text-[12px] font-bold text-foreground">
                        {x.observed}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-muted-foreground">
                        {x.count}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <EmptyRow span={4}>Nothing expired in the buffer.</EmptyRow>
                )}
              </TableBody>
            </Table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
