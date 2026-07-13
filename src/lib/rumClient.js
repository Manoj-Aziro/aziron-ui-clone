import { joinBackendUrl } from '@/lib/backendUrl';

const RUM_ENDPOINT = '/api/v1/telemetry/rum';
const FLUSH_INTERVAL_MS = 5000;
const MAX_BATCH_SIZE = 50;
const SESSION_KEY = 'aziron_rum_session_started';

let accessTokenProvider = null;
let queue = [];
let flushTimer = null;
let installed = false;

const hasWindow = () => typeof globalThis.window !== 'undefined';

export const setRumAccessTokenProvider = (provider) => {
  accessTokenProvider = typeof provider === 'function' ? provider : null;
};

const getAccessToken = () => {
  try {
    return accessTokenProvider?.() || null;
  } catch {
    return null;
  }
};

const normalizeRoute = (value = '/') => {
  let route = String(value || '').trim();

  if (!route) {
    route = hasWindow() ? globalThis.window.location.pathname : '/';
  }

  try {
    const parsed = new URL(
      route,
      hasWindow() ? globalThis.window.location.origin : 'http://localhost'
    );
    route = parsed.pathname || '/';
  } catch {
    // Keep the original route below.
  }

  if (!route.startsWith('/')) {
    route = `/${route}`;
  }

  return route
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi, '/:id')
    .replace(/\/[0-9a-f]{16,}(?=\/|$)/gi, '/:id')
    .replace(/\/\d{4,}(?=\/|$)/g, '/:id')
    .slice(0, 120);
};

const getBrowser = () => {
  if (!hasWindow()) return 'unknown';
  const ua = globalThis.window.navigator?.userAgent || '';
  if (/edg\//i.test(ua)) return 'edge';
  if (/chrome|chromium|crios/i.test(ua)) return 'chrome';
  if (/firefox|fxios/i.test(ua)) return 'firefox';
  if (/safari/i.test(ua)) return 'safari';
  if (/electron/i.test(ua)) return 'electron';
  return 'unknown';
};

const getDevice = () => {
  if (!hasWindow()) return 'unknown';
  const ua = globalThis.window.navigator?.userAgent || '';
  if (/ipad|tablet/i.test(ua)) return 'tablet';
  if (/mobi|android|iphone/i.test(ua)) return 'mobile';
  return 'desktop';
};

const enqueue = (event) => {
  if (!hasWindow() || !event?.type) {
    return;
  }

  queue.push({
    ...event,
    browser: getBrowser(),
    device: getDevice(),
    route: normalizeRoute(event.route),
  });

  if (queue.length >= MAX_BATCH_SIZE) {
    flushRumQueue();
    return;
  }

  if (!flushTimer) {
    flushTimer = globalThis.window.setTimeout(() => {
      flushTimer = null;
      flushRumQueue();
    }, FLUSH_INTERVAL_MS);
  }
};

export const flushRumQueue = async () => {
  if (!hasWindow() || queue.length === 0) {
    return false;
  }

  const token = getAccessToken();
  if (!token) {
    queue = [];
    return false;
  }

  const events = queue.splice(0, MAX_BATCH_SIZE);

  try {
    const response = await fetch(joinBackendUrl(RUM_ENDPOINT), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ events }),
      keepalive: events.length <= 10,
    });

    return response.ok;
  } catch {
    return false;
  }
};

export const recordPageView = ({ route } = {}) => {
  enqueue({
    type: 'page_view',
    route: normalizeRoute(route),
  });
};

export const recordSessionStart = () => {
  if (!hasWindow()) return;

  try {
    if (globalThis.window.sessionStorage?.getItem(SESSION_KEY) === '1') {
      return;
    }
    globalThis.window.sessionStorage?.setItem(SESSION_KEY, '1');
  } catch {
    // Session storage can be unavailable in private browsing or embedded contexts.
  }

  enqueue({
    type: 'session_start',
    route: normalizeRoute(globalThis.window.location.pathname),
  });
};

