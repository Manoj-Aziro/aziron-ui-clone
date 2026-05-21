// @ts-check
import { expect } from '@playwright/test';
/** @typedef {import('@playwright/test').Page} Page */

export class AgentChatPage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;
    this.chatInput = page.getByTestId('agent-chat-input');
    this.sendButton = page.getByTestId('agent-chat-send');
    this.newChatBtn = page.getByTestId('agent-chat-new');
    this.historyBtn = page.getByTestId('agent-chat-history');
    this.messagesContainer = page.getByTestId('agent-chat-messages');
    this.historyPanel = page.getByTestId('agent-chat-history-panel');
  }

  /**
   * Navigates to /agents, clicks the card for the given agentId, and waits
   * for the chat input to become visible (sidebar fully loaded).
   *
   * @param {string} agentId
   */
  async gotoAgent(agentId) {
    await this.page.goto('/agents');
    await expect(this.page).toHaveURL(/\/agents/, { timeout: 15000 });
    // Wait for the agents list to render before clicking the specific card — the
    // list is fetched asynchronously and may not be in the DOM yet when the URL
    // assertion passes.
    await this.page.locator('[data-testid^="agent-card-"]').first().waitFor({
      state: 'attached',
      timeout: 30000,
    });
    await this.page.getByTestId(`agent-card-${agentId}`).click();
    await expect(this.chatInput).toBeVisible({ timeout: 15000 });
  }

  /** @param {string} text */
  async sendMessage(text) {
    await this.chatInput.fill(text);
    await this.sendButton.click();
  }

  /** Waits until the send button returns to "Send message" state (streaming ended). */
  async waitForResponse() {
    await expect(this.sendButton).toHaveAttribute('aria-label', 'Send message', {
      timeout: 60000,
    });
  }
}
