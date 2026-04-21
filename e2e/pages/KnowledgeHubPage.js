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
    await this.addButton.click();
    await expect(this.createDialogHeading).toBeVisible();
  }

  async closeDialog() {
    // Use Escape key — more reliable than finding a close button
    await this.page.keyboard.press('Escape');
    await expect(this.createDialog).not.toBeVisible();
  }
}
