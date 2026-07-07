// @ts-check
import { test, expect } from './fixtures/index.js';
import {
  readAuthToken,
  BACKEND_BASE_URL,
  discoverFirstProviderAndModel,
  createTestAgent,
} from './utils/api-helpers.js';
import { ChatStatusAccordionPage } from './pages/ChatStatusAccordionPage.js';
import {
  buildReasoningSSE,
  buildToolCallSSE,
  buildCombinedSSE,
} from './fixtures/mock-sse-events.js';

test.describe('ChatStatusAccordion', () => {
  test.use({ storageState: undefined });

  test('reasoning rows are visible while streaming', async ({ page }) => {
    await page.goto('/?e2e-chat-status-accordion-mock=reasoning-streaming', {
      waitUntil: 'domcontentloaded',
    });

    const result = await page.evaluate(async () => {
      const { exerciseStreamingReasoningAccordion } = await import(
        '/e2e/fixtures/chat-status-accordion-reasoning-exerciser.jsx'
      );
      return exerciseStreamingReasoningAccordion();
    });

    expect(result.contentVisible).toBe(true);
    expect(result.rowText).toContain('Reasoning step one.');
    expect(result.toggleText).toContain('Thinking');
  });

  test('completed reasoning rows can be inspected after expanding the collapsed block', async ({
    page,
  }) => {
    await page.goto('/?e2e-chat-status-accordion-mock=reasoning-completed', {
      waitUntil: 'domcontentloaded',
    });

    const result = await page.evaluate(async () => {
      const { exerciseCompletedReasoningAccordion } = await import(
        '/e2e/fixtures/chat-status-accordion-reasoning-exerciser.jsx'
      );
      return exerciseCompletedReasoningAccordion();
    });

    expect(result.collapsedBeforeOpen).toBe(true);
    expect(result.contentVisibleAfterOpen).toBe(true);
    expect(result.rowText).toContain('Reasoning step one.');
  });
});

// ─── Shared state ────────────────────────────────────────────────────────────

