// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

/**
 * Batch 14 — Chat json-renderer utilities (hybrid: real browser, mocked agent stream).
 *
 * Verifies the json-renderer rendering pipeline by streaming agent messages whose content
 * is a ```json-renderer fence. Streamdown → rehypeStructuredFenceRenderer →
 * StructuredFenceRenderer → JsonRenderer renders the spec through the registry, so each
 * assertion below maps to a concrete renderer/utility output:
 *
 *   components/supported/charts/* + charts/common.js
 *     getCartesianConfig (object-rows / labels+datasets / primitive-array),
 *     getPieConfig (records / labels+datasets), getRadarConfig, getScatterConfig
 *   components/supported/{content,layout,data-display,metrics}.jsx
 *     Text/Heading/Paragraph/List/Metrics/Card/Section/Row/Column/Table renderers
 *   components/supported/helpers.js          propsOf / arr / isRecord / str
 *   utils/getProps.js                        extractJsonRendererStyle (object/string/numeric-key)
 *   utils/legacyBlocks.js                    legacyBlockToElement + convertLegacyPayloadToSpec
 *   utils/createRegistryProxy.js             FallbackRenderer for unknown component types
 *
 * Verified against source: ListRenderer renders items (not title); Root/Section/Card/Metrics
 * render their title; FallbackRenderer renders the `title` prop as text.
 *
 * The agent stream is mocked per-test; rendering runs in the real browser.
 */

const sse = (events) => `${events.map((e) => `data: ${JSON.stringify(e)}`).join('\n\n')}\n\n`;

/**
 * Build agent content that is a single json-renderer fence wrapping `spec`.
 * @param {object} spec
 * @returns {string}
 */
const fence = (spec) => `\`\`\`json-renderer\n${JSON.stringify(spec)}\n\`\`\``;

