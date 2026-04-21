// @ts-check
import { test, expect } from './fixtures/index.js';

test.describe('Flows', () => {
  test('page loads with heading and create button', async ({ flowsPage }) => {
    await flowsPage.goto();
    await flowsPage.expectLoaded();
    await expect(flowsPage.createButton).toBeVisible();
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
