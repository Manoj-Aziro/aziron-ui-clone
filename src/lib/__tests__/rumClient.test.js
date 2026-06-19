import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  __resetRumForTests,
  flushRumQueue,
  recordApiFailure,
  recordPageLoad,
  recordPageView,
  recordUiError,
  recordWebVital,
  setRumAccessTokenProvider,
} from '@/lib/rumClient';

const getPostedEvents = () => JSON.parse(fetch.mock.calls[0][1].body).events;

describe('rumClient', () => {
  beforeEach(() => {
    __resetRumForTests();
    window.sessionStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true }))
    );
    setRumAccessTokenProvider(() => 'test-token');
  });

  afterEach(() => {
    __resetRumForTests();
    vi.unstubAllGlobals();
  });

  it('posts normalized page view and timing events with auth', async () => {
    recordPageView({ route: '/agents/123e4567-e89b-12d3-a456-426614174000/edit?tab=files' });
    recordPageLoad({ route: '/agents/123e4567-e89b-12d3-a456-426614174000/edit', durationMS: 120 });
    recordWebVital({ route: '/dashboard', metric: 'LCP', valueMS: 900 });

    await flushRumQueue();

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toContain('/api/v1/telemetry/rum');
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer test-token');
    expect(getPostedEvents()).toMatchObject([
      { type: 'page_view', route: '/agents/:id/edit' },
      { type: 'page_load', route: '/agents/:id/edit', duration_ms: 120 },
      { type: 'web_vital', route: '/dashboard', metric: 'LCP', value_ms: 900 },
    ]);
  });

  it('records UI errors and API failures with bounded route labels', async () => {
    recordUiError({ route: '/flows/987654/executions', errorType: 'render', source: 'react' });
    recordApiFailure({
      route: '/dashboard',
      apiRoute: '/api/v1/flows/987654/executions/123456',
      statusCode: 500,
    });

    await flushRumQueue();

    expect(getPostedEvents()).toMatchObject([
      { type: 'error', route: '/flows/:id/executions', error_type: 'render', source: 'react' },
      {
        type: 'api_failure',
        route: '/dashboard',
        api_route: '/api/v1/flows/:id/executions/:id',
        status_code: 500,
      },
    ]);
  });

  it('drops queued events when no access token is available', async () => {
    setRumAccessTokenProvider(() => null);

    recordPageView({ route: '/dashboard' });
    const flushed = await flushRumQueue();

    expect(flushed).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
});
