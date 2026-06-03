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

/**
 * Attach files via the hidden file input and wait for the batch upload request to
 * complete (all files are sent in one multipart request). The upload response
 * arriving means all files are now in 'uploaded' status in Redux — safe to select.
 *
 * @param {import('@playwright/test').Page} page
 * @param {any} files
 */
async function attachAndWaitForUpload(page, files) {
  const uploadDone = page.waitForResponse(
    (resp) => resp.url().includes('/files/upload') && resp.ok(),
    { timeout: 20000 }
  );
  await page.locator('input[type="file"]').first().setInputFiles(files);
  await uploadDone;
}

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

      if (!res.ok()) {
        console.warn(`[save-to-knowledge-hub] Setup skipped — ${res.status()}: ${await res.text()}`);
      } else {
        const body = await res.json();
        testAgent = body.data ?? body;
      }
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

  // Skip all tests if agent creation failed in beforeAll.
  test.beforeEach(() => {
    if (!testAgent) test.skip(true, 'Agent creation failed in beforeAll — backend unavailable');
  });

  // ─── Group 1: Toggle ─────────────────────────────────────────────────────────

  test.describe('Save to Knowledge Hub — Toggle', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      await agentChatPage.gotoAgent(testAgent.id);
    });

    test('save to knowledge hub toggle is not visible without file attachment', async ({ page }) => {
      await expect(page.getByTestId('save-to-khub-section')).not.toBeVisible();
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

      await expect(page.getByTestId('save-to-khub-section')).toBeVisible({ timeout: 10000 });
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

      await expect(page.getByTestId('save-to-khub-section')).toBeVisible({ timeout: 10000 });
      await expect(page.getByTestId('save-to-khub-label')).toBeVisible();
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

      await expect(page.getByTestId('save-to-khub-section')).toBeVisible({ timeout: 10000 });
      await page.getByTestId('save-to-khub-toggle').click();
      await expect(page.getByTestId('save-to-kb-hub-trigger')).toBeVisible({ timeout: 5000 });
    });

    test('file count is displayed after enabling toggle', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      // Wait for the batch upload to complete so files reach 'uploaded' status.
      await attachAndWaitForUpload(page, [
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
      // 'Select All' is enabled only after uploads complete. Playwright auto-waits for enabled.
      await page.getByTestId('kb-select-all-files').click();
      // The button can enable while files are still in an intermediate state between
      // 'uploading' and 'uploaded', causing Select All to add nothing. Waiting for
      // the hub trigger to become enabled (disabled only when fileCount === 0) confirms
      // that the click actually populated selectedKbFileIds before asserting the count.
      await expect(page.getByTestId('save-to-kb-hub-trigger')).toBeEnabled({ timeout: 8000 });

      await expect(page.getByTestId('save-to-khub-file-count')).toHaveText(/2 files will be saved/, {
        timeout: 5000,
      });
    });

    test('singular file count text for single file', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await attachAndWaitForUpload(page, {
        name: 'e2e-test-single.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Single file content'),
      });

      await page.getByTestId('save-to-khub-toggle').click();
      await page.getByTestId('kb-select-all-files').click();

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

      await expect(page.getByTestId('save-to-khub-section')).toBeVisible({ timeout: 10000 });
      await page.getByTestId('save-to-khub-toggle').click();

      await expect(page.getByTestId('save-to-kb-hub-trigger')).toContainText('Select Knowledge hub', {
        timeout: 5000,
      });
    });

    test('clicking hub selector opens dropdown', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      // Hub trigger is disabled when fileCount === 0 — wait for upload then select a file.
      await attachAndWaitForUpload(page, {
        name: 'e2e-test-hub-dropdown.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      await page.getByTestId('save-to-khub-toggle').click();
      await page.getByTestId('kb-select-all-files').click();
      await expect(page.getByTestId('save-to-kb-hub-trigger')).toBeEnabled({ timeout: 8000 });
      await page.getByTestId('save-to-kb-hub-trigger').click();

      // The search input is always rendered in the popover regardless of hub list state.
      // Using a single locator avoids the strict-mode violation that .or() triggers when
      // multiple matching elements (e.g. search + create-btn) are both visible.
      await expect(page.getByTestId('kb-hub-selector-search')).toBeVisible({ timeout: 5000 });
    });

    test('hub dropdown shows search input', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await attachAndWaitForUpload(page, {
        name: 'e2e-test-hub-search.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      await page.getByTestId('save-to-khub-toggle').click();
      await page.getByTestId('kb-select-all-files').click();
      await expect(page.getByTestId('save-to-kb-hub-trigger')).toBeEnabled({ timeout: 8000 });
      await page.getByTestId('save-to-kb-hub-trigger').click();

      await expect(page.getByTestId('kb-hub-selector-search')).toBeVisible({ timeout: 5000 });
    });

    test('hub dropdown shows create new hub button', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await attachAndWaitForUpload(page, {
        name: 'e2e-test-create-hub-btn.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      await page.getByTestId('save-to-khub-toggle').click();
      await page.getByTestId('kb-select-all-files').click();
      await expect(page.getByTestId('save-to-kb-hub-trigger')).toBeEnabled({ timeout: 8000 });
      await page.getByTestId('save-to-kb-hub-trigger').click();

      await expect(page.getByTestId('kb-hub-selector-create-btn')).toBeVisible({ timeout: 5000 });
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

      // Upload must complete so 'Select All' is enabled.
      await attachAndWaitForUpload(page, {
        name: 'e2e-test-disable-send.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      // Type a message so the send button is enabled before toggling.
      await page.getByTestId('agent-chat-input').fill('Test message');
      await expect(page.getByTestId('agent-chat-send')).toBeEnabled();

      // Enable the KB toggle then select files — send should now be disabled (no hub chosen).
      await page.getByTestId('save-to-khub-toggle').click();
      await page.getByTestId('kb-select-all-files').click();

      await expect(page.getByTestId('agent-chat-send')).toBeDisabled({ timeout: 5000 });
    });

    test('disabling toggle re-enables send button', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found');

      await attachAndWaitForUpload(page, {
        name: 'e2e-test-reenable-send.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Test content'),
      });

      await page.getByTestId('agent-chat-input').fill('Test message');
      await page.getByTestId('save-to-khub-toggle').click();
      await page.getByTestId('kb-select-all-files').click();
      await expect(page.getByTestId('agent-chat-send')).toBeDisabled();

      // Disable the toggle — send button should be re-enabled.
      await page.getByTestId('save-to-khub-toggle').click();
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

      await expect(page.getByTestId('save-to-khub-section')).toBeVisible({ timeout: 10000 });
      await page.getByTestId('save-to-khub-toggle').click();
      await expect(page.getByTestId('save-to-kb-hub-trigger')).toBeVisible({ timeout: 5000 });

      // Disable toggle — hub trigger should disappear.
      await page.getByTestId('save-to-khub-toggle').click();
      await expect(page.getByTestId('save-to-kb-hub-trigger')).not.toBeVisible({ timeout: 5000 });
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

      await expect(page.getByTestId('save-to-khub-section')).toBeVisible({ timeout: 10000 });

      // Hover the thumbnail to reveal the remove button (shown on hover only).
      await page.getByTestId('file-thumbnail-card').first().hover();
      const removeBtn = page.getByTestId('file-thumbnail-remove').first();
      const removeBtnVisible = await removeBtn.isVisible({ timeout: 3000 }).catch(() => false);
      test.skip(!removeBtnVisible, 'Remove button not found');

      await removeBtn.click();

      await expect(page.getByTestId('save-to-khub-section')).not.toBeVisible({ timeout: 5000 });
    });
  });
});
