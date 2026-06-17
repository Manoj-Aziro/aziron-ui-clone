import { describe, expect, it } from 'vitest';

import {
  CHART_COLORS,
  chartContainerClass,
  getCartesianConfig,
  getPieConfig,
  getRadarConfig,
  getScatterConfig,
} from '../common';

const el = (props) => ({ props });

describe('chart common constants', () => {
  it('exports a non-empty palette of hex colors', () => {
    expect(Array.isArray(CHART_COLORS)).toBe(true);
    expect(CHART_COLORS.length).toBe(8);
    CHART_COLORS.forEach((color) => {
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    });
  });

  it('exports the container class string', () => {
    expect(typeof chartContainerClass).toBe('string');
    expect(chartContainerClass).toContain('overflow-x-auto');
    expect(chartContainerClass).toContain('border-border');
  });
});

describe('getCartesianConfig', () => {
  it('uses object data rows with explicit yKeys and custom xKey', () => {
    const config = getCartesianConfig(
      el({
        xKey: 'month',
        yKeys: ['sales', 'profit'],
        data: [
          { month: 'Jan', sales: 10, profit: 4 },
          { month: 'Feb', sales: 20, profit: 8 },
        ],
      }),
    );

    expect(config.xKey).toBe('month');
    expect(config.seriesKeys).toEqual(['sales', 'profit']);
    expect(config.data).toHaveLength(2);
    expect(config.data[0]).toEqual({ month: 'Jan', sales: 10, profit: 4 });
  });

  it('filters empty yKeys then falls back to inferred numeric keys when none valid', () => {
    // yKeys entries stringify to '' -> filtered out -> seriesKeys empty -> infer numeric keys
    const config = getCartesianConfig(
      el({
        yKeys: [null, '', undefined],
        data: [{ label: 'A', count: 5, note: 'hello' }],
      }),
    );

    expect(config.xKey).toBe('label');
    // 'count' is numeric and not the xKey; 'note' is a string so excluded
    expect(config.seriesKeys).toEqual(['count']);
  });

  it('infers numeric series keys, excluding the xKey, when yKeys absent', () => {
    const config = getCartesianConfig(
      el({
        data: [{ label: 'A', x: 1, y: 2 }],
      }),
    );

    expect(config.seriesKeys).toEqual(['x', 'y']);
  });

  it('defaults to [value] when object rows have no numeric series', () => {
    const config = getCartesianConfig(
      el({
        data: [{ label: 'only-label', note: 'text' }],
      }),
    );

    expect(config.seriesKeys).toEqual(['value']);
    expect(config.xKey).toBe('label');
  });

  it('builds rows from labels + datasets, defaulting missing data to 0', () => {
    const config = getCartesianConfig(
      el({
        labels: ['Q1', 'Q2'],
        datasets: [
          { label: 'Revenue', data: [100] },
          { name: 'Cost', data: [40, 50] },
        ],
      }),
    );

    expect(config.xKey).toBe('label');
    expect(config.seriesKeys).toEqual(['Revenue', 'Cost']);
    expect(config.data).toEqual([
      { label: 'Q1', Revenue: 100, Cost: 40 },
      // Revenue has no second element -> toNumber(undefined) -> 0
      { label: 'Q2', Revenue: 0, Cost: 50 },
    ]);
  });

  it('falls back to series when datasets are empty and names datasets by index', () => {
    const config = getCartesianConfig(
      el({
        labels: ['A'],
        datasets: [],
        series: [{ data: [7] }],
      }),
    );

    // dataset has no label/name -> "Series 1"
    expect(config.seriesKeys).toEqual(['Series 1']);
    expect(config.data).toEqual([{ label: 'A', 'Series 1': 7 }]);
  });

  it('handles primitive data rows fallback', () => {
    const config = getCartesianConfig(
      el({
        data: [5, 'not-a-number', 9],
      }),
    );

    expect(config.xKey).toBe('label');
    expect(config.seriesKeys).toEqual(['value']);
    expect(config.data).toEqual([
      { label: 'Item 1', value: 5 },
      { label: 'Item 2', value: 0 }, // non-numeric string -> 0
      { label: 'Item 3', value: 9 },
    ]);
  });

  it('returns empty primitive fallback for missing props', () => {
    const config = getCartesianConfig(undefined);
    expect(config).toEqual({ data: [], xKey: 'label', seriesKeys: ['value'] });
  });

  it('treats a null first data element as not-object and uses primitive path', () => {
    const config = getCartesianConfig(el({ data: [null, 3] }));
    expect(config.seriesKeys).toEqual(['value']);
    expect(config.data).toEqual([
      { label: 'Item 1', value: 0 },
      { label: 'Item 2', value: 3 },
    ]);
  });

  it('uses primitive fallback when labels exist but no datasets/series', () => {
    const config = getCartesianConfig(el({ labels: ['x', 'y'], data: [1, 2] }));
    expect(config.data).toEqual([
      { label: 'Item 1', value: 1 },
      { label: 'Item 2', value: 2 },
    ]);
  });
});

