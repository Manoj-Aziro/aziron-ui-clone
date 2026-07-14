import { describe, expect, it, vi } from 'vitest';

// json-renderer schema pulls in recharts + ChatImage via the registry; stub them.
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

import { tryParseFencePayload, validateFencePayload } from '../fencePayload';

describe('tryParseFencePayload', () => {
  it('parses valid json directly', () => {
    const result = tryParseFencePayload('{"type":"line","data":{"labels":[],"datasets":[]}}');

    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ type: 'line' });
  });

  it('repairs payloads wrapped with markdown fence markers', () => {
    const result = tryParseFencePayload('```json\n{"a":1}\n```');

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ a: 1 });
  });

  it('repairs trailing semicolons and trailing commas', () => {
    const result = tryParseFencePayload('{"a":1,"b":[1,2,],};');

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ a: 1, b: [1, 2] });
  });

  it('repairs missing closing braces when object is otherwise complete', () => {
    const result = tryParseFencePayload('{"a":1,"b":{"c":2}');

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ a: 1, b: { c: 2 } });
  });

  it('repairs incomplete but recoverable payloads', () => {
    const result = tryParseFencePayload('{"a":');

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ a: null });
  });

  it('returns parse failure for non-string input', () => {
    const result = tryParseFencePayload(null);

    expect(result.success).toBe(false);
    expect(result.data).toBeNull();
  });

  it('returns parse failure for an empty / whitespace string', () => {
    expect(tryParseFencePayload('   ').success).toBe(false);
  });

  it('repairs free-form text into a json string via jsonrepair', () => {
    // jsonrepair coerces bare words into a quoted string, so this succeeds.
    const result = tryParseFencePayload('not json at all');
    expect(result.success).toBe(true);
  });
});

describe('validateFencePayload', () => {
  it('validates a well-formed json-renderer spec payload', () => {
    const payload = {
      root: 'r',
      elements: { r: { type: 'root', props: {}, children: [] } },
    };
    const result = validateFencePayload('json-renderer', payload);
    expect(result.success).toBe(true);
    expect(result.output).toMatchObject({ root: 'r' });
  });

  it('fails when the payload does not match the schema', () => {
    const result = validateFencePayload('json-renderer', { not: 'valid' });
    expect(result.success).toBe(false);
    expect(result.output).toBeNull();
  });

  it('fails for an unregistered fence type (no schema)', () => {
    const result = validateFencePayload('unknown-type', { anything: true });
    expect(result.success).toBe(false);
    expect(result.output).toBeNull();
  });
});
