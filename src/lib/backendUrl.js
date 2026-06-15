export const DEFAULT_BACKEND_BASE_URL = 'http://localhost:8080';
export const BACKEND_URL_STORAGE_KEY = 'aziron_backend_url';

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
  const electronUrl = typeof window !== 'undefined' ? window.electronAPI?.backendUrl : '';

  // 1. Electron-provided backend URL from the native prompt
  const normalizedElectronUrl = normalizeUrl(electronUrl);
  if (normalizedElectronUrl) return normalizedElectronUrl;

  // 2. User-entered URL stored in localStorage (set via login form)
  if (typeof localStorage !== 'undefined') {
    const stored = normalizeUrl(localStorage.getItem(BACKEND_URL_STORAGE_KEY) ?? '');
    if (stored) return stored;
  }

  // 3. Build-time env var as the default when the user hasn't chosen one
  const envUrl = normalizeUrl(import.meta.env?.VITE_BACKEND_BASE_URL);
  if (envUrl) return envUrl;

  // 4. Browser origin fallback
  const browserOrigin =
    typeof window !== 'undefined' && typeof window.location?.origin === 'string'
      ? window.location.origin
      : '';

  return resolveBackendBaseUrl({ browserOrigin });
};

export const joinBackendUrl = (path = '', baseUrl = getBackendBaseUrl()) => {
  const normalizedBaseUrl = normalizeUrl(baseUrl) || DEFAULT_BACKEND_BASE_URL;

  if (!path) {
    return normalizedBaseUrl;
  }

  return new URL(path, `${normalizedBaseUrl}/`).toString();
};
