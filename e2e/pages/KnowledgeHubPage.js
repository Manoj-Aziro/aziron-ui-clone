// @ts-check
import { expect } from '@playwright/test';
/** @typedef {import('@playwright/test').Page} Page */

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
    // When hubs exist the header button (add-knowledge-hub-button) is visible.
    // When the page is empty (initial state) only the button on the initial page is present.
    if (await this.addButton.isVisible({ timeout: 3000 }).catch(() => false)) {
      await this.addButton.click();
    } else {
      await this.page.getByRole('button', { name: /add knowledge hub/i }).click();
    }
    await expect(this.createDialogHeading).toBeVisible();
  }

  async closeDialog() {
    await this.page.keyboard.press('Escape');
    await expect(this.createDialog).not.toBeVisible();
  }

  /**
   * Uploads a small test text file by dispatching a drop event on the DropZone.
   * This bypasses the hidden #k-h-upload input (which uses key={Math.random()} causing
   * remounts) and goes directly through the DropZone's onDrop → handleInput path,
   * triggering the IndexedDB store and the setTabValue('edit-list') Redux dispatch.
   */
  async uploadTestFile() {
    const dataTransfer = await this.page.evaluateHandle(() => {
      const dt = new DataTransfer();
      const file = new File(
        ['Test document content for e2e testing.'],
        'test-document.txt',
        { type: 'text/plain', lastModified: Date.now() }
      );
      dt.items.add(file);
      return dt;
    });
    await this.page
      .locator('[aria-label="File upload drop zone"]')
      .dispatchEvent('drop', { dataTransfer });
    await expect(this.page.getByRole('columnheader', { name: 'File Name' })).toBeVisible({ timeout: 15000 });
  }

  /**
   * Navigates from the upload tab all the way to the form tab:
   * upload → drop event → edit-list → Next → form.
   * Call after openCreateDialog().
   */
  async navigateToFormTab() {
    await this.uploadTestFile();
    await this.page.getByTestId('khfooter-next').click();
    await expect(this.page.locator('#k-h-name')).toBeVisible();
  }
}
