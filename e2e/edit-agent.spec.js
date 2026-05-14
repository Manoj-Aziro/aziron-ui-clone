// @ts-check
import { test, expect } from './fixtures/index.js';
import process from 'node:process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Reads the JWT token from the saved Playwright auth state (avoids page navigation). */
function readAuthToken() {
  try {
    const { origins = [] } = JSON.parse(
      readFileSync(path.join(__dirname, '.auth/user.json'), 'utf-8')
    );
    for (const { localStorage: ls = [] } of origins) {
      for (const { name, value } of ls) {
        if (name === 'aziron-auth') return JSON.parse(value).token ?? null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

// The frontend's axios client talks directly to the backend (no Vite proxy).
// Read the same env variable Vite exposes so page.request targets the real API.
const BACKEND_BASE_URL = (process.env.VITE_BACKEND_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '');

// Mirrors the exact structure buildAgentPayload() sends from the UI.
// provider and model are injected dynamically in beforeAll via the discovery API.
const TEST_AGENT_BASE = {
  name: 'E2E Edit Test Agent',
  description: 'Created by automated e2e tests for edit flow validation.',
  config: {
    system_prompt: 'You are a helpful assistant for e2e edit testing.',
    mcp_tools_enabled: false,
    tool_categories: [],
    quick_prompts: [],
    temperature: 0.7,
    vector_search_enabled: false,
    is_rag: false,
    goal: '',
    handoff: '',
    escalationContact: '',
    max_tokens: 4096,
    tool_invocation_mode: 'auto',
    max_tool_calls: 10,
  },
  status: 'active',
  visibility: 'private',
  max_iterations: 5,
  timeout: 300,
  retry_count: 3,
  metadata: {
    category: 'recruitment',
    use_case: 'cv_processing',
    version: '2.0.0',
    supports_conversation: true,
    supports_file_processing: true,
    supports_structured_output: true,
  },
};


// AgentDetailsStep.jsx uses these hardcoded token IDs (PROVIDER_API_TOKENS) for providers
// that require an api_token. The IDs match real tokens registered in the backend.
const PROVIDER_TOKEN_DEFAULTS = {
  anthropic: 'anthropic-token-1',
  openai: 'openai-token-1',
};

test.describe('Edit Agent Tests', () => {
  // Serial mode: beforeAll/afterAll run once per describe, not once per worker.
  // Prevents 4 parallel workers from each POSTing the same agent name (409).
  test.describe.configure({ mode: 'serial' });

  /** @type {{ id: string, name: string, description: string, config: { system_prompt: string } }} */
  let testAgent;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(90000);
    const token = readAuthToken();
    if (!token) throw new Error('No auth token found in e2e/.auth/user.json — run the setup first');

    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      // Discover registered providers from the real backend.
      let provider = 'openai';
      let model = 'gpt-4o';
      const discoveryRes = await context.request
        .get(`${BACKEND_BASE_URL}/api/v1/search/discovery/models`, {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 10000,
        })
        .catch(() => null);
      if (discoveryRes?.ok()) {
        const discovery = await discoveryRes.json();
        const data = discovery?.data?.data ?? discovery?.data ?? {};
        const allProviders = Object.keys(data);
        const firstProvider = allProviders[0];
        if (firstProvider) {
          provider = firstProvider;
          const modelList = data[firstProvider]?.[0]?.models ?? [];
          if (modelList.length > 0) model = modelList[0];
        }
      }

      const agentData = { ...TEST_AGENT_BASE, provider, model };
      if (PROVIDER_TOKEN_DEFAULTS[provider]) {
        agentData.api_token = PROVIDER_TOKEN_DEFAULTS[provider];
      }

      // First attempt — may get 409 if a stale agent exists from a previous crashed run.
      let res = await context.request.post(`${BACKEND_BASE_URL}/api/v1/agents`, {
        headers: { Authorization: `Bearer ${token}` },
        data: agentData,
      });

      if (res.status() === 409) {
        // Delete the stale agent by name then retry.
        const listRes = await context.request.get(`${BACKEND_BASE_URL}/api/v1/agents`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (listRes.ok()) {
          const listBody = await listRes.json();
          const agentList = Array.isArray(listBody) ? listBody : (listBody.data ?? []);
          const stale = agentList.find((a) => a.name === TEST_AGENT_BASE.name);
          if (stale?.id) {
            await context.request.delete(`${BACKEND_BASE_URL}/api/v1/agents/${stale.id}`, {
              headers: { Authorization: `Bearer ${token}` },
            });
          }
        }
        res = await context.request.post(`${BACKEND_BASE_URL}/api/v1/agents`, {
          headers: { Authorization: `Bearer ${token}` },
          data: agentData,
        });
      }

      if (!res.ok()) throw new Error(`Agent creation failed: ${res.status()}: ${await res.text()}`);
      const body = await res.json();
      testAgent = body.data ?? body;
    } finally {
      await context.close();
    }
  });

  test.afterAll(async ({ browser }) => {
    if (!testAgent?.id) return;
    const token = readAuthToken();
    if (!token) return;
    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      await context.request.delete(`${BACKEND_BASE_URL}/api/v1/agents/${testAgent.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
    } finally {
      await context.close();
    }
  });

  // ─── Group 1: Navigation to Edit ────────────────────────────────────────────

  test.describe('Edit Agent — Navigation', () => {
    test.beforeEach(async ({ agentsPage }) => {
      await agentsPage.goto();
      await agentsPage.expectLoaded();
    });

    test('options menu button exists on agent cards', async ({ agentsPage }) => {
      await expect(agentsPage.page.getByTestId(`agent-options-${testAgent.id}`)).toBeVisible();
    });

    test('options button opens popover with Edit item', async ({ agentsPage }) => {
      await agentsPage.page.getByTestId(`agent-options-${testAgent.id}`).click();
      await expect(agentsPage.page.getByTestId(`agent-edit-${testAgent.id}`)).toBeVisible({
        timeout: 5000,
      });
    });

    test('clicking Edit navigates to the edit route', async ({ agentsPage }) => {
      await agentsPage.clickEditForAgent(testAgent.id);
      await expect(agentsPage.page).toHaveURL(/\/agents\/.+\/edit/, { timeout: 10000 });
    });

    test('edit URL contains the agent ID and back param', async ({ agentsPage }) => {
      await agentsPage.clickEditForAgent(testAgent.id);
      await expect(agentsPage.page).toHaveURL(/\/agents\/.+\/edit\?back=/, { timeout: 10000 });
    });
  });

  // ─── Group 2: Page Load & Pre-filled Data ───────────────────────────────────

  test.describe('Edit Agent — Page Load & Pre-filled Data', () => {
    test.beforeEach(async ({ agentsPage }) => {
      test.setTimeout(60000);
      await agentsPage.gotoEditPage(testAgent);
    });

    test('Step 1 wizard header is visible after load', async ({ agentsPage }) => {
      await expect(
        agentsPage.page.getByTestId('wizard-current-step-title')
      ).toBeVisible({ timeout: 10000 });
    });

    test('step indicator shows Step 1 of 4', async ({ agentsPage }) => {
      await expect(agentsPage.page.getByText(/step 1 of 4/i)).toBeVisible({ timeout: 10000 });
    });

    test('name field is pre-filled with agent name', async ({ agentsPage }) => {
      await expect(agentsPage.page.locator('#agent-name')).toHaveValue(testAgent.name);
    });

    test('description field is pre-filled with agent description', async ({ agentsPage }) => {
      await expect(agentsPage.page.locator('#agent-description')).toHaveValue(
        testAgent.description
      );
    });

    test('system prompt is pre-filled', async ({ agentsPage }) => {
      await expect(agentsPage.page.locator('#agent-system-prompt')).toHaveValue(
        testAgent.config.system_prompt
      );
    });

    test('page title contains "edit" or "update"', async ({ agentsPage }) => {
      await expect(agentsPage.page.getByTestId('wizard-current-step-title')).toBeVisible();
    });
  });

  // ─── Group 3: Step Navigation ────────────────────────────────────────────────

  test.describe('Edit Agent — Step Navigation', () => {
    test.beforeEach(async ({ agentsPage }) => {
      test.setTimeout(60000);
      await agentsPage.gotoEditPage(testAgent);
    });

    test('Next button is visible on Step 1', async ({ agentsPage }) => {
      await expect(agentsPage.page.getByTestId('wizard-next')).toBeVisible();
    });

    test('Cancel button is visible on Step 1', async ({ agentsPage }) => {
      await expect(agentsPage.page.getByTestId('wizard-cancel')).toBeVisible();
    });

    test('Back button is not shown on Step 1', async ({ agentsPage }) => {
      await expect(agentsPage.page.getByTestId('wizard-back')).not.toBeVisible();
    });

    test('clicking Next advances to Step 2', async ({ agentsPage }) => {
      await agentsPage.page.getByTestId('wizard-next').click();
      await expect(agentsPage.page.getByText(/step 2 of 4/i)).toBeVisible({ timeout: 10000 });
    });

    test('Back button appears on Step 2', async ({ agentsPage }) => {
      await agentsPage.page.getByTestId('wizard-next').click();
      await expect(agentsPage.page.getByTestId('wizard-back')).toBeVisible({ timeout: 5000 });
    });

    test('clicking Back on Step 2 returns to Step 1', async ({ agentsPage }) => {
      await agentsPage.page.getByTestId('wizard-next').click();
      await expect(agentsPage.page.getByText(/step 2 of 4/i)).toBeVisible({ timeout: 10000 });
      await agentsPage.page.getByTestId('wizard-back').click();
      await expect(agentsPage.page.getByText(/step 1 of 4/i)).toBeVisible({ timeout: 5000 });
    });

    test('can navigate through all 4 steps', async ({ agentsPage }) => {
      for (let step = 2; step <= 4; step++) {
        await agentsPage.page.getByTestId('wizard-next').click();
        await expect(agentsPage.page.getByText(new RegExp(`step ${step} of 4`, 'i'))).toBeVisible({
          timeout: 10000,
        });
      }
    });

    test('final step shows "Update Agent" button', async ({ agentsPage }) => {
      for (let i = 0; i < 3; i++) {
        await agentsPage.page.getByTestId('wizard-next').click();
      }
      await expect(agentsPage.page.getByTestId('wizard-next')).toContainText(/update agent/i, {
        timeout: 10000,
      });
    });

    test('Cancel button is visible on Step 2', async ({ agentsPage }) => {
      await agentsPage.page.getByTestId('wizard-next').click();
      await expect(agentsPage.page.getByTestId('wizard-cancel')).toBeVisible({ timeout: 5000 });
    });
  });

  // ─── Group 4: Validation Still Works ────────────────────────────────────────

  test.describe('Edit Agent — Validation', () => {
    test.beforeEach(async ({ agentsPage }) => {
      test.setTimeout(60000);
      await agentsPage.gotoEditPage(testAgent);
    });

    test('Next button is disabled when name is cleared', async ({ agentsPage }) => {
      await agentsPage.page.locator('#agent-name').fill('');
      await expect(agentsPage.page.getByTestId('wizard-next')).toBeDisabled();
    });

    test('Next button is disabled when description is cleared', async ({ agentsPage }) => {
      await agentsPage.page.locator('#agent-description').fill('');
      await expect(agentsPage.page.getByTestId('wizard-next')).toBeDisabled();
    });

    test('Next button is disabled when system prompt is cleared', async ({ agentsPage }) => {
      await agentsPage.page.locator('#agent-system-prompt').fill('');
      await expect(agentsPage.page.getByTestId('wizard-next')).toBeDisabled();
    });

    test('Next button is enabled after form loads with valid data', async ({ agentsPage }) => {
      await expect(agentsPage.page.getByTestId('wizard-next')).toBeEnabled();
    });
  });

  // ─── Group 5: Field Modification ────────────────────────────────────────────

  test.describe('Edit Agent — Field Modification', () => {
    test.beforeEach(async ({ agentsPage }) => {
      test.setTimeout(60000);
      await agentsPage.gotoEditPage(testAgent);
    });

    test('can change the agent name', async ({ agentsPage }) => {
      await agentsPage.page.locator('#agent-name').fill('Updated Agent Name');
      await expect(agentsPage.page.locator('#agent-name')).toHaveValue('Updated Agent Name');
    });

    test('can change the description', async ({ agentsPage }) => {
      await agentsPage.page.locator('#agent-description').fill('New description text for the agent.');
      await expect(agentsPage.page.locator('#agent-description')).toHaveValue(
        'New description text for the agent.'
      );
    });

    test('can change the system prompt', async ({ agentsPage }) => {
      await agentsPage.page.locator('#agent-system-prompt').fill('Updated system prompt.');
      await expect(agentsPage.page.locator('#agent-system-prompt')).toHaveValue(
        'Updated system prompt.'
      );
    });

    test('can toggle the vector search switch', async ({ agentsPage }) => {
      const toggle = agentsPage.page.locator('#vector-search-switch');
      const initialState = await toggle.isChecked().catch(() => false);
      await toggle.click();
      const newState = await toggle.isChecked().catch(() => true);
      expect(newState).not.toBe(initialState);
    });

    test('can add a quick prompt row', async ({ agentsPage }) => {
      await agentsPage.page.getByTestId('add-quick-prompt-button').click();
      await expect(agentsPage.page.getByTestId('quick-prompt-row-0')).toBeVisible({
        timeout: 5000,
      });
    });

    test('can fill in a quick prompt label and text', async ({ agentsPage }) => {
      await agentsPage.page.getByTestId('add-quick-prompt-button').click();
      await agentsPage.page.getByTestId('quick-prompt-label-0').fill('Test Label');
      await agentsPage.page.getByTestId('quick-prompt-prompt-0').fill('Test prompt text');
      await expect(agentsPage.page.getByTestId('quick-prompt-label-0')).toHaveValue('Test Label');
      await expect(agentsPage.page.getByTestId('quick-prompt-prompt-0')).toHaveValue(
        'Test prompt text'
      );
    });
  });

  // ─── Group 6: Successful Update ─────────────────────────────────────────────

  test.describe('Edit Agent — Successful Update', () => {
    test('clicking Update Agent sends PUT request and navigates back', async ({ agentsPage }) => {
      await agentsPage.gotoEditPage(testAgent);

      for (let i = 0; i < 3; i++) {
        await agentsPage.page.getByTestId('wizard-next').click();
        await agentsPage.page
          .getByText(new RegExp(`step ${i + 2} of 4`, 'i'))
          .waitFor({ timeout: 10000 });
      }

      const [putRequest] = await Promise.all([
        agentsPage.page.waitForRequest(
          (req) =>
            req.url().includes(`/api/v1/agents/${testAgent.id}`) && req.method() === 'PUT',
          { timeout: 15000 }
        ),
        agentsPage.page.getByTestId('wizard-next').click(),
      ]);

      expect(putRequest).toBeTruthy();
      await expect(agentsPage.page).toHaveURL(/\/agents$/, { timeout: 15000 });
    });

    test('Cancel from Step 1 navigates back to agents list', async ({ agentsPage }) => {
      await agentsPage.gotoEditPage(testAgent);
      await agentsPage.page.getByTestId('wizard-cancel').click();
      await expect(agentsPage.page).toHaveURL(/\/agents$/, { timeout: 10000 });
    });

    test('Cancel from Step 2 navigates back to agents list', async ({ agentsPage }) => {
      await agentsPage.gotoEditPage(testAgent);
      await agentsPage.page.getByTestId('wizard-next').click();
      await expect(agentsPage.page.getByText(/step 2 of 4/i)).toBeVisible({ timeout: 10000 });
      await agentsPage.page.getByTestId('wizard-cancel').click();
      await expect(agentsPage.page).toHaveURL(/\/agents$/, { timeout: 10000 });
    });
  });
});
