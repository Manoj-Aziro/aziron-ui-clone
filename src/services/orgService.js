import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

// Orgs the current user may administer (super users get all orgs). Used by
// org pickers such as the LLM Providers key-scope selector.
export async function listAdministeredOrgs() {
  const response = await apiClient.get(API_ENDPOINTS.ORG.ADMINISTERED);
  const data = response?.data ?? response;
  return Array.isArray(data) ? data : [];
}
