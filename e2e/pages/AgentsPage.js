// @ts-check
import { expect } from '@playwright/test';
/** @typedef {import('@playwright/test').Page} Page */

export class AgentsPage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;
    this.heading = page.getByTestId('agents-heading');
    this.createButton = page.getByTestId('create-agent-button');
    this.emptyTitle = page.getByText('No agents found');
  }

  async goto() {
    await this.page.goto('/agents');
  }

  async expectLoaded() {
    await expect(this.page).toHaveURL(/\/agents/);
    await expect(this.heading).toBeVisible({ timeout: 30000 });
  }

  async clickCreate() {
    await this.createButton.click();
    await expect(this.page).toHaveURL(/\/create-agent/);
  }

  /** @param {string} name */
  agentCard(name) {
    return this.page.getByText(name).first();
  }

  /** @param {string} name */
  moreOptionsForAgent(name) {
    return this.page
      .locator('[data-card-name]', { hasText: name })
      .getByRole('button', { name: 'More options' });
  }
}
