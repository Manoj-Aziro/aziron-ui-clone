// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

/**
 * Batch 8 — Chat rich-content rendering (hybrid: real browser, mocked structured payloads).
 *
 * The chat structured-renderers only run when a message carries a structured payload, which a
 * real LLM won't emit deterministically. Like Batches 1–2, these tests drive *mocked*
 * /execute/stream content so the rendering code runs against the real DOM:
 *
 *   - components/chat/FlowNodeResultCard.jsx  → rich node_completed output
 *     (metrics, execution details, panels: text/table/metric_group/chart_image/unknown,
 *      adaptive card)
 *   - components/chat/renderers/* + json-renderer/*  → a ```json-renderer fence in the
 *     assistant message renders charts / table / content / metrics / layout via
 *     Streamdown → rehypeStructuredFenceRenderer → StructuredFenceRenderer → JsonRenderer.
 *
 * Spec format mirrors src/components/chat/renderers/__tests__/JsonRenderer.test.jsx.
 */

const TEST_FLOW_BASE = {
  name: 'E2E Chat Rich Content Test Flow',
  description: 'Created by automated e2e tests for chat rich-content rendering coverage.',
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

const sseBody = (events) => `${events.map((e) => `data: ${JSON.stringify(e)}`).join('\n\n')}\n\n`;
const fulfillStream = (route, events) =>
  route.fulfill({
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
    body: sseBody(events),
  });

/** Wrap a json-render spec in a markdown ```json-renderer fence. */
const renderFence = (spec) =>
  `Here is the rendered output:\n\n\`\`\`json-renderer\n${JSON.stringify(spec)}\n\`\`\`\n`;

test.describe('Chat — Rich content rendering', () => {
  test.use({ storageState: undefined });

  test('renders charts, a table and content from a json-renderer fence', async ({ page }) => {
    await page.goto('/?e2e-chat-rich-content-mock=json-renderer', {
      waitUntil: 'domcontentloaded',
    });

    const result = await page.evaluate(async () => {
      const { exerciseJsonRendererFence } = await import(
        '/e2e/fixtures/chat-rendering-logic-exerciser.jsx'
      );
      return exerciseJsonRendererFence();
    });

    expect(result.areaChart).toBe(true);
    expect(result.barChart).toBe(true);
    expect(result.pieChart).toBe(true);
    expect(result.text).toContain('Rendered analytics summary.');
    expect(result.text).toContain('Product');
    expect(result.text).toContain('Pro Plan');
  });
});

test.describe('Chat — Rich content rendering', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {{ id: string, name: string }} */
  let testFlow;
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
        console.warn(`[chat-rich-content] Setup skipped — ${res.status()}: ${await res.text()}`);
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

  // ── FlowNodeResultCard: rich node output ────────────────────────────────────
  test('renders a FlowNodeResultCard with metrics, panels and an adaptive card', async ({
    flowChatPage,
    page,
  }) => {
    const executionId = 'exec-e2e-richcard';
    const nodeOutput = {
      status: 'success',
      inference_metrics: {
        violations_count: 3,
        violation_rate_pct: 62.5,
        fps: 30,
        total_frames: 1000,
        violation_frames: 625,
        resolution: '1920x1080',
        violation_classes_detected: ['no_helmet', 'no_vest'],
      },
      uploaded_count: 12,
      upload_summary: '12 images uploaded',
      batch_id: 'batch-789',
      inference_status: 'completed',
      panels: [
        { type: 'text', title: 'Notes', body: 'All frames processed.' },
        {
          type: 'table',
          title: 'Per-class',
          columns: ['Class', 'Count'],
          rows: [
            ['no_helmet', '2'],
            ['no_vest', '1'],
          ],
        },
        {
          type: 'metric_group',
          title: 'Quick Stats',
          metrics: { Accuracy: { value: '92', unit: '%' }, Latency: { value: '120', unit: 'ms' } },
        },
        { type: 'chart_image', title: 'Trend', artifact_path: 'results/trend.png' },
        { type: 'mystery', title: 'Unknown Panel', foo: 'bar' },
      ],
      adaptive_card: {
        body: [
          { type: 'TextBlock', text: 'Compliance Alert', size: 'Large', weight: 'Bolder' },
          {
            type: 'FactSet',
            facts: [
              { title: 'Site', value: 'Plant A' },
              { title: 'Shift', value: 'Night' },
            ],
          },
          { type: 'Container', items: [{ type: 'TextBlock', text: 'Review required.' }] },
        ],
      },
    };

    const events = [
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T14:00:00Z',
        status: { flow_status: 'running', progress: { percentage: 50 } },
        event: { event_type: 'flow_started', priority: 'low' },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T14:00:01Z',
        status: { flow_status: 'running', progress: { percentage: 90 } },
        event: {
          event_type: 'node_completed',
          node_id: 'n_scan',
          node_name: 'Compliance Scan',
          node_type: 'agent_call',
          node_output: nodeOutput,
        },
      },
      {
        execution_id: executionId,
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T14:00:02Z',
        status: { flow_status: 'completed', progress: { percentage: 100 } },
        event: { event_type: 'flow_completed', priority: 'info' },
      },
    ];

    await page.route(executeStreamGlob, (route) => fulfillStream(route, events));

    await flowChatPage.sendMessage('run compliance scan');

    // FlowNodeResultCard sections + panels + adaptive card.
    await expect(page.getByText('Inference Metrics')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Violations')).toBeVisible();
    await expect(page.getByText('All frames processed.')).toBeVisible();
    await expect(page.getByText('Accuracy')).toBeVisible();
    await expect(page.getByText('Notification Card')).toBeVisible();
    await expect(page.getByText('Compliance Alert')).toBeVisible();
    await flowChatPage.waitForResponse();
  });

  // ── json-renderer: charts + table + content + metrics + layout via fence ────
  test('flow chat renders charts, a table and content from a json-renderer fence', async ({
    flowChatPage,
    page,
  }) => {
    const spec = {
      root: 'root-1',
      elements: {
        'root-1': {
          type: 'root',
          props: { title: 'Analytics Dashboard' },
          children: ['txt-1', 'list-1', 'metrics-1', 'card-1', 'area-1', 'bar-1', 'pie-1', 'tbl-1'],
        },
        'txt-1': { type: 'text', props: { text: 'Rendered analytics summary.' } },
        'list-1': {
          type: 'list',
          props: { title: 'Highlights', items: ['Revenue up 12%', 'Churn down 3%'] },
        },
        'metrics-1': {
          type: 'metrics',
          props: {
            title: 'KPIs',
            metrics: [
              { label: 'MRR', value: 1200, unit: 'k', trend: 'up' },
              { label: 'Orders', value: 345, trend: 'flat' },
            ],
          },
        },
        'card-1': { type: 'card', props: { title: 'Summary Card' }, children: ['card-txt'] },
        'card-txt': { type: 'text', props: { text: 'Card body content.' } },
        'area-1': {
          type: 'areachart',
          props: {
            data: [
              { label: 'Jan', value: 3 },
              { label: 'Feb', value: 9 },
            ],
          },
        },
        'bar-1': {
          type: 'barchart',
          props: {
            data: [
              { label: 'Jan', value: 7 },
              { label: 'Feb', value: 12 },
            ],
          },
        },
        'pie-1': {
          type: 'piechart',
          props: {
            data: [
              { name: 'A', value: 30 },
              { name: 'B', value: 70 },
            ],
          },
        },
        'tbl-1': {
          type: 'table',
          props: {
            columns: [
              { key: 'name', label: 'Product' },
              { key: 'sales', label: 'Sales' },
            ],
            rows: [
              { name: 'Pro Plan', sales: 320 },
              { name: 'Starter Kit', sales: 215 },
            ],
          },
        },
      },
    };

    const events = [
      {
        execution_id: 'exec-e2e-jsonrender',
        flow_id: testFlow.id,
        type: 'event',
        timestamp: '2026-06-15T15:00:00Z',
        status: { flow_status: 'running', progress: { percentage: 50 } },
        event: { event_type: 'flow_started', priority: 'low' },
      },
      {
        execution_id: 'exec-e2e-jsonrender',
        flow_id: testFlow.id,
        type: 'event',
        event_type: 'agent_response_complete',
        content: renderFence(spec),
        timestamp: '2026-06-15T15:00:01Z',
      },
    ];

    await page.route(executeStreamGlob, (route) => fulfillStream(route, events));

    await flowChatPage.sendMessage('build the analytics dashboard');

    // Charts render with data-testid="chart-<type>".
    await expect(page.getByTestId('chart-areachart')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('chart-barchart')).toBeVisible();
    await expect(page.getByTestId('chart-piechart')).toBeVisible();
    // Table (data-display), content (text/list), card (layout).
    await expect(page.getByText('Product')).toBeVisible();
    await expect(page.getByText('Pro Plan')).toBeVisible();
    await expect(page.getByText('Rendered analytics summary.')).toBeVisible();
    await expect(page.getByText('Revenue up 12%')).toBeVisible();
    await expect(page.getByText('Card body content.')).toBeVisible();
    await flowChatPage.waitForResponse();
  });
});
