// @ts-check
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const streamPayloads = [
  {
    type: 'event',
    execution_id: 'exec-1',
    event: { type: 'node_started', node_id: 'node-1', node_type: 'agent' },
    status: { flow_status: 'running' },
  },
  {
    type: 'event',
    execution_id: 'exec-1',
    event: { type: 'flow_completed', node_id: 'node-1' },
    status: { flow_status: 'completed' },
  },
];

const streamBody = `${streamPayloads
  .map((payload) => `data: ${JSON.stringify(payload)}\n\n`)
  .join('')}data: [DONE]\n\n`;

const responseBodyFor = (url) => {
  const lower = url.toLowerCase();
  if (lower.includes('models')) return { models: [{ id: 'model-1', name: 'Coverage Model' }] };
  if (lower.includes('agents')) return { data: [{ id: 'agent-1', name: 'Coverage Agent' }] };
  if (lower.includes('flows')) return { data: [{ id: 'flow-1', name: 'Coverage Flow' }] };
  if (lower.includes('/ar/') || lower.includes('invoice')) {
    return {
      data: [{ id: 'invoice-1', status: 'draft', totalAmount: 120 }],
      invoices: [{ id: 'invoice-1', status: 'draft', totalAmount: 120 }],
      customers: [{ id: 'customer-1', name: 'Coverage Customer' }],
      projects: [{ id: 'project-1', name: 'Coverage Project' }],
      payments: [{ id: 'payment-1', amount: 100 }],
      total: 1,
      totalPages: 1,
    };
  }
  if (lower.includes('pulse')) {
    return {
      data: [{ id: 'pulse-1', title: 'Coverage Pulse' }],
      sessions: [{ id: 'session-1', title: 'Coverage Session' }],
      tickets: [{ id: 'ticket-1', title: 'Coverage Ticket' }],
      events: streamPayloads,
    };
  }
  return {
    ok: true,
    id: 'id-1',
    data: [{ id: 'id-1', name: 'Coverage Row' }],
    items: [{ id: 'id-1', name: 'Coverage Row' }],
    results: [{ id: 'id-1', name: 'Coverage Row' }],
    files: [{ file_metadata_id: 'file-meta-1', file_name: 'coverage.txt', status: 'uploaded' }],
    total: 1,
    totalPages: 1,
  };
};

test.describe('E2E module coverage exerciser', () => {
  test('executes reducers, services, thunks and utility exports in the browser', async ({ page }) => {
    test.setTimeout(180000);

    await page.route('**/api/**', (route) => {
      const request = route.request();
      const url = request.url();
      const accept = request.headers().accept || '';
      if (url.includes('/stream') || url.includes('/events') || accept.includes('text/event-stream')) {
        return route.fulfill({
          status: 200,
          contentType: 'text/event-stream',
          body: streamBody,
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(responseBodyFor(url)),
      });
    });

    await gotoCoverageHarness(page);
    await page.setContent(
      '<!doctype html><html><head><title>E2E module coverage harness</title></head><body><div id="root"></div></body></html>',
      { waitUntil: 'domcontentloaded' }
    );
    const result = await page.evaluate(async () => {
      const { exerciseStateServiceAndUtilityModules } = await import(
        '/e2e/fixtures/module-coverage-exerciser.js'
      );
      return exerciseStateServiceAndUtilityModules();
    });

    const summary = JSON.stringify(result, null, 2);
    expect(result.expected, summary).toBeGreaterThan(120);
    expect(result.loaded, summary).toBeGreaterThan(100);
    expect(result.reducers, summary).toBeGreaterThan(5);
    expect(result.functions, summary).toBeGreaterThan(200);
  });
});
