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
    // Wait for model discovery to finish — model selector leaves "Loading models..." state.
    // Without this, sendMessage() can fire before selectedModel is set, causing the
    // "Please select a model" rejection in sendDashboardMessage.
    await expect(
      this.page.locator('[aria-label="Loading models..."]')
    ).not.toBeAttached({ timeout: 15000 });
  }

  /** @param {string} text */
  async sendMessage(text) {
    await this.chatInput.fill(text);
    await this.sendButton.click();
  }

  /** Waits until the send button is no longer in "Stop" state (streaming ended). */
  async waitForResponse() {
    await expect(this.sendButton).not.toHaveAttribute('aria-label', /stop/i, { timeout: 60000 });
  }

  /**
   * Sends a message and waits for the URL to include a conversationId.
   * @param {string} text
   */
  async sendMessageAndWait(text) {
    await this.sendMessage(text);
    await expect(this.page).toHaveURL(/\/dashboard\/.+/, { timeout: 15000 });
  }
}
