import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import axios, { type AxiosError } from 'axios';
import { jwtDecode } from 'jwt-decode';

import { API_ENDPOINTS } from '@/constants';
import type { AuthState, User } from '@/types';
import type { RootState } from '@/redux/reducer';

export const initialAuthState: AuthState = {
  isAuthenticated: false,
  user: null,
  token: null,
  refreshToken: null,
  expiresAt: null,
  loading: false,
  status: 'idle',
  error: null,
};

interface LoginCredentials {
  username: string;
  password: string;
}

interface AuthResponse {
  user: User;
  token: string;
  refresh_token: string;
  expires_at: string;
}

export const login = createAsyncThunk<
  AuthResponse,
  LoginCredentials,
  { rejectValue: string }
>(
  'auth/login',
  async ({ username, password }, { rejectWithValue }) => {
    try {
      const config = {
        headers: {
          'Content-Type': 'application/json',
        },
      };

      const response = await axios.post<AuthResponse>(
        `${import.meta.env.VITE_BACKEND_BASE_URL}${API_ENDPOINTS.AUTH.LOGIN}`,
        { username, password },
        config
      );

      return response.data;
    } catch (error) {
      const axiosError = error as AxiosError<{ message?: string }>;
      if (axiosError.response?.data) {
        return rejectWithValue(
          axiosError.response.data.message || 'Login failed'
        );
      }
      return rejectWithValue(
        axiosError.message || 'An unexpected error occurred'
      );
    }
  }
);

export const ssoLogin = createAsyncThunk<
  AuthResponse,
  string,
  { rejectValue: string }
>(
  'auth/ssoLogin',
  async (code, { rejectWithValue }) => {
    try {
      const backendUrl = import.meta.env.VITE_BACKEND_BASE_URL;
      const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

      if (!backendUrl) {
        throw new Error('VITE_BACKEND_BASE_URL is not defined in environment variables');
      }

      if (!clientId) {
        throw new Error('VITE_GOOGLE_CLIENT_ID is not defined in environment variables');
      }

      const config = {
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      };

      const searchParams = new URLSearchParams(window.location.search);
      const redirectUri = `${window.location.origin}/auth/callback`;

      const ssoPayload = {
        authType: 'sso',
        provider: 'Google',
        provider_info: {
          code: code,
          providerType: 'oauth',
          provider: 'Google',
          redirectUri: redirectUri,
          clientId: clientId,
          scope: searchParams.get('scope'),
          authuser: searchParams.get('authuser'),
          hd: searchParams.get('hd'),
          prompt: searchParams.get('prompt'),
        },
      };

      const response = await axios.post<AuthResponse>(
        `${backendUrl}${API_ENDPOINTS.AUTH.LOGIN}`,
        ssoPayload,
        config
      );

      return response.data;
    } catch (error) {
      const axiosError = error as AxiosError<{ message?: string }>;
      if (axiosError.response?.data) {
        return rejectWithValue(
          axiosError.response.data.message || 'SSO login failed'
        );
      }
      return rejectWithValue(
        axiosError.message || 'An unexpected error occurred'
      );
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState: initialAuthState,
  reducers: {
    logout: (state) => {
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
      .addCase(login.fulfilled, (state, action: PayloadAction<AuthResponse>) => {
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
        state.error = action.payload || 'Login failed';
        state.loading = false;
      })
      // SSO Login
      .addCase(ssoLogin.pending, (state) => {
        state.status = 'loading';
        state.error = null;
        state.loading = true;
      })
      .addCase(ssoLogin.fulfilled, (state, action: PayloadAction<AuthResponse>) => {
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
        state.error = action.payload || 'SSO login failed';
        state.loading = false;
      });
  },
});

// Selector that also checks expiry
export const selectValidUser = (state: RootState): User | null => {
  const { token, user } = state.auth;
  if (!token) return null;

  try {
    const { exp } = jwtDecode<{ exp: number }>(token);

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
