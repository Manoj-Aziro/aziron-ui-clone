// @ts-check
/* global setTimeout */
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

/**
 * Batch 1 — Flow execution stream coverage.
 *
 * These tests drive richly-shaped, *mocked* `/execute/stream` SSE payloads through the
 * real flow execution pipeline (redux/thunks/flowChatThunk.js → redux/slices/flowChatSlice.js
 * → utils/flow-stream-display.js / utils/flow-completion.js). Mocking the stream makes the
 * stream-processing reducers run deterministically — no backend streaming behaviour coupling.
 *
 * Backend is still required to *create* the test flow (beforeAll); if that fails every test
 * is skipped, matching the convention in flow-chat.spec.js.
 *
 * Rendered progress labels asserted below come from flow-stream-display.js::resolveTitle and
 * are stable. Terminal events (flow_completed / flow_failed / agent_response_complete) are
 * placed LAST because the thunk cancels the reader and returns on them.
 */

const TEST_FLOW_BASE = {
  name: 'E2E Flow Execution Stream Test Flow',
  description: 'Created by automated e2e tests for flow execution stream coverage.',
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
      outputs: { result: { type: 'string', value: null } },
      dependencies: [],
      enabled: true,
      ui: { isStarter: true, isTerminal: false, showSourceHandle: true, showTargetHandle: false },
    },
  ],
  connections: [],
};

/** Serialise an array of event objects into an SSE response body. */
const sseBody = (events) => `${events.map((e) => `data: ${JSON.stringify(e)}`).join('\n\n')}\n\n`;

/** Fulfil a route with an event-stream body. */
const fulfillStream = (route, events) =>
  route.fulfill({
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
    body: sseBody(events),
  });

