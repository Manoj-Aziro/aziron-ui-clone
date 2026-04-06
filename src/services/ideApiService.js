import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

/**
 * Pulse IDE — workspace pod API service
 * All calls go through the main Aziron server (/api/v1/ide/*),
 * which reverse-proxies to the aziron-pulse service.
 */

export const listPods = async () => {
  const response = await apiClient.get(API_ENDPOINTS.IDE.PROVISION);
  return response.data; // { pods: [...], count: N }
};

export const getPod = async (pulseId) => {
  const response = await apiClient.get(API_ENDPOINTS.IDE.POD(pulseId));
  return response.data;
};

/**
 * @param {Object} payload
 * @param {string} [payload.resource_tier]     "small"|"medium"|"large"
 * @param {string} [payload.repo_url]          git repo to clone on startup
 * @param {string} [payload.git_token]         OAuth token (session only)
 * @param {string} [payload.base_image]        override container image
 * @param {string} [payload.fusionx_backend_url] Aziron backend URL for FusionX
 */
export const provisionPod = async (payload) => {
  const response = await apiClient.post(API_ENDPOINTS.IDE.PROVISION, payload);
  return response.data;
};

export const deletePod = async (pulseId) => {
  await apiClient.delete(API_ENDPOINTS.IDE.POD(pulseId));
};

export const listActivities = async (pulseId) => {
  const response = await apiClient.get(API_ENDPOINTS.IDE.ACTIVITIES(pulseId));
  return response.data; // { activities: [...], count: N }
};
