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

// Mock ChatImage chain so the supported barrel imports without redux.
vi.mock('../../../../generated-image/ChatImage', () => ({ ChatImage: () => null }));

describe('supported barrel index', () => {
  it('re-exports the full renderer set', async () => {
    const mod = await import('../index');
    // Layout
    expect(typeof mod.RootRenderer).toBe('function');
    expect(typeof mod.CardRenderer).toBe('function');
    // Content
    expect(typeof mod.TextRenderer).toBe('function');
    // Metrics
    expect(typeof mod.MetricsRenderer).toBe('function');
    // Data display
    expect(typeof mod.TableRenderer).toBe('function');
    // Charts
    expect(typeof mod.LineGraphRenderer).toBe('function');
    expect(typeof mod.BarChartRenderer).toBe('function');
    // Forms
    expect(typeof mod.FormRenderer).toBe('function');
    // Navigation
    expect(typeof mod.NavBarRenderer).toBe('function');
    // Feedback
    expect(typeof mod.ModalRenderer).toBe('function');
    expect(typeof mod.AlertRenderer).toBe('function');
  });
});

describe('charts barrels', () => {
  it('charts.jsx re-exports charts/index', async () => {
    const mod = await import('../charts');
    expect(typeof mod.PieChartRenderer).toBe('function');
    expect(typeof mod.ChartRenderer).toBe('function');
  });

  it('charts/index re-exports each renderer', async () => {
    const mod = await import('../charts/index');
    expect(typeof mod.LineGraphRenderer).toBe('function');
    expect(typeof mod.LineChartRenderer).toBe('function');
    expect(typeof mod.AreaChartRenderer).toBe('function');
    expect(typeof mod.DonutChartRenderer).toBe('function');
    expect(typeof mod.ScatterChartRenderer).toBe('function');
    expect(typeof mod.RadarChartRenderer).toBe('function');
    expect(typeof mod.ComposedChartRenderer).toBe('function');
  });
});
