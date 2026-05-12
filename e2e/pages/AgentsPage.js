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

  /**
   * Opens the three-dot options menu for the given agentId and clicks Edit.
   * The agent card must be visible in the agents grid.
   *
   * @param {string} agentId
   */
  async clickEditForAgent(agentId) {
    await this.page.getByTestId(`agent-options-${agentId}`).click();
    await this.page.getByTestId(`agent-edit-${agentId}`).click();
  }

  /**
   * Navigates directly to the edit page for the given agent and waits until the
   * wizard's Next button is enabled.
   *
   * The backend strips api_token from GET responses for security. For providers
   * that require a token (anthropic, openai), the dropdown is shown but empty on
   * load, keeping Next disabled. This method detects that and picks the first
   * available token — exactly what a real user must do before saving.
   *
   * @param {{ id: string }} agent
   */
  async gotoEditPage(agent) {
    await this.page.goto(`/agents/${agent.id}/edit?back=/agents`);
    await expect(this.page.locator('#agent-name')).toBeVisible({ timeout: 30000 });

    // Fast path: Next already enabled (token-free provider or token pre-filled).
    const isEnabled = await this.page.getByTestId('wizard-next')
      .isEnabled({ timeout: 3000 })
      .catch(() => false);
    if (isEnabled) return;

    // Select the first available token so validation passes.
    const apiTokenTrigger = this.page.locator('#llm-api-token');
    if (await apiTokenTrigger.isVisible({ timeout: 2000 }).catch(() => false)) {
      await apiTokenTrigger.click();
      const tokenItem = this.page.locator('[data-radix-popper-content-wrapper] button').first();
      await tokenItem.waitFor({ state: 'visible', timeout: 5000 });
      await tokenItem.click();
      await this.page.locator('[data-radix-popper-content-wrapper]')
        .waitFor({ state: 'hidden', timeout: 5000 })
        .catch(() => {});
    }

    await expect(this.page.getByTestId('wizard-next')).toBeEnabled({ timeout: 10000 });
  }

  /**
   * Fills all required Step 1 (Agent Details) fields with valid test data using
   * the real LLM discovery API, then clicks Next to advance to Step 2.
   */
  async completeStep1AndNext() {
    await expect(this.page.getByTestId('wizard-current-step-title')).toBeVisible({ timeout: 15000 });

    await this.page.locator('#agent-name').fill('E2E Test Agent');
    await this.page.locator('#agent-description').fill('An agent created by automated e2e tests for validation purposes.');
    await this.page.locator('#agent-system-prompt').fill('You are a helpful assistant. Respond concisely and accurately to user queries.');

    // The custom Select component (select.jsx) renders items as plain <button> elements
    // inside a Radix UI popover portal — [data-radix-popper-content-wrapper] — NOT [role="option"].
    // Open provider dropdown and click the first item button.
    await this.page.locator('#llm-provider').click();
    const providerItem = this.page.locator('[data-radix-popper-content-wrapper] button').first();
    await providerItem.waitFor({ state: 'visible', timeout: 15000 });
    await providerItem.click();

    // Wait for the provider dropdown to close before opening the model dropdown
    await this.page.locator('[data-radix-popper-content-wrapper]').waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});

    // Model select becomes enabled once a provider is chosen
    await expect(this.page.locator('#llm-model')).not.toBeDisabled({ timeout: 5000 });
    await this.page.locator('#llm-model').click();
    const modelItem = this.page.locator('[data-radix-popper-content-wrapper] button').first();
    await modelItem.waitFor({ state: 'visible', timeout: 10000 });
    await modelItem.click();

    // API token field only appears for providers that require it (anthropic, openai)
    await this.page.locator('[data-radix-popper-content-wrapper]').waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
    const apiTokenTrigger = this.page.locator('#llm-api-token');
    if (await apiTokenTrigger.isVisible().catch(() => false)) {
      await apiTokenTrigger.click();
      const tokenItem = this.page.locator('[data-radix-popper-content-wrapper] button').first();
      await tokenItem.waitFor({ state: 'visible', timeout: 5000 });
      await tokenItem.click();
    }

    await expect(this.page.getByRole('button', { name: 'Next' })).toBeEnabled({ timeout: 10000 });
    await this.page.getByRole('button', { name: 'Next' }).click();
    await expect(this.page.getByText(/step 2 of 4/i)).toBeVisible({ timeout: 10000 });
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
