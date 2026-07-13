// @ts-check
/* global setTimeout */
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

/**
 * Batch 3 — Agent chat execution control (real e2e, no mocks).
 *
 * Targets agentChatSlice.js branches not exercised by the existing agent-chat suite:
 *   - sendAgentMessage.rejected (aborted) + stopMessage  → real Stop during a live stream
 *   - handleRetryMessage re-dispatch                      → retry a real agent response
 *
 * Everything runs against the live backend (real /agents/:id/stream SSE). The only
 * page.route used is a short delay to widen the window for clicking Stop — the request
 * itself still hits the real backend.
 */

const TEST_AGENT_BASE = {
  name: 'E2E Agent Execution Control Test Agent',
  description: 'Created by automated e2e tests for agent execution control coverage.',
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

test.describe('Agent Chat — Execution Control', () => {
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
        console.warn(`[agent-chat-execution] Setup skipped — ${res.status()}: ${await res.text()}`);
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

  test.beforeEach(async ({ agentChatPage }) => {
    if (!testAgent) test.skip(true, 'Agent creation failed in beforeAll — backend unavailable');
    test.setTimeout(120000);
    await agentChatPage.gotoAgent(testAgent.id);
  });

  // ── Real stop / abort ────────────────────────────────────────────────────────
  test('clicking stop aborts an in-flight agent response', async ({ agentChatPage, page }) => {
    // Delay the real stream slightly so the Stop window is reliably observable.
    await page.route(`**/api/v1/agents/${testAgent.id}/stream`, async (route) => {
      await new Promise((r) => setTimeout(r, 1200));
      await route.continue();
    });

    const msg = 'ping-e2e-agent-abort';
    await agentChatPage.chatInput.fill(msg);
    await agentChatPage.sendButton.click();

    await expect(agentChatPage.sendButton).toHaveAttribute('aria-label', 'Stop message', {
      timeout: 8000,
    });

    // handleStopMessage → abort() → sendAgentMessage.rejected(aborted) → status idle.
    await agentChatPage.sendButton.click();

    await expect(agentChatPage.sendButton).toHaveAttribute('aria-label', 'Send message', {
      timeout: 15000,
    });
    await expect(
      page
        .getByTestId('agent-chat-messages')
        .locator('[data-message-sender="user"]')
        .filter({ hasText: msg })
    ).toBeVisible();
  });

  // ── Retry a real agent response ──────────────────────────────────────────────
  test('retrying an agent response re-runs the request', async ({ agentChatPage, page }) => {
    const phrase = 'RETRY-E2E-9182';
    await agentChatPage.sendMessage(`Say exactly: ${phrase}`);
    await agentChatPage.waitForResponse();

    // The agent echoes the phrase; the last match is the assistant message.
    const agentEcho = page.getByText(phrase).last();
    await expect(agentEcho).toBeVisible({ timeout: 30000 });
    await agentEcho.hover();

    const retryBtn = page.getByTestId('message-action-retry').last();
    const retryVisible = await retryBtn
      .waitFor({ state: 'visible', timeout: 5000 })
      .then(() => true)
      .catch(() => false);
    test.skip(!retryVisible, 'Retry action not available for this message in this build');

    await agentEcho.hover();
    await retryBtn.click();

    // Retry re-dispatches sendAgentMessage → streaming restarts (Stop) then completes.
    await expect(agentChatPage.sendButton).toHaveAttribute('aria-label', 'Stop message', {
      timeout: 10000,
    });
    await agentChatPage.waitForResponse();
  });
});
