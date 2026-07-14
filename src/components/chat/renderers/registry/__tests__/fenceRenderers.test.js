import { describe, expect, it, vi } from 'vitest';

// json-renderer pulls in recharts + ChatImage; stub them so the import is cheap.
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

vi.mock('../../../generated-image/ChatImage', () => ({ ChatImage: () => null }));

import FENCE_RENDERERS, { FENCE_RENDERERS as named, getFenceRenderer } from '../fenceRenderers';

describe('fenceRenderers registry', () => {
  it('default and named export reference the same registry', () => {
    expect(FENCE_RENDERERS).toBe(named);
  });

  it('registers a json-renderer entry with component and schema', () => {
    expect(FENCE_RENDERERS['json-renderer']).toBeTruthy();
    expect(typeof FENCE_RENDERERS['json-renderer'].component).toBe('function');
    expect(FENCE_RENDERERS['json-renderer'].schema).toBeTruthy();
  });

  it('getFenceRenderer returns the entry for a registered type', () => {
    const entry = getFenceRenderer('json-renderer');
    expect(entry).toBe(FENCE_RENDERERS['json-renderer']);
  });

  it('getFenceRenderer returns null for an unknown type', () => {
    expect(getFenceRenderer('not-a-type')).toBeNull();
  });

  it.each([null, undefined, 42, {}, []])(
    'getFenceRenderer returns null for non-string input %p',
    (input) => {
      expect(getFenceRenderer(input)).toBeNull();
    }
  );
});
