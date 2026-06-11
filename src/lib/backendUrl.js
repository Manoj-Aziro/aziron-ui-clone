export const DEFAULT_BACKEND_BASE_URL = 'http://localhost:8080';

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

export const getBackendBaseUrl = () => {
  const electronUrl =
    typeof window !== 'undefined' ? window.electronAPI?.backendUrl : '';

  const browserOrigin =
    typeof window !== 'undefined' && typeof window.location?.origin === 'string'
      ? window.location.origin
      : '';

  return resolveBackendBaseUrl({
    envBaseUrl: electronUrl || import.meta.env?.VITE_BACKEND_BASE_URL,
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