test.describe('Flow Chat — Execution Stream', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {{ id: string, name: string }} */
  let testFlow;

  /** Glob for the flow execute stream endpoint (flowVersion is null → no query string). */
  let executeStreamGlob;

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

      if (!res.ok()) {
        console.warn(`[flow-chat-execution] Setup skipped — ${res.status()}: ${await res.text()}`);
        return;
      }
      const body = await res.json();
      testFlow = body.data ?? body;
      executeStreamGlob = `**/api/v1/flows/${testFlow.id}/execute/stream**`;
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

  test.beforeEach(async ({ flowChatPage }) => {
    if (!testFlow) test.skip(true, 'Flow creation failed in beforeAll — backend unavailable');
    await flowChatPage.gotoFlow(testFlow.id);
  });

  // ── Test A: completed run with tool calls, node-result card and live panel ───
  test('completed run renders flow progress timeline with tool calls and node result', async ({
    flowChatPage,
    page,
  }) => {
    const executionId = 'exec-e2e-completed';
    const events = [
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T10:00:00Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 0, total_nodes: 3, percentage: 0 },
        },
        event: { event_type: 'flow_started', priority: 'low' },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T10:00:01Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 0, total_nodes: 3, percentage: 0 },
        },
        event: {
          event_type: 'node_started',
          node_id: 'n_parse',
          node_name: 'Parse User Input',
          node_type: 'agent_call',
          node_input: { node_config: { prompt: 'parse it' } },
        },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T10:00:02Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 0, total_nodes: 3, percentage: 10 },
        },
        event: {
          event_type: 'agent_thinking',
          node_id: 'n_parse',
          node_name: 'Parse User Input',
          message: 'Considering options',
          priority: 'medium',
        },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T10:00:03Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 0, total_nodes: 3, percentage: 20 },
        },
        event: {
          event_type: 'tool_call_start',
          node_id: 'n_parse',
          tool_call: { name: 'web_search', arguments: { q: 'hello' } },
        },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T10:00:04Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 1, total_nodes: 3, percentage: 40 },
        },
        event: {
          event_type: 'tool_call_result',
          node_id: 'n_parse',
          node_output: { name: 'web_search', result: { ok: true } },
        },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T10:00:05Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 1, total_nodes: 3, percentage: 50 },
        },
        // node_progress with a live panel → appendNodePanel
        event: {
          event_type: 'node_progress',
          node_id: 'n_sum',
          node_name: 'Summarize',
          node_type: 'agent_call',
          panel: { id: 'p1', type: 'text', title: 'Live update', markdown: 'partial...' },
        },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T10:00:06Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 2, total_nodes: 3, percentage: 80 },
        },
        // node_completed with rich output → addFlowNodeResult (FlowNodeResultCard)
        event: {
          event_type: 'node_completed',
          node_id: 'n_sum',
          node_name: 'Summarize',
          node_type: 'agent_call',
          node_output: { result: 'All done', metrics: { tokens: 42 } },
        },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'notification',
        timestamp: '2026-06-15T10:00:07Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 2, total_nodes: 3, percentage: 90 },
        },
        event: { event_type: 'rca_status_update', node_id: 'n_sum', priority: 'medium' },
        message: {
          role: 'assistant',
          show_in_conversation: true,
          content: 'Stage(1/1): wrapping up the run',
        },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T10:00:08Z',
        status: {
          flow_status: 'completed',
          progress: { completed_nodes: 3, total_nodes: 3, percentage: 100 },
        },
        event: { event_type: 'flow_completed', priority: 'info' },
      },
    ];

    await page.route(executeStreamGlob, (route) => fulfillStream(route, events));

    await flowChatPage.sendMessage('run the full flow');

    await expect(page.getByText('Flow Progress')).toBeVisible({ timeout: 10000 });
    const firstStep = page.getByText('Started: Parse User Input (Agent Call)');
    if (!(await firstStep.isVisible().catch(() => false))) {
      await page.getByRole('button', { name: /Flow Progress/i }).last().click();
    }
    await expect(page.getByText('Started: Parse User Input (Agent Call)')).toBeVisible();
    await expect(page.getByText('Running tool: web_search')).toBeVisible();
    await expect(page.getByText('Tool result: web_search')).toBeVisible();
    await expect(page.getByText('Completed: Summarize (Agent Call)')).toBeVisible();
    await expect(page.getByText('Stage(1/1): wrapping up the run')).toBeVisible();
    await expect(page.getByText('100%')).toBeVisible();
    await flowChatPage.waitForResponse();
  });

  // ── Test B: failed flow ──────────────────────────────────────────────────────
  test('failed flow surfaces a node failure in the progress timeline', async ({
    flowChatPage,
    page,
  }) => {
    const executionId = 'exec-e2e-failed';
    const events = [
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T11:00:00Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 0, total_nodes: 2, percentage: 0 },
        },
        event: { event_type: 'flow_started', priority: 'low' },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T11:00:01Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 0, total_nodes: 2, percentage: 0 },
        },
        event: {
          event_type: 'node_started',
          node_id: 'n_validate',
          node_name: 'Validate',
          node_type: 'tool',
        },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T11:00:02Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 0, total_nodes: 2, percentage: 0 },
        },
        event: {
          event_type: 'node_failed',
          node_id: 'n_validate',
          node_name: 'Validate',
          node_type: 'tool',
          node_error: 'validation blew up',
        },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T11:00:03Z',
        status: {
          flow_status: 'failed',
          progress: { completed_nodes: 0, total_nodes: 2, percentage: 0 },
        },
        event: { event_type: 'flow_failed', priority: 'high', message: 'Flow execution aborted' },
        message: { content: 'Flow execution aborted' },
      },
    ];

    await page.route(executeStreamGlob, (route) => fulfillStream(route, events));

    await flowChatPage.sendMessage('run the failing flow');

    await expect(page.getByText('Started: Validate (Tool)')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Failed: Validate (Tool)')).toBeVisible();
    await flowChatPage.waitForResponse();
  });

  // ── Test C: human-approval / input_required (awaiting approval state) ─────────
  test('input_required event puts the chat into awaiting-approval state', async ({
    flowChatPage,
    page,
  }) => {
    const executionId = 'exec-e2e-approval';
    const events = [
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T12:00:00Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 0, total_nodes: 1, percentage: 0 },
        },
        event: { event_type: 'flow_started', priority: 'low' },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T12:00:01Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 0, total_nodes: 1, percentage: 0 },
        },
        event: {
          event_type: 'node_started',
          node_id: 'n_approve',
          node_name: 'Manager Approval',
          node_type: 'human_approval',
          node_input: { node_config: { prompt: 'Do you approve the deployment?' } },
        },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T12:00:02Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 0, total_nodes: 1, percentage: 50 },
        },
        // No terminal event after this → thunk returns the awaitingApproval response.
        event: {
          event_type: 'input_required',
          node_id: 'n_approve',
          node_name: 'Manager Approval',
          node_type: 'human_approval',
          input_request: { prompt: 'Do you approve the deployment?', input_type: 'approval' },
        },
      },
    ];

    await page.route(executeStreamGlob, (route) => fulfillStream(route, events));

    await flowChatPage.sendMessage('start approval flow');

    // The thunk dispatches addAgentMessage(prompt) for input_required with a prompt.
    await expect(page.getByText('Do you approve the deployment?').first()).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByText('Awaiting input: Manager Approval (Human Approval)')).toBeVisible();
    // awaitingApproval → status idle → send button returns to its Send state.
    await flowChatPage.waitForResponse();
  });

  // ── Test D: final agent response (agent_response_complete terminal) ──────────
  test('agent_response_complete renders the final assistant message', async ({
    flowChatPage,
    page,
  }) => {
    const executionId = 'exec-e2e-final';
    const events = [
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T13:00:00Z',
        status: {
          flow_status: 'running',
          progress: { completed_nodes: 0, total_nodes: 1, percentage: 0 },
        },
        event: { event_type: 'flow_started', priority: 'low' },
      },
      {
        // Top-level agent_response_complete → thunk returns early with this content.
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        event_type: 'agent_response_complete',
        content: 'The flow analysis result is forty-two.',
        timestamp: '2026-06-15T13:00:01Z',
      },
    ];

    await page.route(executeStreamGlob, (route) => fulfillStream(route, events));

    await flowChatPage.sendMessage('give me the final answer');

    await expect(page.getByText('The flow analysis result is forty-two.')).toBeVisible({
      timeout: 10000,
    });
    await flowChatPage.waitForResponse();
  });

  // ── Test E: stop / abort mid-execution ───────────────────────────────────────
  test('clicking stop aborts an in-flight flow execution', async ({ flowChatPage, page }) => {
    // Delay the stream long enough that the request is still in-flight when we click Stop.
    await page.route(executeStreamGlob, async (route) => {
      await new Promise((r) => setTimeout(r, 4000));
      try {
        await fulfillStream(route, [
          {
            flow_id: testFlow.id,
            type: 'event',
            status: { flow_status: 'completed', progress: { percentage: 100 } },
            event: { event_type: 'flow_completed' },
          },
        ]);
      } catch {
        // Request was aborted before fulfilment — expected.
      }
    });

    const msg = 'ping-e2e-flow-abort';
    await flowChatPage.chatInput.fill(msg);
    await flowChatPage.sendButton.click();

    // pending sets status=loading synchronously → button flips to Stop.
    await expect(flowChatPage.sendButton).toHaveAttribute('aria-label', 'Stop message', {
      timeout: 5000,
    });

    // Clicking again calls handleStopMessage → abort() → sendFlowMessage.rejected(aborted).
    await flowChatPage.sendButton.click();

    // Aborted branch sets status=idle → button returns to Send; user message remains visible.
    await expect(flowChatPage.sendButton).toHaveAttribute('aria-label', 'Send message', {
      timeout: 10000,
    });
    await expect(page.getByText(msg)).toBeVisible();
  });

  // ── Real backend execution (option 3 — no mocks) ─────────────────────────────
  // These tests drive a genuine flow execution against the live backend: no
  // page.route, real /execute/stream SSE. They verify the end-to-end contract
  // (send → real stream → completion) that the mocked tests above cannot.
  test.describe('Flow Chat — Real backend execution (no mocks)', () => {
    test('runs the flow against the real backend and returns to idle', async ({
      flowChatPage,
      page,
    }) => {
      test.setTimeout(120000);
      const msg = 'ping-e2e-flow-real-smoke';
      await flowChatPage.sendMessage(msg);
      await expect(page.getByText(msg)).toBeVisible({ timeout: 15000 });
      // Real SSE execution completes — the Stop button reverts to Send.
      await flowChatPage.waitForResponse();
      await expect(flowChatPage.sendButton).toHaveAttribute('aria-label', 'Send message', {
        timeout: 60000,
      });
    });
  });
});
