// @ts-check
/* global window */
import { test, expect } from './fixtures/index.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, content-type, cache-control, last-event-id, x-requested-with',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

const json = (value) => JSON.stringify(value, null, 2);

test.describe('E2E dashboard Redux gap coverage exerciser', () => {
  test('drives dashboard chat slice, thunk, and search streaming branches', async ({ page }) => {
    test.setTimeout(120000);

    await page.addInitScript(() => {
      window.localStorage.setItem(
        'aziron-auth',
        JSON.stringify({
          token: 'e2e-dashboard-redux-token',
          refreshToken: null,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          user: {
            id: 'e2e-dashboard-redux-user',
            email: 'dashboard-redux@aziron.local',
            role: 'admin',
            super_user: true,
            groups: ['ar_admin', 'aziron_engineering'],
          },
        })
      );
    });

    await page.route('**/api/**', async (route) => {
      const request = route.request();
      const lowerUrl = request.url().toLowerCase();

      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: corsHeaders, body: '' });
        return;
      }

      if (lowerUrl.includes('/search/message')) {
        await route.fulfill({
          status: 200,
          contentType: 'text/event-stream',
          headers: corsHeaders,
          body:
            ': keepalive\n\n' +
            'plain text ignored\n\n' +
            `data: ${JSON.stringify({
              id: 'thinking-card',
              event_type: 'thinking',
              content: '```json\\n{"tool_calls":[{"name":"think"}],"reasoning":"Parsed thought"}\\n```',
              timestamp: '2026-06-18T00:00:00.000Z',
            })}\n\n` +
            `data: ${JSON.stringify({
              id: 'tool-card',
              event_type: 'tool_execution_complete',
              content: '```json\\n{"result":{"tool_name":"dashboard_lookup"}}\\n```',
              timestamp: '2026-06-18T00:00:01.000Z',
            })}\n\n` +
            `data: ${JSON.stringify({
              id: 'flow-event',
              event_type: 'node_started',
              execution_id: 'exec-dashboard-redux',
              event: {
                event_type: 'node_started',
                node_id: 'dash-node',
                node_name: 'Dashboard Node',
                node_type: 'tool',
              },
              status: { flow_status: 'running', progress: { completed: 1, total: 2 } },
              timestamp: '2026-06-18T00:00:02.000Z',
            })}\n\n` +
            `data: ${JSON.stringify({
              id: 'voice-summary',
              event_type: 'voice_summary',
              content: 'Voice summary for coverage',
              conversation_id: 'conv-dashboard-redux',
            })}\n\n` +
            `data: ${JSON.stringify({
              id: 'assistant-chunk-1',
              event_type: 'assistant_delta',
              content: 'First ',
              model: 'coverage-model',
              conversation_id: 'conv-dashboard-redux',
              usage: { total_tokens: 7 },
            })}\n\n` +
            `data: ${JSON.stringify({
              chunk: {
                id: 'assistant-chunk-2',
                type: 'assistant_delta',
                content: 'answer',
                model: 'coverage-model',
                conversation_id: 'conv-dashboard-redux',
                metadata: { source: 'chunk' },
              },
            })}\n\n` +
            `data: ${JSON.stringify({
              id: 'complete',
              event_type: 'stream_complete',
              metadata: { conversation_id: 'conv-dashboard-redux' },
            })}\n\n` +
            'data: [DONE]\n\n',
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: corsHeaders,
        body: JSON.stringify({ ok: true }),
      });
    });

    await page.goto('/?e2e-dashboard-redux-gap-coverage=1', { waitUntil: 'domcontentloaded' });
    await page.setContent(
      '<!doctype html><html><head><title>E2E dashboard Redux coverage harness</title></head><body><div id="root"></div></body></html>',
      { waitUntil: 'domcontentloaded' }
    );

    const result = await page.evaluate(async () => {
      const { exerciseDashboardReduxGapCoverage } = await import(
        '/e2e/fixtures/dashboard-redux-gap-coverage-exerciser.jsx'
      );
      return exerciseDashboardReduxGapCoverage();
    });

    const summary = json(result);
    expect(result.modulesLoaded, summary).toBeGreaterThan(1);
    expect(result.reducerActions, summary).toBeGreaterThan(35);
    expect(result.thunksSettled, summary).toBeGreaterThan(5);
    expect(result.thunksFulfilled, summary).toBeGreaterThan(1);
    expect(result.thunksRejected, summary).toBeGreaterThan(2);
    expect(result.searchCalls, summary).toBeGreaterThan(4);
    expect(result.branches, summary).toBeGreaterThan(35);
    expect(result.unexpectedErrors, summary).toEqual([]);
  });
});
