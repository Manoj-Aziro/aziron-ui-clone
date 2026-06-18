import { describe, it, expect } from 'vitest';
import { buildFlowOverflowMetrics } from '../flowMetrics.js';

/**
 * Helpers to build executions that land inside the rolling N-day window.
 * The module uses the *local* date converted via toISOString().slice(0,10),
 * so we build ISO timestamps for "today" and "yesterday" the same way the
 * source does (new Date(date).toISOString()).
 */
function isoDaysAgo(daysAgo, hour = 12) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
}

// The date-key the source will compute for a given timestamp.
function keyFor(iso) {
  return new Date(iso).toISOString().slice(0, 10);
}

const ONE_SECOND_NS = 1_000_000_000;

describe('buildFlowOverflowMetrics', () => {
  it('returns zeroed metrics and full-length empty sparklines with no args (defaults)', () => {
    const result = buildFlowOverflowMetrics();

    expect(result.metrics.avgRunsPerDay).toBe(0);
    expect(result.metrics.successRate).toBe(0);
    expect(result.metrics.successRateWindow).toBe('7d');
    expect(result.metrics.latency).toEqual({ p50: '0.0s', p95: '0.0s' });

    // default days === 7 -> sparklines have 7 entries, all zero
    expect(result.sparklines.totalRuns).toHaveLength(7);
    expect(result.sparklines.totalRuns).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(result.sparklines.successRate).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(result.sparklines.latency).toEqual([0, 0, 0, 0, 0, 0, 0]);

    expect(Object.keys(result.dailyMap)).toHaveLength(7);
  });

  it('respects a custom days window and reflects it in successRateWindow + sparkline length', () => {
    const result = buildFlowOverflowMetrics([], 3);

    expect(result.metrics.successRateWindow).toBe('3d');
    expect(result.sparklines.totalRuns).toHaveLength(3);
    expect(Object.keys(result.dailyMap)).toHaveLength(3);
  });

  it('skips executions without started_at', () => {
    const executions = [
      { status: 'completed', duration: ONE_SECOND_NS }, // no started_at -> skipped
      { started_at: null, status: 'completed', duration: ONE_SECOND_NS }, // falsy -> skipped
    ];

    const result = buildFlowOverflowMetrics(executions, 7);

    expect(result.metrics.avgRunsPerDay).toBe(0);
    expect(result.sparklines.totalRuns).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it('ignores executions outside the N-day window', () => {
    const old = isoDaysAgo(30); // well outside a 7-day window
    const executions = [{ started_at: old, status: 'completed', duration: ONE_SECOND_NS }];

    const result = buildFlowOverflowMetrics(executions, 7);

    const totals = result.sparklines.totalRuns.reduce((a, b) => a + b, 0);
    expect(totals).toBe(0);
    expect(result.metrics.avgRunsPerDay).toBe(0);
  });

  it('counts completed executions, computes success rate and latency', () => {
    const today = isoDaysAgo(0);
    const key = keyFor(today);

    const executions = [
      { started_at: today, status: 'completed', duration: 2 * ONE_SECOND_NS },
      { started_at: today, status: 'completed', duration: 4 * ONE_SECOND_NS },
    ];

    const result = buildFlowOverflowMetrics(executions, 7);

    // 2 total runs over 7 days
    expect(result.metrics.avgRunsPerDay).toBeCloseTo(Number((2 / 7).toFixed(1)), 5);
    expect(result.metrics.successRate).toBe(100);

    // dailyMap accounting
    expect(result.dailyMap[key].total).toBe(2);
    expect(result.dailyMap[key].completed).toBe(2);
    expect(result.dailyMap[key].failed).toBe(0);
    expect(result.dailyMap[key].durations).toEqual([2, 4]);

    // latency p50 over [2, 4] -> ceil(0.5*2)-1 = 0 -> 2s; p95 -> ceil(0.95*2)-1 = 1 -> 4s
    expect(result.metrics.latency.p50).toBe('2.0s');
    expect(result.metrics.latency.p95).toBe('4.0s');

    // today's success-rate sparkline entry = 100, latency entry = p50 daily = 2
    const idxToday = 6; // last day in the 7-day list
    expect(result.sparklines.totalRuns[idxToday]).toBe(2);
    expect(result.sparklines.successRate[idxToday]).toBe(100);
    expect(result.sparklines.latency[idxToday]).toBe(2);
  });

  it('counts failed executions and computes a partial success rate', () => {
    const today = isoDaysAgo(0);
    const key = keyFor(today);

    const executions = [
      { started_at: today, status: 'completed', duration: ONE_SECOND_NS },
      { started_at: today, status: 'failed', duration: ONE_SECOND_NS },
      { started_at: today, status: 'failed' },
    ];

    const result = buildFlowOverflowMetrics(executions, 7);

    expect(result.dailyMap[key].total).toBe(3);
    expect(result.dailyMap[key].completed).toBe(1);
    expect(result.dailyMap[key].failed).toBe(2);

    // success rate sparkline for today: 1/3 -> 33.3
    const idxToday = 6;
    expect(result.sparklines.successRate[idxToday]).toBe(33.3);

    // overall success rate: 1 completed / 3 total = 33.3
    expect(result.metrics.successRate).toBe(33.3);
  });

  it('handles statuses other than completed/failed (e.g. running) as neither', () => {
    const today = isoDaysAgo(0);
    const key = keyFor(today);

    const executions = [{ started_at: today, status: 'running', duration: ONE_SECOND_NS }];

    const result = buildFlowOverflowMetrics(executions, 7);

    expect(result.dailyMap[key].total).toBe(1);
    expect(result.dailyMap[key].completed).toBe(0);
    expect(result.dailyMap[key].failed).toBe(0);
    expect(result.dailyMap[key].durations).toEqual([]); // not completed -> no duration
    expect(result.metrics.successRate).toBe(0);
  });

  it('does NOT record durations for completed runs with non-positive or non-numeric duration', () => {
    const today = isoDaysAgo(0);
    const key = keyFor(today);

    const executions = [
      { started_at: today, status: 'completed', duration: 0 }, // not > 0
      { started_at: today, status: 'completed', duration: -5 }, // negative
      { started_at: today, status: 'completed', duration: '123' }, // not a number
      { started_at: today, status: 'completed' }, // undefined duration
    ];

    const result = buildFlowOverflowMetrics(executions, 7);

    expect(result.dailyMap[key].total).toBe(4);
    expect(result.dailyMap[key].completed).toBe(4);
    expect(result.dailyMap[key].durations).toEqual([]); // none pushed
    // empty durations -> daily latency sparkline 0, overall p50/p95 0
    expect(result.sparklines.latency[6]).toBe(0);
    expect(result.metrics.latency).toEqual({ p50: '0.0s', p95: '0.0s' });
  });

  it('does NOT record durations for failed runs even with valid positive duration', () => {
    const today = isoDaysAgo(0);
    const key = keyFor(today);

    const executions = [{ started_at: today, status: 'failed', duration: 3 * ONE_SECOND_NS }];

    const result = buildFlowOverflowMetrics(executions, 7);

    expect(result.dailyMap[key].durations).toEqual([]);
  });

  it('spreads executions across multiple days and rounds sparkline/latency values', () => {
    const today = isoDaysAgo(0);
    const yesterday = isoDaysAgo(1);
    const todayKey = keyFor(today);
    const yKey = keyFor(yesterday);

    const executions = [
      // today: 3 completed durations -> p50 of [1,2,3]
      { started_at: today, status: 'completed', duration: 1 * ONE_SECOND_NS },
      { started_at: today, status: 'completed', duration: 2 * ONE_SECOND_NS },
      { started_at: today, status: 'completed', duration: 3 * ONE_SECOND_NS },
      // yesterday: 1 completed, 2 failed -> 1/3 success
      { started_at: yesterday, status: 'completed', duration: 1.555 * ONE_SECOND_NS },
      { started_at: yesterday, status: 'failed' },
      { started_at: yesterday, status: 'failed' },
    ];

    const result = buildFlowOverflowMetrics(executions, 7);

    expect(result.dailyMap[todayKey].total).toBe(3);
    expect(result.dailyMap[yKey].total).toBe(3);

    // p50 of [1,2,3]: ceil(0.5*3)-1 = 1 -> value 2
    const idxToday = 6;
    const idxYesterday = 5;
    expect(result.sparklines.latency[idxToday]).toBe(2);

    // yesterday latency is the single completed duration, rounded to 2 decimals.
    // 1.555s -> toFixed(2) yields 1.55 under IEEE-754 rounding.
    expect(result.sparklines.latency[idxYesterday]).toBe(1.55);

    // yesterday success rate 1/3 -> 33.3
    expect(result.sparklines.successRate[idxYesterday]).toBe(33.3);

    // totals: 6 runs over 7 days
    expect(result.metrics.avgRunsPerDay).toBe(Number((6 / 7).toFixed(1)));

    // overall completed = 4 (3 today + 1 yesterday), total = 6 -> 66.7
    expect(result.metrics.successRate).toBe(66.7);

    // overall durations = [1,2,3,1.555], sorted -> [1,1.555,2,3]
    // p50: ceil(0.5*4)-1 = 1 -> 1.555 -> "1.6s"
    // p95: ceil(0.95*4)-1 = 3 -> 3 -> "3.0s"
    expect(result.metrics.latency.p50).toBe('1.6s');
    expect(result.metrics.latency.p95).toBe('3.0s');
  });

  it('produces a dailyMap keyed by the last N day strings in order', () => {
    const result = buildFlowOverflowMetrics([], 4);
    const keys = Object.keys(result.dailyMap);

    expect(keys).toHaveLength(4);
    // every key should be an ISO date (YYYY-MM-DD)
    keys.forEach((k) => expect(k).toMatch(/^\d{4}-\d{2}-\d{2}$/));

    // keys must be strictly ascending (oldest first, today last)
    const sorted = [...keys].sort();
    expect(keys).toEqual(sorted);

    // last key corresponds to today
    expect(keys[keys.length - 1]).toBe(new Date().toISOString().slice(0, 10));
  });

  it('avgRunsPerDay divides by the days param, not the number of populated days', () => {
    const today = isoDaysAgo(0);
    const executions = [
      { started_at: today, status: 'completed', duration: ONE_SECOND_NS },
      { started_at: today, status: 'completed', duration: ONE_SECOND_NS },
      { started_at: today, status: 'completed', duration: ONE_SECOND_NS },
      { started_at: today, status: 'completed', duration: ONE_SECOND_NS },
    ];

    // days = 2 -> 4 runs / 2 = 2.0
    const result = buildFlowOverflowMetrics(executions, 2);
    expect(result.metrics.avgRunsPerDay).toBe(2);
  });
});
