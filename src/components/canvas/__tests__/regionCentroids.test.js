import { describe, expect, it } from 'vitest';

import { centroidFor } from '../regionCentroids';

describe('centroidFor', () => {
  it('resolves a canonical region name', () => {
    expect(centroidFor('North America')).toEqual([-100, 45]);
  });

  it('normalizes case, spaces, and punctuation to the same key', () => {
    const a = centroidFor('North America');
    expect(centroidFor('north-america')).toEqual(a);
    expect(centroidFor('NORTH  AMERICA')).toEqual(a);
    expect(centroidFor('northamerica')).toEqual(a);
  });

  it('resolves short aliases', () => {
    expect(centroidFor('NA')).toEqual([-100, 45]);
    expect(centroidFor('apac')).toEqual([108, 22]);
    expect(centroidFor('emea')).toEqual([15, 48]);
  });

  it('resolves several country-level keys', () => {
    expect(centroidFor('India')).toEqual([79, 22]);
    expect(centroidFor('united states')).toEqual([-98, 39]);
    expect(centroidFor('Japan')).toEqual([138, 37]);
  });

  it('returns null for unknown regions', () => {
    expect(centroidFor('Atlantis')).toBeNull();
    expect(centroidFor('zzz')).toBeNull();
  });

  it('returns null for empty/nullish input', () => {
    expect(centroidFor('')).toBeNull();
    expect(centroidFor(null)).toBeNull();
    expect(centroidFor(undefined)).toBeNull();
  });
});
