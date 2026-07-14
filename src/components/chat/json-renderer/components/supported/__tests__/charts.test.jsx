import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

// Lightweight recharts stub so jsdom doesn't choke on SVG layout.
vi.mock('recharts', () => {
  const Passthrough = (name) => (p) => <div data-recharts={name}>{p.children}</div>;
  return {
    ResponsiveContainer: Passthrough('ResponsiveContainer'),
    LineChart: Passthrough('LineChart'),
    BarChart: Passthrough('BarChart'),
    AreaChart: Passthrough('AreaChart'),
    PieChart: Passthrough('PieChart'),
    ScatterChart: Passthrough('ScatterChart'),
    RadarChart: Passthrough('RadarChart'),
    ComposedChart: Passthrough('ComposedChart'),
    Line: Passthrough('Line'),
    Bar: Passthrough('Bar'),
    Area: Passthrough('Area'),
    Pie: Passthrough('Pie'),
    Scatter: Passthrough('Scatter'),
    Radar: Passthrough('Radar'),
    Cell: Passthrough('Cell'),
    CartesianGrid: Passthrough('CartesianGrid'),
    PolarGrid: Passthrough('PolarGrid'),
    PolarAngleAxis: Passthrough('PolarAngleAxis'),
    PolarRadiusAxis: Passthrough('PolarRadiusAxis'),
    XAxis: Passthrough('XAxis'),
    YAxis: Passthrough('YAxis'),
    ZAxis: Passthrough('ZAxis'),
    Tooltip: Passthrough('Tooltip'),
    Legend: Passthrough('Legend'),
  };
});

import {
  LineGraphRenderer,
  LineChartRenderer,
  BarChartRenderer,
  AreaChartRenderer,
  PieChartRenderer,
  DonutChartRenderer,
  ScatterChartRenderer,
  RadarChartRenderer,
  ComposedChartRenderer,
  ChartRenderer,
} from '../charts';

const el = (props) => ({ props });
const cartesianData = {
  data: [
    { label: 'Jan', value: 10 },
    { label: 'Feb', value: 18 },
  ],
};
const pieData = {
  data: [
    { name: 'A', value: 30 },
    { name: 'B', value: 70 },
  ],
};

describe('chart renderers (via charts barrel)', () => {
  it('LineGraphRenderer renders', () => {
    render(<LineGraphRenderer element={el(cartesianData)} />);
    expect(screen.getByTestId('chart-linegraph')).toBeInTheDocument();
  });

  it('LineChartRenderer aliases LineGraphRenderer', () => {
    expect(LineChartRenderer).toBe(LineGraphRenderer);
  });

  it('BarChartRenderer renders', () => {
    const { container } = render(<BarChartRenderer element={el(cartesianData)} />);
    expect(container.firstChild).toBeTruthy();
  });

  it('AreaChartRenderer renders', () => {
    const { container } = render(<AreaChartRenderer element={el(cartesianData)} />);
    expect(container.firstChild).toBeTruthy();
  });

  it('PieChartRenderer and DonutChartRenderer render', () => {
    const { container: p } = render(<PieChartRenderer element={el(pieData)} />);
    expect(p.firstChild).toBeTruthy();
    const { container: d } = render(<DonutChartRenderer element={el(pieData)} />);
    expect(d.firstChild).toBeTruthy();
  });

  it('ScatterChartRenderer renders', () => {
    const { container } = render(
      <ScatterChartRenderer element={el({ points: [{ x: 1, y: 2 }] })} />
    );
    expect(container.firstChild).toBeTruthy();
  });

  it('RadarChartRenderer renders', () => {
    const { container } = render(
      <RadarChartRenderer element={el({ data: [{ label: 'Ops', score: 80 }], yKeys: ['score'] })} />
    );
    expect(container.firstChild).toBeTruthy();
  });

  it('ComposedChartRenderer renders', () => {
    const { container } = render(
      <ComposedChartRenderer
        element={el({
          data: [{ label: 'Jan', revenue: 100, margin: 24 }],
          yKeys: ['revenue', 'margin'],
        })}
      />
    );
    expect(container.firstChild).toBeTruthy();
  });

  it('ChartRenderer delegates to LineGraphRenderer', () => {
    render(<ChartRenderer element={el(cartesianData)} />);
    expect(screen.getByTestId('chart-linegraph')).toBeInTheDocument();
  });
});
