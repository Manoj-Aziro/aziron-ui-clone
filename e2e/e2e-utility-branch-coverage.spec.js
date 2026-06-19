// @ts-check
/* global window */
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const json = (value) => JSON.stringify(value, null, 2);

test.describe('E2E utility branch coverage exerciser', () => {
  test('executes branch-heavy utility modules in the browser', async ({ page }) => {
    test.setTimeout(120000);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'aziron-auth',
        JSON.stringify({
          token: 'e2e-utility-coverage-token',
          refreshToken: null,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          user: {
            id: 'e2e-utility-user',
            email: 'utility@aziron.local',
            role: 'admin',
            super_user: true,
            groups: ['ar_admin', 'aziron_engineering'],
          },
        })
      );
    });
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseUtilityBranchCoverage } = await import(
        '/e2e/fixtures/utility-branch-coverage-exerciser.js'
      );
      return exerciseUtilityBranchCoverage();
    });

    expect(summary.failures, json(summary)).toEqual([]);
    expect(summary.calls, json(summary)).toBeGreaterThan(220);
    expect(summary.chunkRecoveries, json(summary)).toBeGreaterThan(1);
    expect(summary.flowDisplays, json(summary)).toBeGreaterThan(12);
    expect(summary.pipelineSteps, json(summary)).toBeGreaterThan(3);
  });
});
