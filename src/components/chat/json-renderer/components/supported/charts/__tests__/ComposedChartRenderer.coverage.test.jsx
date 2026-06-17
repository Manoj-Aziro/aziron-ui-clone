import { render, screen, within } from '@testing-library/react';

import { describe, expect, it, vi } from 'vitest';

import { ComposedChartRenderer } from '../ComposedChartRenderer';
import { CHART_COLORS } from '../common';

// Mock recharts so we render lightweight, inspectable stubs instead of the real
// SVG-heavy chart library. Each stub exposes its key props via data-* attributes
// so we can assert how ComposedChartRenderer wires data/series into the chart.
vi.mock('recharts', () => {
  const Passthrough =
    (testid) =>
    ({ children, dataKey, fill, stroke, strokeWidth, type, data }) =>
      (
        <div
          data-testid={testid}
          data-datakey={dataKey ?? ''}
          data-fill={fill ?? ''}
          data-stroke={stroke ?? ''}
          data-strokewidth={strokeWidth ?? ''}
          data-type={type ?? ''}
          data-rowcount={Array.isArray(data) ? String(data.length) : ''}
        >
          {children}
        </div>
      );

  return {
    ComposedChart: Passthrough('composed-chart'),
    Bar: Passthrough('chart-bar'),
    Line: Passthrough('chart-line'),
    CartesianGrid: Passthrough('chart-grid'),
    XAxis: Passthrough('chart-xaxis'),
    YAxis: Passthrough('chart-yaxis'),
    Tooltip: Passthrough('chart-tooltip'),
    Legend: Passthrough('chart-legend'),
  };
});

