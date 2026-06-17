// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

/**
 * Batch 2 — Flow builder graph coverage.
 *
 * Drives the builder's data-load and execution-history paths with *mocked* read
 * endpoints so the pure transform code runs deterministically:
 *
 *   GET /api/v1/flows/:id              → useFlowHydration → unwrapFlowResponse →
 *                                        useFlowGraphState → convertBackendFlowToReactFlow
 *                                        (components/flow-builder/utils.js)
 *   GET /api/v1/flows/:id/versions     → useFlowVersions → normalizeFlowVersionOptions
 *   GET /api/v1/flows/:id/executions   → useFlowExecutionHistory → normalizeFlowExecutionHistory
 *   GET /api/v1/executions/:exId       → normalizeExecutionDetailToFlowSnapshot
 *   GET /api/v1/executions/:exId/conversation
 *                                      → normalizeExecutionConversationPayload +
 *                                        buildChatMessagesFromExecutionConversation
 *                                        (components/flow-builder/normalizers.js)
 *
 * Backend is required only to *create* the placeholder flow (beforeAll); GET /flows/:id is
 * then overridden per-test with a richer payload. If creation fails, all tests skip.
 */

const TEST_FLOW_BASE = {
  name: 'E2E Flow Builder Graph Test Flow',
  description: 'Created by automated e2e tests for flow builder graph coverage.',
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

/** A richer multi-node flow used to exercise convertBackendFlowToReactFlow + edge/handle/icon helpers. */
const richFlowNodes = [
  {
    id: 'input-1',
    type: 'input',
    name: 'Collect Input',
    description: 'Starting node',
    position: { x: 80, y: 140 },
    config: { prompt: 'Enter' },
    inputs: {},
    outputs: { result: { type: 'string', value: null } },
    dependencies: [],
    enabled: true,
    ui: { isStarter: true, isTerminal: false, showSourceHandle: true, showTargetHandle: false },
  },
  {
    id: 'agent-1',
    type: 'agent_call',
    name: 'Run Agent',
    description: 'Runs an agent',
    position: { x: 360, y: 140 },
    config: {},
    inputs: {},
    outputs: { result: { type: 'string', value: null } },
    dependencies: ['input-1'],
    enabled: true,
    ui: { isStarter: false, isTerminal: false, showSourceHandle: true, showTargetHandle: true },
  },
  {
    id: 'tool-1',
    type: 'tool',
    name: 'Call Tool',
    description: 'Calls a tool',
    position: { x: 640, y: 140 },
    config: {},
    inputs: {},
    outputs: {},
    dependencies: ['agent-1'],
    enabled: true,
    ui: { isStarter: false, isTerminal: false, showSourceHandle: true, showTargetHandle: true },
  },
  {
    id: 'output-1',
    type: 'output',
    name: 'Final Output',
    description: 'Terminal node',
    position: { x: 920, y: 140 },
    config: {},
    inputs: {},
    outputs: {},
    dependencies: ['tool-1'],
    enabled: true,
    ui: { isStarter: false, isTerminal: true, showSourceHandle: false, showTargetHandle: true },
  },
];

const richFlowConnections = [
  { id: 'c1', source: 'input-1', target: 'agent-1' },
  { id: 'c2', source: 'agent-1', target: 'tool-1' },
  { id: 'c3', source: 'tool-1', target: 'output-1' },
];

const flowVersionsPayload = {
  versions: [
    { id: 'v3', version: 3, created_at: '2026-06-12T10:00:00Z' },
    { id: 'v2', version: 2, created_at: '2026-06-11T10:00:00Z' },
    { id: 'v1', version: 1, created_at: '2026-06-10T10:00:00Z' },
  ],
};

const executionsPayload = {
  executions: [
    {
      id: 'exec-hist-001',
      status: 'completed',
      started_at: '2026-06-10T09:00:00Z',
      completed_at: '2026-06-10T09:01:00Z',
    },
    {
      id: 'exec-hist-002',
      status: 'failed',
      started_at: '2026-06-09T08:00:00Z',
      completed_at: '2026-06-09T08:00:30Z',
    },
  ],
  has_more: false,
};

const executionDetailPayload = {
  id: 'exec-hist-001',
  execution_id: 'exec-hist-001',
  status: 'completed',
  current_node: 'agent-1',
  node_statuses: { 'input-1': 'completed', 'agent-1': 'completed' },
  executed_nodes: [
    {
      node_id: 'input-1',
      status: 'completed',
      started_at: '2026-06-10T09:00:00Z',
      completed_at: '2026-06-10T09:00:05Z',
      input: { user_prompt: 'hello' },
      output: { result: 'hello' },
    },
    {
      node_id: 'agent-1',
      node_type: 'agent_call',
      status: 'completed',
      started_at: '2026-06-10T09:00:06Z',
      completed_at: '2026-06-10T09:00:40Z',
      output: { result: 'final answer' },
    },
  ],
  variables: { topic: 'coverage' },
};

const executionConversationPayload = {
  execution_id: 'exec-hist-001',
  messages: [
    {
      id: 'm1',
      execution_id: 'exec-hist-001',
      node_id: 'input-1',
      node_name: 'Collect Input',
      event_type: 'user_prompt',
      message: 'Replayed user request',
      created_at: '2026-06-10T09:00:01Z',
    },
    {
      id: 'm2',
      execution_id: 'exec-hist-001',
      node_id: 'agent-1',
      node_name: 'Run Agent',
      node_type: 'agent_call',
      event_type: 'node_completed',
      message: 'Replayed analysis summary',
      node_output: { result: 'final answer' },
      created_at: '2026-06-10T09:00:30Z',
    },
  ],
};

const fulfillJson = (route, body) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

test.describe('Flow Builder — Graph & History', () => {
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

      if (!res.ok()) {
        console.warn(`[flow-builder-graph] Setup skipped — ${res.status()}: ${await res.text()}`);
        return;
      }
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

  test.beforeEach(() => {
    if (!testFlow) test.skip(true, 'Flow creation failed in beforeAll — backend unavailable');
  });

  /** Override GET /flows/:id with the rich multi-node payload. */
  async function mockRichFlow(page) {
    await page.route(`**/api/v1/flows/${testFlow.id}`, (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      return fulfillJson(route, {
        data: {
          ...TEST_FLOW_BASE,
          id: testFlow.id,
          name: testFlow.name,
          start_node: 'input-1',
          nodes: richFlowNodes,
          connections: richFlowConnections,
        },
      });
    });
  }

  async function gotoBuilder(page) {
    await page.goto(`/flows/${testFlow.id}`);
    await expect(page).toHaveURL(new RegExp(`/flows/${testFlow.id}`), { timeout: 15000 });
    await expect(page.locator('.react-flow')).toBeVisible({ timeout: 15000 });
  }

  // ── Test 1: rich multi-node flow renders (convertBackendFlowToReactFlow) ─────
  test('loads a multi-node flow and renders all nodes and edges', async ({ page }) => {
    await mockRichFlow(page);
    await page.route(`**/api/v1/flows/${testFlow.id}/versions**`, (route) =>
      fulfillJson(route, flowVersionsPayload)
    );

    await gotoBuilder(page);

    // base-node renders data.label for each converted backend node.
    await expect(page.getByText('Collect Input')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Run Agent')).toBeVisible();
    await expect(page.getByText('Call Tool')).toBeVisible();
    await expect(page.getByText('Final Output')).toBeVisible();

    // 4 nodes + edges converted onto the React Flow canvas.
    expect(await page.locator('.react-flow__node').count()).toBeGreaterThanOrEqual(4);
    expect(await page.locator('.react-flow__edge').count()).toBeGreaterThanOrEqual(1);
  });

  // ── Test 2: execution history list (normalizeFlowExecutionHistory) ──────────
  test('execution history tab lists past executions', async ({ page }) => {
    await page.route(`**/api/v1/flows/${testFlow.id}/executions**`, (route) =>
      fulfillJson(route, executionsPayload)
    );

    await gotoBuilder(page);

    // DockHeader exposes Logs / History tabs; clicking History opens the dock panel.
    await page.getByRole('tab', { name: 'History' }).click();

    await expect(page.getByText('exec-hist-001')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('exec-hist-002')).toBeVisible();
    expect(
      await page.locator('.flow-builder__execution-history-row').count()
    ).toBeGreaterThanOrEqual(2);
  });

  // ── Test 3: select execution → detail + conversation normalizers ────────────
  test('selecting an execution replays its conversation and loads its snapshot', async ({
    page,
  }) => {
    await mockRichFlow(page);
    await page.route(`**/api/v1/flows/${testFlow.id}/executions**`, (route) =>
      fulfillJson(route, executionsPayload)
    );
    // Register detail before conversation so the more specific /conversation route
    // (registered last → highest priority) wins for the conversation URL.
    await page.route(`**/api/v1/executions/exec-hist-001**`, (route) =>
      fulfillJson(route, executionDetailPayload)
    );
    await page.route(`**/api/v1/executions/exec-hist-001/conversation**`, (route) =>
      fulfillJson(route, executionConversationPayload)
    );

    await gotoBuilder(page);

    await page.getByRole('tab', { name: 'History' }).click();
    const row = page.locator('.flow-builder__execution-history-row', { hasText: 'exec-hist-001' });
    await expect(row).toBeVisible({ timeout: 10000 });
    await row.click();

    // Selecting a row dispatches setBuilderSidebarTab('chat') + replays the
    // normalized conversation messages into the chat sidebar.
    await expect(page.getByText('Replayed analysis summary')).toBeVisible({ timeout: 15000 });
  });

  // ── Test 4: empty execution history → empty-state branch ────────────────────
  test('execution history shows an empty state when there are no runs', async ({ page }) => {
    await page.route(`**/api/v1/flows/${testFlow.id}/executions**`, (route) =>
      fulfillJson(route, { executions: [], has_more: false })
    );

    await gotoBuilder(page);

    await page.getByRole('tab', { name: 'History' }).click();
    await expect(page.getByText('No execution history yet')).toBeVisible({ timeout: 10000 });
  });

  // ── Test 5: refresh history re-fetches the list ─────────────────────────────
  test('refresh history button re-fetches the execution list', async ({ page }) => {
    let fetchCount = 0;
    await page.route(`**/api/v1/flows/${testFlow.id}/executions**`, (route) => {
      fetchCount += 1;
      return fulfillJson(route, executionsPayload);
    });

    await gotoBuilder(page);

    await page.getByRole('tab', { name: 'History' }).click();
    await expect(page.getByText('exec-hist-001')).toBeVisible({ timeout: 10000 });
    const countAfterInitial = fetchCount;

    await page.getByRole('button', { name: 'Refresh history' }).click();

    await expect.poll(() => fetchCount, { timeout: 10000 }).toBeGreaterThan(countAfterInitial);
    await expect(page.getByText('exec-hist-001')).toBeVisible();
  });

  // ── Real backend (option 3 — no mocks) ──────────────────────────────────────
  // These tests load the real flow + real execution history with no page.route,
  // exercising the same hydration/normalizer code against the live backend.
  test.describe('Flow Builder — Real backend (no mocks)', () => {
    test('loads the real flow into the builder canvas', async ({ page }) => {
      await gotoBuilder(page);
      await expect(page.locator('.react-flow__node').first()).toBeVisible({ timeout: 15000 });
      // The created flow has a single "Input" node.
      await expect(page.getByText('Input').first()).toBeVisible({ timeout: 10000 });
    });

    test('execution history shows rows or empty state from the real backend', async ({ page }) => {
      await gotoBuilder(page);
      await page.getByRole('tab', { name: 'History' }).click();
      const rows = page.locator('.flow-builder__execution-history-row');
      const empty = page.getByText('No execution history yet');
      await expect(rows.first().or(empty)).toBeVisible({ timeout: 15000 });
    });
  });
});
