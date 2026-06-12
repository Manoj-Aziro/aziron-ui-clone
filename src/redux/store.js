import { configureStore } from '@reduxjs/toolkit';

import {
  clearAuthState,
  loadAuthState,
  persistAuthState,
  selectPersistableAuth,
} from '@/lib/authStorage';
import rootReducer from './reducer';
import { DEV_ENV } from '@/constants';

const getPreloadedState = () => {
  if (typeof window === 'undefined') {
    return undefined;
  }

  // In Electron, always start unauthenticated so the login page (with server URL
  // field) is shown on every launch instead of skipping straight to dashboard.
  if (/electron/i.test(navigator?.userAgent ?? '')) {
    clearAuthState();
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

const store = configureStore({
  reducer: rootReducer,
  devTools: DEV_ENV,
  preloadedState: getPreloadedState(),
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        // Ignore fileRefId in uploadedFiles - files are temporarily stored in registry
        ignoredPaths: ['agentChat.chats', 'flowChat.chats'],
        // meta.arg.files carries File objects (non-serializable) in upload/send thunks.
        // Ignore the path across all action types rather than enumerating pending/fulfilled/rejected.
        ignoredActionPaths: ['meta.arg.files', 'meta.arg.agent'],
        ignoredActions: [
          'chat/uploadAgentFiles/pending',
          'chat/uploadAgentFiles/fulfilled',
          'chat/uploadAgentFiles/rejected',
          'chat/sendAgentMessage/pending',
          'flowChat/sendFlowMessage/pending',
        ],
      },
    }),
});

if (typeof window !== 'undefined') {
  let lastAuthState = store.getState().auth;
  let lastPersistedAuth = JSON.stringify(selectPersistableAuth(lastAuthState));

  store.subscribe(() => {
    const { auth } = store.getState();
    if (auth === lastAuthState) {
      return;
    }

    lastAuthState = auth;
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

export default store;
