import { initialAuthState } from '@/redux/slices/authSlice';
import type { AuthState } from '@/types';

const AUTH_STORAGE_KEY = 'aziron-auth';

const isBrowser = (): boolean =>
  typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

interface SanitizedAuthState {
  token: string | null;
  refreshToken: string | null;
  expiresAt: string | null;
  user: AuthState['user'];
}

const sanitizeAuthState = (authState: Partial<AuthState>): SanitizedAuthState => ({
  token: authState?.token ?? null,
  refreshToken: authState?.refreshToken ?? null,
  expiresAt: authState?.expiresAt ?? null,
  user: authState?.user ?? null,
});

export const loadAuthState = (): AuthState | undefined => {
  if (!isBrowser()) {
    return undefined;
  }

  try {
    const serialized = window.localStorage.getItem(AUTH_STORAGE_KEY);

    if (!serialized) {
      return undefined;
    }

    const persisted = JSON.parse(serialized);

    if (!persisted || typeof persisted !== 'object') {
      return undefined;
    }

    const nextState: AuthState = {
      ...initialAuthState,
      ...sanitizeAuthState(persisted),
    };

    nextState.isAuthenticated = Boolean(nextState.token);

    return nextState;
  } catch (error) {
    console.warn('Failed to load auth state from storage', error);
    return undefined;
  }
};

export const persistAuthState = (authState: AuthState): void => {
  if (!isBrowser()) {
    return;
  }

  if (!authState?.token) {
    clearAuthState();
    return;
  }

  try {
    const serialized = JSON.stringify(sanitizeAuthState(authState));
    window.localStorage.setItem(AUTH_STORAGE_KEY, serialized);
  } catch (error) {
    console.warn('Failed to persist auth state', error);
  }
};

export const clearAuthState = (): void => {
  if (!isBrowser()) {
    return;
  }

  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch (error) {
    console.warn('Failed to clear auth state from storage', error);
  }
};
