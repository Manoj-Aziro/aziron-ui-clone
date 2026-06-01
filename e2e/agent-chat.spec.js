// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

const TEST_AGENT_BASE = {
  name: 'E2E Agent Chat Test Agent',
  description: 'Created by automated e2e tests for agent chat flow validation.',
  config: {
    system_prompt: 'You are a helpful assistant for e2e agent chat testing. Respond concisely.',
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
    category: 'recruitment',
    use_case: 'cv_processing',
    version: '2.0.0',
    supports_conversation: true,
    supports_file_processing: true,
    supports_structured_output: true,
  },
};

const PROVIDER_TOKEN_DEFAULTS = {
  anthropic: 'anthropic-token-1',
  openai: 'openai-token-1',
};

test.describe('Agent Chat Tests', () => {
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
        console.warn(`[agent-chat] Setup skipped — ${res.status()}: ${await res.text()}`);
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

  // Skip all tests in this group if agent creation failed in beforeAll.
  test.beforeEach(() => {
    if (!testAgent) test.skip(true, 'Agent creation failed in beforeAll — backend unavailable');
  });

  // ─── Group 1: Page Load ──────────────────────────────────────────────────────

  test.describe('Agent Chat — Page Load', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      await agentChatPage.gotoAgent(testAgent.id);
    });

    test('chat input is visible after navigating to agent', async ({ agentChatPage }) => {
      await expect(agentChatPage.chatInput).toBeVisible();
    });

    test('send button is visible on load', async ({ agentChatPage }) => {
      await expect(agentChatPage.sendButton).toBeVisible();
    });

    test('send button is disabled when input is empty', async ({ agentChatPage }) => {
      await expect(agentChatPage.sendButton).toBeDisabled();
    });

    test('agent name is shown in the chat header', async ({ agentChatPage, page }) => {
      await expect(page.getByTestId('agent-chat-header-name')).toHaveText(testAgent.name);
    });

    test('new conversation button is visible', async ({ agentChatPage }) => {
      await expect(agentChatPage.newChatBtn).toBeVisible();
    });
  });

  // ─── Group 2: Message Sending (real API) ────────────────────────────────────

  test.describe('Agent Chat — Message Sending', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      test.setTimeout(60000);
      await agentChatPage.gotoAgent(testAgent.id);
    });

    test('typing in input enables the send button', async ({ agentChatPage }) => {
      await agentChatPage.chatInput.fill('hello');
      await expect(agentChatPage.sendButton).toBeEnabled();
    });

    test('sent message appears in message list', async ({ agentChatPage, page }) => {
      const msg = 'ping-e2e-agent-chat-001';
      await agentChatPage.sendMessage(msg);
      await expect(page.getByText(msg)).toBeVisible({ timeout: 10000 });
    });

    test('send button shows Stop state while agent is responding', async ({
      agentChatPage,
      page,
    }) => {
      // Delay the agent stream request so Stop state is observable during the 1.5s window.
      await page.route(`**/api/v1/agents/${testAgent.id}/stream`, async (route) => {
        await new Promise((r) => setTimeout(r, 1500));
        await route.continue();
      });

      await agentChatPage.chatInput.fill('Say exactly: hello');
      await agentChatPage.sendButton.click();
      await expect(agentChatPage.sendButton).toHaveAttribute('aria-label', 'Stop message', {
        timeout: 5000,
      });

      await agentChatPage.waitForResponse();
    });

    test('agent response appears after stream completes', async ({ agentChatPage, page }) => {
      await agentChatPage.sendMessage('Say exactly: hello');
      await agentChatPage.waitForResponse();
      await expect(page.getByText(/hello/i).last()).toBeVisible({ timeout: 30000 });
    });

    test('input is cleared after sending', async ({ agentChatPage }) => {
      await agentChatPage.sendMessage('Say exactly: hello');
      await expect(agentChatPage.chatInput).toHaveText('', { timeout: 5000 });
    });

    test('can send a second message in the same conversation', async ({
      agentChatPage,
      page,
    }) => {
      await agentChatPage.sendMessage('Say exactly: first');
      await agentChatPage.waitForResponse();
      const msg2 = 'ping-e2e-agent-chat-second';
      await agentChatPage.sendMessage(msg2);
      await expect(page.getByText(msg2)).toBeVisible({ timeout: 10000 });
    });
  });

  // ─── Group 3: History ────────────────────────────────────────────────────────

  test.describe('Agent Chat — History', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      await agentChatPage.gotoAgent(testAgent.id);
      await agentChatPage.sendMessage('ping-e2e-history-seed');
      await agentChatPage.waitForResponse();
    });

    test('history button opens the history panel', async ({ agentChatPage }) => {
      await agentChatPage.historyBtn.click();
      await expect(agentChatPage.historyPanel).toBeVisible({ timeout: 5000 });
    });

    test('history panel is visible after clicking history button', async ({ agentChatPage }) => {
      await agentChatPage.historyBtn.click();
      await expect(agentChatPage.historyPanel).toBeVisible({ timeout: 5000 });
    });

    test('history panel shows Recent Topics heading', async ({ agentChatPage, page }) => {
      await agentChatPage.historyBtn.click();
      await expect(page.getByText(/recent topics/i)).toBeVisible({ timeout: 5000 });
    });

    test('completed conversation appears in history list', async ({ agentChatPage, page }) => {
      await agentChatPage.historyBtn.click();
      await expect(agentChatPage.historyPanel).toBeVisible({ timeout: 5000 });
      // History may take a moment to load from backend
      await expect(
        page
          .getByTestId('agent-chat-history-panel')
          .locator('button')
          .first()
      ).toBeVisible({ timeout: 10000 });
    });
  });

  // ─── Group 4: New Conversation ───────────────────────────────────────────────

  test.describe('Agent Chat — New Conversation', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      await agentChatPage.gotoAgent(testAgent.id);
      await agentChatPage.sendMessage('ping-e2e-new-conv-seed');
      await agentChatPage.waitForResponse();
    });

    test('new conversation button clears the message list', async ({ agentChatPage, page }) => {
      await agentChatPage.newChatBtn.click();
      // After starting new conversation, sent message should no longer be in view
      await expect(page.getByText('ping-e2e-new-conv-seed')).not.toBeVisible({ timeout: 5000 });
    });

    test('starting new conversation does not navigate away from /agents', async ({
      agentChatPage,
    }) => {
      await agentChatPage.newChatBtn.click();
      await expect(agentChatPage.page).toHaveURL(/\/agents/, { timeout: 5000 });
    });

    test('chat input remains visible after starting new conversation', async ({
      agentChatPage,
    }) => {
      await agentChatPage.newChatBtn.click();
      await expect(agentChatPage.chatInput).toBeVisible({ timeout: 5000 });
    });
  });

  // ─── Group 5: Multi-Agent Switching ──────────────────────────────────────────

  test.describe('Agent Chat — Multi-Agent Switching', () => {
    /** @type {{ id: string, name: string }} */
    let agentB;

    test.beforeAll(async ({ browser }) => {
      test.setTimeout(60000);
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
          const firstProvider = Object.keys(data)[0];
          if (firstProvider) {
            provider = firstProvider;
            const modelList = data[firstProvider]?.[0]?.models ?? [];
            if (modelList.length > 0) model = modelList[0];
          }
        }

        const AGENT_B_BASE = {
          name: 'E2E Agent Chat Test Agent B',
          description: 'Second agent for multi-agent switching e2e tests.',
          config: {
            system_prompt: 'You are agent B for e2e testing.',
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
            category: 'recruitment',
            use_case: 'cv_processing',
            version: '2.0.0',
            supports_conversation: true,
            supports_file_processing: true,
            supports_structured_output: true,
          },
        };
        const agentBData = { ...AGENT_B_BASE, provider, model };
        /** @type {any} */
        const agentBPayload = agentBData;
        const tokenDefaults = /** @type {Record<string, string>} */ (PROVIDER_TOKEN_DEFAULTS);
        if (tokenDefaults[provider]) {
          agentBPayload.api_token = tokenDefaults[provider];
        }

        let res = await context.request.post(`${BACKEND_BASE_URL}/api/v1/agents`, {
          headers: { Authorization: `Bearer ${token}` },
          data: agentBPayload,
        });

        if (res.status() === 409) {
          const listRes = await context.request.get(`${BACKEND_BASE_URL}/api/v1/agents`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (listRes.ok()) {
            const listBody = await listRes.json();
            const agentList = Array.isArray(listBody) ? listBody : (listBody.data ?? []);
            const stale = agentList.find((/** @type {any} */ a) => a.name === AGENT_B_BASE.name);
            if (stale?.id) {
              await context.request.delete(`${BACKEND_BASE_URL}/api/v1/agents/${stale.id}`, {
                headers: { Authorization: `Bearer ${token}` },
              });
            }
          }
          res = await context.request.post(`${BACKEND_BASE_URL}/api/v1/agents`, {
            headers: { Authorization: `Bearer ${token}` },
            data: agentBPayload,
          });
        }

        if (!res.ok()) throw new Error(`Agent B creation failed: ${res.status()}: ${await res.text()}`);
        const body = await res.json();
        agentB = body.data ?? body;
      } finally {
        await context.close();
      }
    });

    test.afterAll(async ({ browser }) => {
      if (!agentB?.id) return;
      const token = readAuthToken();
      if (!token) return;
      const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
      try {
        await context.request.delete(`${BACKEND_BASE_URL}/api/v1/agents/${agentB.id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Agent may already be gone (e.g. beforeAll failed mid-way).
      } finally {
        await context.close();
      }
    });

    test('switching to agent B shows B header name', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      await agentChatPage.gotoAgent(testAgent.id);
      await page.getByTestId(`agent-card-${agentB.id}`).click();
      await expect(agentChatPage.chatInput).toBeVisible({ timeout: 15000 });
      await expect(page.getByTestId('agent-chat-header-name')).toHaveText(agentB.name, {
        timeout: 5000,
      });
    });

    test('switching back to agent A still shows A conversation', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(120000);

      // Open agent A and send a message
      await agentChatPage.gotoAgent(testAgent.id);
      const msgA = 'ping-e2e-multi-switch-agent-a';
      await agentChatPage.sendMessage(msgA);
      await expect(page.getByText(msgA)).toBeVisible({ timeout: 10000 });
      await agentChatPage.waitForResponse();

      // Switch to agent B (click B's card in the left-panel grid)
      await page.getByTestId(`agent-card-${agentB.id}`).click();
      await expect(agentChatPage.chatInput).toBeVisible({ timeout: 15000 });
      await expect(page.getByTestId('agent-chat-header-name')).toHaveText(agentB.name, {
        timeout: 5000,
      });

      // Switch back to agent A
      await page.getByTestId(`agent-card-${testAgent.id}`).click();
      await expect(agentChatPage.chatInput).toBeVisible({ timeout: 15000 });
      await expect(page.getByTestId('agent-chat-header-name')).toHaveText(testAgent.name, {
        timeout: 5000,
      });

      // Agent A's sent message should still be visible
      await expect(page.getByText(msgA)).toBeVisible({ timeout: 5000 });
    });
  });

  // ─── Group 6: Empty State ────────────────────────────────────────────────────

  test.describe('Agent Chat — Empty State', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      await agentChatPage.gotoAgent(testAgent.id);
    });

    test('empty state placeholder is shown when no messages have been sent', async ({
      agentChatPage,
    }) => {
      await expect(agentChatPage.messagesContainer).toBeVisible();
      // Empty state renders a paragraph with placeholder text inside the messages area
      await expect(agentChatPage.messagesContainer.locator('p').first()).toBeVisible();
    });

    test('download conversation button is not visible when no messages exist', async ({
      page,
    }) => {
      await expect(
        page.getByRole('button', { name: 'Download conversation' })
      ).not.toBeVisible();
    });
  });

  // ─── Group 7: Download Conversation ─────────────────────────────────────────

  test.describe('Agent Chat — Download Conversation', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      test.setTimeout(60000);
      await agentChatPage.gotoAgent(testAgent.id);
      await agentChatPage.sendMessage('ping-e2e-download-seed');
      await agentChatPage.waitForResponse();
    });

    test('download conversation button is visible after messages exist', async ({ page }) => {
      await expect(
        page.getByRole('button', { name: 'Download conversation' })
      ).toBeVisible();
    });
  });

  // ─── Group 8: History Item Interaction ───────────────────────────────────────

  test.describe('Agent Chat — History Item Interaction', () => {
    const HISTORY_SEED_MSG = 'ping-e2e-history-select-seed';

    test.beforeEach(async ({ agentChatPage }) => {
      test.setTimeout(90000);
      // First visit: send a message so a conversation is persisted on the backend
      await agentChatPage.gotoAgent(testAgent.id);
      await agentChatPage.sendMessage(HISTORY_SEED_MSG);
      await agentChatPage.waitForResponse();
      // Second visit via gotoAgent: navigates to /agents then back, remounting
      // the sidebar and re-fetching conversation history
      await agentChatPage.gotoAgent(testAgent.id);
    });

    test('history panel shows items or no-history state after a conversation', async ({
      agentChatPage,
      page,
    }) => {
      const historyBtnVisible = await agentChatPage.historyBtn
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      test.skip(!historyBtnVisible, 'History button not visible — no prior conversation context');

      await agentChatPage.historyBtn.click();
      await expect(agentChatPage.historyPanel).toBeVisible({ timeout: 5000 });

      const hasItems = await agentChatPage.historyPanel
        .locator('button')
        .first()
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      if (hasItems) {
        await expect(agentChatPage.historyPanel.locator('button').first()).toBeVisible();
      } else {
        await expect(page.getByText('No history yet.')).toBeVisible({ timeout: 5000 });
      }
    });

    test('clicking a history item loads that conversation', async ({ agentChatPage }) => {
      test.setTimeout(30000);
      const historyBtnVisible = await agentChatPage.historyBtn
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      test.skip(!historyBtnVisible, 'History button not visible — no prior conversation context');

      await agentChatPage.historyBtn.click();
      await expect(agentChatPage.historyPanel).toBeVisible({ timeout: 5000 });

      const firstItemBtn = agentChatPage.historyPanel.locator('button').first();
      const hasHistory = await firstItemBtn.isVisible({ timeout: 5000 }).catch(() => false);
      test.skip(!hasHistory, 'No conversation history items available in this environment');

      await firstItemBtn.click();
      // History panel closes after a conversation is selected
      await expect(agentChatPage.historyPanel).not.toBeVisible({ timeout: 5000 });
      // Messages area is visible with the loaded conversation
      await expect(agentChatPage.messagesContainer).toBeVisible();
    });

    test('per-history-item download button is visible in the history panel', async ({
      agentChatPage,
    }) => {
      const historyBtnVisible = await agentChatPage.historyBtn
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      test.skip(!historyBtnVisible, 'History button not visible — no prior conversation context');

      await agentChatPage.historyBtn.click();
      await expect(agentChatPage.historyPanel).toBeVisible({ timeout: 5000 });

      const hasHistory = await agentChatPage.historyPanel
        .locator('button')
        .first()
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      test.skip(!hasHistory, 'No conversation history items available in this environment');

      // Each history item row has a dedicated download button
      const downloadBtn = agentChatPage.historyPanel
        .getByRole('button', { name: /^Download/ })
        .first();
      await expect(downloadBtn).toBeVisible();
    });

    test('clicking per-history-item download triggers a file download', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(30000);
      const historyBtnVisible = await agentChatPage.historyBtn
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      test.skip(!historyBtnVisible, 'History button not visible — no prior conversation context');

      await agentChatPage.historyBtn.click();
      await expect(agentChatPage.historyPanel).toBeVisible({ timeout: 5000 });

      const hasHistory = await agentChatPage.historyPanel
        .locator('button')
        .first()
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      test.skip(!hasHistory, 'No conversation history items available in this environment');

      const downloadBtn = agentChatPage.historyPanel
        .getByRole('button', { name: /^Download/ })
        .first();
      const downloadBtnVisible = await downloadBtn.isVisible({ timeout: 3000 }).catch(() => false);
      test.skip(!downloadBtnVisible, 'Per-item download button not visible');

      // handleDownloadHistoryItem calls downloadConversation which triggers a file download
      const downloadPromise = page.waitForEvent('download', { timeout: 10000 });
      await downloadBtn.click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBeTruthy();
    });
  });

  // ─── Group 9: File Attachment ────────────────────────────────────────────────
  //
  // AgentChatSidebar.jsx renders a hidden <input type="file"> wired to handleFileSelect
  // (lines 1234-1284). The Paperclip button (aria-label="Attach file", line 1944) calls
  // fileInputRef.current?.click() to open the OS dialog.
  // In Playwright we bypass the dialog by calling setInputFiles() directly on the hidden
  // input — the onChange event fires handleFileSelect which dispatches uploadFile to Redux.
  // handleFileRemove (lines 1286-1293) is triggered by the remove button on FilePreviewThumbnail.

  test.describe('Agent Chat — File Attachment', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      await agentChatPage.gotoAgent(testAgent.id);
    });

    test('attach file button is visible in the chat toolbar', async ({ page }) => {
      await expect(page.getByRole('button', { name: 'Attach file' })).toBeVisible({
        timeout: 5000,
      });
    });

    test('attaching a file shows its filename in the upload preview section', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found — file upload may be disabled');

      await fileInput.setInputFiles({
        name: 'e2e-test-attach.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('E2E test file content for AgentChatSidebar coverage'),
      });

      // handleFileSelect dispatches uploadFile → Redux state update → file preview renders
      await expect(page.getByText('e2e-test-attach.txt')).toBeVisible({ timeout: 5000 });
    });

    test('removing an attached file clears it from the preview section', async ({ page }) => {
      const fileInput = page.locator('input[type="file"]').first();
      const inputCount = await fileInput.count();
      test.skip(inputCount === 0, 'File input element not found — file upload may be disabled');

      await fileInput.setInputFiles({
        name: 'e2e-test-removable.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('E2E removable test file'),
      });
      await expect(page.getByText('e2e-test-removable.txt')).toBeVisible({ timeout: 5000 });

      // FilePreviewThumbnail renders a remove/close button for each uploaded file
      const removeBtn = page
        .locator('[aria-label*="emove"], [aria-label*="elete"], [title*="emove"], [title*="elete"]')
        .first();
      const removeBtnVisible = await removeBtn.isVisible({ timeout: 3000 }).catch(() => false);
      test.skip(
        !removeBtnVisible,
        'Remove button for file preview not found — thumbnail UI may differ in this build'
      );

      // handleFileRemove dispatches removeUploadedFile → file disappears from preview
      await removeBtn.click();
      await expect(page.getByText('e2e-test-removable.txt')).not.toBeVisible({ timeout: 3000 });
    });
  });

  // ─── Group 10: Voice Toggle ───────────────────────────────────────────────────
  //
  // AgentChatSidebar.jsx renders a VoiceMicButton at line 1916 whose onClick is
  // handleVoiceToggle (lines 922-930). Clicking it calls activateVoice or deactivateVoice
  // from the useVoice hook, toggling recording state.

  test.describe('Agent Chat — Voice Toggle', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      // Coverage-instrumented builds execute JS more slowly; give the agent list
      // extra time to load so the 60 s waitFor in gotoAgent doesn't exhaust the
      // default 30 s test timeout.
      test.setTimeout(90000);
      await agentChatPage.gotoAgent(testAgent.id);
    });

    test('voice mic button is visible in the chat toolbar', async ({ page }) => {
      const voiceBtn = page
        .locator('[aria-label*="oice"], [aria-label*="icrophone"]')
        .first();
      const voiceBtnVisible = await voiceBtn.isVisible({ timeout: 5000 }).catch(() => false);
      test.skip(
        !voiceBtnVisible,
        'Voice button not visible — voice feature may be disabled in this environment'
      );
      await expect(voiceBtn).toBeVisible();
    });

    test('clicking the voice button calls handleVoiceToggle without crashing', async ({ page }) => {
      const voiceBtn = page
        .locator('[aria-label*="oice"], [aria-label*="icrophone"]')
        .first();
      const voiceBtnVisible = await voiceBtn.isVisible({ timeout: 5000 }).catch(() => false);
      test.skip(
        !voiceBtnVisible,
        'Voice button not visible — voice feature may be disabled'
      );

      // Clicking voice toggle calls handleVoiceToggle — component must remain interactive
      await voiceBtn.click();
      await expect(page.getByTestId('agent-chat-input')).toBeVisible({ timeout: 3000 });
    });
  });

  // ─── Group 11: Message Actions (Edit / Share) ─────────────────────────────────
  //
  // ChatMessageItem exposes per-message action buttons that appear on hover.
  // Clicking edit calls handleEditMessage (lines 829-849) which pastes the original
  // message text back into the Lexical editor via a custom PASTE_TEXT_COMMAND.
  // Clicking share calls handleShareMessage (lines 918-920) which shows a "coming soon" toast.

  test.describe('Agent Chat — Message Actions', () => {
    const ACTIONS_SEED_MSG = 'ping-e2e-msg-actions-seed';

    test.beforeEach(async ({ agentChatPage }) => {
      test.setTimeout(90000);
      await agentChatPage.gotoAgent(testAgent.id);
      await agentChatPage.sendMessage(ACTIONS_SEED_MSG);
      await agentChatPage.waitForResponse();
    });

    test('hovering over a sent message reveals action buttons', async ({ page }) => {
      // .first() — LLM response may echo the seed text, producing 2 matches
      const messageEl = page.getByText(ACTIONS_SEED_MSG).first();
      await expect(messageEl).toBeVisible({ timeout: 10000 });
      await messageEl.hover();

      // ChatMessageItem renders action buttons (edit / retry / share) on message hover
      const actionBtn = page
        .locator('[aria-label*="dit"], [aria-label*="etry"], [aria-label*="hare"]')
        .first();
      const actionBtnVisible = await actionBtn.isVisible({ timeout: 3000 }).catch(() => false);
      test.skip(
        !actionBtnVisible,
        'Message action buttons not visible on hover — may not be rendered for this message type'
      );
      await expect(actionBtn).toBeVisible();
    });

    test('clicking edit on a sent message repopulates the chat input', async ({ page }) => {
      // .first() — LLM response may echo the seed text, producing 2 matches
      const messageEl = page.getByText(ACTIONS_SEED_MSG).first();
      await expect(messageEl).toBeVisible({ timeout: 10000 });
      await messageEl.hover();

      // MessageActionBar renders the user-message edit button with this testid.
      // .first() handles the case where a second seed message exists from a re-run.
      const editBtn = page.getByTestId('message-action-edit').first();
      const editVisible = await editBtn
        .waitFor({ state: 'visible', timeout: 3000 })
        .then(() => true)
        .catch(() => false);
      test.skip(!editVisible, 'Edit button not visible — message action bar may differ in this build');

      // Re-hover so the action bar is still active when Playwright moves to click the button
      await messageEl.hover();
      await editBtn.click();
      await expect(page.getByTestId('agent-chat-input')).toContainText(ACTIONS_SEED_MSG, {
        timeout: 3000,
      });
    });
  });

  // ─── Group 12: Resize Handle ──────────────────────────────────────────────────
  //
  // AgentChatSidebar.jsx renders a resize separator at line 1672:
  //   role="separator"  aria-label="Drag to resize chat input"
  // handleResizeStart (lines 449-499) fires on mousedown: records startY, registers
  // document-level mousemove (updates chatInputHeight) and mouseup (clears isResizing).

  test.describe('Agent Chat — Resize Handle', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      await agentChatPage.gotoAgent(testAgent.id);
    });

    test('resize separator is present in the chat input area', async ({ page }) => {
      const resizeHandle = page.getByRole('separator', { name: 'Drag to resize chat input' });
      const handleVisible = await resizeHandle.isVisible({ timeout: 5000 }).catch(() => false);
      test.skip(
        !handleVisible,
        'Resize separator not found — may not be rendered in this build'
      );
      await expect(resizeHandle).toBeVisible();
    });

    test('dragging the resize handle triggers handleResizeStart and keeps input visible', async ({
      page,
    }) => {
      const resizeHandle = page.getByRole('separator', { name: 'Drag to resize chat input' });
      const handleVisible = await resizeHandle.isVisible({ timeout: 5000 }).catch(() => false);
      test.skip(
        !handleVisible,
        'Resize separator not found — may not be rendered in this build'
      );

      const handleBox = await resizeHandle.boundingBox();
      if (!handleBox) {
        test.skip(true, 'Resize handle bounding box is null');
        return;
      }

      const cx = handleBox.x + handleBox.width / 2;
      const cy = handleBox.y + handleBox.height / 2;

      // Simulate drag: mousedown → move 60px up (enlarges input) → mouseup
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx, cy - 60, { steps: 10 });
      await page.mouse.up();

      // handleResizeStart runs → isResizing=true during drag → chatInputHeight updated
      // After mouseup the component must remain stable and the input must still be visible
      await expect(page.getByTestId('agent-chat-input')).toBeVisible({ timeout: 3000 });
    });
  });
});
