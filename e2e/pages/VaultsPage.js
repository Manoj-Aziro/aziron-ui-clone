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
    await this.page.goto('/vaults');
  }

  async expectLoaded() {
    await expect(this.page).toHaveURL(/\/vaults/);
    await expect(this.heading).toBeVisible({ timeout: 30000 });
  }

  /**
   * Mocks GET /api/v1/env-variables so the vaults page renders without a real backend.
   * Must be called BEFORE goto() so the route is active when the component fetches on mount.
   *
   * @param {object[]} vaults  Array of { key, value } objects (default: empty — shows empty state)
   */
  async mockVaultsApi(vaults = []) {
    await this.page.route('**/api/v1/env-variables', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: { env_variables: vaults } }),
        });
      } else {
        await route.continue();
      }
    });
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
