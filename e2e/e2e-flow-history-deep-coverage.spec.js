// @ts-check
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const json = (value) => JSON.stringify(value, null, 2);

test.describe('E2E flow execution history hook deep coverage exerciser', () => {
  test('executes history fetch, pagination, selection, stop and polling branches', async ({ page }) => {
    test.setTimeout(180000);
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseFlowHistoryDeepCoverage } = await import(
        '/e2e/fixtures/flow-history-deep-coverage-exerciser.jsx'
      );
      return exerciseFlowHistoryDeepCoverage();
    });

    expect(summary.failures, json(summary)).toEqual([]);
    expect(summary.cases, json(summary)).toBeGreaterThan(7);
    expect(summary.getCalls, json(summary)).toBeGreaterThan(8);
    expect(summary.postCalls, json(summary)).toBeGreaterThan(1);
    expect(summary.loadedVariables, json(summary)).toBeGreaterThan(0);
  });
});
