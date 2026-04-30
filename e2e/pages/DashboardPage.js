// @ts-check
import { expect } from '@playwright/test';
/** @typedef {import('@playwright/test').Page} Page */

export class DashboardPage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;
    this.chatInput = page.getByTestId('chat-input');
    this.sendButton = page.getByTestId('send-button');
  }

  async goto() {
    await this.page.goto('/dashboard');
  }

  async expectLoaded() {
    await expect(this.page).toHaveURL(/\/dashboard/);
    await expect(this.chatInput).toBeVisible({ timeout: 30000 });
  }

  /** @param {string} text */
  async sendMessage(text) {
    await this.chatInput.fill(text);
    await this.sendButton.click();
  }
}
