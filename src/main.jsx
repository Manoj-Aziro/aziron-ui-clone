import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import App from './App';
import store from './redux/store';
import { ThemeProvider } from '@/components/theme-provider';
import './index.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getAppReleaseInfo } from '@/utils/appVersion';
import { setupTelemetry } from './config/telemetry';
import { setApiClientStore } from '@/lib/apiClient';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

setApiClientStore(store);

const releaseInfo = getAppReleaseInfo();
console.info(
  `[Aziron] release=${releaseInfo.release} version=${releaseInfo.version} build=${releaseInfo.buildNumber}`
);
if (typeof window !== 'undefined') {
  window.__AZIRON_RELEASE__ = releaseInfo;
}
if (import.meta.env.VITE_ENV.includes('prod')) {
  setupTelemetry().catch((error) => {
    console.error('Error setting up telemetry:', error);
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <Provider store={store}>
        <ThemeProvider
          storageKey="aziron-ui-theme"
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
      {/* <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" /> */}
    </QueryClientProvider>
  </React.StrictMode>
);
