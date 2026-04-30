// @ts-check
import { expect } from '@playwright/test';
/** @typedef {import('@playwright/test').Page} Page */

/** Sample agent used by the mocked agents list and edit APIs. */
export const SAMPLE_AGENT = {
  id: 'agent-e2e-1',
  name: 'E2E Sample Agent',
  description: 'A sample agent used by automated e2e tests for editing.',
  provider: 'azure',
  model: 'gpt-4o',
  api_token: '',
  category: 'recruitment',
  use_case: 'cv_processing',
  config: {
    system_prompt: 'You are a helpful assistant for e2e testing.',
    vector_search_enabled: false,
    is_rag: false,
    quick_prompts: [],
    mcp_tools_enabled: false,
    tool_categories: [],
  },
  database_ids: [],
  vectordb_collections: [],
  category_configurations: {},
  isFlow: false,
  created_at: '2024-01-15T10:00:00Z',
};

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
   * Mocks GET /api/v1/agents (list) so the agents grid renders predictably.
   * The list endpoint returns the agents array directly (not nested in { data: [...] }).
   * Must be called BEFORE goto() so the route is active when React Query fetches on mount.
   *
   * @param {object[]} agents
   */
  async mockAgentsApi(agents = [SAMPLE_AGENT]) {
    await this.page.route('**/api/v1/agents', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(agents),
        });
      } else {
        await route.continue();
      }
    });
  }

  /**
   * Mocks GET /api/v1/agents/:id so EditAgent receives predictable pre-filled data.
   * Must be called BEFORE navigating to the edit route.
   *
   * @param {{ id: string, [key: string]: unknown }} agent
   */
  async mockGetAgentApi(agent = SAMPLE_AGENT) {
    await this.page.route(`**/api/v1/agents/${agent.id}`, async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(agent),
        });
      } else {
        await route.continue();
      }
    });
  }

  /**
   * Mocks PUT /api/v1/agents/:id to return a successful update response.
   * Must be called BEFORE the update is triggered.
   *
   * @param {{ id: string, [key: string]: unknown }} agent
   */
  async mockPutAgentApi(agent = SAMPLE_AGENT) {
    await this.page.route(`**/api/v1/agents/${agent.id}`, async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: { ...agent, name: 'Updated Agent' } }),
        });
      } else {
        await route.continue();
      }
    });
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
   * Navigates directly to the edit page for the given agent ID with the
   * agents list as the back target. Mocks GET /api/v1/agents/:id BEFORE
   * navigating, then waits for the wizard form to be ready.
   *
   * @param {{ id: string, [key: string]: unknown }} agent  The agent fixture to mock (defaults to SAMPLE_AGENT)
   */
  async gotoEditPage(agent = SAMPLE_AGENT) {
    await this.mockGetAgentApi(agent);
    await this.mockLLMProviders();
    await this.page.goto(`/agents/${agent.id}/edit?back=/agents`);
    // Wait for the form to be fully rendered (covers Suspense + EditAgent loading states)
    await expect(this.page.locator('#agent-name')).toBeVisible({ timeout: 30000 });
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
   * Intercepts GET /api/v1/vectordb so VectorDatabaseStep resolves instantly
   * without depending on backend latency. Call BEFORE navigating to the wizard
   * so the route is active when Step 2 mounts.
   *
   * @param {object[]} databases  Array of DB objects to return (default: empty — shows empty state)
   */
  async mockVectorDbApi(databases = []) {
    await this.page.route('**/api/v1/vectordb', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: databases }),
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
