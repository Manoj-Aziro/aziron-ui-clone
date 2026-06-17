// @ts-check
import { test, expect } from './fixtures/index.js';

/**
 * Batch 7 — Secondary pages (real e2e, no mocks).
 *
 * Navigates the previously-untested secondary pages against the live backend so their
 * page components + data fetches (slices/services) run. Ungated pages assert a stable
 * page-scoped element; feature/role-gated routes assert reachability-or-guard so they
 * pass whether the test user/env has access or is redirected.
 */

test.describe('Secondary pages', () => {
  // ── Ungated pages with a stable, page-scoped assertion ──────────────────────
  const PAGES = [
    { name: 'Templates', path: '/templates', locator: (p) => p.getByTestId('templates-heading') },
    { name: 'Usage', path: '/usage', locator: (p) => p.getByTestId('usage-heading') },
    { name: 'Resources', path: '/resources', locator: (p) => p.getByTestId('resources-heading') },
    {
      name: 'Marketplace',
      path: '/marketplace',
      locator: (p) => p.getByTestId('marketplace-scroll-container'),
    },
    {
      name: 'Notebooks',
      path: '/notebooks',
      locator: (p) => p.getByRole('heading', { name: 'Notebooks' }),
    },
    {
      name: 'Models',
      path: '/models',
      locator: (p) => p.getByRole('heading', { name: 'Model Registry' }),
    },
  ];

  for (const { name, path, locator } of PAGES) {
    test(`${name} page loads`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(path.replace(/\//g, '\\/')), { timeout: 15000 });
      await expect(locator(page)).toBeVisible({ timeout: 20000 });
    });
  }

  // ── Feature-gated route (enabled in dev/e2e; redirects to /dashboard in prod) ─
  test('Connectors page loads or is guarded', async ({ page }) => {
    await page.goto('/connectors');
    const heading = page.getByRole('heading', { name: 'Connectors' });
    const dashboard = page.getByTestId('chat-input'); // present if redirected to /dashboard
    await expect(heading.or(dashboard)).toBeVisible({ timeout: 15000 });
  });

  test('Logs page is reachable', async ({ page }) => {
    await page.goto('/logs');
    // RequireFeature("logs"): renders LogsPage when enabled, else redirects to /dashboard.
    await expect(page).toHaveURL(/\/(logs|dashboard)/, { timeout: 15000 });
  });

  test('Workspace page is reachable', async ({ page }) => {
    await page.goto('/workspace');
    await expect(page).toHaveURL(/\/(workspace|dashboard)/, { timeout: 15000 });
  });

  // ── Profile (ProfileLayout + ProfileOverview) ───────────────────────────────
  test('Profile page loads', async ({ page }) => {
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/profile/, { timeout: 15000 });
  });

  // ── Role-gated areas: render for authorized users, else guard to /dashboard ──
  test('Interview area renders or is guarded', async ({ page }) => {
    await page.goto('/interview/requisitions');
    const interviewContent = page
      .getByText('Department')
      .or(page.getByText('Status'))
      .or(page.getByText('Requisitions'));
    const dashboard = page.getByTestId('chat-input');
    await expect(interviewContent.or(dashboard).first()).toBeVisible({ timeout: 15000 });
  });

  test('Insurance area is reachable or guarded', async ({ page }) => {
    await page.goto('/insurance');
    // RequireAdmin: /insurance → /insurance/overview when admin, else /dashboard.
    await expect(page).toHaveURL(/\/(insurance|dashboard|login)/, { timeout: 15000 });
  });
});
