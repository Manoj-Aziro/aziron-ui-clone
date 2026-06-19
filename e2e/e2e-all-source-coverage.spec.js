// @ts-check
import { test, expect } from './fixtures/index.js';

test.describe('E2E all-source coverage denominator', () => {
  test('loads every eligible source module through Vite instrumentation', async ({ page }) => {
    test.setTimeout(120000);
    await page.route('**/api/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: [], items: [], results: [], total: 0, ok: true }),
      })
    );

    await page.goto('/src/lib/getErrorMessage.js');
    const result = await page.evaluate(async () => {
      const { exerciseAllSourceModules } = await import('/e2e/fixtures/source-coverage-exerciser.js');
      return exerciseAllSourceModules();
    });

    expect(result.expected).toBeGreaterThan(700);
    expect(result.loaded).toBeGreaterThan(100);
  });
});
