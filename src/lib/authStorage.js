import { initialAuthState } from '@/redux/slices/authSlice';

const AUTH_STORAGE_KEY = 'aziron-auth';

const isBrowser = () => typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

const sanitizeAuthState = (authState) => ({
  token: authState?.token ?? null,
  refreshToken: authState?.refreshToken ?? null,
  expiresAt: authState?.expiresAt ?? null,
  user: authState?.user ?? null,
});

export const selectPersistableAuth = (authState) => sanitizeAuthState(authState);

export const loadAuthState = () => {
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

    const nextState = {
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

export const persistAuthState = (authState) => {
  if (!isBrowser()) {
    return;
  }

  if (!authState?.token) {
    clearAuthState();
    return;
  }

  try {
    const serialized = JSON.stringify(selectPersistableAuth(authState));
    window.localStorage.setItem(AUTH_STORAGE_KEY, serialized);
  } catch (error) {
    console.warn('Failed to persist auth state', error);
  }
};

export const clearAuthState = () => {
  if (!isBrowser()) {
    return;
  }

  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch (error) {
    console.warn('Failed to clear auth state from storage', error);
  }
};
