import axios from 'axios';
import { jwtDecode } from 'jwt-decode';

import { API_ENDPOINTS } from '@/constants';
import { logout, normalizeAuthSessionPayload, setAuthSession } from '@/redux/slices/authSlice';
import {
  getBackendBaseUrl,
  getCoreBackendBaseUrl,
  getHarnessBackendBaseUrl,
  getSignalBackendBaseUrl,
  joinBackendUrl,
} from '@/lib/backendUrl';
import { recordApiFailure } from '@/lib/rumClient';
import { propagation, trace, context as otContext, SpanStatusCode } from '@opentelemetry/api';

const LOGIN_PATH = '/login';
const TOKEN_REFRESH_BUFFER_MS = 60 * 1000;
const CORE_AUTH_PATHS = new Set(Object.values(API_ENDPOINTS.AUTH));

const tracer = trace.getTracer('aziron-ui/api-client');
const AUTH_STORAGE_KEY = 'aziron-auth';

// Lazy store injection to avoid circular imports
let _store = null;

export const setApiClientStore = (store) => {
  _store = store;
};

const getStore = () => _store;
let refreshPromise = null;

const readNewerPersistedSession = (attemptedRefreshToken) => {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }

  try {
    const serialized = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!serialized) {
      return null;
    }

    const persisted = JSON.parse(serialized);
    if (!persisted?.token || !persisted?.refreshToken) {
      return null;
    }

    if (persisted.refreshToken === attemptedRefreshToken) {
      return null;
    }

    return normalizeAuthSessionPayload(persisted);
  } catch {
    return null;
  }
};

const redirectToLogin = () => {
  if (typeof window === 'undefined') {
    return;
  }

  if (window.location.pathname !== LOGIN_PATH) {
    window.location.replace(LOGIN_PATH);
  }
};

const getTokenExpiryTime = (token, expiresAt) => {
  if (expiresAt) {
    const parsedExpiry = Date.parse(expiresAt);

    if (!Number.isNaN(parsedExpiry)) {
      return parsedExpiry;
    }
  }

  if (!token) {
    return null;
  }

  try {
    const decoded = jwtDecode(token);
    return typeof decoded?.exp === 'number' ? decoded.exp * 1000 : null;
  } catch {
    return null;
  }
};

const shouldRefreshToken = (token, expiresAt) => {
  const expiryTime = getTokenExpiryTime(token, expiresAt);

  if (!expiryTime) {
    return false;
  }

  return expiryTime - Date.now() <= TOKEN_REFRESH_BUFFER_MS;
};

const isRefreshAuthFailure = (error) => {
  const status = error?.response?.status;
  return status === 400 || status === 401 || status === 403;
};