export const recordPageLoad = ({ route, durationMS } = {}) => {
  const ms = Number(durationMS);
  if (!Number.isFinite(ms) || ms <= 0) {
    return;
  }
  enqueue({
    type: 'page_load',
    route: normalizeRoute(route),
    duration_ms: ms,
  });
};

export const recordWebVital = ({ route, metric, valueMS } = {}) => {
  const ms = Number(valueMS);
  if (!metric || !Number.isFinite(ms) || ms <= 0) {
    return;
  }
  enqueue({
    type: 'web_vital',
    route: normalizeRoute(route),
    metric,
    value_ms: ms,
  });
};

export const recordUiError = ({ route, errorType = 'unknown', source = 'client' } = {}) => {
  enqueue({
    type: 'error',
    route: normalizeRoute(route),
    error_type: errorType,
    source,
  });
};

export const recordApiFailure = ({ route, apiRoute, statusCode } = {}) => {
  const normalizedApiRoute = normalizeRoute(apiRoute);
  if (normalizedApiRoute === RUM_ENDPOINT) {
    return;
  }
  enqueue({
    type: 'api_failure',
    route: normalizeRoute(route),
    api_route: normalizedApiRoute,
    status_code: Number(statusCode) || 0,
  });
};

const observePaintMetrics = () => {
  if (!('PerformanceObserver' in globalThis.window)) {
    return;
  }

  const Observer = globalThis.window.PerformanceObserver;

  try {
    const paintObserver = new Observer((list) => {
      for (const entry of list.getEntries()) {
        if (entry.name === 'first-contentful-paint') {
          recordWebVital({ metric: 'FCP', valueMS: entry.startTime });
        }
      }
    });
    paintObserver.observe({ type: 'paint', buffered: true });
  } catch {
    // Not supported in every browser/runtime.
  }

  try {
    const lcpObserver = new Observer((list) => {
      const entries = list.getEntries();
      const latest = entries.at(-1);
      if (latest) {
        recordWebVital({ metric: 'LCP', valueMS: latest.startTime });
      }
    });
    lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
  } catch {
    // Not supported in every browser/runtime.
  }

  try {
    const inputObserver = new Observer((list) => {
      for (const entry of list.getEntries()) {
        if (entry.name === 'first-input') {
          recordWebVital({ metric: 'FID', valueMS: entry.processingStart - entry.startTime });
        }
      }
    });
    inputObserver.observe({ type: 'first-input', buffered: true });
  } catch {
    // Not supported in every browser/runtime.
  }
};

const recordInitialNavigationTiming = () => {
  const navigation = globalThis.window.performance?.getEntriesByType?.('navigation')?.[0];
  if (!navigation) {
    return;
  }

  if (navigation.loadEventEnd > 0) {
    recordPageLoad({ durationMS: navigation.loadEventEnd });
  }
  if (navigation.responseStart > 0) {
    recordWebVital({ metric: 'TTFB', valueMS: navigation.responseStart });
  }
};

export const setupRumTelemetry = () => {
  if (!hasWindow() || installed) {
    return;
  }

  installed = true;
  recordSessionStart();
  recordInitialNavigationTiming();
  observePaintMetrics();

  globalThis.window.addEventListener('error', () => {
    recordUiError({ source: 'window', errorType: 'error' });
  });

  globalThis.window.addEventListener('unhandledrejection', () => {
    recordUiError({ source: 'promise', errorType: 'unhandled_rejection' });
  });

  globalThis.window.addEventListener('pagehide', () => {
    flushRumQueue();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushRumQueue();
    }
  });
};

export const __resetRumForTests = () => {
  queue = [];
  installed = false;
  accessTokenProvider = null;
  if (flushTimer && hasWindow()) {
    globalThis.window.clearTimeout(flushTimer);
  }
  flushTimer = null;
};
