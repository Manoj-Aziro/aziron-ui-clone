// @ts-check
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const json = (value) => JSON.stringify(value, null, 2);

async function installRoutes(page) {
  await page.route('**/api/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [{ id: 'canvas-widget-row', name: 'Canvas Widget Row', status: 'active' }],
        total: 1,
        totalPages: 1,
      }),
    })
  );
}

test.describe('E2E canvas widgets deep coverage', () => {
  test('renders and interacts with canvas widgets plus canvas utility branches', async ({ page }) => {
    test.setTimeout(180000);
    await installRoutes(page);
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseCanvasWidgetsDeepCoverage } = await import(
        '/e2e/fixtures/canvas-widgets-deep-coverage-exerciser.jsx'
      );
      return exerciseCanvasWidgetsDeepCoverage();
    });

    expect(summary.widgets.rendered, json(summary)).toBeGreaterThan(24);
    expect(summary.widgets.types, json(summary)).toHaveLength(10);
    expect(summary.widgets.svgCount, json(summary)).toBeGreaterThan(12);
    expect(summary.widgets.emptyStates, json(summary)).toBeGreaterThan(6);
    expect(summary.interactions, json(summary)).toBeGreaterThan(6);
    expect(summary.utilities.regionFilters, json(summary)).toBeGreaterThan(5);
    expect(summary.utilities.centroids, json(summary)).toBeGreaterThan(8);
    expect(summary.errors, json(summary)).toHaveLength(0);
  });
});
