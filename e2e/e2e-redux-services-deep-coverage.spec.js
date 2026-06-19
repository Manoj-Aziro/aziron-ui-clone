// @ts-check
import { test, expect } from './fixtures/index.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, content-type, cache-control, last-event-id, x-requested-with',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

const json = (value) => JSON.stringify(value, null, 2);

test.describe('E2E Redux services deep coverage exerciser', () => {
  test('drives Redux slices, thunks, and services with deterministic browser mocks', async ({
    page,
  }) => {
    test.setTimeout(180000);

    await page.route('**/api/**', (route) =>
      route.fulfill({
        status: route.request().method() === 'OPTIONS' ? 204 : 200,
        contentType: 'application/json',
        headers: corsHeaders,
        body: JSON.stringify({
          ok: true,
          data: [{ id: 'route-fallback', name: 'Route fallback' }],
          notifications: [],
          total: 0,
        }),
      })
    );

    await page.goto('/?e2e-redux-services-deep-coverage=1', { waitUntil: 'domcontentloaded' });
    await page.setContent(
      '<!doctype html><html><head><title>E2E Redux services coverage harness</title></head><body><div id="root"></div></body></html>',
      { waitUntil: 'domcontentloaded' }
    );

    const result = await page.evaluate(async () => {
      const { exerciseReduxServicesDeepCoverage } = await import(
        '/e2e/fixtures/redux-services-deep-coverage-exerciser.jsx'
      );
      return exerciseReduxServicesDeepCoverage();
    });

    const summary = json(result);
    expect(result.modulesLoaded, summary).toBeGreaterThan(20);
    expect(result.reducerActions, summary).toBeGreaterThan(45);
    expect(result.thunksSettled, summary).toBeGreaterThan(55);
    expect(result.thunksFulfilled, summary).toBeGreaterThan(45);
    expect(result.thunksRejected, summary).toBeGreaterThan(5);
    expect(result.serviceCalls, summary).toBeGreaterThan(120);
    expect(result.adapterCalls, summary).toBeGreaterThan(90);
    expect(result.fetchCalls, summary).toBeGreaterThan(55);
    expect(result.branches, summary).toBeGreaterThan(45);
    expect(result.unexpectedErrors, summary).toEqual([]);
  });
});
