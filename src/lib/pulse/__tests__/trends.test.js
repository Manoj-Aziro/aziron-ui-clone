import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';

import { deriveSparkline } from '../trends';

describe('deriveSparkline', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Fixed "now" so age computation is deterministic.
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const dayMs = 86400000;

  it('returns a zero-filled series of the default 14 days for empty input', () => {
    const result = deriveSparkline([]);
    expect(result).toHaveLength(14);
    expect(result.every((b) => b.count === 0)).toBe(true);
    expect(result[0]).toEqual({ i: 0, count: 0 });
    expect(result.map((b) => b.i)).toEqual([...Array(14).keys()]);
  });

  it('handles null/undefined items gracefully', () => {
    expect(deriveSparkline(null)).toHaveLength(14);
    expect(deriveSparkline(undefined)).toHaveLength(14);
  });

  it('honors a custom days length', () => {
    expect(deriveSparkline([], { days: 7 })).toHaveLength(7);
  });

  it('buckets a recent item into the newest (rightmost) slot', () => {
    const now = Date.now();
    const result = deriveSparkline([{ created_at: new Date(now).toISOString() }], { days: 5 });
    expect(result[4].count).toBe(1); // newest bucket
    expect(result.slice(0, 4).every((b) => b.count === 0)).toBe(true);
  });

  it('buckets an older item to the left and accumulates counts', () => {
    const now = Date.now();
    const items = [
      { created_at: new Date(now - 2 * dayMs).toISOString() },
      { created_at: new Date(now - 2 * dayMs).toISOString() },
      { created_at: new Date(now).toISOString() },
    ];
    const result = deriveSparkline(items, { days: 5 });
    // 2 days ago -> index days-1-2 = 2
    expect(result[2].count).toBe(2);
    expect(result[4].count).toBe(1);
  });

  it('ignores items with invalid or missing dates', () => {
    const items = [{ created_at: 'not-a-date' }, { created_at: null }, {}];
    const result = deriveSparkline(items, { days: 3 });
    expect(result.every((b) => b.count === 0)).toBe(true);
  });

  it('ignores items in the future (negative age)', () => {
    const future = new Date(Date.now() + 5 * dayMs).toISOString();
    const result = deriveSparkline([{ created_at: future }], { days: 5 });
    expect(result.every((b) => b.count === 0)).toBe(true);
  });

  it('ignores items older than the window', () => {
    const old = new Date(Date.now() - 100 * dayMs).toISOString();
    const result = deriveSparkline([{ created_at: old }], { days: 5 });
    expect(result.every((b) => b.count === 0)).toBe(true);
  });

  it('supports a custom dateKey', () => {
    const result = deriveSparkline([{ updated_at: new Date(Date.now()).toISOString() }], {
      days: 3,
      dateKey: 'updated_at',
    });
    expect(result[2].count).toBe(1);
  });
});
