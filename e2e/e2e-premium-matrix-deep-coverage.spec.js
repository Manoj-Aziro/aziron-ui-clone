// @ts-check
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const json = (value) => JSON.stringify(value, null, 2);

test.describe('E2E premium matrix deep coverage exerciser', () => {
  test('executes premium matrix hook, mutation and CSV branches in browser', async ({ page }) => {
    test.setTimeout(180000);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'aziron-auth',
        JSON.stringify({
          token: 'e2e-premium-matrix-coverage-token',
          refreshToken: null,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          user: {
            id: 'e2e-premium-matrix-user',
            email: 'premium-matrix@aziron.local',
            role: 'admin',
            super_user: true,
            groups: ['ar_admin', 'aziron_engineering', 'gmi_admin'],
          },
        })
      );
    });
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exercisePremiumMatrixDeepCoverage } = await import(
        '/e2e/fixtures/premium-matrix-deep-coverage-exerciser.jsx'
      );
      return exercisePremiumMatrixDeepCoverage();
    });

    expect(summary.failures, json(summary)).toEqual([]);
    expect(summary.cases, json(summary)).toBeGreaterThan(30);
    expect(summary.api.get, json(summary)).toBeGreaterThan(25);
    expect(summary.api.put, json(summary)).toBeGreaterThan(5);
    expect(summary.api.post, json(summary)).toBeGreaterThan(2);
    expect(summary.api.delete, json(summary)).toBeGreaterThan(2);
    expect(summary.utils, json(summary)).toBeGreaterThan(20);
  });
});
