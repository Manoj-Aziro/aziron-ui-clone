import { Radar, CircleDot, Moon, Check } from 'lucide-react';

import { cn } from '@/lib/utils';

// StateStepper — the incident lifecycle rail. A FORMING (or predicted) incident
// shows the full FORMING → OPEN → QUIET → RESOLVED path; otherwise it starts at
// OPEN. Steps before the current one are "done", the current one is "now" (or
// "done" when RESOLVED). Mirrors the prototype's `.stepper`.
const STEP_META = {
  FORMING: { icon: Radar, note: 'leading indicators — predictive' },
  OPEN: { icon: CircleDot, note: 'correlating · TTL per event' },
  QUIET: { icon: Moon, note: 'silence — guard armed' },
  RESOLVED: { icon: Check, note: 'reopen guard until window passes' },
};

export default function StateStepper({ incident }) {
  if (!incident) return null;
  const states =
    incident.state === 'FORMING' || incident.predicted_at
      ? ['FORMING', 'OPEN', 'QUIET', 'RESOLVED']
      : ['OPEN', 'QUIET', 'RESOLVED'];
  const idx = states.indexOf(incident.state);

  return (
    <div className="flex items-stretch gap-0 overflow-x-auto rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
      {states.map((state, i) => {
        const meta = STEP_META[state];
        const Icon = meta.icon;
        const done = i < idx || (i === idx && state === 'RESOLVED');
        const now = i === idx && state !== 'RESOLVED';
        return (
          <div key={state} className="flex flex-1 items-center gap-3">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  'grid h-8 w-8 shrink-0 place-items-center rounded-full border',
                  done
                    ? 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : now
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-muted text-muted-foreground'
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div
                  className={cn(
                    'text-xs font-semibold',
                    done || now ? 'text-foreground' : 'text-muted-foreground'
                  )}
                >
                  {state}
                  {state === incident.state && incident.reopen_count
                    ? ` (reopened ×${incident.reopen_count})`
                    : ''}
                </div>
                <div className="text-[10.5px] leading-tight text-muted-foreground">{meta.note}</div>
              </div>
            </div>
            {i < states.length - 1 ? (
              <span
                className={cn(
                  'mx-2 hidden h-px flex-1 sm:block',
                  i < idx ? 'bg-emerald-300 dark:bg-emerald-500/40' : 'bg-border'
                )}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
