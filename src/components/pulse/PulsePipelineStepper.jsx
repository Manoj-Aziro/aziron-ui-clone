import { useEffect, useMemo, useRef, useState } from 'react';
import { Code2, Compass, FlaskConical, Microscope, ShieldCheck } from 'lucide-react';

import { cn } from '@/lib/utils';

// Horizontal pipeline miniature for a multi-mode flow run — the compact replacement for the old
// vertical Pipeline rail list. Two variants:
//   size="rail": icon dots + labels + ×N attempt badges + dashed return ARCS for loopbacks
//                (reviewer/qa → coder), measured between the actual dot positions.
//   size="mini": dense dot row for list items (dashboard recent activity) — no labels/arcs,
//                a single ↺N badge carries the loop count.
// Canonical pipeline order + per-mode glyph (was PIPELINE in PulseFlowRunDetail).
export const FLOW_PIPELINE = [
  { mode: 'rca', label: 'RCA', sub: 'root cause', Icon: Microscope, tone: 'text-amber-500' },
  { mode: 'architect', label: 'Architect', sub: 'plan', Icon: Compass, tone: 'text-indigo-500' },
  { mode: 'coder', label: 'Coder', sub: 'implement', Icon: Code2, tone: 'text-sky-500' },
  { mode: 'qa', label: 'QA', sub: 'test', Icon: FlaskConical, tone: 'text-emerald-500' },
  {
    mode: 'reviewer',
    label: 'Reviewer',
    sub: 'verdict + PR',
    Icon: ShieldCheck,
    tone: 'text-violet-500',
  },
];

const ACTIVE = new Set(['running', 'dispatched', 'queued']);
const LOOP_EDGE_LABEL = { reviewer: 'request changes', qa: 'qa fail' };

// Per-mode status + attempt counts. With a stages array (flow-run page) the latest attempt wins;
// without one (activity rows) the position relative to current_node_id decides.
export function derivePipelineState(pipeline, { stages, runStatus = '', currentNodeId = '' } = {}) {
  const lcRun = String(runStatus).toLowerCase();
  if (Array.isArray(stages) && stages.length) {
    return pipeline.map((p) => {
      const attempts = stages.filter((s) => s.mode === p.mode);
      const latest = attempts[attempts.length - 1];
      const st = String(latest?.status || '').toLowerCase();
      return {
        ...p,
        attempts: attempts.length,
        status: !latest ? 'pending' : ACTIVE.has(st) ? 'running' : st || 'pending',
      };
    });
  }
  const curIdx = pipeline.findIndex((p) => p.mode === currentNodeId);
  return pipeline.map((p, i) => {
    let status = 'pending';
    if (lcRun === 'completed') status = 'completed';
    else if (curIdx >= 0 && i < curIdx) status = 'completed';
    else if (curIdx >= 0 && i === curIdx)
      status = lcRun === 'failed' ? 'failed' : lcRun === 'cancelled' ? 'cancelled' : 'running';
    return { ...p, attempts: 1, status };
  });
}

// Loopbacks from the chronological stage list: a stage whose pipeline position is not strictly
// after its predecessor's was reached via a loop edge (reviewer→coder, qa→coder). Aggregated by
// (from, to) with a count; `live` marks the loop whose re-run is currently active.
export function deriveLoopArcs(pipeline, stages = []) {
  const pos = new Map(pipeline.map((p, i) => [p.mode, i]));
  const arcs = new Map();
  for (let i = 1; i < stages.length; i += 1) {
    const prev = stages[i - 1];
    const cur = stages[i];
    if (!pos.has(prev.mode) || !pos.has(cur.mode)) continue;
    if (pos.get(cur.mode) > pos.get(prev.mode)) continue;
    const key = `${prev.mode}->${cur.mode}`;
    const entry = arcs.get(key) || {
      from: prev.mode,
      to: cur.mode,
      count: 0,
      live: false,
      label: LOOP_EDGE_LABEL[prev.mode] || 'loop',
    };
    entry.count += 1;
    entry.live = ACTIVE.has(String(cur.status).toLowerCase());
    arcs.set(key, entry);
  }
  return [...arcs.values()];
}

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
}) {
  const items = useMemo(
    () => derivePipelineState(pipeline, { stages, runStatus, currentNodeId }),
    [pipeline, stages, runStatus, currentNodeId]
  );
  const arcs = useMemo(
    () => (size === 'rail' ? deriveLoopArcs(pipeline, stages || []) : []),
    [pipeline, stages, size]
  );

  if (size === 'mini') return <MiniStepper items={items} loopCount={cycleCount} />;
  return <RailStepper items={items} arcs={arcs} onSelect={onSelect} focusedMode={focusedMode} />;
}
