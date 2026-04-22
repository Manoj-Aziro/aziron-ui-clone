// @ts-check
import { test, expect } from './fixtures/index.js';

test.describe('Flows', () => {
  test('page loads with heading', async ({ flowsPage }) => {
    await flowsPage.goto();
    await flowsPage.expectLoaded();
  });

  test('page subtitle is visible', async ({ flowsPage, page }) => {
    await flowsPage.goto();
    await flowsPage.expectLoaded();
    await expect(
      page.getByText('Manage your workflows, review execution readiness, and jump back into editing quickly.')
    ).toBeVisible();
  });

  test('Create Flow button navigates to /create-flow', async ({ flowsPage }) => {
    await flowsPage.goto();
    await flowsPage.clickCreate();
  });

  test('flow builder canvas loads', async ({ flowsPage, page }) => {
    await flowsPage.goto();
    await flowsPage.clickCreate();
    await expect(page.locator('.react-flow')).toBeVisible();
  });
});

test.describe('Flow Builder', () => {
  test('flow builder has node panel', async ({ flowsPage, page }) => {
    await flowsPage.goto();
    await flowsPage.clickCreate();
    await expect(page.locator('.react-flow')).toBeVisible({ timeout: 15000 });
    // Node panel or sidebar visible alongside the canvas
    const panel = page.locator('[data-testid="rf__wrapper"], .react-flow__panel, aside').first();
    await expect(panel).toBeVisible();
  });

  test('flow builder shows controls', async ({ flowsPage, page }) => {
    await flowsPage.goto();
    await flowsPage.clickCreate();
    await expect(page.locator('.react-flow')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.react-flow__controls')).toBeVisible();
  });

  test('flow builder URL contains create-flow', async ({ flowsPage, page }) => {
    await flowsPage.goto();
    await flowsPage.clickCreate();
    await expect(page).toHaveURL(/create-flow/);
  });
});
