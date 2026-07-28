export const DEFAULT_BACKEND_BASE_URL = 'http://localhost:8080';
export const BACKEND_URL_STORAGE_KEY = 'aziron_backend_url';
export const DEFAULT_LOCAL_PULSE_BASE_URL = 'http://localhost:8081';
export const PULSE_BACKEND_URL_STORAGE_KEY = 'aziron_pulse_backend_url';

const normalizeUrl = (value) => {
  if (typeof value !== 'string') {
    return '';
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return '';
  }

  return trimmed.replace(/\/+$/, '');
};

const isLocalFrontendOrigin = (origin) => {
  try {
    const url = new URL(origin);
    return (
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
      ['3000', '5173'].includes(url.port)
    );
  } catch {
    return false;
  }
};

const isDefaultLocalBackendBaseUrl = (baseUrl) => {
  try {
    const url = new URL(baseUrl);
    return (
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
      url.port === '8080'
    );
  } catch {
    return false;
  }
};

const isDefaultLocalPulseBaseUrl = (baseUrl) => {
  try {
    const url = new URL(baseUrl);
    return (
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
      url.port === '8081'
    );
  } catch {
    return false;
  }
};

const getBrowserWindow = () =>
  typeof globalThis.window === 'undefined' ? undefined : globalThis.window;

export const resolveBackendBaseUrl = ({
  envBaseUrl,
  browserOrigin,
  fallback = DEFAULT_BACKEND_BASE_URL,
} = {}) => {
  const normalizedEnvBaseUrl = normalizeUrl(envBaseUrl);
  if (normalizedEnvBaseUrl) {
    return normalizedEnvBaseUrl;
  }

  const normalizedBrowserOrigin = normalizeUrl(browserOrigin);
  if (normalizedBrowserOrigin) {
    if (isLocalFrontendOrigin(normalizedBrowserOrigin)) {
      return normalizeUrl(fallback) || DEFAULT_BACKEND_BASE_URL;
    }
    return normalizedBrowserOrigin;
  }

  return normalizeUrl(fallback) || DEFAULT_BACKEND_BASE_URL;
};

export const setUserBackendUrl = (url) => {
  if (typeof localStorage !== 'undefined') {
    const normalized = normalizeUrl(url);
    if (normalized) {
      localStorage.setItem(BACKEND_URL_STORAGE_KEY, normalized);
    }
  }
};

export const getBackendBaseUrl = () => {
  const browserWindow = getBrowserWindow();
  const electronUrl = browserWindow?.electronAPI?.backendUrl ?? '';

  // 1. Electron-provided backend URL from the native prompt
  const normalizedElectronUrl = normalizeUrl(electronUrl);
  if (normalizedElectronUrl && !isLocalFrontendOrigin(normalizedElectronUrl)) {
    return normalizedElectronUrl;
  }

  // 2. User-entered URL stored in localStorage (set via login form)
  if (typeof localStorage !== 'undefined') {
    const stored = normalizeUrl(localStorage.getItem(BACKEND_URL_STORAGE_KEY) ?? '');
    if (stored && !isLocalFrontendOrigin(stored)) return stored;
  }

  // 3. Build-time env var as the default when the user hasn't chosen one
  const envUrl = normalizeUrl(import.meta.env?.VITE_BACKEND_BASE_URL);
  if (envUrl && !isLocalFrontendOrigin(envUrl)) return envUrl;

  // 4. Browser origin fallback
  const browserOrigin =
    typeof browserWindow?.location?.origin === 'string' ? browserWindow.location.origin : '';

  return resolveBackendBaseUrl({ browserOrigin });
};

export const resolvePulseBackendBaseUrl = ({
  pulseEnvBaseUrl,
  genericBackendBaseUrl = DEFAULT_BACKEND_BASE_URL,
  browserOrigin,
  fallback = DEFAULT_LOCAL_PULSE_BASE_URL,
} = {}) => {
  const normalizedPulseEnvBaseUrl = normalizeUrl(pulseEnvBaseUrl);
  if (normalizedPulseEnvBaseUrl && !isLocalFrontendOrigin(normalizedPulseEnvBaseUrl)) {
    return normalizedPulseEnvBaseUrl;
  }

  const normalizedGenericBackendBaseUrl = normalizeUrl(genericBackendBaseUrl);
  const normalizedBrowserOrigin = normalizeUrl(browserOrigin);
  if (
    normalizedBrowserOrigin &&
    isLocalFrontendOrigin(normalizedBrowserOrigin) &&
    isDefaultLocalBackendBaseUrl(normalizedGenericBackendBaseUrl)
  ) {
    return normalizeUrl(fallback) || DEFAULT_LOCAL_PULSE_BASE_URL;
  }

  return normalizedGenericBackendBaseUrl || normalizeUrl(fallback) || DEFAULT_LOCAL_PULSE_BASE_URL;
};

