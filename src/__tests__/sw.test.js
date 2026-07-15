import { describe, it, expect, vi, beforeEach } from 'vitest';

// Capture the workbox primitives so we can assert wiring and exercise callbacks.
const mocks = vi.hoisted(() => ({
  clientsClaim: vi.fn(),
  cleanupOutdatedCaches: vi.fn(),
  precacheAndRoute: vi.fn(),
  createHandlerBoundToURL: vi.fn(() => 'navigation-handler'),
  NavigationRoute: vi.fn(function NavigationRoute(handler, options) {
    this.handler = handler;
    this.options = options;
  }),
  registerRoute: vi.fn(),
  NetworkOnly: vi.fn(function NetworkOnly(opts) {
    this.opts = opts;
  }),
  BackgroundSyncPlugin: vi.fn(function BackgroundSyncPlugin(name, opts) {
    this.name = name;
    this.opts = opts;
  }),
}));

vi.mock('workbox-core', () => ({ clientsClaim: mocks.clientsClaim }));
vi.mock('workbox-precaching', () => ({
  cleanupOutdatedCaches: mocks.cleanupOutdatedCaches,
  precacheAndRoute: mocks.precacheAndRoute,
  createHandlerBoundToURL: mocks.createHandlerBoundToURL,
}));
vi.mock('workbox-routing', () => ({
  NavigationRoute: mocks.NavigationRoute,
  registerRoute: mocks.registerRoute,
}));
vi.mock('workbox-strategies', () => ({ NetworkOnly: mocks.NetworkOnly }));
vi.mock('workbox-background-sync', () => ({
  BackgroundSyncPlugin: mocks.BackgroundSyncPlugin,
}));

describe('service worker (sw.js)', () => {
  let skipWaiting;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    skipWaiting = vi.fn();
    // Provide a self that looks like a ServiceWorkerGlobalScope.
    globalThis.self = {
      skipWaiting,
      addEventListener: vi.fn(),
      __WB_MANIFEST: [{ url: '/index.html', revision: 'abc' }],
    };
  });

  async function loadSw() {
    await import('@/sw.js');
  }

  it('skips waiting and claims clients on activation', async () => {
    await loadSw();
    expect(skipWaiting).toHaveBeenCalledTimes(1);
    expect(mocks.clientsClaim).toHaveBeenCalledTimes(1);
  });

  it('precaches the injected manifest and cleans up old caches', async () => {
    await loadSw();
    expect(mocks.precacheAndRoute).toHaveBeenCalledWith(globalThis.self.__WB_MANIFEST);
    expect(mocks.cleanupOutdatedCaches).toHaveBeenCalledTimes(1);
  });

  it('registers an index.html navigation fallback route', async () => {
    await loadSw();
    expect(mocks.createHandlerBoundToURL).toHaveBeenCalledWith('/index.html');
    expect(mocks.NavigationRoute).toHaveBeenCalledWith('navigation-handler', {
      denylist: [expect.any(RegExp)],
    });
  });

  it('excludes API document navigations from the SPA fallback', async () => {
    await loadSw();
    const navigationRoute = mocks.NavigationRoute.mock.results[0].value;
    const [apiDenylist] = navigationRoute.options.denylist;

    expect(apiDenylist.test('/api')).toBe(true);
    expect(apiDenylist.test('/api?health=1')).toBe(true);
    expect(apiDenylist.test('/api/v1/pulse/fix/start')).toBe(true);
    expect(apiDenylist.test('/apis')).toBe(false);
    expect(apiDenylist.test('/pulse/fix/confirm')).toBe(false);
  });

  it('configures the background-sync upload queue with a 24h retention', async () => {
    await loadSw();
    expect(mocks.BackgroundSyncPlugin).toHaveBeenCalledWith('agent-upload-queue', {
      maxRetentionTime: 24 * 60,
    });
  });

  it('registers the POST upload route with the background-sync plugin', async () => {
    await loadSw();
    // The last registerRoute call is for the upload route.
    const calls = mocks.registerRoute.mock.calls;
    const uploadCall = calls.find((c) => c[2] === 'POST');
    expect(uploadCall).toBeTruthy();
    expect(uploadCall[1]).toBeInstanceOf(mocks.NetworkOnly);
  });

  it('matches agent file upload POST requests in the route matcher', async () => {
    await loadSw();
    const uploadCall = mocks.registerRoute.mock.calls.find((c) => c[2] === 'POST');
    const matcher = uploadCall[0];

    // matches: POST to an agent files endpoint
    expect(
      matcher({
        url: { pathname: '/api/v1/agents/agent-123/files' },
        request: { method: 'POST' },
      })
    ).toBeTruthy();

    // no match: wrong method
    expect(
      matcher({
        url: { pathname: '/api/v1/agents/agent-123/files' },
        request: { method: 'GET' },
      })
    ).toBeFalsy();

    // no match: unrelated path
    expect(
      matcher({
        url: { pathname: '/api/v1/other/path' },
        request: { method: 'POST' },
      })
    ).toBeFalsy();
  });
});
