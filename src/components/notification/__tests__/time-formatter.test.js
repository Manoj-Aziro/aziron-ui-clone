import { describe, expect, it } from 'vitest';

import { formatNotificationTime } from '../time-formatter';

describe('formatNotificationTime', () => {
  it('returns empty string for nullish and blank values', () => {
    expect(formatNotificationTime(null)).toBe('');
    expect(formatNotificationTime(undefined)).toBe('');
    expect(formatNotificationTime('   ')).toBe('');
  });

  it('formats Date and numeric values as relative labels when parseable', () => {
    const minuteAgo = Date.now() - 60 * 1000;
    expect(formatNotificationTime(minuteAgo)).toBe('1m ago');
    expect(formatNotificationTime(new Date(minuteAgo))).toBe('1m ago');
  });

  it('returns the now label for very recent numeric timestamps', () => {
    expect(formatNotificationTime(Date.now())).toBe('now');
  });

  it('formats hour/day/week/month/year ranges from numeric timestamps', () => {
    const now = Date.now();
    const minute = 60 * 1000;
    const hour = 60 * minute;
    const day = 24 * hour;

    expect(formatNotificationTime(now - 3 * hour)).toBe('3h ago');
    expect(formatNotificationTime(now - 2 * day)).toBe('2d ago');
    expect(formatNotificationTime(now - 10 * day)).toBe('1w ago');
    expect(formatNotificationTime(now - 60 * day)).toBe('2mo ago');
    expect(formatNotificationTime(now - 800 * day)).toBe('2y ago');
  });

  it('falls back to string output when a numeric timestamp cannot be parsed', () => {
    expect(formatNotificationTime(Number.NaN)).toBe('NaN');
  });

  it('falls back to string conversion for non-string unsupported values', () => {
    expect(formatNotificationTime({ foo: 'bar' })).toBe('[object Object]');
  });

  it('normalizes "just now" to now label', () => {
    expect(formatNotificationTime('just now')).toBe('now');
    expect(formatNotificationTime('Just Now')).toBe('now');
  });

  it('normalizes minute and month shorthand variants explicitly', () => {
    expect(formatNotificationTime('5 min ago')).toBe('5m ago');
    expect(formatNotificationTime('2 mo ago')).toBe('2mo ago');
  });

  it('normalizes hour/day/week/year variants', () => {
    expect(formatNotificationTime('4 hours ago')).toBe('4h ago');
    expect(formatNotificationTime('3 d ago')).toBe('3d ago');
    expect(formatNotificationTime('2 weeks ago')).toBe('2w ago');
    expect(formatNotificationTime('1 year ago')).toBe('1y ago');
  });

  it('returns original text for unmatched string formats', () => {
    expect(formatNotificationTime('yesterday')).toBe('yesterday');
    expect(formatNotificationTime('12 lightyears ago')).toBe('12 lightyears ago');
  });

  it('uses translation callback when provided', () => {
    const t = (key, params) => {
      if (key === 'time.now') return 'abhi';
      if (key === 'time.agoShort') return `p${params.value}`;
      return params?.defaultValue || key;
    };

    expect(formatNotificationTime('just now', t)).toBe('abhi');
    expect(formatNotificationTime('5 min ago', t)).toBe('p5m');
  });
});
