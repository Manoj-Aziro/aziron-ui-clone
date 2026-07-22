import './polyfills'; // must be first — sets globalThis.Buffer before other modules initialise

import { ThemeProvider } from '@/components/theme-provider';
import { setApiClientStore } from '@/lib/apiClient';
import { setInterviewApiClientStore } from '@/lib/interviewApiClient';
import { setRumAccessTokenProvider, setupRumTelemetry } from '@/lib/rumClient';
import { getAppReleaseInfo } from '@/utils/appVersion';
import { registerReleaseServiceWorker } from '@/registerServiceWorker';
import { THEME_STORAGE_KEY } from '@/constants';
import {
  installChunkLoadRecoveryListeners,
  stripChunkRecoverySearchParam,
} from '@/utils/chunkLoadRecovery';
import { QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import App from './App';
import { setupTelemetry } from './config/telemetry';
import './index.css';
import store from './redux/store';
import { queryClient } from './lib/queryUtils';
import './i18n/config'; // Initialize i18n
import { ENV_VALUE } from './constants';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

setApiClientStore(store);
setInterviewApiClientStore(store);
setRumAccessTokenProvider(() => store.getState()?.auth?.token ?? null);

const releaseInfo = getAppReleaseInfo();
console.info(
  `[Aziron] release=${releaseInfo.release} version=${releaseInfo.version} build=${releaseInfo.buildNumber}`
);
const browserWindow = globalThis.window;
if (typeof browserWindow !== 'undefined') {
  browserWindow.__AZIRON_RELEASE__ = releaseInfo;
  stripChunkRecoverySearchParam();
  installChunkLoadRecoveryListeners();
  setupRumTelemetry();
}

if (import.meta.env.PROD) {
  void registerReleaseServiceWorker({
    buildNumber: releaseInfo.buildNumber,
    browserWindow,
  });
} else if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
  // Dev only: a service worker registered by a previous production/preview build
  // on this origin persists across sessions and keeps serving its STALE cached
  // bundle, so `npm run dev` code changes never reach the browser. Unregister any
  // such worker, drop its caches, and reload once so dev always runs fresh code.
  void navigator.serviceWorker
    .getRegistrations()
    .then(async (registrations) => {
      if (registrations.length === 0) {
        return;
      }
      await Promise.all(registrations.map((registration) => registration.unregister()));
      const cacheStorage = globalThis.caches;
      if (cacheStorage) {
        const keys = await cacheStorage.keys();
        await Promise.all(keys.map((key) => cacheStorage.delete(key)));
      }
      browserWindow?.location.reload();
    })
    .catch(() => {});
}

async function initializeTelemetry() {
  try {
    await setupTelemetry();
  } catch (error) {
    console.error('Error setting up telemetry:', error);
  }
}

if (import.meta.env?.VITE_ENV?.includes(ENV_VALUE)) {
  void initializeTelemetry();
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <Provider store={store}>
        <ThemeProvider
          storageKey={THEME_STORAGE_KEY}
          themes={[
            'light',
            'dark',
            'graphite',
            'graphite-dark',
            'orange',
            'orange-dark',
            'amethyst',
            'amethyst-dark',
          ]}
          attribute="class"
          // attribute="data-theme"
        >
          <App />
        </ThemeProvider>
      </Provider>

      {/*<ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" />*/}
    </QueryClientProvider>
  </React.StrictMode>
);
