// @ts-check
import { expect } from '@playwright/test';
/** @typedef {import('@playwright/test').Page} Page */

export class FlowsPage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;
    this.heading = page.getByTestId('flows-heading');
    this.createButton = page.getByTestId('create-flow-button');
    this.emptyTitle = page.getByText('No flows found');
  }

  async goto() {
    await this.page.goto('/flows');
  }

  async expectLoaded() {
    await expect(this.page).toHaveURL(/\/flows/);
    await expect(this.heading).toBeVisible({ timeout: 30000 });
  }

  async clickCreate() {
    await this.page.goto('/create-flow');
    await expect(this.page).toHaveURL(/\/create-flow/);
  }

  /** @param {string} name */
  flowCard(name) {
    return this.page.getByText(name).first();
  }
}