const TEST_AGENT_BASE = {
  name: 'E2E JSON Renderer Test Agent',
  description: 'Created by automated e2e tests for json-renderer utilities coverage.',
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

test.describe('Chat — JSON Renderer utilities', () => {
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
          `[chat-json-renderer-utilities] Setup skipped — ${res.status()}: ${await res.text()}`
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

  /**
   * Mock the agent stream to return a single json-renderer fence message.
   * @param {import('@playwright/test').Page} page
   * @param {object} spec
   */
  async function streamFence(page, spec) {
    await page.route(`**/api/v1/agents/${testAgent.id}/stream`, (route) =>
      route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
        body: sse([{ event_type: 'agent_response_complete', content: fence(spec) }]),
      })
    );
  }

  // ── Test 1: every chart type + all charts/common.js config paths ────────────
  test('renders all chart types across every data-config path', async ({ agentChatPage, page }) => {
    const spec = {
      root: 'root-1',
      elements: {
        'root-1': {
          type: 'root',
          props: {},
          children: ['line-1', 'bar-1', 'area-1', 'pie-1', 'donut-1', 'radar-1', 'scatter-1'],
        },
        // getCartesianConfig path A — object rows with explicit xKey + yKeys.
        'line-1': {
          type: 'linegraph',
          props: {
            data: [
              { month: 'Jan', revenue: 100, margin: 24 },
              { month: 'Feb', revenue: 140, margin: 28 },
            ],
            xKey: 'month',
            yKeys: ['revenue', 'margin'],
          },
        },
        // getCartesianConfig path B — labels + datasets (Chart.js-style).
        'bar-1': {
          type: 'barchart',
          props: {
            labels: ['Q1', 'Q2', 'Q3'],
            datasets: [
              { label: 'Target', data: [1000, 1200, 1100] },
              { label: 'Actual', data: [950, 1300, 1050] },
            ],
          },
        },
        // getCartesianConfig path C — primitive value array.
        'area-1': { type: 'areachart', props: { data: [10, 25, 30, 18, 40] } },
        // getPieConfig path A — object records (name/value).
        'pie-1': {
          type: 'piechart',
          props: {
            data: [
              { name: 'Desktop', value: 45 },
              { name: 'Mobile', value: 35 },
            ],
          },
        },
        // getPieConfig path B — labels + first dataset.
        'donut-1': {
          type: 'donutchart',
          props: { labels: ['Approved', 'Pending'], datasets: [{ data: [60, 40] }] },
        },
        // getRadarConfig (reuses cartesian).
        'radar-1': {
          type: 'radarchart',
          props: {
            data: [
              { skill: 'Comms', score: 85 },
              { skill: 'Tech', score: 92 },
            ],
            xKey: 'skill',
            yKeys: ['score'],
          },
        },
        // getScatterConfig (x/y points).
        'scatter-1': {
          type: 'scatterchart',
          props: {
            points: [
              { x: 10, y: 20 },
              { x: 25, y: 35 },
            ],
          },
        },
      },
    };

    await streamFence(page, spec);
    await agentChatPage.sendMessage('render charts');

    await expect(page.getByTestId('chart-linegraph')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('chart-barchart')).toBeVisible();
    await expect(page.getByTestId('chart-areachart')).toBeVisible();
    await expect(page.getByTestId('chart-piechart')).toBeVisible();
    await expect(page.getByTestId('chart-donutchart')).toBeVisible();
    await expect(page.getByTestId('chart-radarchart')).toBeVisible();
    await expect(page.getByTestId('chart-scatterchart')).toBeVisible();
    await agentChatPage.waitForResponse();
  });

  // ── Test 2: legacy {title, blocks} → convertLegacyPayloadToSpec ─────────────
  test('converts and renders the legacy block format', async ({ agentChatPage, page }) => {
    const legacySpec = {
      title: 'Legacy Blocks Demo',
      blocks: [
        { type: 'text', text: 'A legacy text block.' },
        { type: 'list', title: 'Features', items: ['Alpha item', 'Beta item'] },
        {
          type: 'metrics',
          title: 'Performance',
          metrics: [
            { label: 'Uptime', value: '99.9', unit: '%' },
            { label: 'Latency', value: '120', unit: 'ms' },
          ],
        },
        {
          type: 'section',
          title: 'Details Section',
          children: [{ type: 'text', text: 'Nested section text.' }],
        },
        {
          type: 'card',
          title: 'Summary Card',
          children: [{ type: 'text', text: 'Card inner text.' }],
        },
      ],
    };

    await streamFence(page, legacySpec);
    await agentChatPage.sendMessage('render legacy blocks');

    // text block → TextRenderer.
    await expect(page.getByText('A legacy text block.')).toBeVisible({ timeout: 15000 });
    // list block → ListRenderer renders ITEMS only (the "Features" title is never rendered).
    await expect(page.getByText('Alpha item')).toBeVisible();
    await expect(page.getByText('Beta item')).toBeVisible();
    await expect(page.getByText('Features')).toHaveCount(0);
    // metrics block → MetricsRenderer renders title + labels.
    await expect(page.getByText('Performance')).toBeVisible();
    await expect(page.getByText('Uptime')).toBeVisible();
    // section + card → render title (h4) + nested children.
    await expect(page.getByText('Details Section')).toBeVisible();
    await expect(page.getByText('Nested section text.')).toBeVisible();
    await expect(page.getByText('Summary Card')).toBeVisible();
    await expect(page.getByText('Card inner text.')).toBeVisible();
    await agentChatPage.waitForResponse();
  });

  // ── Test 3: spec-format renderers (content/layout/data-display/metrics) + getProps styles ─
  test('renders content, layout and table elements with style extraction', async ({
    agentChatPage,
    page,
  }) => {
    const spec = {
      root: 'root-1',
      elements: {
        'root-1': {
          type: 'root',
          props: { title: 'Rendered Report' }, // RootRenderer renders title (h3).
          children: [
            'text-plain',
            'text-objstyle',
            'text-strstyle',
            'head-1',
            'para-1',
            'list-1',
            'metrics-1',
            'card-1',
            'row-1',
            'table-1',
          ],
        },
        'text-plain': { type: 'text', props: { text: 'Plain text content.' } },
        // extractJsonRendererStyle: object style — keeps string/number values,
        // drops the numeric "0" key and the non-primitive "nested" value.
        'text-objstyle': {
          type: 'text',
          props: {
            text: 'Object-styled text.',
            style: { color: '#16a34a', fontSize: '13px', 0: 'dropme', nested: { a: 1 } },
          },
        },
        // extractJsonRendererStyle: string variant ("body") — not a plain object, dropped.
        'text-strstyle': { type: 'text', props: { text: 'Variant-styled text.', style: 'body' } },
        'head-1': { type: 'heading', props: { text: 'Section Heading', level: 2 } },
        'para-1': { type: 'paragraph', props: { text: 'A muted paragraph.' } },
        'list-1': { type: 'list', props: { items: ['First entry', 'Second entry'] } },
        'metrics-1': {
          type: 'metrics',
          props: {
            title: 'Key Metrics',
            metrics: [
              { label: 'Revenue', value: '1.2M' },
              { label: 'Growth', value: '12', unit: '%' },
            ],
          },
        },
        'card-1': { type: 'card', props: { title: 'Info Card' }, children: ['card-text'] },
        'card-text': { type: 'text', props: { text: 'Card body content.' } },
        'row-1': { type: 'row', props: {}, children: ['col-1', 'col-2'] },
        'col-1': { type: 'column', props: {}, children: ['col1-text'] },
        'col1-text': { type: 'text', props: { text: 'Left column cell.' } },
        'col-2': { type: 'column', props: {}, children: ['col2-text'] },
        'col2-text': { type: 'text', props: { text: 'Right column cell.' } },
        'table-1': {
          type: 'table',
          props: {
            columns: [
              { key: 'product', label: 'Product' },
              { key: 'sales', label: 'Sales' },
            ],
            rows: [
              { product: 'Widget A', sales: 320 },
              { product: 'Widget B', sales: 215 },
            ],
          },
        },
      },
    };

    await streamFence(page, spec);
    await agentChatPage.sendMessage('render mixed elements');

    // RootRenderer title + content renderers.
    await expect(page.getByText('Rendered Report')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Plain text content.')).toBeVisible();
    // getProps.extractJsonRendererStyle handled both object + string styles without crashing.
    await expect(page.getByText('Object-styled text.')).toBeVisible();
    await expect(page.getByText('Variant-styled text.')).toBeVisible();
    await expect(page.getByText('Section Heading')).toBeVisible();
    await expect(page.getByText('A muted paragraph.')).toBeVisible();
    await expect(page.getByText('First entry')).toBeVisible(); // ListRenderer item
    await expect(page.getByText('Key Metrics')).toBeVisible(); // MetricsRenderer title
    await expect(page.getByText('Revenue')).toBeVisible(); // metric label
    await expect(page.getByText('Info Card')).toBeVisible(); // CardRenderer title
    await expect(page.getByText('Card body content.')).toBeVisible(); // card child
    // Row → Column → text nesting (layout renderers render children).
    await expect(page.getByText('Left column cell.')).toBeVisible();
    await expect(page.getByText('Right column cell.')).toBeVisible();
    // TableRenderer header + cell.
    await expect(page.getByRole('columnheader', { name: 'Product' }).first()).toBeVisible();
    await expect(page.getByText('Widget A')).toBeVisible();
    await agentChatPage.waitForResponse();
  });

  // ── Test 4: helpers resilience (str/arr/isRecord) + registry fallback ───────
  test('coerces malformed payloads and falls back for unknown types', async ({
    agentChatPage,
    page,
  }) => {
    const spec = {
      root: 'root-1',
      elements: {
        'root-1': { type: 'root', props: {}, children: ['obj-text', 'bad-metrics', 'unknown-1'] },
        // str(): an object where a string is expected → JSON-stringified, not "[object Object]".
        'obj-text': { type: 'text', props: { text: { summary: 'coerced object', count: 42 } } },
        // arr()/isRecord(): metrics is a string, not an array → falls back to [] without crashing;
        // MetricsRenderer still renders its title.
        'bad-metrics': {
          type: 'metrics',
          props: { title: 'Resilient Metrics', metrics: 'not-an-array' },
        },
        // createRegistryProxy: unknown type → FallbackRenderer renders the `title` prop.
        'unknown-1': {
          type: 'CustomMetricCard',
          props: { title: 'Fallback Widget', status: 'ok' },
        },
      },
    };

    await streamFence(page, spec);
    await agentChatPage.sendMessage('render malformed payload');

    // str() JSON-stringified the object value.
    await expect(page.getByText(/coerced object/)).toBeVisible({ timeout: 15000 });
    // MetricsRenderer survived the non-array metrics and still rendered its title.
    await expect(page.getByText('Resilient Metrics')).toBeVisible();
    // FallbackRenderer rendered the unknown component's title.
    await expect(page.getByText('Fallback Widget')).toBeVisible();
    await agentChatPage.waitForResponse();
  });
});
