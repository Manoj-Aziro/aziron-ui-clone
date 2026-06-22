// @ts-check
import { expect } from '@playwright/test';
/** @typedef {import('@playwright/test').Page} Page */

export class VaultsPage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;
    this.heading = page.getByTestId('vault-heading');
    this.addSecretButton = page.getByTestId('add-secret-button');
    this.emptyTitle = page.getByText('No secrets created yet');
    this.createDialog = page.getByRole('dialog');
    this.deleteConfirmButton = page.getByRole('button', { name: 'Delete' });
    this.cancelButton = page.getByRole('button', { name: 'Cancel' });
  }

  async goto() {
    try {
      await this.page.goto('/vaults');
    } catch (err) {
      if (!/crashed/i.test(err.message ?? '')) throw err;
      // Tab crashed — likely memory pressure from coverage instrumentation. Retry once.
      await this.page.goto('/vaults');
    }
  }

  async expectLoaded() {
    await expect(this.page).toHaveURL(/\/vaults/);
    await expect(this.heading).toBeVisible({ timeout: 30000 });
  }

  async openAddSecretDialog() {
    await this.addSecretButton.click();
    await expect(this.createDialog).toBeVisible();
  }

  /** @param {string} keyName */
  rowForKey(keyName) {
    return this.page.getByRole('row', { name: new RegExp(keyName, 'i') });
  }

  /** @param {string} keyName */
  editButtonForKey(keyName) {
    return this.rowForKey(keyName).getByRole('button', { name: 'Edit' });
  }

  /** @param {string} keyName */
  deleteButtonForKey(keyName) {
    return this.rowForKey(keyName).getByRole('button', { name: 'Delete' });
  }
}
