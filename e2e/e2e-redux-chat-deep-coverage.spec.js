// @ts-check
import { test, expect } from './fixtures/index.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, content-type, cache-control, last-event-id, x-requested-with',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

const json = (value) => JSON.stringify(value, null, 2);

test.describe('E2E Redux chat deep coverage exerciser', () => {
  test('drives chat and flow Redux branches in the browser', async ({ page }) => {
    test.setTimeout(180000);

    await page.route('**/api/**', (route) =>
      route.fulfill({
        status: route.request().method() === 'OPTIONS' ? 204 : 200,
        contentType: 'application/json',
        headers: corsHeaders,
        body: JSON.stringify({ ok: true, data: [] }),
      })
    );

    await page.goto('/?e2e-redux-chat-deep-coverage=1', { waitUntil: 'domcontentloaded' });

    const result = await page.evaluate(async () => {
      const { exerciseReduxChatDeepCoverage } = await import(
        '/e2e/fixtures/redux-chat-deep-coverage-exerciser.jsx'
      );
      return exerciseReduxChatDeepCoverage();
    });

    const summary = json(result);
    expect(result.modulesLoaded, summary).toBe(4);
    expect(result.plainActions, summary).toBeGreaterThan(95);
    expect(result.thunksSettled, summary).toBeGreaterThan(12);
    expect(result.executorResults, summary).toBeGreaterThan(5);
    expect(result.fetchCalls, summary).toBeGreaterThan(10);
    expect(result.xhrCalls, summary).toBeGreaterThan(2);
    expect(result.unexpectedErrors, summary).toEqual([]);
  });
});
