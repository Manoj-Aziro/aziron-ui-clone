// @ts-check
/* global setTimeout */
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
        `**/api/v1/flows/${testFlow.id}/execute/stream**`,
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

      await flowChatPage.sendButton.click();
      await expect(flowChatPage.sendButton).toHaveAttribute('aria-label', 'Send message', {
        timeout: 10000,
      });
    });

    test('input is cleared after sending', async ({ flowChatPage }) => {
      await flowChatPage.sendMessage('ping-e2e-flow-clear');
      await expect(flowChatPage.chatInput).toHaveText('', { timeout: 5000 });
    });

    test('can send a second message in the same session', async ({ flowChatPage, page }) => {
      test.setTimeout(150000);
      let streamCount = 0;
      await page.route(`**/api/v1/flows/${testFlow.id}/execute/stream**`, async (route) => {
        streamCount += 1;
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
          body: `data: ${JSON.stringify({
            event_type: 'agent_response_complete',
            content: `flow response ${streamCount}`,
          })}\n\n`,
        });
      });

      await flowChatPage.sendMessage('ping-e2e-flow-first');
      await flowChatPage.waitForResponse();
      const msg2 = 'ping-e2e-flow-second';
      await flowChatPage.sendMessage(msg2);
      await expect(page.getByText(msg2)).toBeVisible({ timeout: 10000 });
    });

    test('renders flow progress timeline from execute stream events', async ({
      flowChatPage,
      page,
    }) => {
      const streamLines = [
        {
          event_id: 'evt-flow-start',
          execution_id: 'exec-e2e-progress',
          flow_id: testFlow.id,
          type: 'event',
          timestamp: '2026-06-03T09:53:38Z',
          status: {
            flow_status: 'running',
            progress: { completed_nodes: 0, total_nodes: 2, percentage: 0 },
          },
          event: { event_type: 'flow_started', priority: 'low' },
        },
        {
          event_id: 'evt-node-start',
          execution_id: 'exec-e2e-progress',
          flow_id: testFlow.id,
          type: 'event',
          timestamp: '2026-06-03T09:53:39Z',
          status: {
            flow_status: 'running',
            progress: { completed_nodes: 0, total_nodes: 2, percentage: 0 },
          },
          event: {
            event_type: 'node_started',
            node_id: 'parse_user_input',
            node_name: 'Parse User Input',
            node_type: 'agent_call',
          },
        },
        {
          event_id: 'evt-tool-result',
          execution_id: 'exec-e2e-progress',
          flow_id: testFlow.id,
          type: 'event',
          timestamp: '2026-06-03T09:53:40Z',
          status: {
            flow_status: 'running',
            progress: { completed_nodes: 1, total_nodes: 2, percentage: 50 },
          },
          event: {
            event_type: 'tool_call_result',
            node_id: 'parse_user_input',
            node_name: 'Parse User Input',
            node_type: 'agent_call',
            node_output: { name: 'execute_remote_command', result: { stdout: 'ok' } },
          },
        },
        {
          event_id: 'evt-approval',
          execution_id: 'exec-e2e-progress',
          flow_id: testFlow.id,
          type: 'event',
          timestamp: '2026-06-03T09:53:41Z',
          status: {
            flow_status: 'running',
            progress: { completed_nodes: 1, total_nodes: 2, percentage: 50 },
          },
          event: {
            event_type: 'approval_requested',
            node_id: 'approve_scaling',
            node_name: 'Approve Scaling',
            node_type: 'human_approval',
            priority: 'high',
          },
        },
        {
          event_id: 'evt-visible-notification',
          execution_id: 'exec-e2e-progress',
          flow_id: testFlow.id,
          type: 'notification',
          timestamp: '2026-06-03T09:53:41Z',
          status: {
            flow_status: 'running',
            progress: { completed_nodes: 1, total_nodes: 2, percentage: 50 },
          },
          event: {
            event_type: 'rca_status_update',
            node_id: 'approve_scaling',
            node_name: 'Approve Scaling',
            priority: 'medium',
          },
          message: {
            role: 'assistant',
            show_in_conversation: true,
            content: 'Stage(2/8): Getting Issue Summary...',
          },
        },
        {
          event_id: 'evt-flow-complete',
          execution_id: 'exec-e2e-progress',
          flow_id: testFlow.id,
          type: 'event',
          timestamp: '2026-06-03T09:53:42Z',
          status: {
            flow_status: 'completed',
            progress: { completed_nodes: 2, total_nodes: 2, percentage: 100 },
          },
          event: { event_type: 'flow_completed', priority: 'info' },
        },
      ];

      await page.route(`**/api/v1/flows/${testFlow.id}/execute/stream**`, async (route) => {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
          body: `${streamLines.map((line) => `data: ${JSON.stringify(line)}`).join('\n\n')}\n\n`,
        });
      });

      await flowChatPage.sendMessage('show flow progress timeline');

      await expect(page.getByText('Flow Progress')).toBeVisible({ timeout: 10000 });
      const firstStep = page.getByText('Started: Parse User Input (Agent Call)');
      if (!(await firstStep.isVisible().catch(() => false))) {
        await page.getByRole('button', { name: /Flow Progress/i }).last().click();
      }
      await expect(page.getByText('Started: Parse User Input (Agent Call)')).toBeVisible();
      await expect(page.getByText('agent call')).toBeVisible();
      await expect(page.getByText('Tool result: execute_remote_command')).toBeVisible();
      await expect(page.getByText('Awaiting input: Approve Scaling (Human Approval)')).toBeVisible();
      await expect(page.getByText('Rca Status Update')).toBeVisible();
      await expect(page.getByText('Stage(2/8): Getting Issue Summary...')).toBeVisible();
      await expect(page.getByText('100%')).toBeVisible();
      await flowChatPage.waitForResponse();
    });
  });
});
