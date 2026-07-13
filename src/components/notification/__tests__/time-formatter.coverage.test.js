import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { formatNotificationTime } from '../time-formatter';

// Complementary coverage for relative-time branches (lines 41-45) and edge cases
// not exercised by time-formatter.test.js.

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('formatNotificationTime relative-time branches', () => {
  const FIXED_NOW = new Date('2024-06-15T12:00:00.000Z').getTime();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats hour-range differences (line 41)', () => {
    expect(formatNotificationTime(new Date(FIXED_NOW - 2 * HOUR))).toBe('2h ago');
    // boundary just under a day stays in hours
    expect(formatNotificationTime(new Date(FIXED_NOW - 23 * HOUR))).toBe('23h ago');
  });

  it('formats day-range differences (line 42)', () => {
    expect(formatNotificationTime(new Date(FIXED_NOW - 1 * DAY))).toBe('1d ago');
    expect(formatNotificationTime(new Date(FIXED_NOW - 6 * DAY))).toBe('6d ago');
  });

  it('formats week-range differences (line 43)', () => {
    expect(formatNotificationTime(new Date(FIXED_NOW - 7 * DAY))).toBe('1w ago');
    expect(formatNotificationTime(new Date(FIXED_NOW - 21 * DAY))).toBe('3w ago');
  });

  it('formats month-range differences (line 44)', () => {
    expect(formatNotificationTime(new Date(FIXED_NOW - 30 * DAY))).toBe('1mo ago');
    expect(formatNotificationTime(new Date(FIXED_NOW - 90 * DAY))).toBe('3mo ago');
  });

  it('formats year-range differences (line 45)', () => {
    expect(formatNotificationTime(new Date(FIXED_NOW - 365 * DAY))).toBe('1y ago');
    expect(formatNotificationTime(new Date(FIXED_NOW - 800 * DAY))).toBe('2y ago');
  });

  it('clamps future timestamps to "now" via diff floor at zero', () => {
    expect(formatNotificationTime(new Date(FIXED_NOW + 5 * HOUR))).toBe('now');
  });

  it('routes hour/day/week/month/year through the translation callback', () => {
    const t = (key, params) => {
      if (key === 'time.agoShort') return `T:${params.value}`;
      return params?.defaultValue || key;
    };
    expect(formatNotificationTime(new Date(FIXED_NOW - 2 * HOUR), t)).toBe('T:2h');
    expect(formatNotificationTime(new Date(FIXED_NOW - 3 * DAY), t)).toBe('T:3d');
    expect(formatNotificationTime(new Date(FIXED_NOW - 14 * DAY), t)).toBe('T:2w');
    expect(formatNotificationTime(new Date(FIXED_NOW - 60 * DAY), t)).toBe('T:2mo');
    expect(formatNotificationTime(new Date(FIXED_NOW - 400 * DAY), t)).toBe('T:1y');
  });

  it('parses ISO date strings through the relative path', () => {
    const iso = new Date(FIXED_NOW - 4 * HOUR).toISOString();
    expect(formatNotificationTime(iso)).toBe('4h ago');
  });
});

describe('formatNotificationTime unparseable / fallback paths', () => {
  it('falls back to String(value) for an unparseable numeric (NaN target -> null)', () => {
    // NaN is a number, getRelativeTimeLabel returns null, so String(NaN) is used.
    expect(formatNotificationTime(NaN)).toBe('NaN');
  });

  it('falls back to String(value) for an invalid Date object', () => {
    const invalid = new Date('not-a-real-date');
    expect(formatNotificationTime(invalid)).toBe(String(invalid));
  });

  it('returns boolean values coerced to string', () => {
    expect(formatNotificationTime(true)).toBe('true');
    expect(formatNotificationTime(false)).toBe('false');
  });

  it('returns the raw text for a string that is neither parseable nor "ago"-formatted', () => {
    expect(formatNotificationTime('some random label')).toBe('some random label');
  });

  it('keeps trimmed raw text for non-matching trimmed input', () => {
    expect(formatNotificationTime('   tomorrow   ')).toBe('tomorrow');
  });

  it('handles every supported unit alias in "<n> <unit> ago" strings', () => {
    expect(formatNotificationTime('10 minutes ago')).toBe('10m ago');
    expect(formatNotificationTime('7 m ago')).toBe('7m ago');
    expect(formatNotificationTime('1 hour ago')).toBe('1h ago');
    expect(formatNotificationTime('5 h ago')).toBe('5h ago');
    expect(formatNotificationTime('2 days ago')).toBe('2d ago');
    expect(formatNotificationTime('1 w ago')).toBe('1w ago');
    expect(formatNotificationTime('6 months ago')).toBe('6mo ago');
    expect(formatNotificationTime('3 years ago')).toBe('3y ago');
    expect(formatNotificationTime('9 y ago')).toBe('9y ago');
  });
});
