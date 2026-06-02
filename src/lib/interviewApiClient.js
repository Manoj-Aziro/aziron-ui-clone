import axios from 'axios';

import { selectAuthToken } from '@/hooks/use-auth';

const INTERVIEW_API_BASE_URL =
  import.meta.env?.VITE_INTERVIEW_API_URL || 'http://localhost:8085';

let _store = null;

export const setInterviewApiClientStore = (store) => {
  _store = store;
};

const interviewApiClient = axios.create({
  baseURL: INTERVIEW_API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

interviewApiClient.interceptors.request.use((config) => {
  if (_store) {
    const token = selectAuthToken(_store.getState());
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

export default interviewApiClient;
