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
        ignoredActions: [
          'chat/uploadAgentFiles/pending',
          'chat/uploadAgentFiles/fulfilled',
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
