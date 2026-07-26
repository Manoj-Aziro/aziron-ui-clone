import { describe, expect, it, beforeEach, vi } from 'vitest';

const axiosPost = vi.fn();
const clearVaultCache = vi.fn();
const jwtDecode = vi.fn();

vi.mock('axios', () => ({ default: { post: (...args) => axiosPost(...args) } }));
vi.mock('@/utils/vault-cache', () => ({ clearVaultCache: (...args) => clearVaultCache(...args) }));
vi.mock('jwt-decode', () => ({ jwtDecode: (...args) => jwtDecode(...args) }));
vi.mock('@/constants', () => ({
  API_ENDPOINTS: { AUTH: { LOGIN: '/login', REFRESH: '/refresh', LOGOUT: '/logout' } },
  THEME_STORAGE_KEY: 'aziron-ui-theme',
}));
vi.mock('@/lib/backendUrl', () => ({
  getCoreBackendBaseUrl: () => 'https://core.local',
  joinBackendUrl: (path, baseUrl = 'https://api.local') => `${baseUrl}${path}`,
}));

import reducer, {
  clearLocalStoragePreservingTheme,
  initialAuthState,
  login,
  logout,
  logoutSession,
  resetAuth,
  selectValidUser,
  setAuthSession,
  ssoLogin,
} from '../authSlice';

describe('authSlice', () => {
  beforeEach(() => {
    axiosPost.mockReset();
    clearVaultCache.mockReset();
    jwtDecode.mockReset();
    window.localStorage.clear();
  });

  it('handles local reducer transitions and cache clearing', () => {
    window.localStorage.setItem('aziron-ui-theme', 'dark');
    let state = reducer(undefined, { type: '@@INIT' });

    state = reducer(
      state,
      setAuthSession({
        user: { id: 'u1' },
        token: 'tok',
        refresh_token: 'ref',
        expires_at: '2026-05-01T00:00:00Z',
      })
    );
    expect(state.isAuthenticated).toBe(true);
    expect(state.status).toBe('success');

    state = reducer(state, logout());
    expect(clearVaultCache).toHaveBeenCalledTimes(1);
    expect(state).toMatchObject({ isAuthenticated: false, token: null, status: 'idle' });
    expect(window.localStorage.getItem('aziron-ui-theme')).toBe('dark');

    state = reducer(state, resetAuth());
    expect(clearVaultCache).toHaveBeenCalledTimes(2);
    expect(state).toMatchObject({ isAuthenticated: false, user: null });
    expect(window.localStorage.getItem('aziron-ui-theme')).toBe('dark');
  });

  it('handles login and sso extra reducers', () => {
    let state = reducer(undefined, login.pending('req', { username: 'u', password: 'p' }));
    expect(state.status).toBe('loading');
    expect(state.loading).toBe(true);

    state = reducer(
      state,
      login.fulfilled(
        { user: { id: 'u1' }, token: 't', refresh_token: 'r', expires_at: 'x' },
        'req'
      )
    );
    expect(state.isAuthenticated).toBe(true);
    expect(state.user.id).toBe('u1');

    state = reducer(state, login.rejected(null, 'req', {}, 'bad creds'));
    expect(state.status).toBe('failure');
    expect(state.error).toBe('bad creds');

    state = reducer(state, ssoLogin.pending('req2', 'code'));
    expect(state.status).toBe('loading');

    state = reducer(state, ssoLogin.rejected(null, 'req2', 'code', 'sso failed'));
    expect(state.error).toBe('sso failed');
  });

  it('normalizes wrapped token payloads from login and refresh actions', () => {
    const previousState = {
      ...initialAuthState,
      user: { id: 'existing-user' },
      token: 'old-token',
      refreshToken: 'old-refresh',
      expiresAt: 'old-expiry',
      isAuthenticated: true,
    };

    const state = reducer(
      previousState,
      setAuthSession({
        data: {
          access_token: 'new-access',
          expiresAt: '2099-01-01T00:00:00.000Z',
        },
      })
    );

    expect(state).toMatchObject({
      user: { id: 'existing-user' },
      token: 'new-access',
      refreshToken: 'old-refresh',
      expiresAt: '2099-01-01T00:00:00.000Z',
      isAuthenticated: true,
    });
  });

  it('selectValidUser returns null for missing/expired/invalid tokens', () => {
    const base = { auth: { token: null, user: { id: 'u' } } };
    expect(selectValidUser(base)).toBeNull();

    jwtDecode.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 60 });
    expect(selectValidUser({ auth: { token: 't', user: { id: 'u' } } })).toEqual({ id: 'u' });

    jwtDecode.mockReturnValue({ exp: Math.floor(Date.now() / 1000) - 60 });
    expect(selectValidUser({ auth: { token: 't', user: { id: 'u' } } })).toBeNull();

    jwtDecode.mockImplementation(() => {
      throw new Error('bad token');
    });
    expect(selectValidUser({ auth: { token: 't', user: { id: 'u' } } })).toBeNull();
  });

  it('logoutSession refreshes token when near expiry and then calls logout API', async () => {
    jwtDecode.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 10 });
    axiosPost.mockResolvedValueOnce({ data: { token: 'new-token' } });
    axiosPost.mockResolvedValueOnce({ data: { ok: true } });

    await logoutSession({ token: 'old-token', refreshToken: 'refresh', userId: 'user-1' })(
      vi.fn(),
      vi.fn()
    );

    expect(axiosPost).toHaveBeenNthCalledWith(
      1,
      'https://core.local/refresh',
      { refresh_token: 'refresh' },
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer refresh' }),
      })
    );

    expect(axiosPost).toHaveBeenNthCalledWith(
      2,
      'https://core.local/logout',
      { user_id: 'user-1' },
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer new-token' }),
      })
    );
  });

  it('logoutSession swallows logout API failures', async () => {
    jwtDecode.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 3600 });
    axiosPost.mockRejectedValueOnce(new Error('network'));

    const action = await logoutSession({
      token: 'stable-token',
      refreshToken: null,
      userId: 'user-1',
    })(vi.fn(), vi.fn());

    expect(action.type).toBe('auth/logoutSession/fulfilled');
  });

  it('retains initial state shape export', () => {
    expect(initialAuthState).toMatchObject({ isAuthenticated: false, status: 'idle' });
  });

  it('clearLocalStoragePreservingTheme preserves theme while removing other keys', () => {
    window.localStorage.setItem('aziron-ui-theme', 'dark');
    window.localStorage.setItem('some-other-key', 'some-value');

    clearLocalStoragePreservingTheme();

    expect(window.localStorage.getItem('aziron-ui-theme')).toBe('dark');
    expect(window.localStorage.getItem('some-other-key')).toBeNull();
  });

  it('clearLocalStoragePreservingTheme clears everything when no theme is set', () => {
    window.localStorage.setItem('another-key', 'another-value');

    clearLocalStoragePreservingTheme();

    expect(window.localStorage.getItem('another-key')).toBeNull();
    expect(window.localStorage.getItem('aziron-ui-theme')).toBeNull();
  });
});
