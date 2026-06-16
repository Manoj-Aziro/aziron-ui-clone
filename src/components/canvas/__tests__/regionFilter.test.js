import { describe, expect, it } from 'vitest';

import { applyRegionFilter } from '../regionFilter';

describe('applyRegionFilter', () => {
  const rows = [
    { region: 'NA', value: 1 },
    { region: 'EU', value: 2 },
    { region: 'NA', value: 3 },
  ];

  it('returns rows unchanged when filterKey is missing', () => {
    expect(applyRegionFilter(rows, null, 'NA')).toBe(rows);
    expect(applyRegionFilter(rows, '', 'NA')).toBe(rows);
  });

  it('returns rows unchanged when selectedRegion is null/undefined', () => {
    expect(applyRegionFilter(rows, 'region', null)).toBe(rows);
    expect(applyRegionFilter(rows, 'region', undefined)).toBe(rows);
  });

  it('returns rows unchanged when rows is empty or not an array', () => {
    const empty = [];
    expect(applyRegionFilter(empty, 'region', 'NA')).toBe(empty);
    expect(applyRegionFilter(null, 'region', 'NA')).toBe(null);
    expect(applyRegionFilter(undefined, 'region', 'NA')).toBe(undefined);
  });

  it('returns rows unchanged when the filter key is not present on rows', () => {
    expect(applyRegionFilter(rows, 'country', 'NA')).toBe(rows);
  });

  it('filters rows by string-equality on the filter key', () => {
    const result = applyRegionFilter(rows, 'region', 'NA');
    expect(result).toHaveLength(2);
    expect(result.every((r) => r.region === 'NA')).toBe(true);
  });

  it('coerces both sides to strings before comparing', () => {
    const numeric = [
      { code: 1, v: 'a' },
      { code: 2, v: 'b' },
    ];
    const result = applyRegionFilter(numeric, 'code', '1');
    expect(result).toEqual([{ code: 1, v: 'a' }]);
  });

  it('handles a first row that is null without throwing', () => {
    const withNullFirst = [null, { region: 'NA' }];
    expect(applyRegionFilter(withNullFirst, 'region', 'NA')).toBe(withNullFirst);
  });
});
