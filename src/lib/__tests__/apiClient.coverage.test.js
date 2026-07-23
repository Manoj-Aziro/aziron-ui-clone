import { beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Shared mock plumbing. The module under test creates an axios instance at
// import time and registers request/response interceptors on it. We capture
// those interceptor callbacks so we can drive them directly, mirroring the
// approach used by the sibling apiClient.test.js (which we intentionally do
// NOT duplicate -- these are complementary branch-coverage cases).
// ---------------------------------------------------------------------------
const requestInterceptors = [];
const responseInterceptors = [];
const axiosPostMock = vi.fn();
const apiClientInstance = vi.fn();
const fetchMock = vi.fn();

apiClientInstance.interceptors = {
  request: {
    use: vi.fn((onFulfilled, onRejected) => {
      requestInterceptors.push({ onFulfilled, onRejected });
      return requestInterceptors.length - 1;
    }),
  },
  response: {
    use: vi.fn((onFulfilled, onRejected) => {
      responseInterceptors.push({ onFulfilled, onRejected });
      return responseInterceptors.length - 1;
    }),
  },
};

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => apiClientInstance),
    post: axiosPostMock,
  },
}));

vi.mock('@/lib/backendUrl', () => ({
  getBackendBaseUrl: () => 'http://example.test',
  getCoreBackendBaseUrl: () => 'http://example.test',
  getSignalBackendBaseUrl: () => 'http://signal-gateway.test',
  joinBackendUrl: (path) => `http://example.test${path}`,
}));

// jwt-decode is mocked so we can control token-expiry derivation precisely.
const jwtDecodeMock = vi.fn();
vi.mock('jwt-decode', () => ({
  jwtDecode: (token) => jwtDecodeMock(token),
}));

// OpenTelemetry mocks: each created span is recorded so we can assert the
// request/response interceptors drive tracing correctly.
const createdSpans = [];
const makeSpan = () => {
  const span = {
    setAttribute: vi.fn(),
    setStatus: vi.fn(),
    end: vi.fn(),
  };
  createdSpans.push(span);
  return span;
};
const startSpanMock = vi.fn(() => makeSpan());
const injectMock = vi.fn();
const setSpanMock = vi.fn(() => ({ __spanCtx: true }));

vi.mock('@opentelemetry/api', () => ({
  trace: {
    getTracer: () => ({ startSpan: startSpanMock }),
    setSpan: (...args) => setSpanMock(...args),
  },
  propagation: {
    inject: (...args) => injectMock(...args),
  },
  context: {
    active: () => ({ __active: true }),
  },
  SpanStatusCode: { OK: 1, ERROR: 2 },
}));

const loadModule = async () => import('../apiClient');

const makeStore = (auth) => ({
  getState: vi.fn(() => ({ auth })),
  dispatch: vi.fn(),
});

