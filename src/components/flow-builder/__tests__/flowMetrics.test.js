import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

import { buildFlowOverflowMetrics } from '../flowMetrics';

const NS_PER_SECOND = 1_000_000_000;

const isoForDaysAgo = (daysAgo, hour = 12) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

describe('buildFlowOverflowMetrics', () => {
  it('returns zeroed metrics for empty executions', () => {
    const result = buildFlowOverflowMetrics([], 7);

    expect(result.metrics.avgRunsPerDay).toBe(0);
    expect(result.metrics.successRate).toBe(0);
    expect(result.metrics.successRateWindow).toBe('7d');
    expect(result.metrics.latency.p50).toBe('0.0s');
    expect(result.metrics.latency.p95).toBe('0.0s');

    // 7-day sparklines, all zero
    expect(result.sparklines.totalRuns).toHaveLength(7);
    expect(result.sparklines.totalRuns.every((v) => v === 0)).toBe(true);
    expect(result.sparklines.successRate.every((v) => v === 0)).toBe(true);
    expect(result.sparklines.latency.every((v) => v === 0)).toBe(true);
    expect(Object.keys(result.dailyMap)).toHaveLength(7);
  });

  it('uses the default arguments when called with none', () => {
    const result = buildFlowOverflowMetrics();
    expect(result.sparklines.totalRuns).toHaveLength(7);
    expect(result.metrics.successRateWindow).toBe('7d');
  });

  it('honors a custom days window', () => {
    const result = buildFlowOverflowMetrics([], 3);
    expect(result.sparklines.totalRuns).toHaveLength(3);
    expect(result.metrics.successRateWindow).toBe('3d');
  });

  it('skips executions without a started_at timestamp', () => {
    const result = buildFlowOverflowMetrics([{ status: 'completed' }, {}], 7);
    expect(result.sparklines.totalRuns.reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('ignores executions outside the window', () => {
    const result = buildFlowOverflowMetrics(
      [{ started_at: isoForDaysAgo(100), status: 'completed', duration: NS_PER_SECOND }],
      7
    );
    expect(result.sparklines.totalRuns.reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('counts completed, failed, and computes success rate plus latency', () => {
    const executions = [
      { started_at: isoForDaysAgo(0), status: 'completed', duration: 2 * NS_PER_SECOND },
      { started_at: isoForDaysAgo(0), status: 'completed', duration: 4 * NS_PER_SECOND },
      { started_at: isoForDaysAgo(0), status: 'failed', duration: 9 * NS_PER_SECOND },
      // completed but non-positive duration -> not pushed into durations
      { started_at: isoForDaysAgo(1), status: 'completed', duration: 0 },
      // completed but non-numeric duration -> not pushed
      { started_at: isoForDaysAgo(1), status: 'completed', duration: 'bad' },
      // running status -> counts toward total only
      { started_at: isoForDaysAgo(2), status: 'running' },
    ];

    const result = buildFlowOverflowMetrics(executions, 7);

    const totalRuns = result.sparklines.totalRuns.reduce((a, b) => a + b, 0);
    expect(totalRuns).toBe(6);

    // 4 completed of 6 total -> 66.7%
    expect(result.metrics.successRate).toBeCloseTo(66.7, 1);
    expect(result.metrics.avgRunsPerDay).toBeCloseTo(Number((6 / 7).toFixed(1)), 1);

    // latency p50/p95 are non-empty strings
    expect(result.metrics.latency.p50).toMatch(/s$/);
    expect(result.metrics.latency.p95).toMatch(/s$/);

    // success rate sparkline has a non-zero entry for the most recent day
    const todayKey = new Date().toISOString().slice(0, 10);
    expect(result.dailyMap[todayKey].total).toBe(3);
    expect(result.dailyMap[todayKey].completed).toBe(2);
    expect(result.dailyMap[todayKey].failed).toBe(1);
    expect(result.dailyMap[todayKey].durations).toEqual([2, 4]);
  });

  it('computes per-day latency p50 sparkline from durations', () => {
    const result = buildFlowOverflowMetrics(
      [
        { started_at: isoForDaysAgo(0), status: 'completed', duration: 1 * NS_PER_SECOND },
        { started_at: isoForDaysAgo(0), status: 'completed', duration: 3 * NS_PER_SECOND },
      ],
      7
    );
    // last sparkline entry (today) should be a finite positive number
    const latest = result.sparklines.latency[result.sparklines.latency.length - 1];
    expect(latest).toBeGreaterThan(0);
  });
});
