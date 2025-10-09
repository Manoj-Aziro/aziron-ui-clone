import axios from 'axios';

import store from '@/redux/store';
import { logout } from '@/redux/slices/authSlice';

const LOGIN_PATH = '/login';

const redirectToLogin = () => {
  if (typeof window === 'undefined') {
    return;
  }

  if (window.location.pathname !== LOGIN_PATH) {
    window.location.replace(LOGIN_PATH);
  }
};

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_BACKEND_BASE_URL || 'http://localhost:8080',
});

// Debug logging for API requests
apiClient.interceptors.request.use(
  (config) => {
    console.log('🔗 [API Client] Making request to:', config.baseURL + config.url, {
      method: config.method?.toUpperCase(),
      baseURL: config.baseURL,
      url: config.url,
      data: config.data,
      skipAuth: config.skipAuth
    });
    return config;
  },
  (error) => {
    console.error('❌ [API Client] Request error:', error);
    return Promise.reject(error);
  }
);

apiClient.interceptors.response.use(
  (response) => {
    console.log('✅ [API Client] Response received:', {
      status: response.status,
      url: response.config.url,
      baseURL: response.config.baseURL
    });
    return response;
  },
  (error) => {
    console.error('❌ [API Client] Response error:', {
      status: error.response?.status,
      url: error.config?.url,
      baseURL: error.config?.baseURL,
      data: error.response?.data
    });
    return Promise.reject(error);
  }
);

apiClient.interceptors.request.use(
  (config) => {
    const { skipAuth, ...restConfig } = config;

    if (skipAuth) {
      return restConfig;
    }

    const state = store.getState();
    const token = state.auth.token;

    if (!token) {
      store.dispatch(logout());
      redirectToLogin();

      return Promise.reject(new Error('Missing authentication token'));
    }

    const headers = restConfig.headers ?? {};
    headers['Content-Type'] = 'application/json';
    headers.Authorization = `Bearer ${token}`;

    return {
      ...restConfig,
      headers,
    };
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      store.dispatch(logout());
      redirectToLogin();
    }

    return Promise.reject(error);
  }
);

export default apiClient;
