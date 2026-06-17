import { describe, it, expect } from 'vitest';
import { centroidFor } from '../regionCentroids';

describe('centroidFor', () => {
  it('resolves canonical lowercase keys to their [lon, lat]', () => {
    expect(centroidFor('northamerica')).toEqual([-100, 45]);
    expect(centroidFor('canada')).toEqual([-106, 56]);
    expect(centroidFor('brazil')).toEqual([-51, -10]);
    expect(centroidFor('germany')).toEqual([10, 51]);
    expect(centroidFor('india')).toEqual([79, 22]);
    expect(centroidFor('australia')).toEqual([134, -25]);
  });

  it('normalizes mixed case input', () => {
    expect(centroidFor('North America')).toEqual([-100, 45]);
    expect(centroidFor('CANADA')).toEqual([-106, 56]);
    expect(centroidFor('Germany')).toEqual([10, 51]);
  });

  it('normalizes by stripping non-alphanumeric characters', () => {
    expect(centroidFor('north-america')).toEqual([-100, 45]);
    expect(centroidFor('North_America')).toEqual([-100, 45]);
    expect(centroidFor('  North America  ')).toEqual([-100, 45]);
    expect(centroidFor('United States of America')).toEqual([-98, 39]);
    expect(centroidFor('U.S.A.')).toEqual([-98, 39]);
  });

  it('resolves abbreviations to the same point as full names', () => {
    expect(centroidFor('NA')).toEqual([-100, 45]);
    expect(centroidFor('na')).toEqual(centroidFor('northamerica'));
    expect(centroidFor('US')).toEqual([-98, 39]);
    expect(centroidFor('usa')).toEqual(centroidFor('unitedstatesofamerica'));
    expect(centroidFor('uk')).toEqual(centroidFor('unitedkingdom'));
    expect(centroidFor('eu')).toEqual([10, 54]);
    expect(centroidFor('sa')).toEqual([-60, -15]);
    expect(centroidFor('anz')).toEqual([145, -30]);
  });

  it('resolves region groupings (EMEA, APAC, LATAM, MEA)', () => {
    expect(centroidFor('emea')).toEqual([15, 48]);
    expect(centroidFor('apac')).toEqual([108, 22]);
    expect(centroidFor('latam')).toEqual([-60, -15]);
    expect(centroidFor('mea')).toEqual([45, 25]);
    expect(centroidFor('middle east')).toEqual([45, 25]);
  });

  it('returns null for an unknown region (non-empty normalized key)', () => {
    expect(centroidFor('Atlantis')).toBeNull();
    expect(centroidFor('xyz123')).toBeNull();
    expect(centroidFor('not a real place')).toBeNull();
  });

  it('returns null when the normalized key is empty (only punctuation/whitespace)', () => {
    expect(centroidFor('')).toBeNull();
    expect(centroidFor('   ')).toBeNull();
    expect(centroidFor('---')).toBeNull();
    expect(centroidFor('!!!')).toBeNull();
  });

  it('returns null for nullish input (null/undefined) without throwing', () => {
    expect(centroidFor(null)).toBeNull();
    expect(centroidFor(undefined)).toBeNull();
    expect(centroidFor()).toBeNull();
  });

  it('coerces non-string input via String() then normalizes', () => {
    // numbers/objects stringify to non-empty values that are not in CENTROIDS
    expect(centroidFor(123)).toBeNull();
    expect(centroidFor({})).toBeNull();
    // 0 stringifies to "0" -> not a known key
    expect(centroidFor(0)).toBeNull();
  });

  it('returns a tuple of two finite numbers for known regions', () => {
    const point = centroidFor('japan');
    expect(point).toEqual([138, 37]);
    expect(Array.isArray(point)).toBe(true);
    expect(point).toHaveLength(2);
    point.forEach((coord) => expect(Number.isFinite(coord)).toBe(true));
  });
});