describe('apiClient -- token + interceptor branch coverage', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    requestInterceptors.length = 0;
    responseInterceptors.length = 0;
    createdSpans.length = 0;
    apiClientInstance.mockReset();
    fetchMock.mockReset();
    jwtDecodeMock.mockReset();
    startSpanMock.mockReset();
    startSpanMock.mockImplementation(() => makeSpan());
    injectMock.mockReset();
    setSpanMock.mockReset();
    setSpanMock.mockImplementation(() => ({ __spanCtx: true }));
    vi.stubGlobal('fetch', fetchMock);
    // Reset window.location to a non-login path with a spy on replace.
    const replaceSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { pathname: '/dashboard', origin: 'http://example.test', replace: replaceSpy },
    });
  });

  // -------------------------------------------------------------------------
  // getValidAccessToken
  // -------------------------------------------------------------------------
  it('returns a valid (non-expiring) token from the store without refreshing', async () => {
    jwtDecodeMock.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 3600 });
    const store = makeStore({ token: 'good-token', refreshToken: 'rt' });
    const { setApiClientStore, getValidAccessToken } = await loadModule();
    setApiClientStore(store);

    const token = await getValidAccessToken();

    expect(token).toBe('good-token');
    expect(axiosPostMock).not.toHaveBeenCalled();
    expect(store.dispatch).not.toHaveBeenCalled();
  });

  it('refreshes when the jwt-decoded expiry is within the refresh buffer', async () => {
    jwtDecodeMock.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 1 });
    axiosPostMock.mockResolvedValue({ data: { token: 'refreshed' } });
    const store = makeStore({ token: 'soon-expiring', refreshToken: 'rt' });
    const { setApiClientStore, getValidAccessToken } = await loadModule();
    setApiClientStore(store);

    const token = await getValidAccessToken();

    expect(token).toBe('refreshed');
    expect(axiosPostMock).toHaveBeenCalledTimes(1);
  });

  it('does not refresh when the jwt cannot be decoded (treated as non-expiring)', async () => {
    jwtDecodeMock.mockImplementation(() => {
      throw new Error('bad token');
    });
    const store = makeStore({ token: 'opaque-token', refreshToken: 'rt' });
    const { setApiClientStore, getValidAccessToken } = await loadModule();
    setApiClientStore(store);

    const token = await getValidAccessToken();

    expect(token).toBe('opaque-token');
    expect(axiosPostMock).not.toHaveBeenCalled();
  });

  it('uses expiresAt over the jwt when expiresAt is a valid date in the future', async () => {
    const store = makeStore({
      token: 'tok',
      refreshToken: 'rt',
      expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
    });
    const { setApiClientStore, getValidAccessToken } = await loadModule();
    setApiClientStore(store);

    const token = await getValidAccessToken();

    expect(token).toBe('tok');
    expect(jwtDecodeMock).not.toHaveBeenCalled();
    expect(axiosPostMock).not.toHaveBeenCalled();
  });

  it('falls back to the jwt when expiresAt is an unparseable string', async () => {
    jwtDecodeMock.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 3600 });
    const store = makeStore({ token: 'tok', refreshToken: 'rt', expiresAt: 'not-a-date' });
    const { setApiClientStore, getValidAccessToken } = await loadModule();
    setApiClientStore(store);

    const token = await getValidAccessToken();

    expect(token).toBe('tok');
    expect(jwtDecodeMock).toHaveBeenCalledWith('tok');
  });

  it('logs out, redirects and throws when there is no token and no refresh token', async () => {
    const store = makeStore({ token: null, refreshToken: null });
    const { setApiClientStore, getValidAccessToken } = await loadModule();
    const { logout } = await import('@/redux/slices/authSlice');
    setApiClientStore(store);

    await expect(getValidAccessToken()).rejects.toThrow('Missing authentication token');
    expect(store.dispatch).toHaveBeenCalledWith(logout());
    expect(window.location.replace).toHaveBeenCalledWith('/login');
  });

  it('throws when a refresh is needed but no refresh token exists', async () => {
    let calls = 0;
    const store = {
      dispatch: vi.fn(),
      getState: vi.fn(() => {
        calls += 1;
        return { auth: { token: null, refreshToken: calls === 1 ? 'rt' : null } };
      }),
    };
    const { setApiClientStore, getValidAccessToken } = await loadModule();
    setApiClientStore(store);

    await expect(getValidAccessToken()).rejects.toThrow('Missing refresh token');
  });

  // -------------------------------------------------------------------------
  // requestTokenRefresh failure path (via getValidAccessToken)
  // -------------------------------------------------------------------------
  it('dispatches logout and redirects when the refresh request fails', async () => {
    jwtDecodeMock.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 1 });
    axiosPostMock.mockRejectedValue(new Error('refresh failed'));
    const store = makeStore({ token: 'expiring', refreshToken: 'rt' });
    const { setApiClientStore, getValidAccessToken } = await loadModule();
    const { logout } = await import('@/redux/slices/authSlice');
    setApiClientStore(store);

    await expect(getValidAccessToken()).rejects.toThrow('refresh failed');
    expect(store.dispatch).toHaveBeenCalledWith(logout());
    expect(window.location.replace).toHaveBeenCalledWith('/login');
  });

  it('reuses an in-flight refresh promise for concurrent callers', async () => {
    jwtDecodeMock.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 1 });
    let resolveRefresh;
    axiosPostMock.mockReturnValue(
      new Promise((resolve) => {
        resolveRefresh = resolve;
      })
    );
    const store = makeStore({ token: 'expiring', refreshToken: 'rt' });
    const { setApiClientStore, getValidAccessToken } = await loadModule();
    setApiClientStore(store);

    const p1 = getValidAccessToken();
    const p2 = getValidAccessToken();
    resolveRefresh({ data: { token: 'shared' } });

    const [t1, t2] = await Promise.all([p1, p2]);

    expect(t1).toBe('shared');
    expect(t2).toBe('shared');
    expect(axiosPostMock).toHaveBeenCalledTimes(1);
  });

  // -------------------------------------------------------------------------
  // redirectToLogin: no redirect when already on the login page
  // -------------------------------------------------------------------------
  it('does not redirect when already on the login page', async () => {
    window.location.pathname = '/login';
    const store = makeStore({ token: null, refreshToken: null });
    const { setApiClientStore, getValidAccessToken } = await loadModule();
    setApiClientStore(store);

    await expect(getValidAccessToken()).rejects.toThrow('Missing authentication token');
    expect(window.location.replace).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // Request interceptor
  // -------------------------------------------------------------------------
  it('starts a span, injects trace headers and attaches the span to the config', async () => {
    jwtDecodeMock.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 3600 });
    const store = makeStore({ token: 'good', refreshToken: 'rt' });
    const { setApiClientStore } = await loadModule();
    setApiClientStore(store);

    const config = await requestInterceptors[0].onFulfilled({
      url: '/api/v1/agents',
      method: 'get',
    });

    expect(startSpanMock).toHaveBeenCalledWith(
      'HTTP GET /api/v1/agents',
      expect.objectContaining({
        attributes: { 'http.method': 'get', 'http.url': '/api/v1/agents' },
      })
    );
    expect(injectMock).toHaveBeenCalled();
    expect(config._otSpan).toBe(createdSpans[0]);
    expect(config.headers.Authorization).toBe('Bearer good');
    expect(config.headers['Content-Type']).toBe('application/json');
  });

  it('does not set a JSON Content-Type when the request body is FormData', async () => {
    jwtDecodeMock.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 3600 });
    const store = makeStore({ token: 'good', refreshToken: 'rt' });
    const { setApiClientStore } = await loadModule();
    setApiClientStore(store);

    const fd = new FormData();
    fd.append('file', new File(['x'], 'x.txt', { type: 'text/plain' }));

    const config = await requestInterceptors[0].onFulfilled({
      url: '/api/v1/upload',
      method: 'post',
      data: fd,
    });

    expect(config.headers['Content-Type']).toBeUndefined();
    expect(config.headers['content-type']).toBeUndefined();
  });

  it('preserves a caller-supplied Authorization header in the request interceptor', async () => {
    const store = makeStore({ token: 'good', refreshToken: 'rt' });
    const { setApiClientStore } = await loadModule();
    setApiClientStore(store);

    const config = await requestInterceptors[0].onFulfilled({
      url: '/api/v1/agents',
      method: 'get',
      headers: { Authorization: 'Bearer custom' },
    });

    expect(config.headers.Authorization).toBe('Bearer custom');
  });

  it('falls back to ending the span when tracing injection throws', async () => {
    jwtDecodeMock.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 3600 });
    injectMock.mockImplementation(() => {
      throw new Error('inject boom');
    });
    const store = makeStore({ token: 'good', refreshToken: 'rt' });
    const { setApiClientStore } = await loadModule();
    setApiClientStore(store);

    const config = await requestInterceptors[0].onFulfilled({
      url: '/api/v1/agents',
      method: 'get',
    });

    expect(createdSpans[0].end).toHaveBeenCalled();
    expect(config._otSpan).toBeUndefined();
    expect(config.headers.Authorization).toBe('Bearer good');
  });

  it('returns the config untouched for skipAuth requests', async () => {
    const store = makeStore({ token: null, refreshToken: null });
    const { setApiClientStore } = await loadModule();
    setApiClientStore(store);

    const original = { url: '/api/v1/auth/login', method: 'post', skipAuth: true };
    const config = await requestInterceptors[0].onFulfilled(original);

    expect(config).toBe(original);
    expect(startSpanMock).not.toHaveBeenCalled();
  });

  it('request interceptor onRejected rethrows the error', async () => {
    const store = makeStore({ token: 'good', refreshToken: 'rt' });
    const { setApiClientStore } = await loadModule();
    setApiClientStore(store);

    const err = new Error('req setup failed');
    expect(() => requestInterceptors[0].onRejected(err)).toThrow('req setup failed');
  });

  // -------------------------------------------------------------------------
  // Response interceptor -- success
  // -------------------------------------------------------------------------
  it('ends the span with OK status on a successful response', async () => {
    const { setApiClientStore } = await loadModule();
    setApiClientStore(makeStore({}));

    const span = makeSpan();
    const response = { status: 200, config: { _otSpan: span } };

    const result = responseInterceptors[0].onFulfilled(response);

    expect(span.setAttribute).toHaveBeenCalledWith('http.status_code', 200);
    expect(span.setStatus).toHaveBeenCalledWith({ code: 1 });
    expect(span.end).toHaveBeenCalled();
    expect(result).toBe(response);
  });

  it('handles a successful response that carries no span', async () => {
    const { setApiClientStore } = await loadModule();
    setApiClientStore(makeStore({}));

    const response = { status: 204, config: {} };
    expect(responseInterceptors[0].onFulfilled(response)).toBe(response);
  });

  it('logs but does not throw if span finishing throws on success', async () => {
    const { setApiClientStore } = await loadModule();
    setApiClientStore(makeStore({}));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const badSpan = {
      setAttribute: () => {
        throw new Error('span boom');
      },
    };
    const response = { status: 200, config: { _otSpan: badSpan } };

    expect(responseInterceptors[0].onFulfilled(response)).toBe(response);
    expect(errorSpy).toHaveBeenCalledWith('Error finishing span for response');
    errorSpy.mockRestore();
  });

  // -------------------------------------------------------------------------
  // Response interceptor -- error paths
  // -------------------------------------------------------------------------
  it('ends the span with ERROR status on a failed response and rethrows', async () => {
    const { setApiClientStore } = await loadModule();
    setApiClientStore(makeStore({ refreshToken: null }));

    const span = makeSpan();
    const error = {
      message: 'Bad Request',
      response: { status: 400, data: {}, config: { _otSpan: span } },
      config: { _otSpan: span, url: '/x' },
    };

    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(span.setAttribute).toHaveBeenCalledWith('http.status_code', 400);
    expect(span.setStatus).toHaveBeenCalledWith({ code: 2, message: 'Bad Request' });
    expect(span.end).toHaveBeenCalled();
  });

  it('falls back to the response config span when error.config has none', async () => {
    const { setApiClientStore } = await loadModule();
    setApiClientStore(makeStore({ refreshToken: null }));

    const span = makeSpan();
    const error = {
      message: 'oops',
      response: { status: 500, data: {}, config: { _otSpan: span } },
      config: undefined,
    };

    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(span.end).toHaveBeenCalled();
  });

  it('swallows tracing-cleanup errors in the error interceptor', async () => {
    const { setApiClientStore } = await loadModule();
    setApiClientStore(makeStore({ refreshToken: null }));

    const badSpan = {
      setStatus: () => {
        throw new Error('cleanup boom');
      },
      setAttribute: vi.fn(),
    };
    const error = {
      message: 'err',
      response: { status: 502, data: {} },
      config: { _otSpan: badSpan },
    };

    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
  });

  it('dispatches logout and redirects on a 401 with no refresh token', async () => {
    const store = makeStore({ refreshToken: null });
    const { setApiClientStore } = await loadModule();
    const { logout } = await import('@/redux/slices/authSlice');
    setApiClientStore(store);

    const error = {
      message: 'Unauthorized',
      response: { status: 401, data: {} },
      config: { url: '/api/v1/agents', method: 'get' },
    };

    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(store.dispatch).toHaveBeenCalledWith(logout());
    expect(window.location.replace).toHaveBeenCalledWith('/login');
  });

  it('does not retry a 401 that was already retried, then logs out', async () => {
    const store = makeStore({ refreshToken: 'rt' });
    const { setApiClientStore } = await loadModule();
    const { logout } = await import('@/redux/slices/authSlice');
    setApiClientStore(store);

    const error = {
      message: 'Unauthorized',
      response: { status: 401, data: {} },
      config: { url: '/api/v1/agents', method: 'get', _retry: true },
    };

    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(apiClientInstance).not.toHaveBeenCalled();
    expect(store.dispatch).toHaveBeenCalledWith(logout());
  });

  it('does not log out for a skipped optional 401 after retry was already attempted', async () => {
    const store = makeStore({ refreshToken: 'rt' });
    const { setApiClientStore } = await loadModule();
    const { logout } = await import('@/redux/slices/authSlice');
    setApiClientStore(store);

    const error = {
      message: 'Unauthorized',
      response: { status: 401, data: {} },
      config: {
        url: '/api/v1/pulse/sessions/s1/pr-review',
        method: 'get',
        _retry: true,
        skipUnauthorizedLogout: true,
      },
    };

    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(apiClientInstance).not.toHaveBeenCalled();
    expect(store.dispatch).not.toHaveBeenCalledWith(logout());
    expect(window.location.replace).not.toHaveBeenCalled();
  });

  it('rethrows the original error when the retry refresh itself fails', async () => {
    jwtDecodeMock.mockReturnValue({ exp: 0 });
    axiosPostMock.mockRejectedValue(new Error('refresh down'));
    const store = makeStore({ token: 'expired', refreshToken: 'rt' });
    const { setApiClientStore } = await loadModule();
    setApiClientStore(store);

    const error = {
      message: 'Unauthorized',
      response: { status: 401, data: {} },
      config: { url: '/api/v1/agents', method: 'get', headers: {} },
    };

    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(apiClientInstance).not.toHaveBeenCalled();
  });

  it('normalises a 403 response with no message into a permission message', async () => {
    const store = makeStore({ refreshToken: null });
    const { setApiClientStore } = await loadModule();
    setApiClientStore(store);

    const error = {
      message: 'Forbidden',
      response: { status: 403, data: {} },
      config: { url: '/x' },
    };

    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(error.response.data).toEqual({
      message: "You don't have permission to perform this action.",
    });
  });

  it('leaves an existing 403 message untouched', async () => {
    const store = makeStore({ refreshToken: null });
    const { setApiClientStore } = await loadModule();
    setApiClientStore(store);

    const error = {
      message: 'Forbidden',
      response: { status: 403, data: { message: 'custom forbidden' } },
      config: { url: '/x' },
    };

    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(error.response.data).toEqual({ message: 'custom forbidden' });
  });

  it('normalises a 5xx response with no message into a server-error message', async () => {
    const store = makeStore({ refreshToken: null });
    const { setApiClientStore } = await loadModule();
    setApiClientStore(store);

    const error = {
      message: 'Server Error',
      response: { status: 503, data: {} },
      config: { url: '/x' },
    };

    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(error.response.data).toEqual({
      message: 'A server error occurred. Please try again later.',
    });
  });

  it('leaves an existing 5xx error field untouched', async () => {
    const store = makeStore({ refreshToken: null });
    const { setApiClientStore } = await loadModule();
    setApiClientStore(store);

    const error = {
      message: 'Server Error',
      response: { status: 500, data: { error: 'boom' } },
      config: { url: '/x' },
    };

    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(error.response.data).toEqual({ error: 'boom' });
  });

  it('rethrows a network error that has no response object', async () => {
    const store = makeStore({ refreshToken: null });
    const { setApiClientStore } = await loadModule();
    setApiClientStore(store);

    const error = { message: 'Network Error', config: { url: '/x' } };

    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(store.dispatch).not.toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // authFetch with a pre-supplied Authorization header (no token lookup)
  // -------------------------------------------------------------------------
  it('authFetch keeps an existing Authorization header and never refreshes', async () => {
    fetchMock.mockResolvedValue({ ok: true });
    const store = makeStore({ token: null, refreshToken: null });
    const { setApiClientStore, authFetch } = await loadModule();
    setApiClientStore(store);

    await authFetch('http://example.test/api/v1/thing', {
      method: 'GET',
      headers: { Authorization: 'Bearer preset' },
    });

    const headers = fetchMock.mock.calls[0][1].headers;
    expect(headers.get('authorization')).toBe('Bearer preset');
    expect(axiosPostMock).not.toHaveBeenCalled();
    expect(store.dispatch).not.toHaveBeenCalled();
  });
});
