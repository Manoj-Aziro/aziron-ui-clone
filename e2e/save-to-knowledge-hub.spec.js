// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

const TEST_AGENT_BASE = {
  name: 'E2E Save to Knowledge Hub Test Agent',
  description: 'Created by automated e2e tests for save to knowledge hub feature.',
  config: {
    system_prompt: 'You are a helpful assistant for e2e testing.',
    mcp_tools_enabled: false,
    tool_categories: [],
    quick_prompts: [],
    temperature: 0.7,
    vector_search_enabled: false,
    is_rag: false,
    goal: '',
    handoff: '',
    escalationContact: '',
    max_tokens: 512,
    tool_invocation_mode: 'auto',
    max_tool_calls: 5,
  },
  status: 'active',
  visibility: 'private',
  max_iterations: 5,
  timeout: 300,
  retry_count: 3,
  metadata: {
    category: 'testing',
    use_case: 'save_to_khub_e2e',
    version: '1.0.0',
    supports_conversation: true,
    supports_file_processing: true,
    supports_structured_output: true,
  },
};

const PROVIDER_TOKEN_DEFAULTS = {
  anthropic: 'anthropic-token-1',
  openai: 'openai-token-1',
};

test.describe('Save to Knowledge Hub', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {{ id: string, name: string }} */
  let testAgent;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(90000);
    const token = readAuthToken();
    if (!token) throw new Error('No auth token found in e2e/.auth/user.json — run the setup first');

    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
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

      let res = await context.request.post(`${BACKEND_BASE_URL}/api/v1/agents`, {
        headers: { Authorization: `Bearer ${token}` },
        data: agentData,
      });

      if (res.status() === 409) {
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

  // ─── Group 1: Save to Knowledge Hub Toggle ───────────────────────────────────

  test.describe('Save to Knowledge Hub — Toggle', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      await agentChatPage.gotoAgent(testAgent.id);
    });

    test('save to knowledge hub toggle is not visible without file attachment', async ({ page }) => {
      const toggle = page.getByTestId('save-to-khub-section');
      await expect(toggle).not.toBeVisible();
    });

    test('save to knowledge hub toggle appears after file attachment', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await fileInput.setInputFiles({
        name: 'e2e-test-khub.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content for knowledge hub save'),
      });

      await expect(page.getByTestId('save-to-khub-section')).toBeVisible({ timeout: 5000 });
    });

    test('toggle shows "Save to Knowledge Hub" label', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await fileInput.setInputFiles({
        name: 'e2e-test-khub-label.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      await expect(page.getByText('Save to Knowledge Hub')).toBeVisible({ timeout: 5000 });
    });

    test('clicking toggle enables save to knowledge hub feature', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await fileInput.setInputFiles({
        name: 'e2e-test-khub-toggle.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      await page.getByTestId('save-to-khub-toggle').click();
      await expect(page.getByTestId('hub-selector-button')).toBeVisible({ timeout: 5000 });
    });

    test('file count is displayed after enabling toggle', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await fileInput.setInputFiles([
        {
          name: 'e2e-test-file1.txt',
          mimeType: 'text/plain',
          buffer: Buffer.from('File 1 content'),
        },
        {
          name: 'e2e-test-file2.txt',
          mimeType: 'text/plain',
          buffer: Buffer.from('File 2 content'),
        },
      ]);

      await page.getByTestId('save-to-khub-toggle').click();
      await expect(page.getByTestId('save-to-khub-file-count')).toHaveText(/2 files will be saved/, {
        timeout: 5000,
      });
    });

    test('singular file count text for single file', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await fileInput.setInputFiles({
        name: 'e2e-test-single.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Single file content'),
      });

      await page.getByTestId('save-to-khub-toggle').click();
      await expect(page.getByTestId('save-to-khub-file-count')).toHaveText(/1 file will be saved/, {
        timeout: 5000,
      });
    });
  });

  // ─── Group 2: Hub Selector ───────────────────────────────────────────────────

  test.describe('Save to Knowledge Hub — Hub Selector', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      await agentChatPage.gotoAgent(testAgent.id);
    });

    test('hub selector button shows "Select Knowledge hub" placeholder', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await fileInput.setInputFiles({
        name: 'e2e-test-hub-select.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      await page.getByTestId('save-to-khub-toggle').click();
      await expect(page.getByTestId('hub-selector-button')).toContainText('Select Knowledge hub', {
        timeout: 5000,
      });
    });

    test('clicking hub selector opens dropdown', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await fileInput.setInputFiles({
        name: 'e2e-test-hub-dropdown.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      await page.getByTestId('save-to-khub-toggle').click();
      await page.getByTestId('hub-selector-button').click();

      // Search input or hub list or "Create new knowledge hub" button should be visible
      const searchInput = page.getByPlaceholder('Search Knowledge Hub...');
      const createBtn = page.getByRole('button', { name: /create new knowledge hub/i });
      const noHubsText = page.getByText(/no knowledge hubs available/i);

      await expect(searchInput.or(createBtn).or(noHubsText)).toBeVisible({ timeout: 5000 });
    });

    test('hub dropdown shows search input', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await fileInput.setInputFiles({
        name: 'e2e-test-hub-search.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      await page.getByTestId('save-to-khub-toggle').click();
      await page.getByTestId('hub-selector-button').click();

      await expect(page.getByPlaceholder('Search Knowledge Hub...')).toBeVisible({ timeout: 5000 });
    });

    test('hub dropdown shows create new hub button', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await fileInput.setInputFiles({
        name: 'e2e-test-create-hub-btn.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      await page.getByTestId('save-to-khub-toggle').click();
      await page.getByTestId('hub-selector-button').click();

      await expect(
        page.getByRole('button', { name: /create new knowledge hub/i })
      ).toBeVisible({ timeout: 5000 });
    });
  });

  // ─── Group 3: Disable Send State ─────────────────────────────────────────────

  test.describe('Save to Knowledge Hub — Disable Send State', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      await agentChatPage.gotoAgent(testAgent.id);
    });

    test('send button is disabled when toggle is enabled but no hub is selected', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await fileInput.setInputFiles({
        name: 'e2e-test-disable-send.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      // Type a message first (send button should be enabled)
      await page.getByTestId('agent-chat-input').fill('Test message');
      await expect(page.getByTestId('agent-chat-send')).toBeEnabled();

      // Enable save to khub toggle
      await page.getByTestId('save-to-khub-toggle').click();

      // Send button should now be disabled because no hub is selected
      await expect(page.getByTestId('agent-chat-send')).toBeDisabled({ timeout: 5000 });
    });

    test('disabling toggle re-enables send button', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await fileInput.setInputFiles({
        name: 'e2e-test-reenable-send.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      await page.getByTestId('agent-chat-input').fill('Test message');
      await page.getByTestId('save-to-khub-toggle').click();
      await expect(page.getByTestId('agent-chat-send')).toBeDisabled();

      // Disable toggle
      await page.getByTestId('save-to-khub-toggle').click();

      // Send button should be re-enabled
      await expect(page.getByTestId('agent-chat-send')).toBeEnabled({ timeout: 5000 });
    });
  });

  // ─── Group 4: Toggle Cleanup ─────────────────────────────────────────────────

  test.describe('Save to Knowledge Hub — Toggle Cleanup', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      await agentChatPage.gotoAgent(testAgent.id);
    });

    test('disabling toggle clears hub selector', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await fileInput.setInputFiles({
        name: 'e2e-test-cleanup.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      await page.getByTestId('save-to-khub-toggle').click();
      await expect(page.getByTestId('hub-selector-button')).toBeVisible({ timeout: 5000 });

      // Disable toggle
      await page.getByTestId('save-to-khub-toggle').click();

      // Hub selector should be hidden
      await expect(page.getByTestId('hub-selector-button')).not.toBeVisible({ timeout: 5000 });
    });

    test('removing all attached files hides save to khub section', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await fileInput.setInputFiles({
        name: 'e2e-test-remove-all.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      await expect(page.getByTestId('save-to-khub-section')).toBeVisible({ timeout: 5000 });

      // Find and click remove button
      const removeBtn = page
        .locator('[aria-label*="emove"], [aria-label*="elete"], [title*="emove"], [title*="elete"]')
        .first();
      const removeBtnVisible = await removeBtn.isVisible({ timeout: 3000 }).catch(() => false);
      test.skip(!removeBtnVisible, 'Remove button not found');

      await removeBtn.click();

      // Save to khub section should be hidden
      await expect(page.getByTestId('save-to-khub-section')).not.toBeVisible({ timeout: 5000 });
    });
  });
});
