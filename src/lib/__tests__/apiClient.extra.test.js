import { beforeEach, describe, expect, it, vi } from 'vitest';

// Re-implements the interceptor-capture harness from apiClient.test.js to reach
// the error / refresh-failure / response-normalization branches.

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

const jwtDecodeMock = vi.fn();
vi.mock('jwt-decode', () => ({ jwtDecode: (...a) => jwtDecodeMock(...a) }));

describe('apiClient extra branches', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    requestInterceptors.length = 0;
    responseInterceptors.length = 0;
    apiClientInstance.mockReset();
    fetchMock.mockReset();
    jwtDecodeMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    window.localStorage.clear();
    if (window.location.pathname !== '/') {
      window.history.replaceState({}, '', '/');
    }
  });

  it('getValidAccessToken returns existing valid token via expires_at without refreshing', async () => {
    const store = {
      getState: vi.fn(() => ({
        auth: {
          token: 'good-token',
          refreshToken: 'rt',
          expiresAt: '2099-01-01T00:00:00.000Z',
        },
      })),
      dispatch: vi.fn(),
    };
    const { getValidAccessToken, setApiClientStore } = await import('../apiClient');
    setApiClientStore(store);

    const token = await getValidAccessToken();
    expect(token).toBe('good-token');
    expect(axiosPostMock).not.toHaveBeenCalled();
  });

  it('getValidAccessToken decodes JWT exp when expiresAt is absent', async () => {
    jwtDecodeMock.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 3600 });
    const store = {
      getState: vi.fn(() => ({
        auth: { token: 'jwt-token', refreshToken: 'rt', expiresAt: null },
      })),
      dispatch: vi.fn(),
    };
    const { getValidAccessToken, setApiClientStore } = await import('../apiClient');
    setApiClientStore(store);

    expect(await getValidAccessToken()).toBe('jwt-token');
  });

  it('getValidAccessToken throws + dispatches logout when no token and no refresh token', async () => {
    const dispatch = vi.fn();
    const store = {
      getState: vi.fn(() => ({ auth: { token: null, refreshToken: null } })),
      dispatch,
    };
    const { getValidAccessToken, setApiClientStore } = await import('../apiClient');
    const { logout } = await import('@/redux/slices/authSlice');
    setApiClientStore(store);

    await expect(getValidAccessToken()).rejects.toThrow('Missing authentication token');
    expect(dispatch).toHaveBeenCalledWith(logout());
  });

  it('requestTokenRefresh failure dispatches logout and rethrows', async () => {
    const dispatch = vi.fn();
    const store = {
      getState: vi.fn(() => ({
        auth: {
          token: 'expired',
          refreshToken: 'rt',
          expiresAt: '2000-01-01T00:00:00.000Z',
        },
      })),
      dispatch,
    };
    axiosPostMock.mockRejectedValue(new Error('refresh-network-fail'));
    const { getValidAccessToken, setApiClientStore } = await import('../apiClient');
    const { logout } = await import('@/redux/slices/authSlice');
    setApiClientStore(store);

    await expect(getValidAccessToken()).rejects.toThrow('refresh-network-fail');
    expect(dispatch).toHaveBeenCalledWith(logout());
  });

  it('throws "Missing refresh token" when refresh attempted without a refresh token in store', async () => {
    // token expired (forces refresh path) but auth.refreshToken read inside requestTokenRefresh is undefined
    const states = [
      {
        auth: {
          token: 'expired',
          refreshToken: 'present-for-guard',
          expiresAt: '2000-01-01T00:00:00.000Z',
        },
      },
      { auth: {} }, // requestTokenRefresh reads this -> no refresh token
    ];
    const store = {
      getState: vi.fn(() => states.shift() ?? { auth: {} }),
      dispatch: vi.fn(),
    };
    const { getValidAccessToken, setApiClientStore } = await import('../apiClient');
    setApiClientStore(store);

    await expect(getValidAccessToken()).rejects.toThrow('Missing refresh token');
  });

  it('request interceptor sets Content-Type json and starts a span', async () => {
    const store = {
      getState: vi.fn(() => ({ auth: { token: 't', expiresAt: '2099-01-01T00:00:00.000Z' } })),
      dispatch: vi.fn(),
    };
    const { setApiClientStore } = await import('../apiClient');
    setApiClientStore(store);

    const config = await requestInterceptors[0].onFulfilled({
      url: '/api/v1/agents',
      method: 'post',
      data: { name: 'x' },
      headers: {},
    });
    expect(config.headers['Content-Type']).toBe('application/json');
    expect(config.headers.Authorization).toBe('Bearer t');
  });

  it('request interceptor does not set Content-Type for FormData bodies', async () => {
    const store = {
      getState: vi.fn(() => ({ auth: { token: 't', expiresAt: '2099-01-01T00:00:00.000Z' } })),
      dispatch: vi.fn(),
    };
    const { setApiClientStore } = await import('../apiClient');
    setApiClientStore(store);

    const fd = new FormData();
    const config = await requestInterceptors[0].onFulfilled({
      url: '/api/v1/upload',
      method: 'post',
      data: fd,
      headers: {},
    });
    expect(config.headers['Content-Type']).toBeUndefined();
  });

  it('request interceptor onRejected rethrows', async () => {
    await import('../apiClient');
    const err = new Error('req-setup-fail');
    expect(() => requestInterceptors[0].onRejected(err)).toThrow('req-setup-fail');
  });

  it('response interceptor onFulfilled ends the span and returns the response', async () => {
    await import('../apiClient');
    const span = { setAttribute: vi.fn(), setStatus: vi.fn(), end: vi.fn() };
    const response = { status: 200, config: { _otSpan: span } };
    const result = responseInterceptors[0].onFulfilled(response);
    expect(result).toBe(response);
    expect(span.end).toHaveBeenCalled();
    expect(span.setAttribute).toHaveBeenCalledWith('http.status_code', 200);
  });

  it('response interceptor onFulfilled swallows span errors', async () => {
    await import('../apiClient');
    const span = {
      setAttribute: () => {
        throw new Error('span boom');
      },
      setStatus: vi.fn(),
      end: vi.fn(),
    };
    const response = { status: 200, config: { _otSpan: span } };
    expect(responseInterceptors[0].onFulfilled(response)).toBe(response);
  });

  it('response interceptor onRejected sets span status from error.config span', async () => {
    const store = { getState: vi.fn(() => ({ auth: {} })), dispatch: vi.fn() };
    const { setApiClientStore } = await import('../apiClient');
    setApiClientStore(store);

    const span = { setAttribute: vi.fn(), setStatus: vi.fn(), end: vi.fn() };
    const error = {
      message: 'Bad',
      response: { status: 418, data: { message: 'teapot' } },
      config: { url: '/x', _otSpan: span },
    };
    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(span.setAttribute).toHaveBeenCalledWith('http.status_code', 418);
    expect(span.setStatus).toHaveBeenCalled();
    expect(span.end).toHaveBeenCalled();
  });

  it('response interceptor onRejected handles an error with no response (no span attr)', async () => {
    const store = { getState: vi.fn(() => ({ auth: {} })), dispatch: vi.fn() };
    const { setApiClientStore } = await import('../apiClient');
    setApiClientStore(store);

    const span = { setAttribute: vi.fn(), setStatus: vi.fn(), end: vi.fn() };
    const error = { message: 'Network Error', config: { url: '/x', _otSpan: span } };
    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(span.setAttribute).not.toHaveBeenCalled();
    expect(span.end).toHaveBeenCalled();
  });

  it('response interceptor normalizes a 403 without a message', async () => {
    const store = {
      getState: vi.fn(() => ({ auth: { refreshToken: null } })),
      dispatch: vi.fn(),
    };
    const { setApiClientStore } = await import('../apiClient');
    setApiClientStore(store);

    const error = {
      message: 'Forbidden',
      response: { status: 403, data: {} },
      config: { url: '/x' },
    };
    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(error.response.data.message).toMatch(/don't have permission/);
  });

  it('response interceptor normalizes a 500 without a message', async () => {
    const store = { getState: vi.fn(() => ({ auth: {} })), dispatch: vi.fn() };
    const { setApiClientStore } = await import('../apiClient');
    setApiClientStore(store);

    const error = {
      message: 'Server Error',
      response: { status: 503, data: {} },
      config: { url: '/x' },
    };
    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(error.response.data.message).toMatch(/server error occurred/i);
  });

  it('response interceptor 401 without refresh token dispatches logout', async () => {
    const dispatch = vi.fn();
    const store = {
      getState: vi.fn(() => ({ auth: { refreshToken: null } })),
      dispatch,
    };
    const { setApiClientStore } = await import('../apiClient');
    const { logout } = await import('@/redux/slices/authSlice');
    setApiClientStore(store);

    const error = {
      message: 'Unauthorized',
      response: { status: 401, data: {} },
      config: { url: '/x' },
    };
    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(dispatch).toHaveBeenCalledWith(logout());
  });

  it('response interceptor rethrows the original error when retry refresh fails', async () => {
    const store = {
      getState: vi.fn(() => ({ auth: { refreshToken: 'rt' } })),
      dispatch: vi.fn(),
    };
    axiosPostMock.mockRejectedValue(new Error('refresh-down'));
    const { setApiClientStore } = await import('../apiClient');
    setApiClientStore(store);

    const error = {
      message: 'Unauthorized',
      response: { status: 401 },
      config: { url: '/x', headers: {} },
    };
    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
  });

  it('response interceptor preserves a provided 403 message', async () => {
    const store = { getState: vi.fn(() => ({ auth: {} })), dispatch: vi.fn() };
    const { setApiClientStore } = await import('../apiClient');
    setApiClientStore(store);

    const error = {
      message: 'Forbidden',
      response: { status: 403, data: { message: 'custom forbidden' } },
      config: { url: '/x' },
    };
    await expect(responseInterceptors[0].onRejected(error)).rejects.toBe(error);
    expect(error.response.data.message).toBe('custom forbidden');
  });
});
