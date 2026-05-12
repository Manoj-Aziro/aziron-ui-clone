/**
 * =========================================================
 * FLOW DASHBOARD METRICS
 * =========================================================
 *
 * Includes:
 * 1. Avg executions/day
 * 2. Success rate (7d)
 * 3. Latency (p50 / p95)
 * 4. Total runs sparkline
 * 5. Success rate sparkline
 * 6. Latency sparkline (p50 daily)
 * =========================================================
 */

function getDateKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

function getLastNDays(days) {
  const result = [];

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);

    result.push(getDateKey(d));
  }

  return result;
}

/**
 * ns → seconds
 */
function nsToSeconds(ns = 0) {
  return ns / 1_000_000_000;
}

/**
 * Percentile
 */
function percentile(values, p) {
  if (!values.length) return 0;

  const sorted = [...values].sort((a, b) => a - b);

  const index = Math.ceil((p / 100) * sorted.length) - 1;

  return sorted[Math.max(index, 0)];
}

export function buildFlowOverflowMetrics(executions = [], days = 7) {
  const lastNDays = getLastNDays(days);

  /**
   * -----------------------------------------------------
   * DAILY MAP
   * -----------------------------------------------------
   */
  const dailyMap = {};

  for (const day of lastNDays) {
    dailyMap[day] = {
      total: 0,
      completed: 0,
      failed: 0,
      durations: [],
    };
  }

  /**
   * -----------------------------------------------------
   * PROCESS EXECUTIONS
   * -----------------------------------------------------
   */
  for (const execution of executions) {
    if (!execution.started_at) continue;

    const day = getDateKey(execution.started_at);

    /**
     * Ignore old executions
     */
    if (!dailyMap[day]) continue;

    dailyMap[day].total++;

    /**
     * Success / failure
     */
    if (execution.status === 'completed') {
      dailyMap[day].completed++;
    }

    if (execution.status === 'failed') {
      dailyMap[day].failed++;
    }

    /**
     * Duration
     */
    if (
      execution.status === 'completed' &&
      typeof execution.duration === 'number' &&
      execution.duration > 0
    ) {
      dailyMap[day].durations.push(nsToSeconds(execution.duration));
    }
  }

  /**
   * -----------------------------------------------------
   * TOTAL RUNS SPARKLINE
   * -----------------------------------------------------
   */
  const totalRunsSparkline = lastNDays.map((day) => dailyMap[day].total);

  /**
   * -----------------------------------------------------
   * SUCCESS RATE SPARKLINE
   * -----------------------------------------------------
   */
  const successRateSparkline = lastNDays.map((day) => {
    const total = dailyMap[day].total;
    const completed = dailyMap[day].completed;

    if (total === 0) return 0;

    return Number(((completed / total) * 100).toFixed(1));
  });

  /**
   * -----------------------------------------------------
   * LATENCY SPARKLINE (DAILY p50)
   * -----------------------------------------------------
   */
  const latencySparkline = lastNDays.map((day) => {
    const durations = dailyMap[day].durations;

    if (!durations.length) return 0;

    return Number(percentile(durations, 50).toFixed(2));
  });

  /**
   * -----------------------------------------------------
   * OVERALL METRICS
   * -----------------------------------------------------
   */
  const totalExecutions = totalRunsSparkline.reduce((a, b) => a + b, 0);

  const totalCompleted = Object.values(dailyMap).reduce((sum, d) => sum + d.completed, 0);

  /**
   * All durations (7d)
   */
  const allDurations = Object.values(dailyMap).flatMap((d) => d.durations);

  const avgRunsPerDay = totalExecutions / days;

  const successRate = totalExecutions > 0 ? (totalCompleted / totalExecutions) * 100 : 0;

  /**
   * Overall latency
   */
  const p50 = percentile(allDurations, 50);

  const p95 = percentile(allDurations, 95);

  return {
    metrics: {
      avgRunsPerDay: Number(avgRunsPerDay.toFixed(1)),

      successRate: Number(successRate.toFixed(1)),

      successRateWindow: `${days}d`,

      latency: {
        p50: `${p50.toFixed(1)}s`,
        p95: `${p95.toFixed(1)}s`,
      },
    },

    sparklines: {
      /**
       * executions/day
       */
      totalRuns: totalRunsSparkline,

      /**
       * success rate %
       */
      successRate: successRateSparkline,

      /**
       * daily p50 latency
       */
      latency: latencySparkline,
    },

    dailyMap,
  };
}
