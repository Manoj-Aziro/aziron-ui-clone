// Shared Tokens + Context metric panes for a flow run. Used by BOTH the Pulse run-detail rail
// (PulseFlowRunDetail) and the Canvas Studio flow-timeline card (ChatSlice → FlowTurnCard) so the
// cost formula and the context-window math stay single-sourced and can't drift between the two.
//
// Pure presentational: pass the already-computed `totals` (flowTokenTotals(statsByStage)) and
// `contextPeak` (flowContextPeak(statsByStage)). `tab` selects which pane to render. `stageModel`
// is the optional model-name label for the spend line (omitted → no " · model" suffix).

export function FlowTokensPane({ totals, stageModel }) {
  if (!(totals.tokensIn || totals.tokensOut)) {
    return <div className="py-1 text-xs text-muted-foreground">No usage recorded yet.</div>;
  }
  return (
    <div>
      <div className="flex items-baseline justify-between text-[12.5px]">
        <span className="text-muted-foreground">Input</span>
        <b className="font-mono">{totals.tokensIn.toLocaleString()}</b>
      </div>
      <div className="flex items-baseline justify-between text-[12.5px]">
        <span className="text-muted-foreground">Output</span>
        <b className="font-mono">{totals.tokensOut.toLocaleString()}</b>
      </div>
      <div className="mt-2 flex h-2 overflow-hidden rounded bg-muted">
        <span
          className="bg-primary"
          style={{
            width: `${Math.round(
              (totals.tokensIn / Math.max(1, totals.tokensIn + totals.tokensOut)) * 100
            )}%`,
          }}
        />
        <span className="bg-violet-400" style={{ flex: 1 }} />
      </div>
      <div className="mt-2.5 flex items-center justify-between border-t pt-2.5">
        <span className="text-[11.5px] text-muted-foreground">
          est. spend{stageModel ? ` · ${stageModel}` : ''} · {totals.stages} stage
          {totals.stages === 1 ? '' : 's'}
        </span>
        <span className="font-mono text-sm font-bold">${totals.cost.toFixed(2)}</span>
      </div>
    </div>
  );
}

export function FlowContextPane({ contextPeak }) {
  if (!contextPeak.maxPeak) {
    return <div className="py-1 text-xs text-muted-foreground">No context usage recorded yet.</div>;
  }
  return (
    <div>
      <div className="flex items-baseline justify-between text-[12.5px]">
        <span className="text-muted-foreground">Peak context</span>
        <b className="font-mono">{contextPeak.maxPeak.toLocaleString()} tok</b>
      </div>
      <div className="mt-1 text-[11px] text-muted-foreground">
        largest single prompt sent · {Math.round(contextPeak.pctOfWindow * 100)}% of ~
        {Math.round(contextPeak.windowTokens / 1000)}K window
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded bg-muted">
        <span
          className="block h-full bg-amber-500"
          style={{ width: `${Math.min(100, Math.round(contextPeak.pctOfWindow * 100))}%` }}
        />
      </div>
      <div className="mt-2.5 border-t pt-2.5">
        {contextPeak.perStage.map((s) => (
          <div key={s.stage} className="flex items-baseline justify-between text-[12.5px]">
            {/* One-runner stats are keyed by node_id (canvas_coder) — render it as a readable stage
                name. Legacy session-id keys have no canvas_ prefix/underscores and pass through. */}
            <span className="capitalize text-muted-foreground">
              {String(s.stage)
                .replace(/^canvas_/, '')
                .replace(/_/g, ' ')}
            </span>
            <b className="font-mono">{s.peakContext.toLocaleString()} tok</b>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function FlowMetricsPanel({ tab, totals, contextPeak, stageModel }) {
  if (tab === 'context') return <FlowContextPane contextPeak={contextPeak} />;
  return <FlowTokensPane totals={totals} stageModel={stageModel} />;
}
