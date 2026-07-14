import { describe, expect, it, vi } from 'vitest';

vi.mock('@json-render/react', () => ({
  JSONUIProvider: ({ children }) => children,
  Renderer: () => null,
}));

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

vi.mock('../../generated-image/ChatImage', () => ({ ChatImage: () => null }));

describe('json-renderer index barrel', () => {
  it('re-exports the public API', async () => {
    const mod = await import('../index');
    expect(mod.default).toBeTruthy();
    expect(mod.JsonRenderer).toBe(mod.default);
    expect(typeof mod.FallbackRenderer).toBe('function');
    expect(mod.JSON_RENDERER_COMPONENTS).toBeTruthy();
    expect(typeof mod.resolveSpec).toBe('function');
    expect(typeof mod.ensureLowerCaseElementTypes).toBe('function');
    expect(typeof mod.convertLegacyPayloadToSpec).toBe('function');
    expect(typeof mod.legacyBlockToElement).toBe('function');
    expect(typeof mod.normalizeComponentType).toBe('function');
    expect(typeof mod.createRegistryProxy).toBe('function');
  });
});
