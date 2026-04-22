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
   * Intercepts the tools API so ToolConfigurationStep renders at least one tile card.
   * Must be called BEFORE navigating to /create-agent so the route is active
   * when React Query fetches on mount.
   */
  async mockToolsApi() {
    await this.page.route('**/api/v1/tools', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tools: [
            {
              name: 'web_search',
              category: 'web_search',
              description: 'Search the web for information',
              schema: { properties: {} },
            },
          ],
        }),
      });
    });
  }

  /**
   * Intercepts the LLM discovery API so provider/model selects are populated
   * regardless of backend state. Must be called BEFORE navigating to /create-agent
   * so the route is active when AgentDetailsStep's useEffect fires.
   */
  async mockLLMProviders() {
    await this.page.route('**/api/v1/search/discovery/models', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: { azure: [{ models: ['gpt-4o', 'gpt-4o-mini'] }] },
        }),
      });
    });
  }

  /**
   * Fills all required Step 1 (Agent Details) fields with valid test data,
   * then clicks Next to advance to Step 2 (Attach Vector DB).
   * Call mockLLMProviders() before navigating to /create-agent, otherwise
   * the provider/model selects may be empty if the discovery API is unavailable.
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
