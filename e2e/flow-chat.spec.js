// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

const TEST_FLOW_BASE = {
  name: 'E2E Flow Chat Test Flow',
  description: 'Created by automated e2e tests for flow chat validation.',
  status: 'active',
  visibility: 'private',
  start_node: 'input-1',
  nodes: [
    {
      id: 'input-1',
      type: 'input',
      name: 'Input',
      description: '',
      position: { x: 100, y: 100 },
      config: { prompt: 'Enter your message' },
      inputs: {},
      outputs: {
        result: { type: 'string', value: null },
      },
      dependencies: [],
      enabled: true,
      ui: { isStarter: true, isTerminal: false, showSourceHandle: true, showTargetHandle: false },
    },
  ],
  connections: [],
};

test.describe('Flow Chat Tests', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {{ id: string, name: string }} */
  let testFlow;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(90000);
    const token = readAuthToken();
    if (!token) throw new Error('No auth token found in e2e/.auth/user.json — run the setup first');

    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      let res = await context.request.post(`${BACKEND_BASE_URL}/api/v1/flows`, {
        headers: { Authorization: `Bearer ${token}` },
        data: TEST_FLOW_BASE,
        timeout: 30000,
      });

      if (res.status() === 409) {
        const listRes = await context.request.get(`${BACKEND_BASE_URL}/api/v1/flows`, {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 15000,
        });
        if (listRes.ok()) {
          const listBody = await listRes.json();
          const flowList = Array.isArray(listBody) ? listBody : (listBody.data ?? []);
          const stale = flowList.find((f) => f.name === TEST_FLOW_BASE.name);
          if (stale?.id) {
            await context.request.delete(`${BACKEND_BASE_URL}/api/v1/flows/${stale.id}`, {
              headers: { Authorization: `Bearer ${token}` },
              timeout: 15000,
            });
          }
        }
        res = await context.request.post(`${BACKEND_BASE_URL}/api/v1/flows`, {
          headers: { Authorization: `Bearer ${token}` },
          data: TEST_FLOW_BASE,
          timeout: 30000,
        });
      }

      if (!res.ok()) throw new Error(`Flow creation failed: ${res.status()}: ${await res.text()}`);
      const body = await res.json();
      testFlow = body.data ?? body;
    } finally {
      await context.close();
    }
  });

  test.afterAll(async ({ browser }) => {
    if (!testFlow?.id) return;
    const token = readAuthToken();
    if (!token) return;
    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      await context.request.delete(`${BACKEND_BASE_URL}/api/v1/flows/${testFlow.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
    } finally {
      await context.close();
    }
  });

  // ─── Group 1: Panel Toggle ───────────────────────────────────────────────────

  test.describe('Flow Chat — Panel Toggle', () => {
    test.beforeEach(async ({ flowChatPage }) => {
      await flowChatPage.gotoFlow(testFlow.id);
    });

    test('panel toggle button is visible in the flow builder header', async ({ flowChatPage }) => {
      await expect(flowChatPage.panelToggle).toBeVisible();
    });

    test('chat sidebar is visible after page load', async ({ flowChatPage }) => {
      await expect(flowChatPage.chatSidebar).toBeVisible();
    });

    test('chat input is visible inside the open sidebar', async ({ flowChatPage }) => {
      await expect(flowChatPage.chatInput).toBeVisible();
    });

    test('clicking the toggle button closes the sidebar', async ({ flowChatPage }) => {
      await flowChatPage.panelToggle.click();
      await expect(flowChatPage.chatSidebar).not.toBeVisible({ timeout: 5000 });
    });

    test('clicking the toggle again re-opens the sidebar', async ({ flowChatPage }) => {
      await flowChatPage.panelToggle.click();
      await expect(flowChatPage.chatSidebar).not.toBeVisible({ timeout: 5000 });
      await flowChatPage.panelToggle.click();
      await expect(flowChatPage.chatSidebar).toBeVisible({ timeout: 10000 });
    });
  });

  // ─── Group 2: Chat UI in Flow Context ───────────────────────────────────────

  test.describe('Flow Chat — Chat UI in Flow Context', () => {
    test.beforeEach(async ({ flowChatPage }) => {
      await flowChatPage.gotoFlow(testFlow.id);
    });

    test('send button is visible inside the flow chat panel', async ({ flowChatPage }) => {
      await expect(flowChatPage.sendButton).toBeVisible();
    });

    test('send button is disabled when input is empty', async ({ flowChatPage }) => {
      await expect(flowChatPage.sendButton).toBeDisabled();
    });

    test('typing in input enables the send button', async ({ flowChatPage }) => {
      await flowChatPage.chatInput.fill('hello');
      await expect(flowChatPage.sendButton).toBeEnabled();
    });

    test('flow header name is not visible (isFlowContext hides it)', async ({ flowChatPage }) => {
      await expect(
        flowChatPage.page.getByTestId('agent-chat-header-name')
      ).not.toBeAttached({ timeout: 5000 });
    });
  });

  // ─── Group 3: Execute Mode (real API) ───────────────────────────────────────

  test.describe('Flow Chat — Execute Mode', () => {
    test.beforeEach(async ({ flowChatPage }) => {
      await flowChatPage.gotoFlow(testFlow.id);
    });

    test('sent message text appears in the message list', async ({ flowChatPage, page }) => {
      const msg = 'ping-e2e-flow-chat-001';
      await flowChatPage.sendMessage(msg);
      await expect(page.getByText(msg)).toBeVisible({ timeout: 10000 });
    });

    test('send button shows Stop state while flow is executing', async ({ flowChatPage, page }) => {
      await page.route(
        `**/api/v1/flows/${testFlow.id}/execute/stream`,
        async (route) => {
          await new Promise((r) => setTimeout(r, 1500));
          await route.continue();
        }
      );

      await flowChatPage.chatInput.fill('ping-e2e-flow-stop');
      await flowChatPage.sendButton.click();
      await expect(flowChatPage.sendButton).toHaveAttribute('aria-label', 'Stop message', {
        timeout: 5000,
      });

      await flowChatPage.waitForResponse();
    });

    test('input is cleared after sending', async ({ flowChatPage }) => {
      await flowChatPage.sendMessage('ping-e2e-flow-clear');
      await expect(flowChatPage.chatInput).toHaveText('', { timeout: 5000 });
    });

    test('can send a second message in the same session', async ({ flowChatPage, page }) => {
      // Two sequential LLM streams under coverage instrumentation can exceed the
      // default 30 s test timeout — waitForResponse alone allows up to 60 s.
      test.setTimeout(150000);
      await flowChatPage.sendMessage('ping-e2e-flow-first');
      await flowChatPage.waitForResponse();
      const msg2 = 'ping-e2e-flow-second';
      await flowChatPage.sendMessage(msg2);
      await expect(page.getByText(msg2)).toBeVisible({ timeout: 10000 });
    });
  });
});
