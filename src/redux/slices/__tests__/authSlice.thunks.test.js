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

import reducer, { login, ssoLogin, setAuthSession } from '../authSlice';

const dispatch = vi.fn();
const getState = vi.fn();

describe('authSlice thunks', () => {
  beforeEach(() => {
    axiosPost.mockReset();
    jwtDecode.mockReset();
    dispatch.mockReset();
    window.localStorage.clear();
  });

  it('login thunk resolves with response data', async () => {
    axiosPost.mockResolvedValue({ data: { token: 'tok', user: { id: 'u1' } } });
    const action = await login({ username: 'u', password: 'p' })(dispatch, getState, undefined);
    expect(action.type).toBe('auth/login/fulfilled');
    expect(action.payload).toEqual({ token: 'tok', user: { id: 'u1' } });
    expect(axiosPost).toHaveBeenCalledWith(
      'https://core.local/login',
      { username: 'u', password: 'p' },
      expect.objectContaining({ headers: { 'Content-Type': 'application/json' } })
    );
  });

  it('login thunk rejects with response.data.error when present', async () => {
    axiosPost.mockRejectedValue({ response: { data: { error: 'invalid creds' } } });
    const action = await login({ username: 'u', password: 'p' })(dispatch, getState, undefined);
    expect(action.type).toBe('auth/login/rejected');
    expect(action.payload).toBe('invalid creds');
  });

  it('login thunk rejects with error.message when no structured error', async () => {
    axiosPost.mockRejectedValue(new Error('network down'));
    const action = await login({ username: 'u', password: 'p' })(dispatch, getState, undefined);
    expect(action.payload).toBe('network down');
  });

  it('ssoLogin thunk builds the azure payload and resolves', async () => {
    import.meta.env.VITE_MICROSOFT_CLIENT_ID = 'client-123';
    import.meta.env.VITE_MICROSOFT_TENANT_ID = 'tenant-abc';
    axiosPost.mockResolvedValue({ data: { token: 'sso-tok' } });

    const action = await ssoLogin('auth-code')(dispatch, getState, undefined);
    expect(action.type).toBe('auth/ssoLogin/fulfilled');
    expect(action.payload).toEqual({ token: 'sso-tok' });
    const [, payload] = axiosPost.mock.calls[0];
    expect(payload).toMatchObject({
      authType: 'sso',
      provider: 'azure',
      provider_info: expect.objectContaining({ code: 'auth-code', clientId: 'client-123' }),
    });
  });

  it('ssoLogin defaults tenantId to "common" when env var is missing', async () => {
    import.meta.env.VITE_MICROSOFT_CLIENT_ID = 'client-123';
    delete import.meta.env.VITE_MICROSOFT_TENANT_ID;
    axiosPost.mockResolvedValue({ data: { token: 't' } });

    await ssoLogin('code')(dispatch, getState, undefined);
    expect(axiosPost.mock.calls[0][1].provider_info.tenantId).toBe('common');
  });

  it('ssoLogin rejects with response data on API failure', async () => {
    import.meta.env.VITE_MICROSOFT_CLIENT_ID = 'client-123';
    axiosPost.mockRejectedValue({ response: { data: { message: 'sso server error' } } });
    const action = await ssoLogin('code')(dispatch, getState, undefined);
    expect(action.type).toBe('auth/ssoLogin/rejected');
    expect(action.payload).toEqual({ message: 'sso server error' });
  });

  it('ssoLogin rejects with error.message when client id missing', async () => {
    delete import.meta.env.VITE_MICROSOFT_CLIENT_ID;
    const action = await ssoLogin('code')(dispatch, getState, undefined);
    expect(action.type).toBe('auth/ssoLogin/rejected');
    expect(action.payload).toMatch(/VITE_MICROSOFT_CLIENT_ID is not defined/);
  });

  it('setAuthSession with a null token leaves isAuthenticated false', () => {
    const state = reducer(undefined, setAuthSession({ user: { id: 'u' }, token: null }));
    expect(state.isAuthenticated).toBe(false);
    expect(state.user).toEqual({ id: 'u' });
    expect(state.status).toBe('success');
  });

  it('setAuthSession with no payload nulls out fields', () => {
    const state = reducer(undefined, setAuthSession(undefined));
    expect(state.user).toBeNull();
    expect(state.token).toBeNull();
    expect(state.isAuthenticated).toBe(false);
  });
});
