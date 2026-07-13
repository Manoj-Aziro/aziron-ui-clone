// @ts-check
/** @typedef {import('@playwright/test').Page} Page */

export class ChatStatusAccordionPage {
  /** @param {Page} page */
  constructor(page) {
    this.page = page;

    // Reasoning block
    this.reasoningToggle  = page.getByTestId('chat-status-reasoning-toggle');
    this.reasoningContent = page.getByTestId('chat-status-reasoning-content');

    // Tool call block
    this.toolcallToggle  = page.getByTestId('chat-status-toolcall-toggle');
    this.toolcallContent = page.getByTestId('chat-status-toolcall-content');
    this.toolcallBadge   = page.getByTestId('chat-status-toolcall-badge');
  }

  /** Individual reasoning row by index */
  reasoningRow(i) {
    return this.page.getByTestId('chat-status-reasoning-row').nth(i);
  }

  /** Step trigger button by index */
  stepTrigger(i) {
    return this.page.getByTestId(`chat-status-step-trigger-${i}`);
  }

  /** Step expanded content wrapper by index */
  stepContent(i) {
    return this.page.getByTestId(`chat-status-step-content-${i}`);
  }
}
