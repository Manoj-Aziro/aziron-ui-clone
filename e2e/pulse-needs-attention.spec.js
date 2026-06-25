// @ts-check
// Live e2e for the Pulse Mission Control "Needs attention" panel. It injects a real local JWT
// (PULSE_E2E_TOKEN) and drives the panel against the live Pulse backend — verifying that each
// item shows server-computed data and its action does the right thing:
//   - MAP LINKS  → navigates to Settings → Repositories
//   - CALIBRATE  → trains the risk model (POST /test-control/risk-model/calibrate) and refreshes
//   - FAILED     → "Triage" opens the Failed-sessions drilldown (metric=failed_sessions)
//   - BACKLOG    → "unassigned to a run" + "items synced" match dashboard.inbox_unassigned/synced
//   - NEW PR     → "Review" fires POST /sessions/pr-review and navigates to the session
import { test, expect } from './fixtures/index.js';
import { BACKEND_BASE_URL, getPulseToken, injectPulseAuth } from './utils/pulse-helpers.js';

const token = getPulseToken();

async function fetchDashboard(request) {
  const res = await request.get(`${BACKEND_BASE_URL}/api/v1/pulse/dashboard`, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 30000,
  });
  return res.json();
}

test.describe.serial('Pulse — Needs attention panel (live)', () => {
  test.skip(!token, 'No Pulse token (set PULSE_E2E_TOKEN).');

  test.beforeEach(async ({ context }) => {
    await injectPulseAuth(context, token);
    await context.addInitScript(() => {
      globalThis.localStorage.setItem('aziron:left-sidebar-open', 'false');
      // The synthetic PULSE_E2E_TOKEN is accepted by Pulse (:8081) directly but not by the Aziron
      // gateway (:8080) the bundle defaults to, so point the SPA straight at Pulse for this run.
      globalThis.localStorage.setItem('aziron_backend_url', 'http://localhost:8081');
    });
  });

  test('panel renders the attention items from live dashboard data', async ({ page }) => {
    await page.goto('/pulse');
    const panel = page.getByRole('region', { name: 'Needs attention' });
    await expect(panel).toBeVisible({ timeout: 20000 });
    // Failed-sessions item is data-driven and present in this estate (802 failed).
    await expect(panel.getByText(/Pulse sessions failed across linked repos/)).toBeVisible({
      timeout: 20000,
    });
    // Backlog item uses the real "unassigned to a run" wording.
    await expect(panel.getByText(/open inbox items unassigned to a run/)).toBeVisible();
    await panel.screenshot({ path: 'test-results/needs-attention-panel.png' });
  });

  test('Backlog shows server unassigned + synced counts', async ({ page, request }) => {
    const dash = await fetchDashboard(request);
    await page.goto('/pulse');
    const panel = page.getByRole('region', { name: 'Needs attention' });
    await expect(panel.getByText(/open inbox items unassigned to a run/)).toBeVisible({
      timeout: 20000,
    });
    // The rendered numbers must equal the server-computed metrics (not inbox.length / inbox_open).
    await expect(
      panel.getByText(new RegExp(`${dash.inbox_unassigned}\\s+open inbox items unassigned`))
    ).toBeVisible();
    await expect(panel.getByText(new RegExp(`${dash.inbox_synced}\\s+items synced`))).toBeVisible();
  });

  test('Triage opens the Failed-sessions drilldown (metric=failed_sessions)', async ({ page }) => {
    let metricRequested = null;
    await page.route('**/api/v1/pulse/sessions?*', (route) => {
      const u = new URL(route.request().url());
      if (u.searchParams.get('metric')) metricRequested = u.searchParams.get('metric');
      route.continue();
    });
    await page.goto('/pulse');
    const panel = page.getByRole('region', { name: 'Needs attention' });
    await panel.getByRole('button', { name: /Triage/i }).click();
    // Drilldown workbench opens with the Failed sessions config.
    await expect(page.getByText('Failed sessions')).toBeVisible({ timeout: 15000 });
    expect(metricRequested).toBe('failed_sessions');
  });

  test('Calibrate trains the risk model and refreshes recall', async ({ page }) => {
    let calibrateBody = null;
    await page.route('**/api/v1/pulse/test-control/risk-model/calibrate', async (route) => {
      const res = await route.fetch();
      calibrateBody = await res.json();
      route.fulfill({ response: res });
    });
    await page.goto('/pulse');
    const panel = page.getByRole('region', { name: 'Needs attention' });
    const calibrate = panel.getByRole('button', { name: /Calibrate/i });
    await expect(calibrate).toBeVisible({ timeout: 20000 });
    await calibrate.click();
    await expect.poll(() => calibrateBody, { timeout: 20000 }).not.toBeNull();
    expect(calibrateBody.repos_calibrated).toBeGreaterThan(0);
    expect(calibrateBody.estate_recall).toBeGreaterThan(0);
    // A success toast confirms the trained recall surfaced to the user.
    await expect(page.getByText(/Calibrated \d+ repo/)).toBeVisible({ timeout: 15000 });
  });

  test('Manage repos / Link repos navigates to Settings → Repositories', async ({ page }) => {
    await page.goto('/pulse');
    const panel = page.getByRole('region', { name: 'Needs attention' });
    const repoAction = panel.getByRole('link', { name: /Manage repos|Link repos/i }).first();
    await expect(repoAction).toBeVisible({ timeout: 20000 });
    await repoAction.click();
    await expect(page).toHaveURL(/\/pulse\/settings\/repositories/, { timeout: 15000 });
  });

  test('Review fires a PR review and navigates to the session', async ({ page }) => {
    // Mock only the start call so we verify wiring without spinning a real pipeline.
    await page.route('**/api/v1/pulse/sessions/pr-review', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'e2e-review-session' }),
      })
    );
    await page.goto('/pulse');
    const panel = page.getByRole('region', { name: 'Needs attention' });
    await expect(panel).toBeVisible({ timeout: 20000 });
    // The NEW PR item is driven by the inbox list, which loads just after the dashboard — wait for it.
    const review = panel.getByRole('button', { name: /^Review$/i });
    await expect(review).toBeVisible({ timeout: 20000 });
    await review.click();
    await expect(page).toHaveURL(/\/pulse\/sessions\/e2e-review-session/, { timeout: 15000 });
  });
});
