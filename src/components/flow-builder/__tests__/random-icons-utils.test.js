import { describe, expect, it } from 'vitest';

import {
  FALLBACK_ICONS,
  ICON_ACCENTS,
  getHashedIconIndex,
  getHashedAccentIndex,
} from '../random-icons-utils';

describe('getHashedIconIndex', () => {
  it('returns 0 for falsy input', () => {
    expect(getHashedIconIndex('')).toBe(0);
    expect(getHashedIconIndex(null)).toBe(0);
    expect(getHashedIconIndex(undefined)).toBe(0);
  });

  it('is deterministic: same input always returns the same index', () => {
    const inputs = ['node-1', 'abc', 'some-long-node-id-123', 'x'];
    for (const input of inputs) {
      const first = getHashedIconIndex(input);
      expect(getHashedIconIndex(input)).toBe(first);
      expect(getHashedIconIndex(input)).toBe(first);
    }
  });

  it('returns an index within bounds of FALLBACK_ICONS', () => {
    const inputs = ['node-1', 'node-2', 'abc', 'test-id', '', null, 'z', 'agent-abc-123'];
    for (const input of inputs) {
      const index = getHashedIconIndex(input);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(FALLBACK_ICONS.length);
    }
  });
});

describe('getHashedAccentIndex', () => {
  it('returns 0 for falsy input', () => {
    expect(getHashedAccentIndex('')).toBe(0);
    expect(getHashedAccentIndex(null)).toBe(0);
    expect(getHashedAccentIndex(undefined)).toBe(0);
  });

  it('is deterministic: same input always returns the same index', () => {
    const inputs = ['node-1', 'abc', 'some-long-node-id-123', 'x'];
    for (const input of inputs) {
      const first = getHashedAccentIndex(input);
      expect(getHashedAccentIndex(input)).toBe(first);
      expect(getHashedAccentIndex(input)).toBe(first);
    }
  });

  it('returns an index within bounds of ICON_ACCENTS', () => {
    const inputs = ['node-1', 'node-2', 'abc', 'test-id', '', null, 'z', 'agent-abc-123'];
    for (const input of inputs) {
      const index = getHashedAccentIndex(input);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(ICON_ACCENTS.length);
    }
  });
});
