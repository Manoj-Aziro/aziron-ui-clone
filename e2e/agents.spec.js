// @ts-check
import { test, expect } from './fixtures/index.js';

test.describe('Agents', () => {
  test('page loads with heading and create button', async ({ agentsPage }) => {
    await agentsPage.goto();
    await agentsPage.expectLoaded();
    await expect(agentsPage.createButton).toBeVisible();
  });

  test('page subtitle is visible', async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.expectLoaded();
    await expect(page.getByText('Manage your AI agents')).toBeVisible();
  });

  test('Create Agent button navigates to /create-agent', async ({ agentsPage }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
  });

  test('create agent wizard shows first step', async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await expect(page.getByTestId('wizard-current-step-title')).toBeVisible();
    await expect(page.getByLabel('Agent name')).toBeVisible();
  });

  test('create agent wizard has Next and Cancel buttons', async ({ agentsPage, page }) => {
    await agentsPage.goto();
    await agentsPage.clickCreate();
    await expect(page.getByRole('button', { name: 'Next' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  });
});
