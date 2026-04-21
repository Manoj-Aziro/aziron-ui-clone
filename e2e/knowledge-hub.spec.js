// @ts-check
import { test, expect } from './fixtures/index.js';

test.describe('Knowledge Hub', () => {
  test('page loads with heading and add button', async ({ knowledgeHubPage }) => {
    await knowledgeHubPage.goto();
    await knowledgeHubPage.expectLoaded();
    await expect(knowledgeHubPage.addButton).toBeVisible();
  });

  test('Add Knowledge Hub button opens create dialog', async ({ knowledgeHubPage }) => {
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
    await expect(knowledgeHubPage.uploadFileButton).toBeVisible();
  });

  test('dialog shows upload area with correct text', async ({ knowledgeHubPage, page }) => {
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
    await expect(
      page.getByText(/Select one or multiple files or drag and drop here/i)
    ).toBeVisible();
  });

  test('dialog can be dismissed with Escape', async ({ knowledgeHubPage }) => {
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
    await knowledgeHubPage.closeDialog();
  });

  test('dialog shows cloud provider integrations', async ({ knowledgeHubPage, page }) => {
    await knowledgeHubPage.goto();
    await knowledgeHubPage.openCreateDialog();
    await expect(page.getByRole('dialog').getByText('OR', { exact: true })).toBeVisible();
  });
});
