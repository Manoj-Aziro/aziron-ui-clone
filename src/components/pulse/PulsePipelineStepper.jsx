import { useEffect, useMemo, useRef, useState } from 'react';

import { cn } from '@/lib/utils';
import {
  FLOW_PIPELINE,
  LOOP_EDGE_LABEL,
  deriveLoopArcs,
  derivePipelineState,
} from '@/lib/pulse/pipeline';

// Horizontal pipeline miniature for a multi-mode flow run — the compact replacement for the old
// vertical Pipeline rail list. Two variants:
//   size="rail": icon dots + labels + ×N attempt badges + dashed return ARCS for loopbacks
//                (reviewer/qa → coder), measured between the actual dot positions.
//   size="mini": dense dot row for list items (dashboard recent activity) — no labels/arcs,
//                a single ↺N badge carries the loop count.
const DOT_STATUS_CLASS = {
  completed: 'border-emerald-400/60',
  running: 'border-sky-400 text-sky-500 animate-pulse',
  failed: 'border-red-400/70',
  cancelled: 'border-amber-400/60',
  pending: 'border-border opacity-60',
};

function RailStepper({ items, arcs, onSelect, focusedMode }) {
  const rowRef = useRef(null);
  const dotRefs = useRef({});
  const [arcPos, setArcPos] = useState([]);

  // Measure arc spans between the real dot centers; re-measure on resize (rail width changes
  // across the lg/md breakpoints and with the container).
  useEffect(() => {
    const measure = () => {
      const row = rowRef.current;
      if (!row) return;
      const base = row.getBoundingClientRect();
      setArcPos(
        arcs
          .map((a) => {
            const from = dotRefs.current[a.from]?.getBoundingClientRect();
            const to = dotRefs.current[a.to]?.getBoundingClientRect();
            if (!from || !to) return null;
            const left = to.left + to.width / 2 - base.left;
            return { ...a, left, width: from.left + from.width / 2 - base.left - left };
          })
          .filter(Boolean)
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (rowRef.current) ro.observe(rowRef.current);
    return () => ro.disconnect();
  }, [arcs, items]);

  return (
    <div>
      <div ref={rowRef} className="flex items-center overflow-x-auto sm:overflow-visible">
        {items.map((p, i) => (
          <div key={p.mode} className="contents">
            {i > 0 ? (
              <span
                className={cn(
                  'h-0.5 min-w-[6px] flex-1 rounded',
                  p.status === 'pending' ? 'bg-border' : 'bg-emerald-400/40'
                )}
              />
            ) : null}
            <button
              type="button"
              data-testid={`pipeline-${p.mode}`}
              onClick={() => onSelect?.(p.mode)}
              className="relative flex w-[54px] flex-none flex-col items-center gap-1"
              title={`${p.label} · ${p.sub}`}
            >
              <span
                ref={(el) => {
                  dotRefs.current[p.mode] = el;
                }}
                className={cn(
                  'grid h-7 w-7 place-items-center rounded-lg border-[1.5px] bg-card shadow-sm',
                  p.tone,
                  DOT_STATUS_CLASS[p.status] || DOT_STATUS_CLASS.pending,
                  focusedMode === p.mode && 'ring-2 ring-sky-400/40'
                )}
              >
                <p.Icon className="h-3.5 w-3.5" />
              </span>
              {p.attempts > 1 ? (
                <span className="absolute -top-1.5 right-1 grid h-[15px] min-w-[15px] place-items-center rounded-full bg-amber-500 px-0.5 text-[8.5px] font-extrabold leading-none text-white shadow-[0_0_0_2px_hsl(var(--card))]">
                  ×{p.attempts}
                </span>
              ) : null}
              <span
                className={cn(
                  'text-[9px] font-bold',
                  p.status === 'running' ? 'text-sky-500' : 'text-muted-foreground'
                )}
              >
                {p.label}
                {p.status === 'completed' ? (
                  <span className="text-emerald-500"> ✓</span>
                ) : p.status === 'failed' ? (
                  <span className="text-red-500"> ✕</span>
                ) : p.status === 'running' ? (
                  <span> ●</span>
                ) : null}
              </span>
            </button>
          </div>
        ))}
      </div>
      {/* dashed return arcs (loopbacks); positions need measurement, so hidden on phones where
          the row scrolls — the ×N badges carry the loop info there */}
      {arcPos.length ? (
        <div className="relative hidden h-6 sm:block">
          {arcPos.map((a) => (
            <div
              key={`${a.from}-${a.to}`}
              className={cn(
                'absolute top-0.5 h-3 rounded-b-xl border-[1.5px] border-t-0 border-dashed',
                a.live ? 'border-sky-400/70' : 'border-amber-400/50'
              )}
              style={{ left: a.left, width: a.width }}
            >
              <span
                className={cn(
                  'absolute left-1/2 top-1.5 -translate-x-1/2 whitespace-nowrap bg-card px-1.5 font-mono text-[8.5px] font-bold',
                  a.live ? 'text-sky-500' : 'text-amber-600 dark:text-amber-400'
                )}
              >
                ↺ {a.label} ×{a.count}
                {a.live ? ' · running' : ''}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const MINI_DOT_CLASS = {
  completed: 'border-emerald-400/60 [&>span]:bg-emerald-500',
  running: 'border-sky-400 animate-pulse [&>span]:bg-sky-500 [&>span]:rounded-full',
  failed: 'border-red-400/70 [&>span]:bg-red-500',
  cancelled: 'border-amber-400/60 [&>span]:bg-amber-500',
  pending: 'border-border [&>span]:bg-border',
};

function MiniStepper({ items, loopCount }) {
  return (
    <span className="flex flex-none items-center" aria-hidden>
      {items.map((p, i) => (
        <span key={p.mode} className="contents">
          {i > 0 ? (
            <span
              className={cn(
                'h-px w-[7px]',
                p.status === 'pending' ? 'bg-border' : 'bg-emerald-400/40'
              )}
            />
          ) : null}
          <span
            className={cn(
              'grid h-[13px] w-[13px] place-items-center rounded-[5px] border-[1.5px] bg-card',
              MINI_DOT_CLASS[p.status] || MINI_DOT_CLASS.pending
            )}
            title={`${p.label}: ${p.status}`}
          >
            <span className="h-[5px] w-[5px] rounded-[2px]" />
          </span>
        </span>
      ))}
      {loopCount > 0 ? (
        <span className="ml-1.5 font-mono text-[9px] font-extrabold text-amber-500">
          ↺{loopCount}
        </span>
      ) : null}
    </span>
  );
}

export default function PulsePipelineStepper({
  pipeline = FLOW_PIPELINE,
  stages,
  runStatus = '',
  currentNodeId = '',
  cycleCount = 0,
  onSelect,
  focusedMode = '',
  size = 'rail',
  // Canvas threads matchKey="node_id" + a node-keyed loopEdgeLabel; the fix-flow defaults keep the
  // two existing Pulse usages byte-identical (node_id === mode there, so matching on mode is the same).
  matchKey = 'mode',
  loopEdgeLabel = LOOP_EDGE_LABEL,
}) {
  const items = useMemo(
    () => derivePipelineState(pipeline, { stages, runStatus, currentNodeId, matchKey }),
    [pipeline, stages, runStatus, currentNodeId, matchKey]
  );
  const arcs = useMemo(
    () =>
      size === 'rail' ? deriveLoopArcs(pipeline, stages || [], { matchKey, loopEdgeLabel }) : [],
    [pipeline, stages, size, matchKey, loopEdgeLabel]
  );

  if (size === 'mini') return <MiniStepper items={items} loopCount={cycleCount} />;
  return <RailStepper items={items} arcs={arcs} onSelect={onSelect} focusedMode={focusedMode} />;
}
