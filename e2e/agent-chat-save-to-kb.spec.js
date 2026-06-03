// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL, discoverFirstProviderAndModel, createTestAgent } from './utils/api-helpers.js';
import { SaveToKbPage } from './pages/SaveToKbPage.js';

// ─── Shared state ────────────────────────────────────────────────────────────

test.describe('SaveToKnowledgeHub', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {{ id: string, name: string } | null} */
  let testAgent = null;
  /** @type {{ id: string, name: string, collection: string } | null} */
  let testHub = null;

  // ─── API helpers ─────────────────────────────────────────────────────────

  /**
   * @param {import('@playwright/test').APIRequestContext} request
   * @param {string} token
   * @param {string} name
   */
  async function createHubViaApi(request, token, name) {
    const collection = `e2e_save_kb_${Date.now()}`;
    const res = await request.post(`${BACKEND_BASE_URL}/api/v1/vectordb`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { name, description: 'E2E save-to-kb hub', provider: 'qdrant', collection },
    });
    if (!res.ok()) throw new Error(`Hub create failed ${res.status()}: ${await res.text()}`);
    const body = await res.json();
    return { id: body.data?.id ?? body.id, name, collection };
  }

  /**
   * @param {import('@playwright/test').APIRequestContext} request
   * @param {string} token
   * @param {string} id
   */
  async function deleteHubViaApi(request, token, id) {
    await request
      .delete(`${BACKEND_BASE_URL}/api/v1/vectordb/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .catch(() => {});
  }

  // ─── Setup / teardown ────────────────────────────────────────────────────

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(60000);
    const token = readAuthToken();
    if (!token) {
      console.warn('[save-to-kb] No auth token — all tests will skip');
      return;
    }
    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      const { provider, model } = await discoverFirstProviderAndModel(context, token);
      testAgent = await createTestAgent(context, token, {
        name: `E2E SaveToKB Agent ${Date.now()}`,
        description: 'Minimal agent for SaveToKB E2E tests.',
        provider,
        model,
        config: {
          system_prompt: 'You are a helpful assistant.',
          mcp_tools_enabled: false,
          tool_categories: [],
          quick_prompts: [],
          temperature: 0,
          vector_search_enabled: false,
          is_rag: false,
          max_tokens: 64,
        },
        status: 'active',
        visibility: 'private',
        max_iterations: 1,
        timeout: 60,
        retry_count: 0,
      });
      testHub = await createHubViaApi(
        context.request,
        token,
        `E2E SaveToKB Hub ${Date.now()}`
      );
    } finally {
      await context.close();
    }
  });

  test.afterAll(async ({ browser }) => {
    const token = readAuthToken();
    if (!token) return;
    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      if (testAgent?.id) {
        await context.request
          .delete(`${BACKEND_BASE_URL}/api/v1/agents/${testAgent.id}`, {
            headers: { Authorization: `Bearer ${token}` },
          })
          .catch(() => {});
      }
      if (testHub?.id) {
        await deleteHubViaApi(context.request, token, testHub.id);
      }
    } finally {
      await context.close();
    }
  });

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /** Navigate to the agent and start a fresh conversation. */
  async function openFreshChat(agentChatPage) {
    if (!testAgent?.id) {
      test.skip(true, 'No test agent — beforeAll setup failed');
      return false;
    }
    await agentChatPage.gotoAgent(testAgent.id);
    const newBtnVisible = await agentChatPage.newChatBtn.isVisible({ timeout: 3000 }).catch(() => false);
    if (newBtnVisible) await agentChatPage.newChatBtn.click();
    return true;
  }

  /**
   * Attach a small plaintext file via the hidden file input and wait for the
   * real upload API call to complete before returning.
   *
   * @param {import('@playwright/test').Page} page
   * @param {string} filename
   */
  async function attachFileAndWaitForUpload(page, filename = 'save-kb-test.txt') {
    const uploadDone = page.waitForResponse(
      (resp) => resp.url().includes('/files/upload') && resp.ok(),
      { timeout: 20000 }
    );
    await page.locator('input[type="file"]').first().setInputFiles({
      name: filename,
      mimeType: 'text/plain',
      buffer: Buffer.from('E2E save-to-kb test content'),
    });
    await uploadDone;
  }

  test.afterEach(async ({ page }) => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 1 — Section visibility
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('Section visibility', () => {
    test('section is absent when no files are uploaded', async ({ agentChatPage, page }) => {
      test.setTimeout(30000);
      if (!(await openFreshChat(agentChatPage))) return;

      const saveToKb = new SaveToKbPage(page);
      await expect(saveToKb.section).not.toBeAttached({ timeout: 3000 });
    });

    test('section appears after a file is attached', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;

      const saveToKb = new SaveToKbPage(page);
      await attachFileAndWaitForUpload(page);
      await expect(saveToKb.section).toBeAttached({ timeout: 5000 });
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 2 — Toggle behavior
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('Toggle behavior', () => {
    test('toggling switch ON shows hub selector trigger', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;

      const saveToKb = new SaveToKbPage(page);
      await attachFileAndWaitForUpload(page);
      await expect(saveToKb.section).toBeAttached({ timeout: 5000 });

      await saveToKb.toggle.click();
      await expect(saveToKb.hubTrigger).toBeVisible({ timeout: 5000 });
    });

    test('toggling switch ON and selecting files shows hub-selection reminder banner', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;

      const saveToKb = new SaveToKbPage(page);
      await attachFileAndWaitForUpload(page);
      await expect(saveToKb.section).toBeAttached({ timeout: 5000 });

      // The component renders an inline info banner (not a toast) when KB is enabled,
      // files are selected, but no hub has been chosen yet. Selecting files via the
      // "Select All" button triggers the banner.
      await saveToKb.toggle.click();
      await page.getByTestId('kb-select-all-files').click();
      // kb-select-all-files can fire before files reach 'uploaded'/'completed' status
      // if the button enables while files are still in an intermediate state. The hub
      // trigger is disabled exactly when fileCount === 0 — waiting for it to be enabled
      // confirms that Select All actually added files to selectedKbFileIds.
      await expect(page.getByTestId('save-to-kb-hub-trigger')).toBeEnabled({ timeout: 8000 });
      await expect(
        page.getByText(/select any existing hub or create one/i)
      ).toBeVisible({ timeout: 5000 });
    });

    test('toggling switch OFF hides hub selector', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;

      const saveToKb = new SaveToKbPage(page);
      await attachFileAndWaitForUpload(page);
      await expect(saveToKb.section).toBeAttached({ timeout: 5000 });

      await saveToKb.toggle.click();
      await expect(saveToKb.hubTrigger).toBeVisible({ timeout: 5000 });

      await saveToKb.toggle.click();
      await expect(saveToKb.hubTrigger).not.toBeAttached({ timeout: 5000 });
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 3 — Hub selector UI
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('Hub selector UI', () => {
    test('hub selector popover opens on trigger click', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;
      if (!testHub?.id) {
        test.skip(true, 'No test hub — beforeAll setup failed');
        return;
      }

      const saveToKb = new SaveToKbPage(page);
      await attachFileAndWaitForUpload(page);
      await expect(saveToKb.section).toBeAttached({ timeout: 5000 });
      await saveToKb.toggle.click();
      // Hub trigger is disabled while fileCount === 0 — select files via "Select All"
      // so the trigger becomes clickable. Wait for enabled to confirm files were added
      // to selectedKbFileIds (guards against the intermediate-upload-state race).
      await saveToKb.selectAllFiles.click();
      await expect(saveToKb.hubTrigger).toBeEnabled({ timeout: 8000 });

      await saveToKb.hubTrigger.click();
      await expect(saveToKb.hubSearch).toBeVisible({ timeout: 5000 });
    });

    test('hub list shows the pre-created test hub', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;
      if (!testHub?.id) {
        test.skip(true, 'No test hub — beforeAll setup failed');
        return;
      }

      const saveToKb = new SaveToKbPage(page);
      await attachFileAndWaitForUpload(page);
      await expect(saveToKb.section).toBeAttached({ timeout: 5000 });
      await saveToKb.toggle.click();
      await saveToKb.selectAllFiles.click();
      await expect(saveToKb.hubTrigger).toBeEnabled({ timeout: 8000 });
      await saveToKb.hubTrigger.click();
      await expect(saveToKb.hubSearch).toBeVisible({ timeout: 5000 });

      await expect(saveToKb.hubItem(testHub.id)).toBeAttached({ timeout: 5000 });
    });

    test('search filters the hub list', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;
      if (!testHub?.id) {
        test.skip(true, 'No test hub — beforeAll setup failed');
        return;
      }

      const saveToKb = new SaveToKbPage(page);
      await attachFileAndWaitForUpload(page);
      await expect(saveToKb.section).toBeAttached({ timeout: 5000 });
      await saveToKb.toggle.click();
      await saveToKb.selectAllFiles.click();
      await expect(saveToKb.hubTrigger).toBeEnabled({ timeout: 8000 });
      await saveToKb.hubTrigger.click();
      await expect(saveToKb.hubSearch).toBeVisible({ timeout: 5000 });

      // Non-matching search removes the hub
      await saveToKb.hubSearch.fill('xyzzy-no-match-e2e');
      await expect(saveToKb.hubItem(testHub.id)).not.toBeAttached({ timeout: 3000 });

      // Clearing search restores it
      await saveToKb.hubSearch.clear();
      await expect(saveToKb.hubItem(testHub.id)).toBeAttached({ timeout: 5000 });
    });

    test('selecting a hub updates the trigger label', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;
      if (!testHub?.id) {
        test.skip(true, 'No test hub — beforeAll setup failed');
        return;
      }

      const saveToKb = new SaveToKbPage(page);
      await attachFileAndWaitForUpload(page);
      await expect(saveToKb.section).toBeAttached({ timeout: 5000 });
      await saveToKb.toggle.click();
      await saveToKb.selectAllFiles.click();
      await expect(saveToKb.hubTrigger).toBeEnabled({ timeout: 8000 });
      await saveToKb.hubTrigger.click();
      await expect(saveToKb.hubItem(testHub.id)).toBeAttached({ timeout: 5000 });

      await saveToKb.hubItem(testHub.id).click();
      await expect(saveToKb.hubName).toContainText(testHub.name, { timeout: 5000 });
    });

    test('"Create new knowledge hub" reveals and cancels the creation form', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;
      if (!testHub?.id) {
        test.skip(true, 'No test hub — beforeAll setup failed');
        return;
      }

      const saveToKb = new SaveToKbPage(page);
      await attachFileAndWaitForUpload(page);
      await expect(saveToKb.section).toBeAttached({ timeout: 5000 });
      await saveToKb.toggle.click();
      await saveToKb.selectAllFiles.click();
      await expect(saveToKb.hubTrigger).toBeEnabled({ timeout: 8000 });
      await saveToKb.hubTrigger.click();
      await expect(saveToKb.createHubBtn).toBeVisible({ timeout: 5000 });

      await saveToKb.createHubBtn.click();
      await expect(saveToKb.hubNameInput).toBeVisible({ timeout: 3000 });

      await saveToKb.createCancel.click();
      await expect(saveToKb.hubNameInput).not.toBeAttached({ timeout: 3000 });
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 4 — Real save flow
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('Real save flow', () => {
    test('saving files to a hub posts to vectordb, shows success toast and resets toggle', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(120000);
      if (!(await openFreshChat(agentChatPage))) return;
      if (!testHub?.id) {
        test.skip(true, 'No test hub — beforeAll setup failed');
        return;
      }

      const saveToKb = new SaveToKbPage(page);
      const filename = 'kb-real.txt';

      // Attach a real file and wait for the upload API to complete
      await attachFileAndWaitForUpload(page, filename);
      await expect(saveToKb.section).toBeAttached({ timeout: 5000 });

      // Enable KB save → checkboxes appear on thumbnails
      await saveToKb.toggle.click();
      await expect(saveToKb.hubTrigger).toBeVisible({ timeout: 5000 });

      // Select the file thumbnail checkbox
      await expect(saveToKb.fileCheckbox(filename)).toBeVisible({ timeout: 5000 });
      await saveToKb.fileCheckbox(filename).click();
      await expect(saveToKb.fileCount).toContainText('1 file', { timeout: 3000 });

      // Select the test hub
      await saveToKb.hubTrigger.click();
      await expect(saveToKb.hubItem(testHub.id)).toBeAttached({ timeout: 5000 });
      await saveToKb.hubItem(testHub.id).click();
      await expect(saveToKb.hubName).toContainText(testHub.name, { timeout: 3000 });

      // Send message — kbSectionRef.current?.save() fires immediately on send
      await agentChatPage.sendMessage('save test');

      // KB save fires before LLM responds — assert the specific success toast text
      // (cannot match the trigger button which only shows the hub name without "Saved ... to")
      await expect(page.getByText(/Saved \d+ files? to/i)).toBeVisible({ timeout: 15000 });

      // Wait for the LLM stream to complete
      await agentChatPage.waitForResponse();

      // After send completes, clearUploadedFiles empties the file list → section unmounts.
      // A missing section is the correct end-state for a completed save-and-send flow.
      await expect(saveToKb.section).not.toBeAttached({ timeout: 10000 });
    });
  });
});
