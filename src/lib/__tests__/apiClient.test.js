import { beforeEach, describe, expect, it, vi } from 'vitest';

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
  getCoreBackendBaseUrl: () => 'http://core-auth.test',
  getSignalBackendBaseUrl: () => 'http://signal-gateway.test',
  joinBackendUrl: (path, baseUrl = 'http://example.test') => `${baseUrl}${path}`,
}));

describe('apiClient token refresh', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    requestInterceptors.length = 0;
    responseInterceptors.length = 0;
    apiClientInstance.mockReset();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    window.localStorage.clear();
  });

  it('refreshes an expired access token before sending a request', async () => {
    const refreshedSession = {
      user: { id: '1', username: 'admin' },
      token: 'new-access-token',
      refresh_token: 'new-refresh-token',
      expires_at: '2099-01-01T00:00:00.000Z',
    };
    const store = {
      getState: vi.fn(() => ({
        auth: {
          token: 'expired-access-token',
          refreshToken: 'refresh-token-1',
          expiresAt: '2000-01-01T00:00:00.000Z',
        },
      })),
      dispatch: vi.fn(),
    };

    axiosPostMock.mockResolvedValue({ data: refreshedSession });

    const { setApiClientStore } = await import('../apiClient');
    const { setAuthSession } = await import('@/redux/slices/authSlice');

    setApiClientStore(store);

    const config = await requestInterceptors[0].onFulfilled({
      url: '/api/v1/agents',
      method: 'get',
    });

    expect(axiosPostMock).toHaveBeenCalledWith(
      'http://core-auth.test/api/v1/auth/refresh',
      { refresh_token: 'refresh-token-1' },
      expect.objectContaining({
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          Authorization: 'Bearer refresh-token-1',
        }),
      })
    );
    expect(store.dispatch).toHaveBeenCalledWith(setAuthSession(refreshedSession));
    expect(config.headers.Authorization).toBe('Bearer new-access-token');
  });

  it('preserves an explicit baseURL when requested', async () => {
    const store = {
      getState: vi.fn(() => ({
        auth: {
          token: 'valid-access-token',
          refreshToken: 'refresh-token-1',
          expiresAt: '2099-01-01T00:00:00.000Z',
        },
      })),
      dispatch: vi.fn(),
    };

    const { setApiClientStore } = await import('../apiClient');

    setApiClientStore(store);

    const config = await requestInterceptors[0].onFulfilled({
      baseURL: 'http://pulse.test',
      preserveBaseURL: true,
      url: '/api/v1/pulse/sessions/s1',
      method: 'get',
    });

    expect(config.baseURL).toBe('http://pulse.test');
    expect(config.headers.Authorization).toBe('Bearer valid-access-token');
  });

  it('routes Signal product requests through the dedicated core gateway', async () => {
    const store = {
      getState: vi.fn(() => ({
        auth: {
          token: 'valid-access-token',
          expiresAt: '2099-01-01T00:00:00.000Z',
        },
      })),
      dispatch: vi.fn(),
    };
    const { setApiClientStore } = await import('../apiClient');
    setApiClientStore(store);

    const config = await requestInterceptors[0].onFulfilled({
      url: '/api/v1/signal/meta',
      method: 'get',
    });

    expect(config.baseURL).toBe('http://signal-gateway.test');
    expect(config.headers.Authorization).toBe('Bearer valid-access-token');
  });

  it('routes core auth requests through the core backend', async () => {
    const { setApiClientStore } = await import('../apiClient');
    setApiClientStore({
      getState: vi.fn(() => ({ auth: {} })),
      dispatch: vi.fn(),
    });

    const config = await requestInterceptors[0].onFulfilled({
      url: '/api/v1/auth/login',
      method: 'post',
      skipAuth: true,
    });

    expect(config.baseURL).toBe('http://core-auth.test');
  });

  it('retries a 401 response once after refreshing the session', async () => {
    const refreshedSession = {
      user: { id: '1', username: 'admin' },
      token: 'retried-access-token',
      refresh_token: 'retried-refresh-token',
      expires_at: '2099-01-01T00:00:00.000Z',
    };
    const store = {
      getState: vi.fn(() => ({
        auth: {
          token: 'expired-access-token',
          refreshToken: 'refresh-token-2',
          expiresAt: '2099-01-01T00:00:00.000Z',
        },
      })),
      dispatch: vi.fn(),
    };

    axiosPostMock.mockResolvedValue({ data: refreshedSession });
    apiClientInstance.mockResolvedValue({ data: { ok: true } });

    const { setApiClientStore } = await import('../apiClient');
    const { setAuthSession } = await import('@/redux/slices/authSlice');

    setApiClientStore(store);

    const result = await responseInterceptors[0].onRejected({
      message: 'Unauthorized',
      response: { status: 401 },
      config: {
        url: '/api/v1/agents',
        method: 'get',
        headers: {
          Authorization: 'Bearer expired-access-token',
        },
      },
    });

    expect(axiosPostMock).toHaveBeenCalledTimes(1);
    expect(store.dispatch).toHaveBeenCalledWith(setAuthSession(refreshedSession));
    expect(apiClientInstance).toHaveBeenCalledWith(
      expect.objectContaining({
        _retry: true,
        headers: expect.objectContaining({
          Authorization: 'Bearer retried-access-token',
        }),
      })
    );
    expect(result).toEqual({ data: { ok: true } });
  });

  it('preserves the existing refresh token when refresh response omits one', async () => {
    const refreshedSession = {
      user: { id: '1', username: 'admin' },
      token: 'retried-access-token',
      expires_at: '2099-01-01T00:00:00.000Z',
    };
    const store = {
      getState: vi.fn(() => ({
        auth: {
          token: 'expired-access-token',
          refreshToken: 'refresh-token-2',
          expiresAt: '2099-01-01T00:00:00.000Z',
        },
      })),
      dispatch: vi.fn(),
    };

    axiosPostMock.mockResolvedValue({ data: refreshedSession });
    apiClientInstance.mockResolvedValue({ data: { ok: true } });

    const { setApiClientStore } = await import('../apiClient');
    const { setAuthSession } = await import('@/redux/slices/authSlice');

    setApiClientStore(store);

    await responseInterceptors[0].onRejected({
      message: 'Unauthorized',
      response: { status: 401 },
      config: {
        url: '/api/v1/agents',
        method: 'get',
        headers: {
          Authorization: 'Bearer expired-access-token',
        },
      },
    });

    expect(store.dispatch).toHaveBeenCalledWith(
      setAuthSession({
        ...refreshedSession,
        refresh_token: 'refresh-token-2',
      })
    );
  });

  it('normalizes wrapped access_token refresh responses before retrying requests', async () => {
    const refreshedResponse = {
      data: {
        user: { id: '1', username: 'admin' },
        access_token: 'wrapped-access-token',
        expires_at: '2099-01-01T00:00:00.000Z',
      },
    };
    const store = {
      getState: vi.fn(() => ({
        auth: {
          user: { id: '1', username: 'admin' },
          token: 'expired-access-token',
          refreshToken: 'refresh-token-2',
          expiresAt: '2099-01-01T00:00:00.000Z',
        },
      })),
      dispatch: vi.fn(),
    };

    axiosPostMock.mockResolvedValue({ data: refreshedResponse });
    apiClientInstance.mockResolvedValue({ data: { ok: true } });

    const { setApiClientStore } = await import('../apiClient');
    const { setAuthSession } = await import('@/redux/slices/authSlice');

    setApiClientStore(store);

    await responseInterceptors[0].onRejected({
      message: 'Unauthorized',
      response: { status: 401 },
      config: {
        url: '/api/v1/agents',
        method: 'get',
        headers: {
          Authorization: 'Bearer expired-access-token',
        },
      },
    });

    expect(store.dispatch).toHaveBeenCalledWith(
      setAuthSession({
        user: { id: '1', username: 'admin' },
        token: 'wrapped-access-token',
        refresh_token: 'refresh-token-2',
        expires_at: '2099-01-01T00:00:00.000Z',
      })
    );
    expect(apiClientInstance).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer wrapped-access-token',
        }),
      })
    );
  });

  it('adopts a newer persisted session when refresh fails after another tab rotated it', async () => {
    const newerPersistedSession = {
      user: { id: '1', username: 'admin' },
      token: 'newer-tab-access-token',
      refreshToken: 'newer-tab-refresh-token',
      expiresAt: '2099-01-01T00:00:00.000Z',
    };
    const store = {
      getState: vi.fn(() => ({
        auth: {
          token: 'expired-access-token',
          refreshToken: 'old-refresh-token',
          expiresAt: '2000-01-01T00:00:00.000Z',
        },
      })),
      dispatch: vi.fn(),
    };

    window.localStorage.setItem('aziron-auth', JSON.stringify(newerPersistedSession));
    axiosPostMock.mockRejectedValue(new Error('refresh token not found or has been revoked'));

    const { setApiClientStore } = await import('../apiClient');
    const { logout, setAuthSession } = await import('@/redux/slices/authSlice');

    setApiClientStore(store);

    const config = await requestInterceptors[0].onFulfilled({
      url: '/api/v1/pulse/repo-intelligence/suggestions',
      method: 'get',
    });

    expect(axiosPostMock).toHaveBeenCalledWith(
      'http://core-auth.test/api/v1/auth/refresh',
      { refresh_token: 'old-refresh-token' },
      expect.any(Object)
    );
    expect(store.dispatch).toHaveBeenCalledWith(
      setAuthSession({
        user: newerPersistedSession.user,
        token: newerPersistedSession.token,
        refresh_token: newerPersistedSession.refreshToken,
        expires_at: newerPersistedSession.expiresAt,
      })
    );
    expect(store.dispatch).not.toHaveBeenCalledWith(logout());
    expect(config.headers.Authorization).toBe('Bearer newer-tab-access-token');
  });

  it('adds the refreshed bearer token to authFetch requests', async () => {
    const refreshedSession = {
      user: { id: '1', username: 'admin' },
      token: 'fresh-access-token',
      refresh_token: 'fresh-refresh-token',
      expires_at: '2099-01-01T00:00:00.000Z',
    };
    const store = {
      getState: vi.fn(() => ({
        auth: {
          token: 'expired-access-token',
          refreshToken: 'refresh-token-3',
          expiresAt: '2000-01-01T00:00:00.000Z',
        },
      })),
      dispatch: vi.fn(),
    };

    axiosPostMock.mockResolvedValue({ data: refreshedSession });
    fetchMock.mockResolvedValue({ ok: true });

    const { authFetch, setApiClientStore } = await import('../apiClient');
    const { setAuthSession } = await import('@/redux/slices/authSlice');

    setApiClientStore(store);

    await authFetch('http://example.test/api/v1/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    expect(store.dispatch).toHaveBeenCalledWith(setAuthSession(refreshedSession));
    expect(fetchMock).toHaveBeenCalledWith(
      'http://example.test/api/v1/search',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          get: expect.any(Function),
        }),
      })
    );
    const fetchHeaders = fetchMock.mock.calls[0][1].headers;
    expect(fetchHeaders.get('authorization')).toBe('Bearer fresh-access-token');
    expect(fetchHeaders.get('content-type')).toBe('application/json');
  });

  it('retries authFetch once after a 401 response by refreshing the session', async () => {
    const refreshedSession = {
      user: { id: '1', username: 'admin' },
      token: 'retried-fetch-token',
      refresh_token: 'retried-fetch-refresh',
      expires_at: '2099-01-01T00:00:00.000Z',
    };
    const store = {
      getState: vi.fn(() => ({
        auth: {
          token: 'stale-access-token',
          refreshToken: 'refresh-token-4',
          expiresAt: '2099-01-01T00:00:00.000Z',
        },
      })),
      dispatch: vi.fn(),
    };

    axiosPostMock.mockResolvedValue({ data: refreshedSession });
    fetchMock
      .mockResolvedValueOnce({ status: 401, ok: false })
      .mockResolvedValueOnce({ status: 200, ok: true });

    const { authFetch, setApiClientStore } = await import('../apiClient');
    const { setAuthSession } = await import('@/redux/slices/authSlice');

    setApiClientStore(store);

    const response = await authFetch('http://example.test/api/v1/pulse/test-control/settings');

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(store.dispatch).toHaveBeenCalledWith(setAuthSession(refreshedSession));
    expect(fetchMock.mock.calls[0][1].headers.get('authorization')).toBe(
      'Bearer stale-access-token'
    );
    expect(fetchMock.mock.calls[1][1].headers.get('authorization')).toBe(
      'Bearer retried-fetch-token'
    );
  });

  it('authFetch keeps the session after a refresh succeeds but the retried request is still 401', async () => {
    const refreshedSession = {
      user: { id: '1', username: 'admin' },
      token: 'fresh-but-still-unauthorized',
      refresh_token: 'refresh-token-5',
      expires_at: '2099-01-01T00:00:00.000Z',
    };
    const store = {
      getState: vi.fn(() => ({
        auth: {
          token: 'stale-access-token',
          refreshToken: 'refresh-token-5',
          expiresAt: '2099-01-01T00:00:00.000Z',
        },
      })),
      dispatch: vi.fn(),
    };

    axiosPostMock.mockResolvedValue({ data: refreshedSession });
    fetchMock
      .mockResolvedValueOnce({ status: 401, ok: false })
      .mockResolvedValueOnce({ status: 401, ok: false });

    const { authFetch, setApiClientStore } = await import('../apiClient');
    const { logout, setAuthSession } = await import('@/redux/slices/authSlice');

    setApiClientStore(store);

    const response = await authFetch('http://example.test/api/v1/pulse/sessions/s1/pr-review');

    expect(response.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(store.dispatch).toHaveBeenCalledWith(setAuthSession(refreshedSession));
    expect(store.dispatch).not.toHaveBeenCalledWith(logout());
  });

  it('authFetch logs out on a 401 when no refresh token is available', async () => {
    const replaceSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { pathname: '/pulse', replace: replaceSpy },
    });
    const store = {
      getState: vi.fn(() => ({
        auth: {
          token: 'revoked-access-token',
          refreshToken: null,
          expiresAt: '2099-01-01T00:00:00.000Z',
        },
      })),
      dispatch: vi.fn(),
    };

    fetchMock.mockResolvedValueOnce({ status: 401, ok: false });

    const { authFetch, setApiClientStore } = await import('../apiClient');
    const { logout } = await import('@/redux/slices/authSlice');

    setApiClientStore(store);

    const response = await authFetch('http://example.test/api/v1/pulse/dashboard');

    expect(response.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(store.dispatch).toHaveBeenCalledWith(logout());
    expect(replaceSpy).toHaveBeenCalledWith('/login');
  });

  it('authFetch can suppress logout on a 401 without a refresh token', async () => {
    const replaceSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { pathname: '/pulse', replace: replaceSpy },
    });
    const store = {
      getState: vi.fn(() => ({
        auth: {
          token: 'revoked-access-token',
          refreshToken: null,
          expiresAt: '2099-01-01T00:00:00.000Z',
        },
      })),
      dispatch: vi.fn(),
    };

    fetchMock.mockResolvedValueOnce({ status: 401, ok: false });

    const { authFetch, setApiClientStore } = await import('../apiClient');
    const { logout } = await import('@/redux/slices/authSlice');

    setApiClientStore(store);

    const response = await authFetch('http://example.test/api/v1/pulse/sessions/s1/pr-review', {
      skipUnauthorizedLogout: true,
    });

    expect(response.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(store.dispatch).not.toHaveBeenCalledWith(logout());
    expect(replaceSpy).not.toHaveBeenCalled();
  });

  it('preserves skipAuth on the request config for response interceptors', async () => {
    const { setApiClientStore } = await import('../apiClient');

    setApiClientStore({
      getState: vi.fn(() => ({ auth: {} })),
      dispatch: vi.fn(),
    });

    const config = await requestInterceptors[0].onFulfilled({
      url: '/api/v1/auth/login',
      method: 'post',
      skipAuth: true,
    });

    expect(config.skipAuth).toBe(true);
  });
});
