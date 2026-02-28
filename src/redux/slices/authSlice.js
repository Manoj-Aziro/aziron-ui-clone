import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axios from 'axios';
import { jwtDecode } from 'jwt-decode';

import { API_ENDPOINTS } from '@/constants';
import { clearVaultCache } from '@/hooks/use-vault-value';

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
        `${import.meta.env.VITE_BACKEND_BASE_URL}${API_ENDPOINTS.AUTH.LOGIN}`,
        { username, password },
        config
      );

      return response.data;
    } catch (error) {
      if (error.response && error.response.data) {
        return rejectWithValue(error.response.data);
      } else {
        return rejectWithValue(error.message);
      }
    }
  }
);

export const ssoLogin = createAsyncThunk('auth/ssoLogin', async (code, { rejectWithValue }) => {
  try {
    const backendUrl = import.meta.env.VITE_BACKEND_BASE_URL;
    const clientId = import.meta.env.VITE_MICROSOFT_CLIENT_ID;
    const tenantId = import.meta.env.VITE_MICROSOFT_TENANT_ID || 'common';

    if (!backendUrl) {
      throw new Error('VITE_BACKEND_BASE_URL is not defined in environment variables');
    }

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
      `${backendUrl}${API_ENDPOINTS.AUTH.LOGIN}`,
      ssoPayload,
      config
    );

    return response.data;
  } catch (error) {
    if (error.response && error.response.data) {
      return rejectWithValue(error.response.data);
    } else {
      return rejectWithValue(error.message);
    }
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState: initialAuthState,
  reducers: {
    logout: (state) => {
      // Clear vault cache on logout for security
      clearVaultCache();

      state.isAuthenticated = false;
      state.user = null;
      state.token = null;
      state.refreshToken = null;
      state.expiresAt = null;
      state.loading = false;
      state.status = 'idle';
      state.error = null;
    },
    resetAuth: (state) => {
      // Clear vault cache on reset for security
      clearVaultCache();

      state.isAuthenticated = false;
      state.user = null;
      state.token = null;
      state.refreshToken = null;
      state.expiresAt = null;
      state.loading = false;
      state.status = 'idle';
      state.error = null;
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
        state.status = 'success';
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.refreshToken = action.payload.refresh_token;
        state.expiresAt = action.payload.expires_at;
        state.isAuthenticated = Boolean(action.payload.token);
        state.error = null;
        state.loading = false;
      })
      .addCase(login.rejected, (state, action) => {
        state.status = 'failure';
        state.user = null;
        state.token = null;
        state.refreshToken = null;
        state.expiresAt = null;
        state.isAuthenticated = false;
        state.error = action.payload;
        state.loading = false;
      })
      // SSO Login
      .addCase(ssoLogin.pending, (state) => {
        state.status = 'loading';
        state.error = null;
        state.loading = true;
      })
      .addCase(ssoLogin.fulfilled, (state, action) => {
        state.status = 'success';
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.refreshToken = action.payload.refresh_token;
        state.expiresAt = action.payload.expires_at;
        state.isAuthenticated = Boolean(action.payload.token);
        state.error = null;
        state.loading = false;
      })
      .addCase(ssoLogin.rejected, (state, action) => {
        state.status = 'failure';
        state.user = null;
        state.token = null;
        state.refreshToken = null;
        state.expiresAt = null;
        state.isAuthenticated = false;
        state.error = action.payload;
        state.loading = false;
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

export const { logout, resetAuth } = authSlice.actions;
export default authSlice.reducer;
