// @ts-check
import { test, expect } from './fixtures/index.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, content-type, cache-control, last-event-id, x-requested-with',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

const json = (value) => JSON.stringify(value, null, 2);

test.describe('E2E chat Redux deep coverage exerciser', () => {
  test('drives chat/flow Redux slices and thunks in the browser', async ({ page }) => {
    test.setTimeout(180000);

    await page.route('**/api/**', async (route) => {
      const request = route.request();
      const url = request.url();
      const lowerUrl = url.toLowerCase();

      if (request.method() === 'OPTIONS') {
        await route.fulfill({
          status: 204,
          headers: corsHeaders,
          body: '',
        });
        return;
      }

      if (lowerUrl.includes('/files/status-error/status')) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          headers: corsHeaders,
          body: JSON.stringify({ message: 'forced status failure' }),
        });
        return;
      }

      if (lowerUrl.includes('/files/') && lowerUrl.includes('/status')) {
        const fileMetadataId = lowerUrl.match(/\/files\/([^/]+)\/status/)?.[1] || 'file-meta';
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: corsHeaders,
          body: JSON.stringify({
            file_metadata_id: fileMetadataId,
            status: fileMetadataId.includes('processing') ? 'processing' : 'completed',
            error_message: fileMetadataId.includes('processing') ? 'still running' : null,
          }),
        });
        return;
      }

      if (lowerUrl.includes('/files/upload')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: corsHeaders,
          body: JSON.stringify({
            files: [
              {
                file_metadata_id: 'route-upload-meta',
                job_id: 'route-upload-job',
                file_name: 'route-upload.txt',
                status: 'uploaded',
              },
            ],
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: corsHeaders,
        body: JSON.stringify({ ok: true, data: [] }),
      });
    });

    await page.goto('/?e2e-chat-redux-deep-coverage=1', { waitUntil: 'domcontentloaded' });
    await page.setContent(
      '<!doctype html><html><head><title>E2E chat Redux coverage harness</title></head><body><div id="root"></div></body></html>',
      { waitUntil: 'domcontentloaded' }
    );

    const result = await page.evaluate(async () => {
      const { exerciseChatReduxDeepCoverage } = await import(
        '/e2e/fixtures/chat-redux-deep-coverage-exerciser.js'
      );
      return exerciseChatReduxDeepCoverage();
    });

    const summary = json(result);
    expect(result.modulesLoaded, summary).toBe(6);
    expect(result.reducerActions, summary).toBeGreaterThan(70);
    expect(result.thunksSettled, summary).toBeGreaterThan(18);
    expect(result.thunksFulfilled, summary).toBeGreaterThan(10);
    expect(result.thunksRejected, summary).toBeGreaterThan(2);
    expect(result.executorResults, summary).toBeGreaterThan(8);
    expect(result.previewAssertions, summary).toBeGreaterThan(10);
    expect(result.fileThunkResults, summary).toBeGreaterThan(4);
    expect(result.fetchCalls, summary).toBeGreaterThan(12);
    expect(result.xhrCalls, summary).toBeGreaterThan(5);
    expect(result.unexpectedErrors, summary).toEqual([]);
  });
});
