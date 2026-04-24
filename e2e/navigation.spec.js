// @ts-check
import { test, expect } from './fixtures/index.js';

test.describe('Sidebar Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dashboard');
  });

  test('Dashboard button navigates to /dashboard', async ({ page }) => {
    await page.getByRole('button', { name: 'Dashboard', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('Agents button navigates to /agents', async ({ page }) => {
    await page.getByRole('button', { name: 'Agents', exact: true }).click();
    await expect(page).toHaveURL(/\/agents/);
  });

  test('Flows button navigates to /flows', async ({ page }) => {
    await page.getByRole('button', { name: 'Flows', exact: true }).click();
    await expect(page).toHaveURL(/\/flows/);
  });

  test('Knowledge Hub button navigates to /knowledge-hub', async ({ page }) => {
    await page.getByRole('button', { name: 'Knowledge Hub', exact: true }).click();
    await expect(page).toHaveURL(/\/knowledge-hub/);
  });

  test('Vaults button navigates to /vaults', async ({ page }) => {
    await page.getByRole('button', { name: 'Vaults', exact: true }).click();
    await expect(page).toHaveURL(/\/vaults/);
  });

  test('Settings opens from user footer dropdown', async ({ page }) => {
    // Open the user dropdown in the sidebar footer
    await page.locator('[data-sidebar="footer"]').getByRole('button').first().click();
    await page.getByRole('menuitem', { name: 'Settings' }).waitFor({ state: 'visible' });
    await page.getByRole('menuitem', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/\/settings/);
  });

  // Sign-out is tested in auth.spec.js with its own fresh session to avoid
  // invalidating the shared storageState token used by all other authenticated tests.
});

test.describe('Additional Pages', () => {
  test('/templates page loads', async ({ page }) => {
    await page.goto('/templates');
    await expect(page.getByTestId('templates-heading')).toBeVisible();
  });

  test('/usage page loads', async ({ page }) => {
    await page.goto('/usage');
    await expect(page.getByTestId('usage-heading')).toBeVisible();
  });

  test('/resources page loads', async ({ page }) => {
    await page.goto('/resources');
    await expect(page.getByTestId('resources-heading')).toBeVisible();
  });

  test('unknown route shows 404 page', async ({ page }) => {
    await page.goto('/this-page-does-not-exist');
    await expect(page.getByTestId('not-found-heading')).toBeVisible();
  });
});
