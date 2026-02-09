import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import App from './App';
import store from './redux/store';
import { ThemeProvider } from '@/components/theme-provider';
import './index.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { setupTelemetry } from './config/telemetry';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

setupTelemetry().catch((error) => {
  console.error('Error setting up telemetry:', error);
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <Provider store={store}>
        <ThemeProvider storageKey="aziron-ui-theme">
          <App />
        </ThemeProvider>
      </Provider>
      {/* <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" /> */}
    </QueryClientProvider>
  </React.StrictMode>
);
