// @ts-check
import { expect } from '@playwright/test';
/** @typedef {import('@playwright/test').Page} Page */

export class FlowChatPage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;
    this.panelToggle = page.getByTestId('flow-builder-panel-toggle');
    this.chatSidebar = page.getByTestId('flow-chat-sidebar');
    this.chatInput = page.getByTestId('agent-chat-input');
    this.sendButton = page.getByTestId('agent-chat-send');
  }

  /** @param {string} flowId */
  async gotoFlow(flowId) {
    await this.page.goto(`/flows/${flowId}`);
    await expect(this.page).toHaveURL(new RegExp(`/flows/${flowId}`), { timeout: 15000 });
    await expect(this.page.locator('.react-flow')).toBeVisible({ timeout: 15000 });
    await expect(this.chatSidebar).toBeVisible({ timeout: 15000 });
    // Sidebar opens on the "Overview" tab by default; switch to Chat tab for all tests
    await this.page.getByRole('tab', { name: /^chat$/i }).click();
    await expect(this.chatInput).toBeVisible({ timeout: 10000 });
  }

  /** @param {string} text */
  async sendMessage(text) {
    await this.chatInput.fill(text);
    await this.sendButton.click();
  }

  async waitForResponse() {
    await expect(this.sendButton).toHaveAttribute('aria-label', 'Send message', { timeout: 60000 });
  }
}
