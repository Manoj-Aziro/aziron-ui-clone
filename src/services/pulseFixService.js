import axios from 'axios';

import store from '@/redux/store';

const pulseFixClient = axios.create({
  baseURL: typeof window === 'undefined' ? '' : window.location.origin,
  headers: { 'Content-Type': 'application/json' },
});

pulseFixClient.interceptors.request.use((config) => {
  const token = store.getState().auth.token;
  if (!token) {
    return Promise.reject(
      new Error('Your Aziron session has expired. Sign in and open this link again.')
    );
  }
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