export const getPulseBackendBaseUrl = () => {
  if (typeof localStorage !== 'undefined') {
    const stored = normalizeUrl(localStorage.getItem(PULSE_BACKEND_URL_STORAGE_KEY) ?? '');
    if (stored && !isLocalFrontendOrigin(stored)) return stored;
  }

  const envUrl = normalizeUrl(
    import.meta.env?.VITE_PULSE_BACKEND_BASE_URL || import.meta.env?.VITE_PULSE_BASE_URL
  );
  if (envUrl && !isLocalFrontendOrigin(envUrl)) return envUrl;

  const browserWindow = getBrowserWindow();
  const browserOrigin =
    typeof browserWindow?.location?.origin === 'string' ? browserWindow.location.origin : '';

  return resolvePulseBackendBaseUrl({
    genericBackendBaseUrl: getBackendBaseUrl(),
    browserOrigin,
  });
};

// The core API owns authentication and gateway-backed product APIs. In local
// development the generic backend may intentionally point at Pulse on :8081,
// so map only that well-known local address back to the core API on :8080.
// Custom and remote deployments continue using their configured backend.
export const resolveCoreBackendBaseUrl = ({
  genericBackendBaseUrl = DEFAULT_BACKEND_BASE_URL,
  fallback = DEFAULT_BACKEND_BASE_URL,
} = {}) => {
  const normalizedGenericBackendBaseUrl = normalizeUrl(genericBackendBaseUrl);
  if (isDefaultLocalPulseBaseUrl(normalizedGenericBackendBaseUrl)) {
    return normalizeUrl(fallback) || DEFAULT_BACKEND_BASE_URL;
  }
  return normalizedGenericBackendBaseUrl || normalizeUrl(fallback) || DEFAULT_BACKEND_BASE_URL;
};

export const getCoreBackendBaseUrl = () =>
  resolveCoreBackendBaseUrl({ genericBackendBaseUrl: getBackendBaseUrl() });

// Signal is always reached through the core API gateway. A local developer
// may authenticate against Pulse on :8081, which is intentionally supported
// by getBackendBaseUrl(), but Pulse does not own /api/v1/signal/*. Route that
// one well-known local service address back to the core gateway while keeping
// explicit Signal overrides and custom/remote core URLs intact.
export const resolveSignalBackendBaseUrl = ({
  signalEnvBaseUrl,
  genericBackendBaseUrl = DEFAULT_BACKEND_BASE_URL,
  fallback = DEFAULT_BACKEND_BASE_URL,
} = {}) => {
  const normalizedSignalBaseUrl = normalizeUrl(signalEnvBaseUrl);
  if (normalizedSignalBaseUrl) return normalizedSignalBaseUrl;

  return resolveCoreBackendBaseUrl({ genericBackendBaseUrl, fallback });
};

export const getSignalBackendBaseUrl = () =>
  resolveSignalBackendBaseUrl({
    signalEnvBaseUrl: import.meta.env?.VITE_SIGNAL_BACKEND_BASE_URL,
    genericBackendBaseUrl: getBackendBaseUrl(),
  });

// Harness is mounted by the core API in deployed environments. During local
// Vite development, keep Harness requests on the frontend origin so Vite can
// proxy them to the standalone gateway on :8090. An explicit Harness backend
// URL remains available for developers who do not use the proxy.
export const resolveHarnessBackendBaseUrl = ({
  harnessEnvBaseUrl,
  genericBackendBaseUrl = DEFAULT_BACKEND_BASE_URL,
  browserOrigin,
  fallback = DEFAULT_BACKEND_BASE_URL,
} = {}) => {
  const normalizedHarnessBaseUrl = normalizeUrl(harnessEnvBaseUrl);
  if (normalizedHarnessBaseUrl) return normalizedHarnessBaseUrl;

  const normalizedBrowserOrigin = normalizeUrl(browserOrigin);
  // The Vite dev server proxies /api/v1/harness → :8090 for ANY host it serves
  // (localhost, a LAN IP, or a tunnel host), so route any dev-port origin to
  // itself (same-origin) rather than the absolute core API.
  let onDevServerPort = false;
  try {
    onDevServerPort = ['3000', '5173'].includes(new URL(normalizedBrowserOrigin).port);
  } catch {
    onDevServerPort = false;
  }
  if (
    normalizedBrowserOrigin &&
    (isLocalFrontendOrigin(normalizedBrowserOrigin) || onDevServerPort)
  ) {
    return normalizedBrowserOrigin;
  }

  return resolveCoreBackendBaseUrl({ genericBackendBaseUrl, fallback });
};

export const getHarnessBackendBaseUrl = () => {
  const browserWindow = getBrowserWindow();
  const browserOrigin =
    typeof browserWindow?.location?.origin === 'string' ? browserWindow.location.origin : '';

  return resolveHarnessBackendBaseUrl({
    harnessEnvBaseUrl: import.meta.env?.VITE_HARNESS_BACKEND_BASE_URL,
    genericBackendBaseUrl: getBackendBaseUrl(),
    browserOrigin,
  });
};

export const joinBackendUrl = (path = '', baseUrl = getBackendBaseUrl()) => {
  const normalizedBaseUrl = normalizeUrl(baseUrl) || DEFAULT_BACKEND_BASE_URL;

  if (!path) {
    return normalizedBaseUrl;
  }

  return new URL(path, `${normalizedBaseUrl}/`).toString();
};
