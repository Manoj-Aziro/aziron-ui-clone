// @ts-check
import { expect } from '@playwright/test';
/** @typedef {import('@playwright/test').Page} Page */

/** One sample hub returned by the mocked vectordb API. */
export const SAMPLE_HUB = {
  id: 'hub-e2e-1',
  name: 'E2E Test Hub',
  description: 'A test knowledge base created by automated e2e tests.',
  provider: 'qdrant',
  collection_name: 'e2e_test_hub_123456789',
  collections: [],
  created_at: '2024-01-15T10:00:00Z',
};

export class KnowledgeHubPage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;
    this.heading = page.getByTestId('knowledge-hub-heading');
    this.addButton = page.getByTestId('add-knowledge-hub-button');
    this.createDialog = page.getByRole('dialog');
    this.createDialogHeading = page.getByRole('heading', { name: 'Create Knowledge Hub' });
    this.uploadFileButton = page.getByRole('button', { name: 'Upload file' });
    this.closeDialogButton = page.getByRole('dialog').getByRole('button', { name: 'Close' });
  }

  async goto() {
    await this.page.goto('/knowledge-hub');
  }

  async expectLoaded() {
    await expect(this.page).toHaveURL(/\/knowledge-hub/);
    await expect(this.heading).toBeVisible({ timeout: 30000 });
  }

  async openCreateDialog() {
    await this.addButton.click();
    await expect(this.createDialogHeading).toBeVisible();
  }

  async closeDialog() {
    // Use Escape key — more reliable than finding a close button
    await this.page.keyboard.press('Escape');
    await expect(this.createDialog).not.toBeVisible();
  }

  /**
   * Mocks GET /api/v1/vectordb so the resources table renders predictably.
   * Must be called BEFORE goto() so the route is active when the Suspense
   * query fires on mount.
   *
   * @param {object[]} hubs  Array of hub objects to return. Defaults to one sample hub.
   */
  async mockVectorDbApi(hubs = [SAMPLE_HUB]) {
    await this.page.route('**/api/v1/vectordb', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: hubs }),
        });
      } else {
        await route.continue();
      }
    });
  }

  /**
   * Uploads a small test text file via the hidden #k-h-upload input.
   * After this, Redux switches to the edit-list tab automatically.
   * Waits for the "File Name" column header to confirm the tab is active.
   */
  async uploadTestFile() {
    await this.page.locator('#k-h-upload').setInputFiles({
      name: 'test-document.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Test document content for e2e testing.'),
    });
    // edit-list tab becomes active; wait for the file table column header
    await expect(
      this.page.locator('[data-state="active"]').getByText('File Name')
    ).toBeVisible({ timeout: 10000 });
  }

  /**
   * Navigates from the upload tab all the way to the form tab:
   * upload → (setInputFiles) → edit-list → Next → form.
   * Call after openCreateDialog().
   */
  async navigateToFormTab() {
    await this.uploadTestFile();
    // Click the "Next" button in the active tab's footer (KhFooter renders it)
    await this.page.locator('[data-state="active"] [data-testid="khfooter-next"]').click();
    await expect(this.page.locator('#k-h-name')).toBeVisible({ timeout: 5000 });
  }
}
