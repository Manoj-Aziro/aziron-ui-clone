/**
 * BreakevenHeadline — animated D3 countUp headline from AppStateContext.
 *
 * Props (from node.config):
 *   stateKey  — AppStateContext key holding the breakeven year (number)
 *   ciLowKey  — AppStateContext key for confidence interval low year
 *   ciHighKey — AppStateContext key for confidence interval high year
 *   label     — optional override label (default "Breakeven")
 */
import { useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { useAppState } from '../app-renderer/AppStateContext';

function colorForYear(yr) {
  if (!yr || yr < 0) return 'text-rose-600';
  if (yr < 15) return 'text-emerald-600';
  if (yr <= 25) return 'text-amber-600';
  return 'text-rose-600';
}

export default function BreakevenHeadline({ node }) {
  const cfg = node?.config ?? node?.props ?? {};
  const { stateKey = 'breakevenYear', ciLowKey, ciHighKey, label = 'Breakeven' } = cfg;

  const { appState } = useAppState();
  const value = appState[stateKey] ?? null;
  const ciLow = ciLowKey ? appState[ciLowKey] : null;
  const ciHigh = ciHighKey ? appState[ciHighKey] : null;

  const displayRef = useRef(null);
  const prevRef = useRef(0);

  // D3 countUp transition
  useEffect(() => {
    if (displayRef.current == null || value == null) return;
    const prev = prevRef.current ?? 0;
    const next = Number(value);
    prevRef.current = next;

    const el = displayRef.current;
    d3.select(el)
      .transition()
      .duration(600)
      .ease(d3.easeQuadInOut)
      .tween('text', () => {
        const interp = d3.interpolateNumber(prev, next);
        return (t) => {
          el.textContent = `Year ${Math.round(interp(t))}`;
        };
      });
  }, [value]);

  const colorClass = colorForYear(value);

  if (value == null) {
    return (
      <div className="flex flex-col items-center justify-center py-6 text-muted-foreground">
        <p className="text-xs">{label}</p>
        <p className="text-4xl font-bold tabular-nums mt-1">—</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-4 space-y-1">
      <p className="text-xs uppercase tracking-widest text-muted-foreground font-medium">{label}</p>
      <p
        ref={displayRef}
        className={`text-5xl font-extrabold tabular-nums transition-colors ${colorClass}`}
      >
        Year {Math.round(value)}
      </p>
      {ciLow != null && ciHigh != null && (
        <p className="text-xs text-muted-foreground">
          CI: Year {Math.round(ciLow)}–{Math.round(ciHigh)}
        </p>
      )}
    </div>
  );
}
