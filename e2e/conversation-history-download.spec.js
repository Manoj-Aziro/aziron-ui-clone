// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

/**
 * Batch 15 — Conversation history: per-message PDF download (hybrid: real browser, mocked stream).
 *
 * The existing conversation-history.spec.js covers the history panel and the per-history-item
 * download (downloadHistoryConversation). It does NOT cover the per-message download in
 * MessageActionBar, which drives a different path in conversation-download-util.js:
 *
 *   downloadMsgPair → isUserMessage (pair-boundary walk) → groupIntoMsgPairs →
 *   generateConversationPdf (markdown strip + @react-pdf/renderer) → downloadBlob
 *
 * A deterministic assistant reply is streamed (mocked) so the agent message — which is the
 * only one that exposes the download button (isAgentMessage) — has known, hoverable text.
 *
 * Source: data-testid="message-action-download" was added to the MessageActionBar download
 * button (testid-only; it previously had no testid/aria-label, unlike its copy/edit siblings).
 */

const sse = (events) => `${events.map((e) => `data: ${JSON.stringify(e)}`).join('\n\n')}\n\n`;
const AGENT_REPLY = 'E2E-PAIR-DOWNLOAD-REPLY';

const TEST_AGENT_BASE = {
  name: 'E2E Conversation Download Test Agent',
  description: 'Created by automated e2e tests for per-message conversation download coverage.',
  config: {
    system_prompt: 'You are a helpful assistant for e2e testing. Respond concisely.',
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
  metadata: { category: 'recruitment', use_case: 'cv_processing', version: '2.0.0' },
};

const PROVIDER_TOKEN_DEFAULTS = { anthropic: 'anthropic-token-1', openai: 'openai-token-1' };

test.describe('Conversation History — Per-message download', () => {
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
        const firstProvider = Object.keys(data)[0];
        if (firstProvider) {
          provider = firstProvider;
          const modelList = data[firstProvider]?.[0]?.models ?? [];
          if (modelList.length > 0) model = modelList[0];
        }
      }

      const agentData = { ...TEST_AGENT_BASE, provider, model };
      if (PROVIDER_TOKEN_DEFAULTS[provider]) {
        /** @type {any} */ (agentData).api_token = PROVIDER_TOKEN_DEFAULTS[provider];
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
        console.warn(
          `[conversation-download] Setup skipped — ${res.status()}: ${await res.text()}`
        );
        return;
      }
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

  test.beforeEach(async ({ agentChatPage, page }) => {
    if (!testAgent) test.skip(true, 'Agent creation failed in beforeAll — backend unavailable');
    test.setTimeout(120000);
    await agentChatPage.gotoAgent(testAgent.id);

    // Deterministic assistant reply so the agent message has known, hoverable text.
    await page.route(`**/api/v1/agents/${testAgent.id}/stream`, (route) =>
      route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
        body: sse([{ event_type: 'agent_response_complete', content: AGENT_REPLY }]),
      })
    );
    await agentChatPage.sendMessage('please reply for the download test');
    await expect(page.getByText(AGENT_REPLY)).toBeVisible({ timeout: 20000 });
    await agentChatPage.waitForResponse();
  });

  test('downloading a message pair produces a PDF', async ({ page }) => {
    // Hover the agent message to reveal its MessageActionBar.
    const agentMessage = page.getByText(AGENT_REPLY).first();
    await agentMessage.hover();

    const downloadBtn = page.getByTestId('message-action-download').first();
    await expect(downloadBtn).toBeVisible({ timeout: 5000 });

    // downloadMsgPair → groupIntoMsgPairs → generateConversationPdf → downloadBlob.
    const downloadPromise = page.waitForEvent('download', { timeout: 30000 });
    await downloadBtn.click();
    const download = await downloadPromise;

    // buildFileName('msg-pair', ...) → "<prefix>-<slug>-<date>.pdf".
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  });

  test('the download button stays usable after downloading once', async ({ page }) => {
    const agentMessage = page.getByText(AGENT_REPLY).first();
    await agentMessage.hover();

    const downloadBtn = page.getByTestId('message-action-download').first();
    await expect(downloadBtn).toBeVisible({ timeout: 5000 });

    const firstDownload = page.waitForEvent('download', { timeout: 30000 });
    await downloadBtn.click();
    await firstDownload;

    // Button returns from its loading (spinner) state to clickable.
    await agentMessage.hover();
    await expect(downloadBtn).toBeEnabled({ timeout: 10000 });
  });
});
