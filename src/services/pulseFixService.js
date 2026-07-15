import axios from 'axios';

import { getPulseBackendBaseUrl } from '@/lib/backendUrl';
import store from '@/redux/store';

const pulseFixClient = axios.create({
  headers: { 'Content-Type': 'application/json' },
});

pulseFixClient.interceptors.request.use((config) => {
  const token = store.getState().auth.token;
  if (!token) {
    return Promise.reject(
      new Error('Your Aziron session has expired. Sign in and open this link again.')
    );
  }
  // Resolved per request, not at module load: the base URL can come from localStorage.
  config.baseURL = getPulseBackendBaseUrl().replace(/\/+$/, '');
  config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const startPulseFix = async (token, signal) => {
  const response = await pulseFixClient.post('/api/v1/pulse/fix/start', { token }, { signal });
  return response.data;
};

export const getPulseFixStatus = async (statusUrl, signal) => {
  const response = await pulseFixClient.get(statusUrl, { signal });
  return response.data;
};

export const navigateToPublishedPR = (url) => {
  window.location.assign(url);
};
