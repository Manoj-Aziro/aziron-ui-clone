import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

export async function fetchUserProfile(userId) {
  if (!userId) {
    throw new Error('Missing user id');
  }

  const response = await apiClient.get(API_ENDPOINTS.USERS.GET_ONE(userId));
  return response?.data ?? response;
}

export async function fetchProfileOverview(userId) {
  if (!userId) {
    throw new Error('Missing user id');
  }

  const response = await apiClient.get(API_ENDPOINTS.USERS.GET_OVERVIEW(userId));
  return response?.data ?? response;
}

export async function fetchGmiUserDetails() {
  const response = await apiClient.get(API_ENDPOINTS.GMI.USER_DETAILS);
  return response?.data ?? response;
}

export async function fetchProfileActivity(userId) {
  if (!userId) {
    throw new Error('Missing user id');
  }

  const response = await apiClient.get(API_ENDPOINTS.USERS.GET_ACTIVITY(userId));
  return response?.data ?? response;
}

export default {
  fetchUserProfile,
  fetchProfileOverview,
  fetchGmiUserDetails,
  fetchProfileActivity,
};
