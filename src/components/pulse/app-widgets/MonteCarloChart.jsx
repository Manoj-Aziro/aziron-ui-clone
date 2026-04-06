/**
 * MonteCarloChart — D3 SVG Monte Carlo simulation chart.
 *
 * Reads slider values from AppStateContext and runs a client-side simulation
 * on state change (debounced 300ms).
 *
 * Props (from node.config):
 *   nPaths       — number of simulation paths (default 500)
 *   nYears       — simulation length in years (default 30)
 *   outputMetric — "buy_rent_diff" | "net_worth" | "custom" (default "buy_rent_diff")
 *   inputs       — array of {stateKey, role} to map AppStateContext values to simulation params
 *
 * The simulation produces P10 / P50 / P90 ribbons over individual translucent paths.
 */
import { useEffect, useRef, useCallback } from 'react';
import * as d3 from 'd3';
import { useAppState } from '../app-renderer/AppStateContext';

const DEFAULT_N_PATHS = 500;
const DEFAULT_N_YEARS = 30;
const MIN_H = 280;

// ── Simulation ───────────────────────────────────────────────────────────────

/**
 * Run a simplified rent-vs-buy Monte Carlo.
 * Each path simulates buy_nw[t] - rent_nw[t] using random returns.
 */
function runSimulation(params, nPaths, nYears) {
  const {
    homePrice = 500000,
    downPaymentPct = 0.2,
    mortgageRate = 0.07,
    propertyAppreciation = 0.04,
    stockReturn = 0.08,
    rentGrowth = 0.03,
    monthlyRent = 2500,
    volatility = 0.15,
  } = params;

  const rng = d3.randomNormal(0, volatility);
  const paths = [];

  for (let p = 0; p < nPaths; p++) {
    const path = [0];
    let buyNw = -downPaymentPct * homePrice; // initial equity (mortgage debt)
    let rentNw = downPaymentPct * homePrice; // cash invested in market
    let homeVal = homePrice;
    let debt = homePrice * (1 - downPaymentPct);
    const monthlyRate = mortgageRate / 12;
    const nMonths = 30 * 12;
    const monthlyPmt =
      debt * (monthlyRate * Math.pow(1 + monthlyRate, nMonths)) /
      (Math.pow(1 + monthlyRate, nMonths) - 1);
    let rent = monthlyRent;

    for (let y = 1; y <= nYears; y++) {
      const stockShock = rng();
      const houseShock = d3.randomNormal(propertyAppreciation, 0.05)();

      homeVal *= 1 + houseShock;
      debt = Math.max(0, debt * (1 + mortgageRate / 12) - monthlyPmt);
      buyNw = homeVal - debt;

      rentNw *= 1 + stockReturn + stockShock;
      rent *= 1 + rentGrowth;
      // Renter invests the difference between mortgage payment and rent (annualized)
      const annualSaving = Math.max(0, monthlyPmt * 12 - rent * 12);
      rentNw += annualSaving;

      path.push(buyNw - rentNw);
    }
    paths.push(path);
  }
  return paths;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function MonteCarloChart({ node }) {
  const cfg = node?.config ?? node?.props ?? {};
  const {
    nPaths = DEFAULT_N_PATHS,
    nYears = DEFAULT_N_YEARS,
    inputs = [],
  } = cfg;

  const { appState, setAppStateKey } = useAppState();
  const svgRef = useRef(null);
  const timerRef = useRef(null);

  const runAndDraw = useCallback(() => {
    // Map appState keys to simulation params
    const params = {};
    for (const { stateKey, role } of inputs) {
      if (stateKey && appState[stateKey] != null) {
        params[role] = appState[stateKey];
      }
    }

    const paths = runSimulation(params, nPaths, nYears);

    // Compute quantiles per year
    const years = d3.range(nYears + 1);
    const q10 = years.map((y) => d3.quantile(paths.map((p) => p[y]), 0.1));
    const q50 = years.map((y) => d3.quantile(paths.map((p) => p[y]), 0.5));
    const q90 = years.map((y) => d3.quantile(paths.map((p) => p[y]), 0.9));

    // Compute breakeven year from median path
    const breakevenYear = q50.findIndex((v, i) => i > 0 && v > 0);
    if (breakevenYear > 0) {
      setAppStateKey('breakevenYear', breakevenYear);
      // Derive CI from P10/P90 crossings
      const ciLow = q10.findIndex((v, i) => i > 0 && v > 0);
      const ciHigh = q90.findIndex((v, i) => i > 0 && v > 0);
      if (ciLow > 0) setAppStateKey('breakevenCiLow', ciLow);
      if (ciHigh > 0) setAppStateKey('breakevenCiHigh', ciHigh);
    }

    // ── Draw ──────────────────────────────────────────────────────────────────
    const svg = d3.select(svgRef.current);
    const { width, height } = svgRef.current.getBoundingClientRect();
    const margin = { top: 20, right: 24, bottom: 32, left: 64 };
    const W = width - margin.left - margin.right;
    const H = height - margin.top - margin.bottom;

    const allVals = paths.flat();
    const xScale = d3.scaleLinear().domain([0, nYears]).range([0, W]);
    const yScale = d3
      .scaleLinear()
      .domain([d3.min(allVals) * 1.1, d3.max(allVals) * 1.1])
      .range([H, 0]);

    svg.selectAll('*').remove();
    const g = svg
      .attr('width', width)
      .attr('height', height)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    // Individual paths (translucent)
    const lineGen = d3
      .line()
      .x((_, i) => xScale(i))
      .y((v) => yScale(v))
      .curve(d3.curveCatmullRom);

    const pathSample = paths.filter((_, i) => i % Math.ceil(nPaths / 100) === 0);
    g.selectAll('.mc-path')
      .data(pathSample)
      .join('path')
      .attr('class', 'mc-path')
      .attr('d', lineGen)
      .attr('fill', 'none')
      .attr('stroke', '#6366f1')
      .attr('stroke-width', 0.8)
      .attr('stroke-opacity', 0.06);

    // Ribbon area (P10–P90)
    const area = d3
      .area()
      .x((_, i) => xScale(i))
      .y0((_, i) => yScale(q10[i]))
      .y1((_, i) => yScale(q90[i]))
      .curve(d3.curveCatmullRom);

    g.append('path')
      .datum(years)
      .attr('d', area)
      .attr('fill', '#6366f1')
      .attr('fill-opacity', 0.12);

    // P10 / P90 lines
    for (const [data, color] of [
      [q10, '#f59e0b'],
      [q90, '#10b981'],
    ]) {
      g.append('path')
        .datum(data)
        .attr(
          'd',
          d3
            .line()
            .x((_, i) => xScale(i))
            .y((v) => yScale(v))
            .curve(d3.curveCatmullRom)(data)
        )
        .attr('fill', 'none')
        .attr('stroke', color)
        .attr('stroke-width', 1.5)
        .attr('stroke-dasharray', '4 3')
        .attr('stroke-opacity', 0.7);
    }

    // Median (P50)
    g.append('path')
      .datum(q50)
      .attr(
        'd',
        d3
          .line()
          .x((_, i) => xScale(i))
          .y((v) => yScale(v))
          .curve(d3.curveCatmullRom)(q50)
      )
      .attr('fill', 'none')
      .attr('stroke', '#6366f1')
      .attr('stroke-width', 2.5);

    // Zero line
    g.append('line')
      .attr('x1', 0)
      .attr('x2', W)
      .attr('y1', yScale(0))
      .attr('y2', yScale(0))
      .attr('stroke', '#94a3b8')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '3 3');

    // Axes
    g.append('g')
      .attr('transform', `translate(0,${H})`)
      .call(d3.axisBottom(xScale).ticks(Math.min(nYears, 10)).tickFormat((d) => `Yr ${d}`))
      .call((ax) => ax.select('.domain').remove())
      .selectAll('text')
      .attr('class', 'text-xs fill-muted-foreground');

    g.append('g')
      .call(d3.axisLeft(yScale).ticks(5).tickFormat(d3.format('$.2s')))
      .call((ax) => ax.select('.domain').remove())
      .selectAll('text')
      .attr('class', 'text-xs fill-muted-foreground');
  }, [appState, nPaths, nYears, inputs, setAppStateKey]);

  // Debounced re-simulation on appState change
  useEffect(() => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(runAndDraw, 300);
    return () => clearTimeout(timerRef.current);
  }, [runAndDraw]);

  return (
    <div className="w-full rounded-xl border border-border bg-card p-2">
      <svg ref={svgRef} className="w-full" style={{ minHeight: MIN_H }} />
      <div className="flex items-center gap-3 justify-center mt-1 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 border-t-2 border-indigo-500" />
          Median
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 border-t border-dashed border-amber-500" />
          P10
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 border-t border-dashed border-emerald-500" />
          P90
        </span>
      </div>
    </div>
  );
}
