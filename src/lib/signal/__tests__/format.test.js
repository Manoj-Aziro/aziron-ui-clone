import { describe, expect, it, vi, afterEach } from 'vitest';

import { hhmmss, ago, fmtDur, sevToP, pct } from '../format';

describe('signal/format', () => {
  describe('hhmmss', () => {
    it('formats an ISO timestamp as UTC wall-clock HH:MM:SSZ', () => {
      expect(hhmmss('2026-07-03T09:15:30Z')).toBe('09:15:30Z');
    });

    it('accepts a Date instance', () => {
      expect(hhmmss(new Date('2026-01-01T00:00:00Z'))).toBe('00:00:00Z');
    });

    it('accepts a 13-digit epoch-millis number', () => {
      expect(hhmmss(1767230130000)).toBe('01:15:30Z');
    });

    it('accepts a 10-digit epoch-seconds number', () => {
      expect(hhmmss(1767230130)).toBe('01:15:30Z');
    });

    it('returns — for null/undefined/unparseable input', () => {
      expect(hhmmss(null)).toBe('—');
      expect(hhmmss(undefined)).toBe('—');
      expect(hhmmss('not-a-date')).toBe('—');
    });
  });

  describe('ago', () => {
    afterEach(() => vi.useRealTimers());

    it('returns — for unparseable input', () => {
      expect(ago('not-a-date')).toBe('—');
      expect(ago(null)).toBe('—');
    });

    it('formats sub-minute ages in seconds', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-07-03T00:00:42Z'));
      expect(ago('2026-07-03T00:00:00Z')).toBe('42s ago');
    });

    it('formats sub-hour ages in minutes', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-07-03T00:07:00Z'));
      expect(ago('2026-07-03T00:00:00Z')).toBe('7m ago');
    });

    it('formats sub-day ages in hours', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-07-03T03:00:00Z'));
      expect(ago('2026-07-03T00:00:00Z')).toBe('3h ago');
    });

    it('formats multi-day ages in days', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-07-06T00:00:00Z'));
      expect(ago('2026-07-03T00:00:00Z')).toBe('3d ago');
    });

    it('clamps a future timestamp to 0s rather than going negative', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-07-03T00:00:00Z'));
      expect(ago('2026-07-03T00:05:00Z')).toBe('0s ago');
    });
  });

  describe('fmtDur', () => {
    it('formats seconds under a minute', () => {
      expect(fmtDur(45)).toBe('45s');
    });

    it('formats minutes under an hour', () => {
      expect(fmtDur(720)).toBe('12m');
    });

    it('formats hours under a day', () => {
      expect(fmtDur(10800)).toBe('3h');
    });

    it('formats days at/over 86400s', () => {
      expect(fmtDur(172800)).toBe('2d');
    });

    it('returns — for negative, non-numeric, or missing input', () => {
      expect(fmtDur(-5)).toBe('—');
      expect(fmtDur('nope')).toBe('—');
      expect(fmtDur(undefined)).toBe('—');
      expect(fmtDur(NaN)).toBe('—');
    });

    it('rounds to the nearest unit rather than truncating', () => {
      expect(fmtDur(89)).toBe('1m'); // 89s rounds to 1m (89/60 ≈ 1.48 -> Math.round -> 1)
      expect(fmtDur(30)).toBe('30s');
    });
  });

  describe('sevToP', () => {
    it('maps known severities to P-codes', () => {
      expect(sevToP('critical')).toBe('P1');
      expect(sevToP('error')).toBe('P2');
      expect(sevToP('warning')).toBe('P3');
      expect(sevToP('info')).toBe('P4');
    });

    it('is case-insensitive', () => {
      expect(sevToP('CRITICAL')).toBe('P1');
      expect(sevToP('Warning')).toBe('P3');
    });

    it('falls back to P4 for unknown or missing severities', () => {
      expect(sevToP('bogus')).toBe('P4');
      expect(sevToP(undefined)).toBe('P4');
      expect(sevToP('')).toBe('P4');
    });
  });

  describe('pct', () => {
    it('formats a fractional percentage to one decimal', () => {
      expect(pct(87.44)).toBe('87.4%');
    });

    it('clamps above 100 down to 100', () => {
      expect(pct(142)).toBe('100.0%');
    });

    it('clamps below 0 up to 0', () => {
      expect(pct(-5)).toBe('0.0%');
    });

    it('returns — for non-numeric input', () => {
      expect(pct('nope')).toBe('—');
      expect(pct(undefined)).toBe('—');
      expect(pct(NaN)).toBe('—');
    });

    it('formats exactly 0 and exactly 100', () => {
      expect(pct(0)).toBe('0.0%');
      expect(pct(100)).toBe('100.0%');
    });
  });
});
