// @ts-check
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const json = (value) => JSON.stringify(value, null, 2);

test.describe('E2E SSE hook deep coverage exerciser', () => {
  test('executes fetch and EventSource SSE lifecycle branches in browser', async ({ page }) => {
    test.setTimeout(180000);
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseSseDeepCoverage } = await import(
        '/e2e/fixtures/sse-deep-coverage-exerciser.jsx'
      );
      return exerciseSseDeepCoverage();
    });

    expect(summary.failures, json(summary)).toEqual([]);
    expect(summary.parseCases, json(summary)).toBeGreaterThan(4);
    expect(summary.hookCases, json(summary)).toBeGreaterThan(12);
    expect(summary.fetchCalls, json(summary)).toBeGreaterThan(5);
    expect(summary.eventSources, json(summary)).toBeGreaterThan(2);
  });
});
