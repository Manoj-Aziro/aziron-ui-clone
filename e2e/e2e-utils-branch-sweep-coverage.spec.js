// @ts-check
/* global window */
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const json = (value) => JSON.stringify(value, null, 2);

test.describe('E2E utils branch sweep coverage', () => {
  test('executes high-gap pure helper branches in the browser', async ({ page }) => {
    test.setTimeout(120000);
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'aziron-auth',
        JSON.stringify({
          token: 'e2e-utils-branch-sweep-token',
          refreshToken: null,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          user: {
            id: 'e2e-utils-branch-sweep-user',
            email: 'utils-branch-sweep@aziron.local',
            role: 'admin',
            super_user: true,
            groups: ['ar_admin', 'aziron_engineering'],
          },
        })
      );
    });

    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseUtilsBranchSweepCoverage } = await import(
        '/e2e/fixtures/utils-branch-sweep-coverage-exerciser.js'
      );
      return exerciseUtilsBranchSweepCoverage();
    });

    expect(summary.failures, json(summary)).toEqual([]);
    expect(summary.calls, json(summary)).toBeGreaterThan(210);
    expect(summary.expectedErrors, json(summary)).toBeGreaterThan(5);
    expect(summary.modules.flowUtils, json(summary)).toBeGreaterThan(70);
    expect(summary.modules.flowNormalizers, json(summary)).toBeGreaterThan(45);
    expect(summary.modules.cronUtils, json(summary)).toBeGreaterThan(50);
    expect(summary.modules.pulseTimeline, json(summary)).toBeGreaterThan(25);
    expect(summary.modules.insuranceAdapters, json(summary)).toBeGreaterThan(10);
  });
});
