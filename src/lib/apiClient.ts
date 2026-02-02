import axios, { type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';

import { authToken, logout } from '@/stores/authStore';

const LOGIN_PATH = '/login';

const redirectToLogin = (): void => {
  if (typeof window === 'undefined') {
    return;
  }

  if (window.location.pathname !== LOGIN_PATH) {
    window.location.replace(LOGIN_PATH);
  }
};

// Extend AxiosRequestConfig to include custom skipAuth property
interface CustomAxiosRequestConfig extends AxiosRequestConfig {
  skipAuth?: boolean;
}

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_BACKEND_BASE_URL || 'http://localhost:8080',
});

// Request interceptor for authentication
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig & { skipAuth?: boolean }) => {
    const { skipAuth, ...restConfig } = config;

    if (skipAuth) {
      return restConfig as InternalAxiosRequestConfig;
    }

    const token = authToken.value;

    if (!token) {
      logout();
      redirectToLogin();

      return Promise.reject(new Error('Missing authentication token'));
    }

    const headers = { ...(restConfig.headers ?? {}) };
    const isFormData =
      typeof FormData !== 'undefined' && restConfig.data instanceof FormData;

    if (!isFormData && !headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = 'application/json';
    }

    headers.Authorization = headers.Authorization || `Bearer ${token}`;

    return {
      ...restConfig,
      headers,
    } as InternalAxiosRequestConfig;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for handling 401 errors
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      logout();
      redirectToLogin();
    }

    return Promise.reject(error);
  }
);

export default apiClient;
export type { CustomAxiosRequestConfig };
