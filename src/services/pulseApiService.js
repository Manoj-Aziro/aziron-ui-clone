import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

/**
 * Pulse AI Dashboard API Service
 */

export const generateDashboard = async ({ prompt, provider, model, dashboardId }) => {
  const response = await apiClient.post(API_ENDPOINTS.PULSE.GENERATE, {
    prompt,
    provider,
    model,
    ...(dashboardId ? { dashboard_id: dashboardId } : {}),
  });
  return response.data;
};

export const listDashboards = async ({ page = 1, limit = 20 } = {}) => {
  const response = await apiClient.get(API_ENDPOINTS.PULSE.DASHBOARDS, {
    params: { page, limit },
  });
  return response.data;
};

export const getDashboard = async (id) => {
  const response = await apiClient.get(API_ENDPOINTS.PULSE.DASHBOARD(id));
  return response.data;
};

export const updateDashboard = async (id, data) => {
  const response = await apiClient.put(API_ENDPOINTS.PULSE.DASHBOARD(id), data);
  return response.data;
};

export const deleteDashboard = async (id) => {
  await apiClient.delete(API_ENDPOINTS.PULSE.DASHBOARD(id));
};

export const runDashboard = async (id, credentials) => {
  const response = await apiClient.post(API_ENDPOINTS.PULSE.RUN(id), credentials);
  return response.data;
};
