import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { deriveSparkline } from '../trends';

const DAY_MS = 86400000;
// Fixed "now" anchored to a clean ms boundary to keep age math predictable.
const NOW = new Date('2026-06-18T12:00:00.000Z').getTime();

describe('deriveSparkline', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns an array of length `days` with default options', () => {
    const result = deriveSparkline([]);
    expect(result).toHaveLength(14);
    expect(result.every((b) => b.count === 0)).toBe(true);
  });

  it('emits {i, count} shape with sequential indices', () => {
    const result = deriveSparkline([], { days: 5 });
    expect(result).toHaveLength(5);
    result.forEach((bucket, idx) => {
      expect(bucket).toEqual({ i: idx, count: 0 });
    });
  });

  it('handles null/undefined items list as empty', () => {
    expect(deriveSparkline(null, { days: 3 })).toEqual([
      { i: 0, count: 0 },
      { i: 1, count: 0 },
      { i: 2, count: 0 },
    ]);
    expect(deriveSparkline(undefined, { days: 3 })).toHaveLength(3);
  });

  it('places a today item in the newest (rightmost) bucket', () => {
    const items = [{ created_at: new Date(NOW).toISOString() }];
    const result = deriveSparkline(items, { days: 7 });
    expect(result[result.length - 1].count).toBe(1);
    // all earlier buckets empty
    expect(result.slice(0, -1).every((b) => b.count === 0)).toBe(true);
  });

  it('places an item from N days ago into the correct bucket (oldest->newest left->right)', () => {
    // 3 days ago, with days=7 -> ageDays=3 -> index = 7-1-3 = 3
    const threeDaysAgo = new Date(NOW - 3 * DAY_MS).toISOString();
    const result = deriveSparkline([{ created_at: threeDaysAgo }], { days: 7 });
    expect(result[3].count).toBe(1);
    expect(result.reduce((sum, b) => sum + b.count, 0)).toBe(1);
  });

  it('places the oldest in-range item in the leftmost bucket', () => {
    // days=14, ageDays=13 -> index = 14-1-13 = 0
    const thirteenDaysAgo = new Date(NOW - 13 * DAY_MS).toISOString();
    const result = deriveSparkline([{ created_at: thirteenDaysAgo }], { days: 14 });
    expect(result[0].count).toBe(1);
  });

  it('aggregates multiple items into the same bucket', () => {
    const sameDay = new Date(NOW - 2 * DAY_MS).toISOString();
    const items = [
      { created_at: sameDay },
      { created_at: sameDay },
      { created_at: sameDay },
    ];
    const result = deriveSparkline(items, { days: 10 });
    // index = 10-1-2 = 7
    expect(result[7].count).toBe(3);
    expect(result.reduce((sum, b) => sum + b.count, 0)).toBe(3);
  });

  it('ignores items older than the window (ageDays >= days)', () => {
    const tooOld = new Date(NOW - 20 * DAY_MS).toISOString();
    const result = deriveSparkline([{ created_at: tooOld }], { days: 14 });
    expect(result.every((b) => b.count === 0)).toBe(true);
  });

  it('ignores future-dated items (ageDays < 0)', () => {
    const future = new Date(NOW + 5 * DAY_MS).toISOString();
    const result = deriveSparkline([{ created_at: future }], { days: 14 });
    expect(result.every((b) => b.count === 0)).toBe(true);
  });

  it('ignores items missing the date field', () => {
    const items = [{}, { other: 'x' }, { created_at: null }];
    const result = deriveSparkline(items, { days: 7 });
    expect(result.every((b) => b.count === 0)).toBe(true);
  });

  it('ignores items with an unparseable date string (NaN time)', () => {
    const items = [{ created_at: 'not-a-real-date' }];
    const result = deriveSparkline(items, { days: 7 });
    expect(result.every((b) => b.count === 0)).toBe(true);
  });

  it('respects a custom dateKey', () => {
    const items = [{ updated_at: new Date(NOW).toISOString(), created_at: 'ignored' }];
    const result = deriveSparkline(items, { days: 5, dateKey: 'updated_at' });
    expect(result[result.length - 1].count).toBe(1);
  });

  it('handles a mix of in-range, out-of-range, future and invalid items', () => {
    const items = [
      { created_at: new Date(NOW).toISOString() }, // today -> last bucket
      { created_at: new Date(NOW - 1 * DAY_MS).toISOString() }, // yesterday
      { created_at: new Date(NOW - 1 * DAY_MS).toISOString() }, // yesterday (dup)
      { created_at: new Date(NOW - 100 * DAY_MS).toISOString() }, // too old
      { created_at: new Date(NOW + 2 * DAY_MS).toISOString() }, // future
      { created_at: 'garbage' }, // invalid
      {}, // missing
    ];
    const result = deriveSparkline(items, { days: 7 });
    expect(result[6].count).toBe(1); // today, index 7-1-0
    expect(result[5].count).toBe(2); // yesterday, index 7-1-1
    expect(result.reduce((sum, b) => sum + b.count, 0)).toBe(3);
  });

  it('accepts numeric epoch timestamps', () => {
    const result = deriveSparkline([{ created_at: NOW }], { days: 4 });
    expect(result[result.length - 1].count).toBe(1);
  });

  it('supports days=1 (single bucket)', () => {
    const result = deriveSparkline([{ created_at: new Date(NOW).toISOString() }], { days: 1 });
    expect(result).toEqual([{ i: 0, count: 1 }]);
  });
});
