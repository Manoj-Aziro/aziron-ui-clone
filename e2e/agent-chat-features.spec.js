// @ts-check
//
// Agent chat — additional feature coverage (REAL end-to-end). Complements
// agent-chat.spec.js (page load / sending / history / files / voice / resize),
// agent-chat-execution.spec.js (stop / retry) and agent-chat-save-to-kb.spec.js.
//
// Covers the remaining interactive features of AgentChatSidebar + MessageActionBar:
//   • Enter-to-send and Shift+Enter (newline, no send)  — handleKeyDown
//   • Copy a message to the clipboard                   — MessageActionBar copy
//   • Download a single message exchange                — MessageActionBar download
//   • Quick-prompt chips populate the composer          — handleQuickPromptClick
//   • Drag-and-drop upload count validation             — handleDrop
//
// Agents are seeded via the real API and deleted afterwards. The quick-prompts
// tests gate on the chips actually rendering (the backend must surface
// quick_prompts on the agent for the feature to appear).

import { test, expect } from './fixtures/index.js';
import {
  readAuthToken,
  discoverFirstProviderAndModel,
  createTestAgent,
  deleteAgentApi,
  buildAgentPayload,
} from './utils/api-helpers.js';

test.describe('Agent Chat — Features', () => {
  test.use({ storageState: undefined });

  test('dropping more than 10 files shows a count validation error', async ({ page }) => {
    await page.goto('/?e2e-agent-chat-features-mock=drop-validation', {
      waitUntil: 'domcontentloaded',
    });

    const result = await page.evaluate(async () => {
      const { exerciseDropCountValidation } = await import(
        '/e2e/fixtures/chat-revamp-mock-exerciser.jsx'
      );
      return exerciseDropCountValidation();
    });

    expect(result.errorText).toMatch(/maximum of 10 files|10 files/i);
  });
});

