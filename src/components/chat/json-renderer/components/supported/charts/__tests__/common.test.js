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
  it('exposes palette and container class', () => {
    expect(CHART_COLORS.length).toBeGreaterThan(0);
    expect(typeof chartContainerClass).toBe('string');
  });
});

describe('getCartesianConfig', () => {
  it('reads object rows and infers numeric series keys', () => {
    const cfg = getCartesianConfig(el({ data: [{ label: 'Jan', value: 10, revenue: 20 }] }));
    expect(cfg.xKey).toBe('label');
    expect(cfg.seriesKeys).toEqual(expect.arrayContaining(['value', 'revenue']));
  });

  it('uses explicit yKeys when provided', () => {
    const cfg = getCartesianConfig(el({ data: [{ label: 'Jan', a: 1, b: 2 }], yKeys: ['a'] }));
    expect(cfg.seriesKeys).toEqual(['a']);
  });

  it('falls back to value when no numeric keys', () => {
    const cfg = getCartesianConfig(el({ data: [{ label: 'Jan', note: 'x' }] }));
    expect(cfg.seriesKeys).toEqual(['value']);
  });

  it('builds rows from labels + datasets', () => {
    const cfg = getCartesianConfig(
      el({ labels: ['Jan', 'Feb'], datasets: [{ label: 'Sales', data: [5, 9] }] })
    );
    expect(cfg.data).toHaveLength(2);
    expect(cfg.seriesKeys).toEqual(['Sales']);
    expect(cfg.data[0].Sales).toBe(5);
  });

  it('uses series alias when datasets absent', () => {
    const cfg = getCartesianConfig(el({ labels: ['A'], series: [{ name: 'S', data: [3] }] }));
    expect(cfg.seriesKeys).toEqual(['S']);
  });

  it('coerces primitive data arrays to indexed rows', () => {
    const cfg = getCartesianConfig(el({ data: [3, 7, 'bad'] }));
    expect(cfg.data).toHaveLength(3);
    expect(cfg.data[0].value).toBe(3);
    expect(cfg.data[2].value).toBe(0);
  });
});

describe('getPieConfig', () => {
  it('maps object rows to name/value', () => {
    const cfg = getPieConfig(
      el({
        data: [
          { name: 'A', value: 30 },
          { label: 'B', value: 70 },
        ],
      })
    );
    expect(cfg).toEqual([
      { name: 'A', value: 30 },
      { name: 'B', value: 70 },
    ]);
  });

  it('builds slices from labels + datasets', () => {
    const cfg = getPieConfig(el({ labels: ['X', 'Y'], datasets: [{ data: [1, 2] }] }));
    expect(cfg).toEqual([
      { name: 'X', value: 1 },
      { name: 'Y', value: 2 },
    ]);
  });

  it('returns empty array when no usable data', () => {
    expect(getPieConfig(el({}))).toEqual([]);
  });
});

describe('getRadarConfig', () => {
  it('builds radar rows with subject + series', () => {
    const cfg = getRadarConfig(el({ data: [{ label: 'Ops', score: 80 }], yKeys: ['score'] }));
    expect(cfg.seriesKeys).toEqual(['score']);
    expect(cfg.data[0].subject).toBe('Ops');
    expect(cfg.data[0].score).toBe(80);
  });
});

describe('getScatterConfig', () => {
  it('maps point objects to x/y', () => {
    const cfg = getScatterConfig(
      el({
        points: [
          { x: 1, y: 2 },
          { xValue: 3, value: 4 },
        ],
      })
    );
    expect(cfg[0]).toEqual({ x: 1, y: 2 });
    expect(cfg[1]).toEqual({ x: 3, y: 4 });
  });

  it('falls back to cartesian config when no points', () => {
    const cfg = getScatterConfig(el({ data: [{ label: 'a', value: 5 }] }));
    expect(cfg[0].y).toBe(5);
  });
});
