import { signal, computed, effect, batch } from '@preact/signals-react';
import axios, { type AxiosError } from 'axios';
import { jwtDecode } from 'jwt-decode';

import { API_ENDPOINTS } from '@/constants';
import type { User } from '@/types';

// Auth storage key
const AUTH_STORAGE_KEY = 'aziron-auth';

// Signals for auth state
export const authToken = signal<string | null>(null);
export const authRefreshToken = signal<string | null>(null);
export const authUser = signal<User | null>(null);
export const authExpiresAt = signal<string | null>(null);
export const authLoading = signal(false);
export const authError = signal<string | null>(null);
export const authStatus = signal<'idle' | 'loading' | 'success' | 'failure'>('idle');

// Computed: Check if user is authenticated with valid token
export const isAuthenticated = computed(() => {
  const token = authToken.value;
  if (!token) return false;

  try {
    const { exp } = jwtDecode<{ exp: number }>(token);
    return Date.now() < exp * 1000;
  } catch (e) {
    console.error('Error decoding JWT token:', e);
    return false;
  }
});

// Computed: Get valid user (null if token expired)
export const validUser = computed(() => {
  if (!isAuthenticated.value) return null;
  return authUser.value;
});

// Persistence effect: Save auth state to localStorage
effect(() => {
  const token = authToken.value;

  if (!token) {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    return;
  }

  const authData = {
    token: authToken.value,
    refreshToken: authRefreshToken.value,
    user: authUser.value,
    expiresAt: authExpiresAt.value,
  };

  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(authData));
  } catch (error) {
    console.error('Failed to persist auth state:', error);
  }
});

// Initialize auth from localStorage
function initializeAuth() {
  try {
    const stored = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!stored) return;

    const parsed = JSON.parse(stored);

    batch(() => {
      authToken.value = parsed.token;
      authRefreshToken.value = parsed.refreshToken;
      authUser.value = parsed.user;
      authExpiresAt.value = parsed.expiresAt;
    });
  } catch (error) {
    console.error('Failed to load auth from storage:', error);
    localStorage.removeItem(AUTH_STORAGE_KEY);
  }
}

// Call initialization
initializeAuth();

// Types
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

// Actions

/**
 * Login with username and password
 */
export async function login(username: string, password: string): Promise<AuthResponse> {
  batch(() => {
    authStatus.value = 'loading';
    authError.value = null;
    authLoading.value = true;
  });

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

    batch(() => {
      authStatus.value = 'success';
      authToken.value = response.data.token;
      authRefreshToken.value = response.data.refresh_token;
      authUser.value = response.data.user;
      authExpiresAt.value = response.data.expires_at;
      authError.value = null;
      authLoading.value = false;
    });

    return response.data;
  } catch (error) {
    const axiosError = error as AxiosError<{ message?: string }>;
    const errorMessage =
      axiosError.response?.data?.message ||
      axiosError.message ||
      'Login failed';

    batch(() => {
      authStatus.value = 'failure';
      authToken.value = null;
      authRefreshToken.value = null;
      authUser.value = null;
      authExpiresAt.value = null;
      authError.value = errorMessage;
      authLoading.value = false;
    });

    throw new Error(errorMessage);
  }
}

/**
 * Login with Google SSO
 */
export async function ssoLogin(code: string): Promise<AuthResponse> {
  batch(() => {
    authStatus.value = 'loading';
    authError.value = null;
    authLoading.value = true;
  });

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

    batch(() => {
      authStatus.value = 'success';
      authToken.value = response.data.token;
      authRefreshToken.value = response.data.refresh_token;
      authUser.value = response.data.user;
      authExpiresAt.value = response.data.expires_at;
      authError.value = null;
      authLoading.value = false;
    });

    return response.data;
  } catch (error) {
    const axiosError = error as AxiosError<{ message?: string }>;
    const errorMessage =
      axiosError.response?.data?.message ||
      axiosError.message ||
      'SSO login failed';

    batch(() => {
      authStatus.value = 'failure';
      authToken.value = null;
      authRefreshToken.value = null;
      authUser.value = null;
      authExpiresAt.value = null;
      authError.value = errorMessage;
      authLoading.value = false;
    });

    throw new Error(errorMessage);
  }
}

/**
 * Logout - clear all auth state
 */
export function logout(): void {
  batch(() => {
    authToken.value = null;
    authRefreshToken.value = null;
    authUser.value = null;
    authExpiresAt.value = null;
    authStatus.value = 'idle';
    authError.value = null;
    authLoading.value = false;
  });
}

/**
 * Reset auth - alias for logout
 */
export function resetAuth(): void {
  logout();
}
