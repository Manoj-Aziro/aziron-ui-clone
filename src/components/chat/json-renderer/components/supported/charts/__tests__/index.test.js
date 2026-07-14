import { describe, expect, it, vi } from 'vitest';

vi.mock('recharts', () => {
  const P = () => null;
  return {
    ResponsiveContainer: P,
    LineChart: P,
    BarChart: P,
    AreaChart: P,
    PieChart: P,
    ScatterChart: P,
    RadarChart: P,
    ComposedChart: P,
    Line: P,
    Bar: P,
    Area: P,
    Pie: P,
    Scatter: P,
    Radar: P,
    Cell: P,
    CartesianGrid: P,
    PolarGrid: P,
    PolarAngleAxis: P,
    PolarRadiusAxis: P,
    XAxis: P,
    YAxis: P,
    ZAxis: P,
    Tooltip: P,
    Legend: P,
  };
});

import * as charts from '../index';

describe('charts/index barrel', () => {
  it('re-exports every chart renderer', () => {
    const expected = [
      'LineGraphRenderer',
      'LineChartRenderer',
      'BarChartRenderer',
      'AreaChartRenderer',
      'PieChartRenderer',
      'DonutChartRenderer',
      'ScatterChartRenderer',
      'RadarChartRenderer',
      'ComposedChartRenderer',
      'ChartRenderer',
    ];
    for (const name of expected) {
      expect(typeof charts[name]).toBe('function');
    }
  });

  it('LineChartRenderer aliases LineGraphRenderer', () => {
    expect(charts.LineChartRenderer).toBe(charts.LineGraphRenderer);
  });
});
