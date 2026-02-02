import { configureStore } from '@reduxjs/toolkit';

import { clearAuthState, loadAuthState, persistAuthState } from '@/lib/authStorage';
import rootReducer, { type RootState } from './reducer';
import { DEV_ENV } from '@/constants';
import type { AuthState } from '@/types';

const getPreloadedState = (): Partial<RootState> | undefined => {
  if (typeof window === 'undefined') {
    return undefined;
  }

  const authState = loadAuthState();

  if (!authState) {
    return undefined;
  }

  return {
    auth: authState,
  };
};

interface PersistableAuth {
  token: string | null;
  refreshToken: string | null;
  expiresAt: string | null;
  user: AuthState['user'];
}

const selectPersistableAuth = (authState: AuthState): PersistableAuth => ({
  token: authState?.token ?? null,
  refreshToken: authState?.refreshToken ?? null,
  expiresAt: authState?.expiresAt ?? null,
  user: authState?.user ?? null,
});

const store = configureStore({
  reducer: rootReducer,
  devTools: DEV_ENV,
  preloadedState: getPreloadedState(),
});

if (typeof window !== 'undefined') {
  let lastPersistedAuth: string | null = JSON.stringify(selectPersistableAuth(store.getState().auth));

  store.subscribe(() => {
    const { auth } = store.getState();
    const hasToken = Boolean(auth?.token);

    if (!hasToken) {
      if (lastPersistedAuth !== null) {
        clearAuthState();
        lastPersistedAuth = null;
      }

      return;
    }

    const serialized = JSON.stringify(selectPersistableAuth(auth));

    if (serialized === lastPersistedAuth) {
      return;
    }

    lastPersistedAuth = serialized;
    persistAuthState(auth);
  });
}

export type AppDispatch = typeof store.dispatch;
export type { RootState } from './reducer';
export default store;