test.describe('ChatStatusAccordion', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {{ id: string, name: string } | null} */
  let testAgent = null;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(60000);
    const token = readAuthToken();
    if (!token) {
      console.warn('[chat-status-accordion] No auth token — all tests will skip');
      return;
    }
    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      const { provider, model } = await discoverFirstProviderAndModel(context, token);
      testAgent = await createTestAgent(context, token, {
        name: `E2E ChatStatusAccordion ${Date.now()}`,
        description: 'Minimal agent for ChatStatusAccordion E2E tests.',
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
          max_tokens: 512,
        },
        status: 'active',
        visibility: 'private',
      });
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
      await context.request
        .delete(`${BACKEND_BASE_URL}/api/v1/agents/${testAgent.id}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        .catch(() => {});
    } finally {
      await context.close();
    }
  });

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /**
   * Navigate to the agent and start a fresh conversation so no prior messages
   * from other tests are visible — prevents strict-mode violations on accordion locators.
   */
  async function openFreshChat(agentChatPage) {
    if (!testAgent?.id) {
      test.skip(true, 'No test agent — beforeAll setup failed');
      return false;
    }
    await agentChatPage.gotoAgent(testAgent.id);
    // Start a new conversation so accordion elements from previous tests don't appear
    const newBtnVisible = await agentChatPage.newChatBtn
      .isVisible({ timeout: 3000 })
      .catch(() => false);
    if (newBtnVisible) await agentChatPage.newChatBtn.click();
    return true;
  }

  /**
   * Set up a stream route mock, send a message, and wait for the response to complete.
   * Returns the ChatStatusAccordionPage for assertions.
   *
   * @param {import('@playwright/test').Page} page
   * @param {import('./pages/AgentChatPage.js').AgentChatPage} agentChatPage
   * @param {string} sseBody
   */
  async function sendWithMockStream(page, agentChatPage, sseBody) {
    await page.route(`**/api/v1/agents/${testAgent.id}/stream**`, async (route) => {
      await route.fulfill({
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
        body: sseBody,
      });
    });

    await agentChatPage.sendMessage('test');
    await agentChatPage.waitForResponse();

    return new ChatStatusAccordionPage(page);
  }

  test.afterEach(async ({ page }) => {
    // Remove all route mocks to prevent contaminating subsequent tests
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 1 — ReasoningBlock
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('ReasoningBlock', () => {
    test('reasoning block renders after thinking events', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;

      const accordion = await sendWithMockStream(
        page,
        agentChatPage,
        buildReasoningSSE('r-conv-1')
      );

      await expect(accordion.reasoningToggle).toBeAttached({ timeout: 10000 });
      await expect(accordion.reasoningToggle).toContainText('Thinking');
    });

    test('streamed reasoning rows can be inspected after expanding the collapsed block', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;

      const accordion = await sendWithMockStream(
        page,
        agentChatPage,
        buildReasoningSSE('r-conv-2')
      );

      // While streaming, reasoning rows are auto-expanded. Completed streams collapse
      // until the user expands the block again.
      const isExpanded = await accordion.reasoningContent.isVisible().catch(() => false);
      if (!isExpanded) await accordion.reasoningToggle.click();
      await expect(accordion.reasoningContent).toBeAttached({ timeout: 5000 });
      await expect(accordion.reasoningRow(0)).toBeAttached({ timeout: 5000 });
      await expect(accordion.reasoningRow(0)).toContainText('Reasoning step one.');
    });

    test('reasoning block collapses on toggle click', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;

      const accordion = await sendWithMockStream(
        page,
        agentChatPage,
        buildReasoningSSE('r-conv-3')
      );

      await expect(accordion.reasoningToggle).toBeAttached({ timeout: 10000 });

      // Expand first (in case it is collapsed)
      const isExpanded = await accordion.reasoningContent.isVisible().catch(() => false);
      if (!isExpanded) await accordion.reasoningToggle.click();
      await expect(accordion.reasoningContent).toBeAttached({ timeout: 5000 });

      // Now collapse
      await accordion.reasoningToggle.click();
      await expect(accordion.reasoningContent).not.toBeAttached({ timeout: 5000 });
    });

    test('reasoning block re-expands on second toggle click', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;

      const accordion = await sendWithMockStream(
        page,
        agentChatPage,
        buildReasoningSSE('r-conv-4')
      );

      await expect(accordion.reasoningToggle).toBeAttached({ timeout: 10000 });

      // Expand → collapse → re-expand
      const isExpanded = await accordion.reasoningContent.isVisible().catch(() => false);
      if (!isExpanded) await accordion.reasoningToggle.click();
      await expect(accordion.reasoningContent).toBeAttached({ timeout: 5000 });

      await accordion.reasoningToggle.click();
      await expect(accordion.reasoningContent).not.toBeAttached({ timeout: 5000 });

      await accordion.reasoningToggle.click();
      await expect(accordion.reasoningContent).toBeAttached({ timeout: 5000 });
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 2 — ToolCallBlock
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('ToolCallBlock', () => {
    test('tool call block renders after tool execution events', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;

      const accordion = await sendWithMockStream(page, agentChatPage, buildToolCallSSE('t-conv-1'));

      await expect(accordion.toolcallToggle).toBeAttached({ timeout: 10000 });
      await expect(accordion.toolcallToggle).toContainText('Tool Execution');
    });

    test('tool call badge shows done/total count', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;

      const accordion = await sendWithMockStream(page, agentChatPage, buildToolCallSSE('t-conv-2'));

      await expect(accordion.toolcallBadge).toBeAttached({ timeout: 10000 });
      // buildToolCallSSE sends 1 tool_execution_complete → doneCount=1, steps.length=1
      await expect(accordion.toolcallBadge).toContainText('1');
    });

    test('tool call block collapses on toggle click', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;

      const accordion = await sendWithMockStream(page, agentChatPage, buildToolCallSSE('t-conv-3'));

      await expect(accordion.toolcallToggle).toBeAttached({ timeout: 10000 });

      // Expand if collapsed
      const isExpanded = await accordion.toolcallContent.isVisible().catch(() => false);
      if (!isExpanded) await accordion.toolcallToggle.click();
      await expect(accordion.toolcallContent).toBeAttached({ timeout: 5000 });

      // Collapse
      await accordion.toolcallToggle.click();
      await expect(accordion.toolcallContent).not.toBeAttached({ timeout: 5000 });
    });

    test('individual tool step can be expanded', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;

      const accordion = await sendWithMockStream(page, agentChatPage, buildToolCallSSE('t-conv-4'));

      await expect(accordion.toolcallToggle).toBeAttached({ timeout: 10000 });

      // Ensure accordion content is expanded
      const isExpanded = await accordion.toolcallContent.isVisible().catch(() => false);
      if (!isExpanded) await accordion.toolcallToggle.click();
      await expect(accordion.toolcallContent).toBeAttached({ timeout: 5000 });

      // Wait for the step trigger to appear (stagger animation: 150ms)
      await expect(accordion.stepTrigger(0)).toBeAttached({ timeout: 5000 });

      // Ensure step is closed first; if already open, close it
      const alreadyOpen = await accordion
        .stepContent(0)
        .isVisible()
        .catch(() => false);
      if (alreadyOpen) await accordion.stepTrigger(0).click();
      await expect(accordion.stepContent(0)).not.toBeAttached({ timeout: 3000 });

      // Now expand the step
      await accordion.stepTrigger(0).click();
      await expect(accordion.stepContent(0)).toBeAttached({ timeout: 5000 });
    });

    test('individual tool step can be collapsed', async ({ agentChatPage, page }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;

      const accordion = await sendWithMockStream(page, agentChatPage, buildToolCallSSE('t-conv-5'));

      await expect(accordion.toolcallToggle).toBeAttached({ timeout: 10000 });

      // Expand accordion
      const isExpanded = await accordion.toolcallContent.isVisible().catch(() => false);
      if (!isExpanded) await accordion.toolcallToggle.click();
      await expect(accordion.stepTrigger(0)).toBeAttached({ timeout: 5000 });

      // Open step
      const alreadyOpen = await accordion
        .stepContent(0)
        .isVisible()
        .catch(() => false);
      if (!alreadyOpen) await accordion.stepTrigger(0).click();
      await expect(accordion.stepContent(0)).toBeAttached({ timeout: 5000 });

      // Collapse step
      await accordion.stepTrigger(0).click();
      await expect(accordion.stepContent(0)).not.toBeAttached({ timeout: 3000 });
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 3 — Combined
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('Combined events', () => {
    test('both reasoning and tool call blocks appear when both event types are in the stream', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(60000);
      if (!(await openFreshChat(agentChatPage))) return;

      const accordion = await sendWithMockStream(page, agentChatPage, buildCombinedSSE('c-conv-1'));

      await expect(accordion.reasoningToggle).toBeAttached({ timeout: 10000 });
      await expect(accordion.toolcallToggle).toBeAttached({ timeout: 10000 });
    });
  });
});
