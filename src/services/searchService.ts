import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

export async function sendMessage(payload) {
  const response = await apiClient.post(API_ENDPOINTS.SEARCH.MESSAGE, payload);
  return response?.data ?? response;
}

export default { sendMessage };