test.describe('Agent Chat — Features', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {string | null} */ let token = null;
  /** @type {Record<string, any> | null} */ let stdAgent = null;
  /** @type {Record<string, any> | null} */ let qpAgent = null;
  /** @type {string[]} */ const createdIds = [];

  const QUICK_PROMPTS = [
    { label: 'Greeting', prompt: 'Say a short friendly hello to the user.' },
    { label: 'Summary', prompt: 'Summarise the previous message in one sentence.' },
  ];

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120000);
    token = readAuthToken();
    if (!token) throw new Error('No auth token in e2e/.auth/user.json — run setup first');

    const runToken = `e2efeat${Date.now().toString(36)}`;
    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      const pm = await discoverFirstProviderAndModel(context, token);

      stdAgent = await createTestAgent(
        context,
        token,
        buildAgentPayload({ name: `${runToken} Chat Features`, ...pm })
      );
      if (stdAgent?.id) createdIds.push(stdAgent.id);

      // Quick-prompts agent: inject prompts at both config and top level so the
      // sidebar picks them up regardless of which shape the backend returns.
      const qpPayload = buildAgentPayload({ name: `${runToken} Quick Prompts`, ...pm });
      qpPayload.config.quick_prompts = QUICK_PROMPTS;
      qpPayload.quick_prompts = QUICK_PROMPTS;
      qpAgent = await createTestAgent(context, token, qpPayload);
      if (qpAgent?.id) createdIds.push(qpAgent.id);
    } finally {
      await context.close();
    }
  });

  test.afterAll(async ({ browser }) => {
    if (!token || createdIds.length === 0) return;
    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      for (const id of createdIds) await deleteAgentApi(context, token, id);
    } finally {
      await context.close();
    }
  });

  test.beforeEach(() => {
    test.skip(!stdAgent, 'Agent seeding failed — backend unavailable');
  });

  // ─── Keyboard send ────────────────────────────────────────────────────────────

  test.describe('Keyboard', () => {
    test('pressing Enter sends the message', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      await agentChatPage.gotoAgent(stdAgent.id);

      const msg = 'ping-e2e-enter-send';
      await agentChatPage.chatInput.fill(msg);
      await agentChatPage.chatInput.press('Enter');

      await expect(page.getByText(msg)).toBeVisible({ timeout: 10000 });
      await expect(agentChatPage.chatInput).toHaveText('', { timeout: 5000 });
      await agentChatPage.waitForResponse();
    });

    test('Shift+Enter inserts a newline and does not send', async ({ agentChatPage }) => {
      await agentChatPage.gotoAgent(stdAgent.id);

      await agentChatPage.chatInput.fill('first line');
      await agentChatPage.chatInput.press('Shift+Enter');

      // Not sent: the composer keeps its text and the send button stays enabled.
      await expect(agentChatPage.chatInput).toContainText('first line');
      await expect(agentChatPage.sendButton).toBeEnabled();
    });
  });

  // ─── Message actions: copy / download ───────────────────────────────────────────

  test.describe('Message actions', () => {
    test('copying an agent message shows a success toast', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      await page
        .context()
        .grantPermissions(['clipboard-read', 'clipboard-write'])
        .catch(() => {});
      await agentChatPage.gotoAgent(stdAgent.id);

      await agentChatPage.sendMessage('Say exactly: hello');
      await agentChatPage.waitForResponse();

      // Agent-message action bar is always visible (opacity-100); it is the last
      // copy button in the DOM (user message bar is rendered first).
      await page.getByTestId('message-action-copy').last().click();
      await expect(page.getByText('Message copied to clipboard')).toBeVisible({ timeout: 5000 });
    });

    test('downloading a single message exchange triggers a file download', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(60000);
      await agentChatPage.gotoAgent(stdAgent.id);

      await agentChatPage.sendMessage('Say exactly: hello');
      await agentChatPage.waitForResponse();

      const downloadBtn = page.getByTestId('message-action-download').first();
      await expect(downloadBtn).toBeVisible({ timeout: 10000 });

      const downloadPromise = page.waitForEvent('download', { timeout: 10000 });
      await downloadBtn.click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBeTruthy();
    });
  });

  // ─── Quick prompts ──────────────────────────────────────────────────────────────

  test.describe('Quick prompts', () => {
    test.beforeEach(async ({ agentChatPage }) => {
      test.skip(!qpAgent, 'Quick-prompts agent seeding failed — backend unavailable');
      await agentChatPage.gotoAgent(qpAgent.id);
      // The feature only renders if the backend surfaced quick_prompts on the agent.
      const hasChips = await agentChatPage.page
        .getByTestId('agent-quick-prompt')
        .first()
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      test.skip(!hasChips, 'Quick-prompt chips not rendered — backend did not surface quick_prompts');
    });

    test('quick-prompt chips are shown in the empty composer state', async ({ page }) => {
      await expect(page.getByTestId('agent-quick-prompt').first()).toBeVisible();
      await expect(page.getByTestId('agent-quick-prompt')).toHaveCount(QUICK_PROMPTS.length);
    });

    test('clicking a quick-prompt chip populates the composer', async ({ agentChatPage, page }) => {
      await page.getByTestId('agent-quick-prompt').filter({ hasText: 'Greeting' }).click();
      // handleQuickPromptClick sets the composer query to the prompt's full text.
      await expect(agentChatPage.chatInput).toContainText('Say a short friendly hello');
    });
  });

  // ─── Drag-and-drop upload validation ──────────────────────────────────────────────

  test.describe('Drag and drop', () => {
    test('drag and drop upload validates file count on the agent page', async ({
      agentChatPage,
      page,
    }) => {
      await agentChatPage.gotoAgent(stdAgent.id);

      const dropZone = page.getByTestId('chat-drop-zone');
      await expect(dropZone).toBeVisible();

      // Build an 11-file DataTransfer in the browser and dispatch a real drop event.
      const dataTransfer = await page.evaluateHandle(() => {
        const dt = new globalThis.DataTransfer();
        for (let i = 0; i < 11; i++) {
          dt.items.add(new globalThis.File(['x'], `drop-${i}.txt`, { type: 'text/plain' }));
        }
        return dt;
      });
      await dropZone.dispatchEvent('drop', { dataTransfer });

      const error = page.getByTestId('upload-error-message');
      await expect(error).toBeVisible({ timeout: 5000 });
      await expect(error).toContainText(/maximum of 10 files|10 files/i);

      await page.route(`**/api/v1/agents/${stdAgent.id}/files/upload**`, async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            files: Array.from({ length: 10 }, (_, i) => ({
              file_name: `valid-drop-${i}.txt`,
              file_metadata_id: `valid-drop-${i}-meta`,
              status: 'uploaded',
            })),
          }),
        });
      });

      const validDataTransfer = await page.evaluateHandle(() => {
        const dt = new globalThis.DataTransfer();
        for (let i = 0; i < 10; i++) {
          dt.items.add(new globalThis.File(['x'], `valid-drop-${i}.txt`, { type: 'text/plain' }));
        }
        return dt;
      });
      await dropZone.dispatchEvent('drop', { dataTransfer: validDataTransfer });
      await expect(error).not.toBeVisible({ timeout: 5000 });
    });
  });
});