const requestTokenRefresh = async (store) => {
  if (refreshPromise) {
    return refreshPromise;
  }

  const refreshToken = store?.getState()?.auth?.refreshToken;

  if (!refreshToken) {
    throw new Error('Missing refresh token');
  }

  refreshPromise = axios
    .post(
      joinBackendUrl(API_ENDPOINTS.AUTH.REFRESH, getCoreBackendBaseUrl()),
      { refresh_token: refreshToken },
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${refreshToken}`,
        },
      }
    )
    .then((response) => {
      const authState = store?.getState()?.auth;
      const nextSession = normalizeAuthSessionPayload(response.data, {
        user: authState?.user ?? null,
        refreshToken,
        expiresAt: authState?.expiresAt ?? null,
      });
      store?.dispatch(setAuthSession(nextSession));
      return nextSession;
    })
    .catch((error) => {
      const adoptedSession = readNewerPersistedSession(refreshToken);
      if (adoptedSession) {
        store?.dispatch(setAuthSession(adoptedSession));
        return adoptedSession;
      }

      if (isRefreshAuthFailure(error)) {
        store?.dispatch(logout());
        redirectToLogin();
      }

      throw error;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
};

export const getValidAccessToken = async () => {
  const store = getStore();
  const authState = store?.getState()?.auth;
  let token = authState?.token ?? null;

  if ((!token || shouldRefreshToken(token, authState?.expiresAt)) && authState?.refreshToken) {
    const refreshedSession = await requestTokenRefresh(store);
    token = refreshedSession?.token ?? null;
  }

  if (!token) {
    store?.dispatch(logout());
    redirectToLogin();
    throw new Error('Missing authentication token');
  }

  return token;
};

// Best-effort variant for backends with their own auth story (e.g. the Harness
// gateway, whose dev server needs no Aziron auth): attach a token when one can
// be obtained, but never block the request or log the user out because the
// core backend's refresh endpoint is unreachable. Genuine refresh rejections
// (400/401/403) still log out inside requestTokenRefresh.
const getAccessTokenLenient = async () => {
  const store = getStore();
  const authState = store?.getState()?.auth;
  let token = authState?.token ?? null;

  if ((!token || shouldRefreshToken(token, authState?.expiresAt)) && authState?.refreshToken) {
    try {
      const refreshedSession = await requestTokenRefresh(store);
      token = refreshedSession?.token ?? token;
    } catch {
      // core backend unreachable — proceed with whatever token we hold;
      // the target backend decides whether it needs one
    }
  }

  return token;
};

const resolveAuthHeaders = async (headers) => {
  const nextHeaders = new globalThis.Headers(headers ?? {});

  if (!nextHeaders.has('Authorization')) {
    const token = await getValidAccessToken();
    nextHeaders.set('Authorization', `Bearer ${token}`);
  }

  return nextHeaders;
};

export const authFetch = async (input, init = {}) => {
  const { headers, skipAuth, skipUnauthorizedLogout, ...restInit } = init;
  const store = getStore();
  const resolvedHeaders = skipAuth
    ? new globalThis.Headers(headers ?? {})
    : await resolveAuthHeaders(headers);

  const response = await fetch(input, {
    ...restInit,
    headers: resolvedHeaders,
  });

  if (response.status !== 401 || skipAuth) {
    return response;
  }

  if (!store?.getState()?.auth?.refreshToken) {
    if (!skipUnauthorizedLogout) {
      store?.dispatch(logout());
      redirectToLogin();
    }
    return response;
  }

  try {
    const refreshedSession = await requestTokenRefresh(store);
    const retryHeaders = new globalThis.Headers(resolvedHeaders);
    retryHeaders.set('Authorization', `Bearer ${refreshedSession.token}`);

    const retryResponse = await fetch(input, {
      ...restInit,
      headers: retryHeaders,
    });

    return retryResponse;
  } catch {
    return response;
  }
};

const finishResponseSpan = (response) => {
  const span = response.config?._otSpan;

  if (!span) return;

  span.setAttribute('http.status_code', response.status);
  span.setStatus({ code: SpanStatusCode.OK });
  span.end();
};

const finishErrorSpan = (error) => {
  const span = error.config?._otSpan ?? error?.response?.config?._otSpan;

  if (!span) return;

  if (error.response) {
    span.setAttribute('http.status_code', error.response.status);
  }
  span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
  span.end();
};

const shouldRetryAfterAuthRefresh = (error, originalRequest, store) =>
  error.response?.status === 401 &&
  originalRequest &&
  !originalRequest.skipAuth &&
  !originalRequest._retry &&
  store?.getState()?.auth?.refreshToken;

const normalizeErrorResponseMessage = (error) => {
  if (error.response?.status === 403) {
    if (!error.response.data?.message && !error.response.data?.error) {
      error.response.data = {
        message: "You don't have permission to perform this action.",
      };
    }
    return;
  }

  if (error.response?.status >= 500) {
    if (!error.response.data?.message && !error.response.data?.error) {
      error.response.data = {
        message: 'A server error occurred. Please try again later.',
      };
    }
  }
};

const apiClient = axios.create({
  baseURL: getBackendBaseUrl(),
});

// Request interceptor for authentication
apiClient.interceptors.request.use(
  async (config) => {
    // Re-resolve on every request so a URL entered in the login form
    // takes effect without restarting the app
    const requestPath = String(config.url || '').split(/[?#]/, 1)[0];
    const isHarnessRequest = requestPath.startsWith('/api/v1/harness');
    if (requestPath.startsWith('/api/v1/signal')) {
      config.baseURL = getSignalBackendBaseUrl();
    } else if (isHarnessRequest) {
      config.baseURL = getHarnessBackendBaseUrl();
    } else if (!config.preserveBaseURL && CORE_AUTH_PATHS.has(requestPath)) {
      config.baseURL = getCoreBackendBaseUrl();
    } else if (!config.preserveBaseURL) {
      config.baseURL = getBackendBaseUrl();
    }

    if (config.skipAuth) {
      return config;
    }

    const restConfig = config;
    // Harness has its own auth story — never let a dead core-backend refresh
    // block gateway traffic (see getAccessTokenLenient)
    const token = isHarnessRequest ? await getAccessTokenLenient() : await getValidAccessToken();
    const headers = { ...restConfig.headers };

    if (token) {
      headers.Authorization = headers.Authorization || `Bearer ${token}`;
    }

    const isFormData = typeof FormData !== 'undefined' && restConfig.data instanceof FormData;

    if (!isFormData && !headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = 'application/json';
    }
    let span;
    try {
      span = tracer.startSpan(
        `HTTP ${String(restConfig.method || 'GET').toUpperCase()} ${restConfig.url}`,
        { attributes: { 'http.method': restConfig.method, 'http.url': restConfig.url } }
      );
      const spanCtx = trace.setSpan(otContext.active(), span);
      propagation.inject(spanCtx, headers);

      // attach span to the request so response/error interceptors can end it
      return {
        ...restConfig,
        headers,
        _otSpan: span,
      };
    } catch {
      // end the span here since it won't reach the response interceptor
      span?.end();
      restConfig.headers = headers;
      return restConfig;
    }
  },
  (error) => {
    throw error;
  }
);

apiClient.interceptors.response.use(
  (response) => {
    try {
      finishResponseSpan(response);
    } catch {
      console.error('Error finishing span for response');
    }

    return response;
  },
  async (error) => {
    try {
      finishErrorSpan(error);
    } catch {
      /* ignore tracing cleanup errors */
    }

    const store = getStore();
    const originalRequest = error.config;

    if (shouldRetryAfterAuthRefresh(error, originalRequest, store)) {
      try {
        originalRequest._retry = true;
        const refreshedSession = await requestTokenRefresh(store);

        return apiClient({
          ...originalRequest,
          headers: {
            ...originalRequest.headers,
            Authorization: `Bearer ${refreshedSession.token}`,
          },
        });
      } catch {
        throw error;
      }
    }

    if (
      error.response?.status === 401 &&
      !originalRequest?._retry &&
      !originalRequest?.skipUnauthorizedLogout
    ) {
      store?.dispatch(logout());
      redirectToLogin();
    }

    recordApiFailure({
      route: typeof window !== 'undefined' ? window.location.pathname : '/',
      apiRoute: originalRequest?.url ?? error.response?.config?.url,
      statusCode: error.response?.status ?? 0,
    });

    // Normalise 403 and 5xx responses so every caller always gets a readable message.
    // Individual thunks/components decide whether to toast or show inline — no UX here.
    normalizeErrorResponseMessage(error);

    throw error;
  }
);

export default apiClient;
