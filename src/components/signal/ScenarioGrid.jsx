import { CloudLightning, Play } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyTitle } from '@/components/ui/empty';

// ScenarioGrid — the scenario-fixture launcher from the prototype Overview. Each
// card fires the same fixtures the CLI simulator replays, over HTTP. "Run 2×" /
// "6×" post to /scenarios/{name}/run?speed=; a running fixture shows live progress.

function ScenarioCard({ scenario, onRun, busy }) {
  const running = Boolean(scenario.running);
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
      <div className="text-sm font-semibold text-foreground">{scenario.title || scenario.name}</div>
      <div className="text-[12px] leading-snug text-muted-foreground">
        {scenario.description}
        <span className="ml-1 font-mono text-[11px] text-muted-foreground/70">
          · {scenario.events} events · {Math.round(scenario.duration_sec || 0)}s
        </span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        {running ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-success">
            running · {scenario.sent}/{scenario.events}
          </span>
        ) : (
          <>
            <Button
              size="sm"
              className="h-7 gap-1.5 px-2.5 text-xs"
              disabled={busy}
              onClick={() => onRun(scenario.name, 2)}
            >
              <Play className="h-3 w-3" />
              Run 2×
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2.5 text-xs"
              disabled={busy}
              onClick={() => onRun(scenario.name, 6)}
            >
              6×
            </Button>
          </>
        )}
        <span className="ml-auto font-mono text-[9.5px] text-muted-foreground/70">
          {scenario.name}
        </span>
      </div>
    </div>
  );
}

export default function ScenarioGrid({ scenarios, onRun, busyName }) {
  const list = scenarios || [];

  if (!list.length) {
    return (
      <Empty className="rounded-xl border border-dashed border-border bg-card">
        <EmptyTitle>No scenario fixtures</EmptyTitle>
        <EmptyDescription>
          Fixtures load from the service&rsquo;s fixtures directory. None are available yet.
        </EmptyDescription>
      </Empty>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
        <CloudLightning className="h-4 w-4 text-primary" />
        Scenario fixtures
        <span className="font-normal text-muted-foreground">
          · same fixtures the CLI simulator replays over HTTP
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((scenario) => (
          <ScenarioCard
            key={scenario.name}
            scenario={scenario}
            onRun={onRun}
            busy={busyName === scenario.name}
          />
        ))}
      </div>
    </div>
  );
}
