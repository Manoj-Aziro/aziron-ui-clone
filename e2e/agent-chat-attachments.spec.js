// @ts-check
import { Buffer } from 'buffer';
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

/**
 * Batch 11 — Agent chat attachments (real e2e, no mocks).
 *
 * The existing agent-chat suite attaches and removes files but never *sends* with one.
 * Sending an attachment drives the upload pipeline that stays uncovered:
 *   - redux/slices/agentChatSlice.js: uploadAgentFiles.pending/fulfilled, checkFilesStatus
 *   - components/agent/utils.js: createFileObject / createFileAttachmentInfo /
 *     validateFileSize / createProgressCallback (+ image preview)
 *
 * Runs against the live backend (real upload endpoint).
 */

// A 1x1 transparent PNG (valid image bytes for the image-preview path).
const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

const TEST_AGENT_BASE = {
  name: 'E2E Agent Attachments Test Agent',
  description: 'Created by automated e2e tests for agent attachment upload coverage.',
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

test.describe('Agent Chat — Attachments', () => {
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
          `[agent-chat-attachments] Setup skipped — ${res.status()}: ${await res.text()}`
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

  test.beforeEach(async ({ agentChatPage }) => {
    if (!testAgent) test.skip(true, 'Agent creation failed in beforeAll — backend unavailable');
    test.setTimeout(120000);
    await agentChatPage.gotoAgent(testAgent.id);
  });

  // ── Image attachment → preview path ─────────────────────────────────────────
  test('attaching an image shows its preview in the upload area', async ({ page }) => {
    const fileInput = page.locator('input[type="file"]').first();
    test.skip((await fileInput.count()) === 0, 'File input not present — upload disabled');

    await fileInput.setInputFiles({
      name: 'e2e-attach.png',
      mimeType: 'image/png',
      buffer: PNG_1x1,
    });

    // createFileObject / createFileAttachmentInfo (+ image preview) render the thumbnail.
    await expect(page.getByText('e2e-attach.png')).toBeVisible({ timeout: 5000 });
  });

  // ── Send WITH an attachment → upload pipeline ───────────────────────────────
  test('sending a message with a file attachment uploads and completes', async ({
    agentChatPage,
    page,
  }) => {
    const fileInput = page.locator('input[type="file"]').first();
    test.skip((await fileInput.count()) === 0, 'File input not present — upload disabled');

    await fileInput.setInputFiles({
      name: 'e2e-context.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('E2E attachment content used for agent upload coverage.'),
    });
    await expect(page.getByText('e2e-context.txt')).toBeVisible({ timeout: 5000 });

    const msg = 'ping-e2e-attach-send';
    await agentChatPage.chatInput.fill(msg);
    await agentChatPage.sendButton.click();

    // uploadAgentFiles + checkFilesStatus run, then the message is sent.
    await expect(page.getByText(msg)).toBeVisible({ timeout: 20000 });
    await agentChatPage.waitForResponse();
  });
});
