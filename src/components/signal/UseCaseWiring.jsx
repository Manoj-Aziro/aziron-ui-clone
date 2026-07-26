import { ListChecks } from 'lucide-react';

import { cn } from '@/lib/utils';

// UseCaseWiring — the "use-case wiring" strip ported from the vanilla ucStripHTML().
// Three demo-mesh use cases and the live wiring state of each source they need.
// State derives entirely from data the page already has: enabled + credential +
// whether the overview reports the source receiving.

export const USECASES = [
  { id: 'UC-A', name: 'Alert-storm correlation', srcs: ['grafana', 'fluentbit', 'eks'] },
  { id: 'UC-B', name: 'Metrics→traces→logs RCA', srcs: ['grafana', 'fluentbit'] },
  { id: 'UC-C', name: 'Deploy verification', srcs: ['jenkins', 'grafana'] },
];

const SOURCE_LABELS = {
  grafana: 'Grafana Alerting',
  fluentbit: 'FluentBit',
  eks: 'Amazon EKS',
  jenkins: 'Jenkins',
  prometheus: 'Prometheus / AlertManager',
  datadog: 'Datadog Monitors',
  cloudwatch: 'Amazon CloudWatch',
};

export function sourceLabel(key, source) {
  return source?.name || SOURCE_LABELS[key] || key;
}

// The four wiring states, keyed to shadcn tone classes.
export function wiringState(source, stats) {
  const s = source || {};
  if (!s.enabled) return { label: 'not enabled', tone: 'idle' };
  if (stats) return { label: 'receiving', tone: 'good' };
  if (s.has_secret || s.has_token) return { label: 'waiting for first event', tone: 'warn' };
  return { label: 'no credential', tone: 'warn' };
}

const TONE_TEXT = {
  good: 'text-success',
  warn: 'text-warning',
  idle: 'text-muted-foreground',
  crit: 'text-destructive',
};
const TONE_DOT = {
  good: 'bg-success',
  warn: 'bg-warning',
  idle: 'bg-muted-foreground',
  crit: 'bg-destructive',
};

function deriveUseCase(uc, byKey, sourceStats) {
  const rows = uc.srcs.map((k) => {
    const source = byKey[k];
    const stats = sourceStats?.[k];
    return {
      key: k,
      label: sourceLabel(k, source),
      state: wiringState(source, stats),
      wired: Boolean(stats && source?.enabled),
    };
  });
  return { rows, done: rows.filter((r) => r.wired).length };
}

// `only` (a use-case id like 'UC-A' / 'uc-a') filters the strip to a single case
// — used by the scoped workstation board to render exactly one full wiring panel.
export default function UseCaseWiring({ sources, sourceStats, only = null }) {
  const byKey = Object.fromEntries((sources || []).map((s) => [s.key, s]));
  const cases = only
    ? USECASES.filter((uc) => uc.id.toUpperCase() === String(only).toUpperCase())
    : USECASES;

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        <ListChecks className="h-4 w-4 text-muted-foreground" />
        <span className="text-[13px] font-semibold text-foreground">Use-case wiring</span>
        <span className="ml-auto text-[10.5px] text-muted-foreground">
          connect each source below — Setup &amp; connect renders the exact sender config
        </span>
      </div>
      <div className={cn('grid gap-3 p-4', only ? '' : 'sm:grid-cols-2 xl:grid-cols-3')}>
        {cases.map((uc) => {
          const { rows, done } = deriveUseCase(uc, byKey, sourceStats);
          const complete = done === uc.srcs.length;
          return (
            <div key={uc.id} className="rounded-xl border border-border bg-muted/20 p-3">
              <div className="mb-2 flex items-center gap-2 text-[12.5px] font-semibold text-foreground">
                <span>
                  {uc.id} · {uc.name}
                </span>
                <span
                  className={cn(
                    'ml-auto rounded px-1.5 py-px font-mono text-[11px] font-bold',
                    complete ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground'
                  )}
                >
                  {done}/{uc.srcs.length}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                {rows.map((r) => (
                  <div key={r.key} className="flex items-center gap-2 text-[12px]">
                    <span
                      className={cn('h-2 w-2 flex-none rounded-full', TONE_DOT[r.state.tone])}
                    />
                    <span className="text-foreground">{r.label}</span>
                    <span className={cn('ml-auto text-[11px]', TONE_TEXT[r.state.tone])}>
                      {r.state.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