describe('getPieConfig', () => {
  it('maps object rows with name/value', () => {
    const out = getPieConfig(
      el({
        data: [
          { name: 'A', value: 10 },
          { value: 5 },
        ],
      }),
    );

    expect(out).toEqual([
      { name: 'A', value: 10 },
      { name: 'Slice 2', value: 5 },
    ]);
  });

  it('resolves slice name from label and category aliases', () => {
    const out = getPieConfig(
      el({
        data: [
          { label: 'L', value: 1 },
          { category: 'C', value: 2 },
        ],
      }),
    );

    expect(out[0].name).toBe('L');
    expect(out[1].name).toBe('C');
  });

  it('builds from labels + first dataset, defaulting missing values to 0', () => {
    const out = getPieConfig(
      el({
        labels: ['One', 'Two', 'Three'],
        datasets: [{ data: [1, 2] }],
      }),
    );

    expect(out).toEqual([
      { name: 'One', value: 1 },
      { name: 'Two', value: 2 },
      { name: 'Three', value: 0 },
    ]);
  });

  it('returns [] when no data and no labels/datasets', () => {
    expect(getPieConfig(el({}))).toEqual([]);
  });

  it('returns [] when labels present but no dataset', () => {
    expect(getPieConfig(el({ labels: ['a'] }))).toEqual([]);
  });

  it('falls through to labels path when data rows are primitives', () => {
    const out = getPieConfig(
      el({ data: [1, 2], labels: ['x'], datasets: [{ data: [9] }] }),
    );
    expect(out).toEqual([{ name: 'x', value: 9 }]);
  });
});

describe('getRadarConfig', () => {
  it('maps cartesian data into subject + numeric series', () => {
    const out = getRadarConfig(
      el({
        xKey: 'label',
        yKeys: ['a', 'b'],
        data: [
          { label: 'P1', a: 1, b: 2 },
          { label: 'P2', a: 3, b: 4 },
        ],
      }),
    );

    expect(out.seriesKeys).toEqual(['a', 'b']);
    expect(out.data).toEqual([
      { subject: 'P1', a: 1, b: 2 },
      { subject: 'P2', a: 3, b: 4 },
    ]);
  });

  it('defaults subject and series values when rows lack keys', () => {
    // primitive fallback -> rows are { label, value }; xKey is 'label'
    const out = getRadarConfig(el({ data: ['only'] }));
    expect(out.seriesKeys).toEqual(['value']);
    expect(out.data).toEqual([{ subject: 'Item 1', value: 0 }]);
  });

  it('falls back to Item index subject when xKey value is empty', () => {
    const out = getRadarConfig(
      el({ xKey: 'label', yKeys: ['v'], data: [{ label: '', v: 7 }] }),
    );
    expect(out.data).toEqual([{ subject: 'Item 1', v: 7 }]);
  });
});

describe('getScatterConfig', () => {
  it('maps explicit point objects using x/y', () => {
    const out = getScatterConfig(
      el({
        points: [
          { x: 1, y: 2 },
          { x: 3, y: 4 },
        ],
      }),
    );

    expect(out).toEqual([
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ]);
  });

  it('falls back to xValue/value aliases and index for x', () => {
    const out = getScatterConfig(
      el({
        points: [{ xValue: 9, value: 8 }, {}],
      }),
    );

    expect(out[0]).toEqual({ x: 9, y: 8 });
    // second point: no x/xValue -> index (1); no y/value -> 0
    expect(out[1]).toEqual({ x: 1, y: 0 });
  });

  it('uses data rows when points are absent', () => {
    const out = getScatterConfig(
      el({ data: [{ x: 2, y: 3 }] }),
    );
    expect(out).toEqual([{ x: 2, y: 3 }]);
  });

  it('falls back to cartesian config when points/data are primitives', () => {
    const out = getScatterConfig(
      el({
        data: [10, 20, 30],
      }),
    );

    // cartesian primitive rows -> seriesKeys ['value']; x is index
    expect(out).toEqual([
      { x: 0, y: 10 },
      { x: 1, y: 20 },
      { x: 2, y: 30 },
    ]);
  });

  it('uses default firstSeriesKey value when cartesian seriesKeys is empty-ish', () => {
    // No usable data anywhere -> cartesian.data is [] -> map yields []
    const out = getScatterConfig(el({}));
    expect(out).toEqual([]);
  });

  it('reads named series from cartesian fallback for y', () => {
    const out = getScatterConfig(
      el({
        labels: ['a', 'b'],
        datasets: [{ label: 'Metric', data: [5, 6] }],
      }),
    );

    expect(out).toEqual([
      { x: 0, y: 5 },
      { x: 1, y: 6 },
    ]);
  });
});
