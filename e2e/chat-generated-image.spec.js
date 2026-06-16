// @ts-check
import { Buffer } from 'buffer';
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

/**
 * Batch 13 — Chat generated-image rendering (hybrid: real browser, mocked stream + images).
 *
 * Covers src/components/chat/generated-image/*:
 *   - GeneratedImagePreview.jsx  (rendered from an agent message's metadata.generated_image)
 *   - useAuthenticatedImage.js   (fetches the image stream_url as an authed blob)
 *   - parseImageSize.js          (intrinsic + capped display size from "WxH")
 *   - ChatImage.jsx              (backend-relative markdown image → authed blob)
 *   - ImagePreviewContext.jsx    (preview provider around the message)
 *
 * A real model won't emit a generated image deterministically, so (like Batch 8) the agent
 * stream and the image endpoints are mocked while the rendering runs in the real browser.
 */

const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

const GEN_IMAGE_PATH = '/api/v1/files/e2e-gen-image/stream';
const MD_IMAGE_PATH = '/api/v1/files/e2e-md-image/stream';

const sse = (events) => `${events.map((e) => `data: ${JSON.stringify(e)}`).join('\n\n')}\n\n`;

const TEST_AGENT_BASE = {
  name: 'E2E Generated Image Test Agent',
  description: 'Created by automated e2e tests for generated-image rendering coverage.',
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

test.describe('Chat — Generated image rendering', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {{ id: string, name: string }} */
  let testAgent;
  let streamGlob;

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
        console.warn(`[chat-generated-image] Setup skipped — ${res.status()}: ${await res.text()}`);
        return;
      }
      const body = await res.json();
      testAgent = body.data ?? body;
      streamGlob = `**/api/v1/agents/${testAgent.id}/stream`;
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

  // ── Success: GeneratedImagePreview + ChatImage both load as authed blobs ────
  test('renders a generated image and a markdown image as authenticated blobs', async ({
    agentChatPage,
    page,
  }) => {
    // Authenticated image endpoints return a PNG blob.
    await page.route(`**${GEN_IMAGE_PATH}`, (route) =>
      route.fulfill({ status: 200, contentType: 'image/png', body: PNG_1x1 })
    );
    await page.route(`**${MD_IMAGE_PATH}`, (route) =>
      route.fulfill({ status: 200, contentType: 'image/png', body: PNG_1x1 })
    );

    // Agent stream emits a final response carrying metadata.generated_image and a
    // backend-relative markdown image in the content.
    await page.route(streamGlob, (route) =>
      route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
        body: sse([
          {
            event_type: 'agent_response_complete',
            content: `Here is your image: ![diagram](${MD_IMAGE_PATH})`,
            metadata: {
              generated_image: {
                file_id: 'gen-1',
                file_name: 'e2e-generated.png',
                mime_type: 'image/png',
                stream_url: GEN_IMAGE_PATH,
                // Non-square + over the 384px display cap exercises parseImageSize scaling.
                size: '1536x1024',
              },
            },
          },
        ]),
      })
    );

    await agentChatPage.sendMessage('make me an image');

    // GeneratedImagePreview img (alt = file_name) — useAuthenticatedImage blob + parseImageSize.
    await expect(page.getByAltText('e2e-generated.png')).toBeVisible({ timeout: 15000 });
    // ChatImage img (alt = markdown alt) — backend-relative src fetched as an authed blob.
    await expect(page.getByAltText('diagram')).toBeVisible({ timeout: 15000 });
    await agentChatPage.waitForResponse();
  });

  // ── Error: failed image fetch surfaces the error state ──────────────────────
  test('shows the error state when the generated image fails to load', async ({
    agentChatPage,
    page,
  }) => {
    await page.route(`**${GEN_IMAGE_PATH}`, (route) => route.fulfill({ status: 404 }));

    await page.route(streamGlob, (route) =>
      route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
        body: sse([
          {
            event_type: 'agent_response_complete',
            content: 'Image attempt:',
            metadata: {
              generated_image: {
                file_id: 'gen-err',
                file_name: 'e2e-broken.png',
                mime_type: 'image/png',
                stream_url: GEN_IMAGE_PATH,
                size: 'not-a-size', // malformed → parseImageSize fallback branch
              },
            },
          },
        ]),
      })
    );

    await agentChatPage.sendMessage('make me a broken image');

    // useAuthenticatedImage rejects on HTTP 404 → GeneratedImagePreview error UI.
    await expect(page.getByText(/load image/i)).toBeVisible({ timeout: 15000 });
    await agentChatPage.waitForResponse();
  });
});
