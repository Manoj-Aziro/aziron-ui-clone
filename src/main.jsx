import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import App from './App';
import store from './redux/store';
import { ThemeProvider } from '@/components/theme-provider';
import './index.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Sentry from '@sentry/react';
import { version, name } from '../package.json';

// Initialize Sentry
Sentry.init({
  dsn: 'https://48ba272b3ae913bd79dec783e8ee4511@o4504502192373760.ingest.us.sentry.io/4510701661650944',

  // Setting this option to true will send default PII data to Sentry.
  // For example, automatic IP address collection on events
  sendDefaultPii: true,

  // Set the environment (development, staging, production)
  environment: import.meta.env.MODE,

  // Set release version for tracking (dynamically from package.json)
  release: `${name}@${version}`,

  // Set sample rate for performance monitoring (1.0 = 100% of transactions)
  tracesSampleRate: 1.0,

  // Capture unhandled promise rejections
  integrations: [
    Sentry.browserTracingIntegration(),
    Sentry.replayIntegration({
      maskAllText: false,
      blockAllMedia: false,
    }),
  ],

  // Session Replay sample rate
  replaysSessionSampleRate: 0.1, // 10% of sessions
  replaysOnErrorSampleRate: 1.0, // 100% of sessions with errors

  // Enable debug mode in development
  debug: import.meta.env.DEV,
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

// Wrap the app with Sentry's profiler for performance monitoring
const SentryApp = Sentry.withProfiler(App);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <Provider store={store}>
        <ThemeProvider storageKey="aziron-ui-theme">
          <SentryApp />
        </ThemeProvider>
      </Provider>
      {/* <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" /> */}
    </QueryClientProvider>
  </React.StrictMode>
);
