import axios from 'axios';

import { clearAuthState, loadAuthState } from '@/lib/authStorage';
import { logout } from '@/redux/slices/authSlice';
import { propagation, trace, context as otContext, SpanStatusCode } from '@opentelemetry/api';
import store from '@/redux/store';

const LOGIN_PATH = '/login';

const tracer = trace.getTracer('aziron-ui/api-client');
let storeRef = null;

export const setApiClientStore = (store) => {
  storeRef = store;
};

const redirectToLogin = () => {
  if (typeof window === 'undefined') {
    return;
  }

  if (window.location.pathname !== LOGIN_PATH) {
    window.location.replace(LOGIN_PATH);
  }
};

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_BACKEND_BASE_URL || 'http://localhost:8080',
});

const getToken = () => {
  const authFromStore = storeRef?.getState?.()?.auth;
  const tokenFromStore = authFromStore?.token;
  if (tokenFromStore) {
    return tokenFromStore;
  }

  const persistedAuth = loadAuthState();
  return persistedAuth?.token ?? null;
};

const clearSessionAndRedirect = () => {
  if (storeRef?.dispatch) {
    storeRef.dispatch(logout());
  } else {
    clearAuthState();
  }
  redirectToLogin();
};

// Request interceptor for authentication
apiClient.interceptors.request.use(
  (config) => {
    const { skipAuth, ...restConfig } = config;

    if (skipAuth) {
      return restConfig;
    }

    const token = getToken();

    if (!token) {
      clearSessionAndRedirect();
      return Promise.reject(new Error('Missing authentication token'));
    }
    const headers = { ...(restConfig.headers ?? {}) };

    headers.Authorization = headers.Authorization || `Bearer ${token}`;

    const isFormData = typeof FormData !== 'undefined' && restConfig.data instanceof FormData;

    if (!isFormData && !headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = 'application/json';
    }
    try {
      const span = tracer.startSpan(
        `${String(restConfig.method || 'GET').toUpperCase()} ${restConfig.url}`,
        { attributes: { 'http.method': restConfig.method, 'http.url': restConfig.url } }
      );
      // todo : A span is started in this try block; if any subsequent step throws (e.g., propagation.inject), the catch path returns without ending the span, which leaks spans. Ensure any created span is ended on the error path as well (or restructure so only the response/error interceptors own span.end()).
      // create a context with the span so propagation uses the correct context
      const spanCtx = trace.setSpan(otContext.active(), span);
      // inject trace headers into the outgoing request
      propagation.inject(spanCtx, headers);

      // attach span to the request so response/error interceptor can end it
      return {
        ...restConfig,
        headers,
        _otSpan: span,
      };
    } catch {
      restConfig.headers = headers;
      return restConfig;
    }
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => {
    try {
      const span = response.config?._otSpan;

      if (span) {
        span.setAttribute('http.status_code', response.status);
        span.setAttribute(
          'enduser.id',
          store.getState().auth.user.email || 'failed-to-get-from-store'
        );
        span.setStatus({ code: SpanStatusCode.OK }); // 1 == OK in semantic conventions
        span.end();
      }
    } catch {
      console.error('Error finishing span for response');
    }

    return response;
  },
  (error) => {
    try {
      const span = error.config?._otSpan ?? error?.response?.config?._otSpan;

      if (span) {
        if (error.response) {
          span.setAttribute('http.status_code', error.response.status);
        }
        span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
        span.end();
      }
    } catch {
      /* ignore tracing cleanup errors */
    }

    if (error.response?.status === 401) {
      clearSessionAndRedirect();
    }

    return Promise.reject(error);
  }
);

export default apiClient;
