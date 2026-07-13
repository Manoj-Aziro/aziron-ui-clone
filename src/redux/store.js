import { configureStore } from '@reduxjs/toolkit';

import {
  clearAuthState,
  loadAuthState,
  persistAuthState,
  selectPersistableAuth,
} from '@/lib/authStorage';
import rootReducer from './reducer';
import { DEV_ENV } from '@/constants';
import { chatSessionMiddleware } from './middleware/chatSessionMiddleware';

const getPreloadedState = () => {
  if (typeof window === 'undefined') {
    return undefined;
  }

  // Restore the persisted session on every launch (web AND Electron). The desktop backend is the
  // local bridge (window.electronAPI.backendUrl, getBackendBaseUrl priority #1), so there's no
  // login-form server URL to force — keeping the session avoids logging the user out each restart.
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
        ignoredPaths: ['chat.chat'],
        // meta.arg.files carries File objects (non-serializable) in upload/send thunks.
        // Ignore the path across all action types rather than enumerating pending/fulfilled/rejected.
        ignoredActionPaths: ['meta.arg.files', 'meta.arg.agent'],
        ignoredActions: [
          'chat/uploadAgentFiles/pending',
          'chat/uploadAgentFiles/fulfilled',
          'chat/uploadAgentFiles/rejected',
          'chat/sendAgentMessage/pending',
          'chat/sendFlowMessage/pending',
          'chat/resumeFlowExecution/pending',
        ],
      },
    }).concat(chatSessionMiddleware),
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
