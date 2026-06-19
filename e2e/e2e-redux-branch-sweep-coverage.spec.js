// @ts-check
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, content-type, cache-control, last-event-id, x-requested-with',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

const json = (value) => JSON.stringify(value, null, 2);

test.describe('E2E Redux branch sweep coverage exerciser', () => {
  test('drives Redux chat branch sweep paths in the browser', async ({ page }) => {
    test.setTimeout(180000);

    await page.route('**/api/**', (route) =>
      route.fulfill({
        status: route.request().method() === 'OPTIONS' ? 204 : 200,
        contentType: 'application/json',
        headers: corsHeaders,
        body: JSON.stringify({ ok: true, data: [] }),
      })
    );

    await gotoCoverageHarness(page);

    const result = await page.evaluate(async () => {
      const { exerciseReduxBranchSweepCoverage } = await import(
        '/e2e/fixtures/redux-branch-sweep-coverage-exerciser.jsx'
      );
      return exerciseReduxBranchSweepCoverage();
    });

    const summary = json(result);
    expect(result.modulesLoaded, summary).toBe(5);
    expect(result.reducerActions, summary).toBeGreaterThan(85);
    expect(result.thunksSettled, summary).toBeGreaterThan(18);
    expect(result.fetchCalls, summary).toBeGreaterThan(12);
    expect(result.xhrCalls, summary).toBeGreaterThan(5);
    if (result.coverageHits > 0) {
      expect(result.coverageHits, summary).toBeGreaterThan(80);
    }
    expect(result.unexpectedErrors, summary).toEqual([]);
  });
});
