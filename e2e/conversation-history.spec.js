// @ts-check
import { test, expect } from './fixtures/index.js';
import {
  readAuthToken,
  BACKEND_BASE_URL,
  PROVIDER_TOKEN_DEFAULTS,
  discoverFirstProviderAndModel,
  createTestAgent,
} from './utils/api-helpers.js';

/**
 * Conversation History E2E tests.
 *
 * Covers the HistoryPopover component rendered inside AgentChatSidebar:
 *   - data-testid="agent-chat-history"       History trigger button
 *   - data-testid="agent-chat-history-panel"  Radix PopoverContent
 *
 * Key source facts (AgentChatSidebar.jsx):
 *   - Button renders when: !isFlowContext && (conversationHistory.items.length > 0 || conversationId)
 *   - Panel aria-label: "Recent chat history"
 *   - Heading inside panel: "Recent Topics"
 *   - Loading state text: "Loading history..."
 *   - Empty state text: "No history yet."
 *   - Error state text: "Unable to load conversation history."
 *   - History item download aria-label: `Download ${historyItem.text || 'conversation'}`
 *   - Pagination buttons: "← Prev" / "Next →", indicator: "{page} / {totalPages}"
 *   - History API: GET /api/v1/conversations?agent_id=...
 */

test.describe('Conversation History Tests', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {{ id: string, name: string } | null} */
  let testAgent = null;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(90000);
    const token = readAuthToken();
    if (!token) throw new Error('No auth token found in e2e/.auth/user.json — run the setup first');

    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      const { provider, model } = await discoverFirstProviderAndModel(context, token);
      const agentData = {
        name: 'E2E Conversation History Test Agent',
        description: 'Created by automated e2e tests for conversation history validation.',
        provider,
        model,
        config: {
          system_prompt: 'You are a helpful assistant for e2e conversation history testing. Respond concisely.',
          mcp_tools_enabled: false,
          tool_categories: [],
          quick_prompts: [],
          temperature: 0.7,
          vector_search_enabled: false,
          is_rag: false,
          goal: '',
          handoff: '',
          escalationContact: '',
          max_tokens: 128,
          tool_invocation_mode: 'auto',
          max_tool_calls: 5,
        },
        status: 'active',
        visibility: 'private',
        max_iterations: 5,
        timeout: 300,
        retry_count: 3,
        metadata: {
          category: 'general',
          use_case: 'testing',
          version: '1.0.0',
          supports_conversation: true,
          supports_file_processing: false,
          supports_structured_output: false,
        },
      };
      if (PROVIDER_TOKEN_DEFAULTS[provider]) {
        /** @type {any} */ (agentData).api_token = PROVIDER_TOKEN_DEFAULTS[provider];
      }
      testAgent = await createTestAgent(context, token, agentData);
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

  test.beforeEach(() => {
    if (!testAgent) test.skip(true, 'Agent creation failed in beforeAll — backend unavailable');
  });

  // ─── Group 1: History Button & Panel Visibility ──────────────────────────────
  // The history button renders once conversationId is set (after the first response).

  test.describe('Conversation History — Button & Panel', () => {
    test.beforeEach(async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      await agentChatPage.gotoAgent(/** @type {string} */ (testAgent?.id));
      // Send a message and wait for the response so a conversationId is assigned
      // (the history button renders only after conversationId is set).
      await agentChatPage.sendMessage('ping-e2e-history-button');
      await agentChatPage.waitForResponse();
      await expect(page.getByTestId('agent-chat-history')).toBeVisible({ timeout: 10000 });
    });

    test('history button is visible after a conversation is started', async ({ page }) => {
      await expect(page.getByTestId('agent-chat-history')).toBeVisible();
    });

    test('history button has aria-label "Show history"', async ({ page }) => {
      await expect(page.getByTestId('agent-chat-history')).toHaveAttribute(
        'aria-label',
        'Show history'
      );
    });

    test('clicking history button opens the history panel', async ({ page }) => {
      await page.getByTestId('agent-chat-history').click();
      await expect(page.getByTestId('agent-chat-history-panel')).toBeVisible({ timeout: 5000 });
    });

    test('history panel has aria-label "Recent chat history"', async ({ page }) => {
      await page.getByTestId('agent-chat-history').click();
      await expect(page.getByTestId('agent-chat-history-panel')).toHaveAttribute(
        'aria-label',
        'Recent chat history'
      );
    });

    test('history panel shows "Recent Topics" heading', async ({ page }) => {
      await page.getByTestId('agent-chat-history').click();
      await expect(
        page.getByTestId('agent-chat-history-panel').getByText('Recent Topics')
      ).toBeVisible({ timeout: 5000 });
    });

    test('history panel is closed before the button is clicked', async ({ page }) => {
      // Radix PopoverContent is not in the DOM when closed
      await expect(page.getByTestId('agent-chat-history-panel')).not.toBeAttached();
    });

    test('clicking history button again closes the panel', async ({ page }) => {
      const historyBtn = page.getByTestId('agent-chat-history');
      const historyPanel = page.getByTestId('agent-chat-history-panel');

      await historyBtn.click();
      await expect(historyPanel).toBeVisible({ timeout: 5000 });

      await historyBtn.click();
      await expect(historyPanel).not.toBeAttached({ timeout: 5000 });
    });
  });

  // ─── Group 2: Panel Content States ───────────────────────────────────────────
  // Tests the loading → items / empty-state / error transitions inside the panel.

  test.describe('Conversation History — Panel Content', () => {
    test.beforeEach(async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      await agentChatPage.gotoAgent(/** @type {string} */ (testAgent?.id));
      await agentChatPage.sendMessage('ping-e2e-history-content');
      await agentChatPage.waitForResponse();
      await expect(page.getByTestId('agent-chat-history')).toBeVisible({ timeout: 10000 });
    });

    test('panel shows loading text or history items after opening', async ({ page }) => {
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');

      const loadingText = panel.getByText('Loading history...');
      const historyItem = panel.locator('button').first();
      const noHistory = panel.getByText('No history yet.');

      // One of the three states must be visible
      await expect(loadingText.or(historyItem).or(noHistory)).toBeVisible({ timeout: 10000 });
    });

    test('panel shows "No history yet." or a history item (never stuck loading)', async ({
      page,
    }) => {
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');

      // Wait for loading to finish
      await expect(panel.getByText('Loading history...')).not.toBeVisible({ timeout: 15000 });

      // After loading: either items or empty state
      const historyItem = panel.locator('button').first();
      const noHistory = panel.getByText('No history yet.');
      await expect(historyItem.or(noHistory)).toBeVisible({ timeout: 5000 });
    });

  });

  // Error state is tested in a separate describe so the route is installed BEFORE
  // gotoAgent() — the history fetch fires immediately when conversationId is set
  // (useEffect dep), so the route must be active before that first fetch, not after
  // the cached result is already stored from the beforeEach above.
  test.describe('Conversation History — Error State', () => {
    test('error state shows "Unable to load conversation history." when API fails', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(90000);

      // Block the history endpoint BEFORE navigating — the component fetches history
      // as soon as conversationId is set, so intercepting after that point only catches
      // a later re-fetch (pagination change) which never happens here.
      await page.route('**/api/v1/conversations*', (route) => route.abort('failed'));
      await page.route(`**/api/v1/agents/${testAgent?.id}/stream**`, (route) =>
        route.fulfill({
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
          body: [
            `data: ${JSON.stringify({ event_type: 'create_conversation', conversation_id: 'conv-history-error' })}`,
            `data: ${JSON.stringify({ event_type: 'agent_response_complete', content: 'history error seeded' })}`,
          ].join('\n\n'),
        })
      );

      await agentChatPage.gotoAgent(/** @type {string} */ (testAgent?.id));
      await agentChatPage.sendMessage('ping-e2e-history-error');
      // Don't waitForResponse — we only need conversationId to be set so the history
      // button becomes visible. The stream finishing is not required.
      await expect(page.getByTestId('agent-chat-history')).toBeVisible({ timeout: 30000 });

      await page.getByTestId('agent-chat-history').click();

      await expect(
        page.getByTestId('agent-chat-history-panel').getByText('Unable to load conversation history.')
      ).toBeVisible({ timeout: 10000 });

      await page.unroute('**/api/v1/conversations*');
    });
  });

  // ─── Group 3: History With Conversations ────────────────────────────────────

  test.describe('Conversation History — With Data', () => {
    const MSG_1 = 'E2E history seed one';
    const MSG_2 = 'E2E history seed two';

    test.beforeEach(async ({ agentChatPage }) => {
      test.setTimeout(120000);
      await agentChatPage.gotoAgent(/** @type {string} */ (testAgent?.id));

      // First conversation
      await agentChatPage.sendMessage(MSG_1);
      await agentChatPage.waitForResponse();

      // Second conversation
      await agentChatPage.newChatBtn.click();
      await agentChatPage.sendMessage(MSG_2);
      await agentChatPage.waitForResponse();
    });

    test('history panel lists conversation items', async ({ page }) => {
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');
      await expect(panel).toBeVisible({ timeout: 5000 });

      // Wait for at least one history item to appear (backend may need a moment)
      await expect(panel.locator('button').first()).toBeVisible({ timeout: 15000 });
    });

    test('history item text matches the conversation title', async ({ page }) => {
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');

      // The backend stores the first user message as the conversation title.
      // At least one of the seeded messages should appear in the panel.
      // .first() avoids strict-mode violations when prior runs leave duplicate entries
      // for the same agent (the history panel accumulates across runs).
      const item1 = panel.getByText(MSG_1, { exact: false });
      const item2 = panel.getByText(MSG_2, { exact: false });
      await expect(item1.or(item2).first()).toBeVisible({ timeout: 15000 });
    });

    test('each history item has a download button with a descriptive aria-label', async ({
      page,
    }) => {
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');

      await expect(panel.locator('button').first()).toBeVisible({ timeout: 15000 });

      // Download button aria-label: `Download ${historyItem.text || 'conversation'}`
      const downloadBtn = panel.locator('button[aria-label^="Download"]').first();
      await expect(downloadBtn).toBeVisible({ timeout: 5000 });

      const label = await downloadBtn.getAttribute('aria-label');
      expect(label).toMatch(/^Download /);
    });

    test('clicking a history item loads that conversation and closes the panel', async ({
      page,
    }) => {
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');

      const firstItem = panel.locator('button').filter({ hasNotText: /^$/ }).first();
      await expect(firstItem).toBeVisible({ timeout: 15000 });
      await firstItem.click();

      // Panel closes on selection
      await expect(panel).not.toBeAttached({ timeout: 5000 });

      // Messages area becomes visible
      await expect(page.getByTestId('agent-chat-messages')).toBeVisible({ timeout: 5000 });
    });

    test('panel can be reopened after selecting a conversation', async ({ page }) => {
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');

      const firstItem = panel.locator('button').filter({ hasNotText: /^$/ }).first();
      await expect(firstItem).toBeVisible({ timeout: 15000 });
      await firstItem.click();
      await expect(panel).not.toBeAttached({ timeout: 5000 });

      // Reopen
      await page.getByTestId('agent-chat-history').click();
      await expect(panel).toBeVisible({ timeout: 5000 });
    });
  });

  // ─── Group 4: Download ───────────────────────────────────────────────────────

  test.describe('Conversation History — Download', () => {
    const DOWNLOAD_MSG = 'E2E download history seed';

    test.beforeEach(async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      await agentChatPage.gotoAgent(/** @type {string} */ (testAgent?.id));
      await agentChatPage.sendMessage(DOWNLOAD_MSG);
      await agentChatPage.waitForResponse();
      await expect(page.getByTestId('agent-chat-history')).toBeVisible({ timeout: 10000 });
    });

    test('clicking download button in history triggers a file download', async ({ page }) => {
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');

      await expect(panel.locator('button').first()).toBeVisible({ timeout: 15000 });

      const downloadBtn = panel.locator('button[aria-label^="Download"]').first();
      await expect(downloadBtn).toBeVisible({ timeout: 5000 });

      const downloadPromise = page.waitForEvent('download', { timeout: 30000 });
      await downloadBtn.click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBeTruthy();
    });

    test('clicking the download button does not close the history panel', async ({ page }) => {
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');

      await expect(panel.locator('button').first()).toBeVisible({ timeout: 15000 });

      const downloadBtn = panel.locator('button[aria-label^="Download"]').first();
      const downloadPromise = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
      await downloadBtn.click();
      await downloadPromise;

      // Panel stays open — download uses stopPropagation, not a panel-closing action
      await expect(panel).toBeVisible({ timeout: 5000 });
    });

    test('clicking the history item text (not download button) loads the conversation', async ({
      page,
    }) => {
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');

      // The history row has two buttons: the text button (loads conversation) and the
      // download button. Click the text button (filter excludes the Download button).
      const textBtn = panel
        .locator('button')
        .filter({ hasText: DOWNLOAD_MSG })
        .first();
      await expect(textBtn).toBeVisible({ timeout: 15000 });
      await textBtn.click();

      // Loading a conversation closes the panel
      await expect(panel).not.toBeAttached({ timeout: 5000 });
      await expect(page.getByText(DOWNLOAD_MSG)).toBeVisible({ timeout: 10000 });
    });
  });

  // ─── Group 5: Pagination ──────────────────────────────────────────────────────
  // Pagination only appears when totalPages > 1 (history API returns more than 10 items).
  // Tests skip gracefully when a single page exists.

  test.describe('Conversation History — Pagination', () => {
    test.beforeEach(async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      await agentChatPage.gotoAgent(/** @type {string} */ (testAgent?.id));
      await agentChatPage.sendMessage('ping-e2e-pagination');
      await agentChatPage.waitForResponse();
      await expect(page.getByTestId('agent-chat-history')).toBeVisible({ timeout: 10000 });
    });

    test('pagination is not shown when only one page of history exists', async ({ page }) => {
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');
      await expect(panel).toBeVisible({ timeout: 5000 });

      // Wait for loading to finish
      await expect(panel.getByText('Loading history...')).not.toBeVisible({ timeout: 10000 });

      // The "← Prev" button only renders when totalPages > 1
      const prevBtn = panel.getByText('← Prev');
      const hasPagination = await prevBtn.isVisible().catch(() => false);
      if (hasPagination) {
        test.skip(true, 'Multiple pages of history exist — pagination IS shown, this test does not apply');
      }

      await expect(prevBtn).not.toBeVisible();
    });

    test('"← Prev" is disabled on the first page', async ({ page }) => {
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');

      const prevBtn = panel.getByText('← Prev');
      const hasPagination = await prevBtn.isVisible({ timeout: 5000 }).catch(() => false);
      if (!hasPagination) {
        test.skip(true, 'Not enough history for pagination');
      }

      await expect(prevBtn).toBeDisabled();
    });

    test('"Next →" is disabled on the last page when only one page exists', async ({ page }) => {
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');

      const nextBtn = panel.getByText('Next →');
      const hasPagination = await nextBtn.isVisible({ timeout: 5000 }).catch(() => false);
      if (!hasPagination) {
        test.skip(true, 'Not enough history for pagination');
      }

      // On the first (and only) page, Next should be disabled
      const pageIndicator = panel.getByText(/^1 \/ 1$/);
      const isSinglePage = await pageIndicator.isVisible().catch(() => false);
      if (!isSinglePage) {
        test.skip(true, 'Multiple pages exist — Next should be enabled');
      }
      await expect(nextBtn).toBeDisabled();
    });

    test('page indicator shows "{current} / {total}" format', async ({ page }) => {
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');

      const hasPagination = await panel.getByText('← Prev').isVisible({ timeout: 5000 }).catch(() => false);
      if (!hasPagination) {
        test.skip(true, 'Not enough history for pagination');
      }

      // Matches "{n} / {m}" format produced by `{historyPage} / {totalPages}`
      await expect(panel.getByText(/^\d+ \/ \d+$/)).toBeVisible({ timeout: 5000 });
    });
  });

  // ─── Group 6: Integration ────────────────────────────────────────────────────

  test.describe('Conversation History — Integration', () => {
    test.beforeEach(async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      await agentChatPage.gotoAgent(/** @type {string} */ (testAgent?.id));
      await agentChatPage.sendMessage('ping-e2e-integration-seed');
      await agentChatPage.waitForResponse();
      await expect(page.getByTestId('agent-chat-history')).toBeVisible({ timeout: 10000 });
    });

    test('starting a new conversation clears the chat input area', async ({
      page,
      agentChatPage,
    }) => {
      const testMsg = 'E2E message before new conversation';
      await agentChatPage.sendMessage(testMsg);
      await agentChatPage.waitForResponse();

      await expect(page.getByText(testMsg)).toBeVisible({ timeout: 5000 });

      await agentChatPage.newChatBtn.click();

      // Messages from previous conversation are cleared
      await expect(page.getByText(testMsg)).not.toBeVisible({ timeout: 5000 });
    });

    test('history remains accessible after starting a new conversation', async ({
      page,
      agentChatPage,
    }) => {
      const testMsg = 'E2E history persistence check';
      await agentChatPage.sendMessage(testMsg);
      await agentChatPage.waitForResponse();

      await agentChatPage.newChatBtn.click();

      // History button should still be accessible (items from previous session remain)
      await expect(page.getByTestId('agent-chat-history')).toBeVisible({ timeout: 5000 });

      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');
      await expect(panel).toBeVisible({ timeout: 5000 });
    });

    test('switching between conversations via history updates the message view', async ({
      page,
      agentChatPage,
    }) => {
      test.setTimeout(120000);

      // Build a second conversation
      const msg2 = 'E2E second conversation message';
      await agentChatPage.newChatBtn.click();
      await agentChatPage.sendMessage(msg2);
      await agentChatPage.waitForResponse();

      // Currently showing second conversation
      await expect(page.getByText(msg2)).toBeVisible({ timeout: 5000 });

      // Open history and select the first conversation
      await page.getByTestId('agent-chat-history').click();
      const panel = page.getByTestId('agent-chat-history-panel');

      // Find and click the item that is NOT the current conversation.
      // filter({ hasText: /\S/ }) excludes icon-only download buttons (no visible text)
      // so .first() resolves to a conversation-title button, which closes the panel.
      const firstItem = panel
        .locator('button')
        .filter({ hasText: /\S/ })
        .filter({ hasNotText: msg2 })
        .filter({ hasNotText: /← Prev|Next →/ })
        .first();
      await expect(firstItem).toBeVisible({ timeout: 15000 });
      await firstItem.click();

      await expect(panel).not.toBeAttached({ timeout: 5000 });

      // Second conversation's message should now be gone from the view
      await expect(page.getByText(msg2)).not.toBeVisible({ timeout: 5000 });
    });
  });
});
