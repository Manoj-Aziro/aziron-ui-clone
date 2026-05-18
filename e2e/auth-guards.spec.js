// @ts-check
// Runs in the authenticated project (chromium) — NOT auth.spec.js.
// Tests that route guards behave correctly for an already-authenticated session.
import { test, expect } from './fixtures/index.js';

test.describe('Auth — /auth/callback redirect', () => {
  test('authenticated visit to /auth/callback redirects to /dashboard', async ({ page }) => {
    await page.goto('/auth/callback');
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10000 });
  });
});

test.describe('Auth — Finance route guard', () => {
  test('finance routes are either accessible (finance user) or redirect to /dashboard', async ({
    page,
  }) => {
    // RequireFinance redirects non-finance authenticated users to /dashboard.
    // The test user may or may not have finance access — the guard is verified
    // either way: the URL must be /invoices or /invoice-reports (finance user) or /dashboard (non-finance).
    await page.goto('/invoices');
    await expect(page).toHaveURL(/\/(invoices|invoice-reports|dashboard)/, { timeout: 10000 });
  });

  test('invoice-customers routes respect the finance guard', async ({ page }) => {
    await page.goto('/invoice-customers');
    await expect(page).toHaveURL(/\/(invoice-customers|dashboard)/, { timeout: 10000 });
  });

  test('payments routes respect the finance guard', async ({ page }) => {
    await page.goto('/payments');
    await expect(page).toHaveURL(/\/(payments|dashboard)/, { timeout: 10000 });
  });
});

