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

// Request interceptor for authentication
apiClient.interceptors.request.use(
  (config) => {
    const { skipAuth, ...restConfig } = config;

    if (skipAuth) {
      return restConfig;
    }

    const state = store.getState();
    const token = state.auth.token;
    // const token = "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMDI1NDI5MjItYmQ4ZS00ZTdhLWIxMzUtZDc1Yzg0YmZlMDI5IiwidXNlcm5hbWUiOiJhcmFtYWNoYW5kcmFuIiwicm9sZSI6InVzZXIiLCJpc3MiOiJhemlyb24iLCJzdWIiOiIwMjU0MjkyMi1iZDhlLTRlN2EtYjEzNS1kNzVjODRiZmUwMjkiLCJleHAiOjE3NjM2NjQ0MzcsIm5iZiI6MTc2MzU3ODAzNywiaWF0IjoxNzYzNTc4MDM3fQ.POmHRmAXo747IehVMnAQ7XYsJ4M5WcZpPYG1p1TFZzY";


    if (!token) {
      store.dispatch(logout());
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
