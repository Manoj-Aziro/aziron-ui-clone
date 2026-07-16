import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axios from 'axios';
import { jwtDecode } from 'jwt-decode';

import { API_ENDPOINTS, THEME_STORAGE_KEY } from '@/constants';
import { getCoreBackendBaseUrl, joinBackendUrl } from '@/lib/backendUrl';
import { clearVaultCache } from '@/utils/vault-cache';

export const initialAuthState = {
  isAuthenticated: false,
  user: null,
  token: null,
  refreshToken: null,
  expiresAt: null,
  loading: false,
  status: 'idle',
  error: null,
};

const TOKEN_REFRESH_BUFFER_MS = 60 * 1000;

const isObject = (value) => value !== null && typeof value === 'object';

export const normalizeAuthSessionPayload = (payload, fallback = {}) => {
  const nestedPayload = isObject(payload?.data) ? payload.data : null;
  const session = nestedPayload ?? payload ?? {};

  return {
    user: session.user ?? payload?.user ?? fallback.user ?? null,
    token: session.token ?? session.access_token ?? payload?.token ?? payload?.access_token ?? null,
    refresh_token:
      session.refresh_token ??
      session.refreshToken ??
      payload?.refresh_token ??
      payload?.refreshToken ??
      fallback.refreshToken ??
      fallback.refresh_token ??
      null,
    expires_at:
      session.expires_at ??
      session.expiresAt ??
      payload?.expires_at ??
      payload?.expiresAt ??
      fallback.expiresAt ??
      fallback.expires_at ??
      null,
  };
};

const applyAuthenticatedState = (state, payload) => {
  const session = normalizeAuthSessionPayload(payload, state);

  state.status = 'success';
  state.user = session.user;
  state.token = session.token;
  state.refreshToken = session.refresh_token;
  state.expiresAt = session.expires_at;
  state.isAuthenticated = Boolean(session.token);
  state.error = null;
  state.loading = false;
};

const applyUnauthenticatedState = (state, error = null) => {
  state.isAuthenticated = false;
  state.user = null;
  state.token = null;
  state.refreshToken = null;
  state.expiresAt = null;
  state.loading = false;
  state.status = error ? 'failure' : 'idle';
  state.error = error;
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

export const clearLocalStoragePreservingTheme = () => {
  const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);

  window.localStorage.clear();

  if (savedTheme) {
    window.localStorage.setItem(THEME_STORAGE_KEY, savedTheme);
  }
};

const refreshAccessTokenForLogout = async ({ token, refreshToken, expiresAt }) => {
  if ((!token || shouldRefreshToken(token, expiresAt)) && refreshToken) {
    const response = await axios.post(
      joinBackendUrl(API_ENDPOINTS.AUTH.REFRESH, getCoreBackendBaseUrl()),
      { refresh_token: refreshToken },
      {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${refreshToken}`,
        },
      }
    );

    return (
      response?.data?.token ??
      response?.data?.access_token ??
      response?.data?.data?.token ??
      response?.data?.data?.access_token ??
      token
    );
  }

  return token;
};

export const login = createAsyncThunk(
  'auth/login',
  async ({ username, password }, { rejectWithValue }) => {
    try {
      const config = {
        headers: {
          'Content-Type': 'application/json',
        },
      };

      const response = await axios.post(
        joinBackendUrl(API_ENDPOINTS.AUTH.LOGIN, getCoreBackendBaseUrl()),
        { username, password },
        config
      );
      return response.data;
    } catch (error) {
      if (error.response?.data?.error) {
        return rejectWithValue(error.response.data.error);
      } else {
        return rejectWithValue(error.message);
      }
    }
  }
);

export const ssoLogin = createAsyncThunk('auth/ssoLogin', async (code, { rejectWithValue }) => {
  try {
    const clientId = import.meta.env.VITE_MICROSOFT_CLIENT_ID;
    const tenantId = import.meta.env.VITE_MICROSOFT_TENANT_ID || 'common';

    if (!clientId) {
      throw new Error('VITE_MICROSOFT_CLIENT_ID is not defined in environment variables');
    }

    const config = {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
    };

    const searchParams = new window.URLSearchParams(window.location.search);
    const redirectUri = `${window.location.origin}/auth/callback`;

    const ssoPayload = {
      authType: 'sso',
      provider: 'azure',
      provider_info: {
        code,
        providerType: 'oauth',
        provider: 'azure',
        redirectUri,
        clientId,
        tenantId,
        scope: searchParams.get('scope'),
        state: searchParams.get('state'),
        session_state: searchParams.get('session_state'),
        prompt: searchParams.get('prompt'),
      },
    };

    const response = await axios.post(
      joinBackendUrl(API_ENDPOINTS.AUTH.LOGIN, getCoreBackendBaseUrl()),
      ssoPayload,
      config
    );

    return response.data;
  } catch (error) {
    if (error.response?.data) {
      return rejectWithValue(error.response.data);
    } else {
      return rejectWithValue(error.message);
    }
  }
});

export const logoutSession = createAsyncThunk(
  'auth/logoutSession',
  async ({ token = null, refreshToken = null, expiresAt = null, userId = '' } = {}) => {
    const normalizedUserId = String(userId || '').trim();

    try {
      const accessToken = await refreshAccessTokenForLogout({
        token,
        refreshToken,
        expiresAt,
      });

      if (accessToken && normalizedUserId) {
        await axios.post(
          joinBackendUrl(API_ENDPOINTS.AUTH.LOGOUT, getCoreBackendBaseUrl()),
          { user_id: normalizedUserId },
          {
            headers: {
              accept: 'application/json',
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
          }
        );
      }
    } catch (error) {
      console.warn('Logout API call failed, clearing local session anyway', error);
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState: initialAuthState,
  reducers: {
    logout: (state) => {
      // Clear vault cache on logout for security
      clearVaultCache();

      // Clear all local storage while preserving theme preference
      clearLocalStoragePreservingTheme();

      applyUnauthenticatedState(state);
    },
    resetAuth: (state) => {
      // Clear vault cache on reset for security
      clearVaultCache();

      // Clear all local storage while preserving theme preference
      clearLocalStoragePreservingTheme();

      applyUnauthenticatedState(state);
    },
    setAuthSession: (state, action) => {
      applyAuthenticatedState(state, action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      // Regular login
      .addCase(login.pending, (state) => {
        state.status = 'loading';
        state.error = null;
        state.loading = true;
      })
      .addCase(login.fulfilled, (state, action) => {
        applyAuthenticatedState(state, action.payload);
      })
      .addCase(login.rejected, (state, action) => {
        applyUnauthenticatedState(state, action.payload);
      })
      // SSO Login
      .addCase(ssoLogin.pending, (state) => {
        state.status = 'loading';
        state.error = null;
        state.loading = true;
      })
      .addCase(ssoLogin.fulfilled, (state, action) => {
        applyAuthenticatedState(state, action.payload);
      })
      .addCase(ssoLogin.rejected, (state, action) => {
        applyUnauthenticatedState(state, action.payload);
      });
  },
});

// Selector that also checks expiry
export const selectValidUser = (state) => {
  const { token, user } = state.auth;
  if (!token) return null;

  try {
    const { exp } = jwtDecode(token);

    if (Date.now() >= exp * 1000) {
      return null; // expired
    }
    return user;
  } catch (e) {
    console.error('Error decoding JWT token in selectValidUser:', e);
    return null;
  }
};

export const { logout, resetAuth, setAuthSession } = authSlice.actions;
export default authSlice.reducer;