describe('ComposedChartRenderer', () => {
  it('renders the chart container shell with grid, axes, tooltip and legend', () => {
    render(<ComposedChartRenderer element={{ props: {} }} />);

    const container = screen.getByTestId('chart-composedchart');
    expect(container).toBeInTheDocument();
    // The container class encodes the shared chart styling.
    expect(container).toHaveClass('overflow-x-auto');

    expect(screen.getByTestId('composed-chart')).toBeInTheDocument();
    expect(screen.getByTestId('chart-grid')).toBeInTheDocument();
    expect(screen.getByTestId('chart-xaxis')).toBeInTheDocument();
    expect(screen.getByTestId('chart-yaxis')).toBeInTheDocument();
    expect(screen.getByTestId('chart-tooltip')).toBeInTheDocument();
    expect(screen.getByTestId('chart-legend')).toBeInTheDocument();
  });

  it('passes data through to the chart and uses the resolved xKey on the XAxis', () => {
    const element = {
      props: {
        data: [
          { month: 'Jan', revenue: 10, profit: 4 },
          { month: 'Feb', revenue: 20, profit: 8 },
        ],
        xKey: 'month',
      },
    };

    render(<ComposedChartRenderer element={element} />);

    expect(screen.getByTestId('composed-chart')).toHaveAttribute('data-rowcount', '2');
    expect(screen.getByTestId('chart-xaxis')).toHaveAttribute('data-datakey', 'month');
  });

  it('renders the first numeric series as a Bar and remaining series as Lines (object-row data)', () => {
    const element = {
      props: {
        data: [
          { label: 'A', revenue: 100, profit: 30, growth: 5 },
          { label: 'B', revenue: 120, profit: 40, growth: 7 },
        ],
      },
    };

    render(<ComposedChartRenderer element={element} />);

    // First series -> single Bar.
    const bars = screen.getAllByTestId('chart-bar');
    expect(bars).toHaveLength(1);
    expect(bars[0]).toHaveAttribute('data-datakey', 'revenue');
    expect(bars[0]).toHaveAttribute('data-fill', CHART_COLORS[0]);

    // Remaining series -> Lines.
    const lines = screen.getAllByTestId('chart-line');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveAttribute('data-datakey', 'profit');
    expect(lines[1]).toHaveAttribute('data-datakey', 'growth');

    // Line styling: monotone type, strokeWidth 2, and stroke from the palette
    // offset by 1 from the bar color.
    expect(lines[0]).toHaveAttribute('data-type', 'monotone');
    expect(lines[0]).toHaveAttribute('data-strokewidth', '2');
    expect(lines[0]).toHaveAttribute('data-stroke', CHART_COLORS[1]);
    expect(lines[1]).toHaveAttribute('data-stroke', CHART_COLORS[2]);
  });

  it('respects explicit yKeys ordering for bar vs line assignment', () => {
    const element = {
      props: {
        data: [{ label: 'A', a: 1, b: 2, c: 3 }],
        yKeys: ['c', 'a'],
      },
    };

    render(<ComposedChartRenderer element={element} />);

    expect(screen.getByTestId('chart-bar')).toHaveAttribute('data-datakey', 'c');

    const lines = screen.getAllByTestId('chart-line');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toHaveAttribute('data-datakey', 'a');
  });

  it('renders only a Bar (no Lines) when there is a single series', () => {
    const element = {
      props: {
        data: [{ label: 'A', value: 5 }],
      },
    };

    render(<ComposedChartRenderer element={element} />);

    expect(screen.getAllByTestId('chart-bar')).toHaveLength(1);
    expect(screen.queryByTestId('chart-line')).not.toBeInTheDocument();
  });

  it('builds rows from labels + datasets and maps each dataset to a series', () => {
    const element = {
      props: {
        labels: ['Q1', 'Q2', 'Q3'],
        datasets: [
          { label: 'Sales', data: [10, 20, 30] },
          { name: 'Costs', data: [5, 15, 25] },
        ],
      },
    };

    render(<ComposedChartRenderer element={element} />);

    expect(screen.getByTestId('composed-chart')).toHaveAttribute('data-rowcount', '3');
    expect(screen.getByTestId('chart-xaxis')).toHaveAttribute('data-datakey', 'label');

    expect(screen.getByTestId('chart-bar')).toHaveAttribute('data-datakey', 'Sales');

    const lines = screen.getAllByTestId('chart-line');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toHaveAttribute('data-datakey', 'Costs');
  });

  it('falls back to a single "value" series for primitive array data', () => {
    const element = {
      props: {
        data: [3, 7, 11],
      },
    };

    render(<ComposedChartRenderer element={element} />);

    expect(screen.getByTestId('composed-chart')).toHaveAttribute('data-rowcount', '3');

    const bar = screen.getByTestId('chart-bar');
    expect(bar).toHaveAttribute('data-datakey', 'value');
    expect(screen.queryByTestId('chart-line')).not.toBeInTheDocument();
  });

  it('cycles fill/stroke colors using modulo across a large palette span', () => {
    // 10 numeric keys -> first is the bar, the next 9 are lines. The 8th line
    // (index 7 in the line list -> color index 8) wraps around the 8-color
    // palette back to CHART_COLORS[0].
    const row = {};
    for (let i = 0; i < 10; i += 1) {
      row[`s${i}`] = i;
    }
    const element = { props: { data: [{ label: 'A', ...row }] } };

    render(<ComposedChartRenderer element={element} />);

    const lines = screen.getAllByTestId('chart-line');
    expect(lines).toHaveLength(9);
    // line index 7 -> (7 + 1) % 8 === 0 -> wraps to first palette color.
    expect(lines[7]).toHaveAttribute('data-stroke', CHART_COLORS[0]);
  });

  it('handles a missing element gracefully (defensive defaults)', () => {
    render(<ComposedChartRenderer element={undefined} />);

    // With no data, getCartesianConfig falls back to a single "value" series
    // over an empty dataset.
    const container = screen.getByTestId('chart-composedchart');
    expect(within(container).getByTestId('composed-chart')).toBeInTheDocument();
    expect(screen.getByTestId('chart-bar')).toHaveAttribute('data-datakey', 'value');
  });
});
