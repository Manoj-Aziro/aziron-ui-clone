// @ts-check
import { test, expect } from './fixtures/index.js';

/**
 * Batch 12 — Pulse dashboard & session detail (real e2e, no mocks).
 *
 * The existing pulse specs cover the tickets board and the agent chat, but not the Pulse
 * dashboard (/pulse) or session detail (/pulse/sessions/:id). Visiting them exercises the
 * uncovered pulseApiService endpoints (dashboard / inbox / sessions / autonomy / session /
 * sessionEvents) against the live Pulse backend.
 *
 * Note: pulseMessenger.js (the VS Code ↔ React postMessage bridge used by PulseIDE) is not
 * reachable in browser e2e — it requires the VS Code extension host — so it is out of scope.
 */

test.describe('Pulse — Dashboard', () => {
  test('pulse dashboard renders its sections', async ({ page }) => {
    await page.goto('/pulse');
    await expect(page).toHaveURL(/\/pulse/, { timeout: 15000 });

    // Static section labels render regardless of backend data; mounting the dashboard
    // fires pulseApi.dashboard / inbox / sessions / autonomy.
    const marker = page
      .getByText('Pulse Inbox')
      .or(page.getByText('Recent activity'))
      .or(page.getByText('Auto Mode'));
    await expect(marker.first()).toBeVisible({ timeout: 20000 });
  });

  test('opening a pulse session navigates to its detail page', async ({ page }) => {
    await page.goto('/pulse');
    await expect(page).toHaveURL(/\/pulse/, { timeout: 15000 });

    const sessionLink = page.locator('a[href^="/pulse/sessions/"]').first();
    const hasSession = await sessionLink.isVisible({ timeout: 15000 }).catch(() => false);
    test.skip(!hasSession, 'No pulse sessions in this environment — nothing to open');

    await sessionLink.click();
    // PulseSessionDetail mounts → pulseApi.session / sessionEvents fetch.
    await expect(page).toHaveURL(/\/pulse\/sessions\/.+/, { timeout: 10000 });
  });
});
