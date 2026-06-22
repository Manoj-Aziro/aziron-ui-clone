// @ts-check
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const json = (value) => JSON.stringify(value, null, 2);

const responseBodyFor = (url) => {
  const lower = url.toLowerCase();
  const row = {
    id: 'coverage-id',
    name: 'Coverage Row',
    title: 'Coverage Title',
    status: 'active',
    amount: 1200,
    value: 42,
  };

  if (lower.includes('premium')) {
    return {
      data: {
        premiums: [
          {
            id: 'rec-1',
            premium_amount: 4852,
            sum_insured_id: 'si-1',
            age_group_id: 'ag-1',
            company_share: 60,
            employee_share: 40,
            sum_insured: { amount: 100000, description: '1L', is_default: true },
            age_group: { min_age: 0, max_age: 35, policy_id: 'policy-1' },
          },
        ],
      },
      premiums: [],
    };
  }
  if (lower.includes('agents')) return { data: [{ ...row, provider: 'openai' }], agents: [row] };
  if (lower.includes('flows')) return { data: [{ ...row, nodes: [], edges: [] }], flows: [row] };
  if (lower.includes('invoice') || lower.includes('/ar/')) {
    return {
      data: [row],
      invoices: [row],
      customers: [row],
      projects: [row],
      payments: [row],
      total: 1,
      totalPages: 1,
    };
  }
  if (lower.includes('pulse')) return { data: [row], tickets: [row], sessions: [row] };
  if (lower.includes('interview') || lower.includes('candidate') || lower.includes('talent')) {
    return { data: [row], candidates: [row], sessions: [row], requisitions: [row] };
  }

  return {
    ok: true,
    id: row.id,
    data: [row],
    items: [row],
    results: [row],
    total: 1,
    totalPages: 1,
  };
};

async function installRoutes(page) {
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const accept = request.headers().accept || '';
    const url = request.url();

    if (url.includes('/stream') || url.includes('/events') || accept.includes('text/event-stream')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: 'data: {"type":"coverage","status":"ok"}\n\ndata: [DONE]\n\n',
      });
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(responseBodyFor(url)),
    });
  });
}

const groups = ['agent', 'invoice', 'flow', 'business', 'canvas', 'shell'];

test.describe('E2E browser component coverage exerciser', () => {
  for (const group of groups) {
    test(`renders and interacts with ${group} source modules`, async ({ page }) => {
      test.setTimeout(240000);
      await installRoutes(page);
      await gotoCoverageHarness(page);

      const summary = await page.evaluate(async (groupName) => {
        const { exerciseComponentAndHookModules } = await import(
          '/e2e/fixtures/component-coverage-exerciser.jsx'
        );
        return exerciseComponentAndHookModules(groupName);
      }, group);

      expect(summary.expectedModules, json(summary)).toBeGreaterThan(5);
      expect(summary.loadedModules, json(summary)).toBeGreaterThan(3);
      expect(summary.candidates, json(summary)).toBeGreaterThan(3);
      expect(summary.rendered, json(summary)).toBeGreaterThan(0);
    });
  }
});
