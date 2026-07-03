import { Wrench, ShieldCheck, Brain, Ticket, Bot } from 'lucide-react';

import { cn } from '@/lib/utils';

// Icon per agent-step kind, mirroring the prototype's `.alic` mapping.
const KIND_ICON = {
  tool: Wrench,
  gate: ShieldCheck,
  synthesis: Brain,
  ticket: Ticket,
};

const KIND_TONE = {
  tool: 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300',
  gate: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
  synthesis:
    'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300',
  ticket:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
};

// AgentLoop — the engine's recorded reasoning steps (tool calls, dedup gate,
// RCA synthesis, ticket writes) with per-step latency. Mirrors the prototype's
// agent-loop panel.
export default function AgentLoop({ steps = [] }) {
  if (!steps.length) {
    return <div className="px-1 py-6 text-center text-xs text-muted-foreground">—</div>;
  }
  return (
    <div className="max-h-[430px] space-y-2 overflow-y-auto pr-1">
      {steps.map((step, i) => {
        const Icon = KIND_ICON[step.kind] || Bot;
        return (
          <div key={i} className="flex gap-2.5">
            <span
              className={cn(
                'grid h-7 w-7 shrink-0 place-items-center rounded-lg border',
                KIND_TONE[step.kind] || 'border-border bg-muted text-muted-foreground'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-medium text-foreground">{step.title}</div>
              {step.tool ? (
                <div className="mt-0.5">
                  <span className="rounded border border-border bg-muted px-1.5 py-px font-mono text-[10px] text-muted-foreground">
                    {step.tool}
                  </span>
                </div>
              ) : null}
              {step.result != null ? (
                <div className="mt-0.5 text-[11px] text-muted-foreground">
                  → {String(step.result)}
                </div>
              ) : null}
            </div>
            {step.ms != null ? (
              <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                {step.ms}ms
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
